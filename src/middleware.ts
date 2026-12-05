import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken, type JWT } from "next-auth/jwt";
import {
  MAINTENANCE_RETRY_AFTER_SECONDS,
  createMaintenanceStateReader,
  fetchMaintenanceStateOverHttp,
  internalBaseUrl,
  isApiPath,
  isMaintenanceExempt,
} from "@/lib/maintenance-mode";

const PROTECTED_PREFIXES = ["/org", "/event", "/platform", "/profile"];
const STAFF_ONLY_PREFIXES = ["/platform"];
const API_PROTECTED_PREFIXES = ["/api/org", "/api/platform", "/api/profile"];
const API_STAFF_ONLY_PREFIXES = ["/api/platform"];

function pathStartsWithAny(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

// Runtime edge : pas de Prisma ici. L'etat de maintenance vient d'une route interne (adresse
// locale du serveur), mis en cache 10 s dans la memoire du processus. Etat illisible : site ouvert.
const readMaintenance = createMaintenanceStateReader({
  fetchState: () => fetchMaintenanceStateOverHttp(internalBaseUrl({ INTERNAL_APP_URL: process.env.INTERNAL_APP_URL, PORT: process.env.PORT })),
});

function closedResponse(req: NextRequest, pathname: string): NextResponse {
  const headers = {
    "Retry-After": String(MAINTENANCE_RETRY_AFTER_SECONDS),
    "Cache-Control": "no-store",
  };
  if (isApiPath(pathname)) {
    return new NextResponse(JSON.stringify({ error: "MAINTENANCE" }), {
      status: 503,
      headers: { ...headers, "content-type": "application/json" },
    });
  }
  return NextResponse.rewrite(new URL("/maintenance", req.url), { status: 503, headers });
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  let token: JWT | null | undefined;
  if (!isMaintenanceExempt(pathname)) {
    const state = await readMaintenance();
    if (state.enabled) {
      token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
      if (!token?.isStaff) return closedResponse(req, pathname);
    }
  }

  const isProtectedPage = pathStartsWithAny(pathname, PROTECTED_PREFIXES);
  const isProtectedApi = pathStartsWithAny(pathname, API_PROTECTED_PREFIXES);
  if (!isProtectedPage && !isProtectedApi) return NextResponse.next();

  // Jeton deja lu quand la maintenance est active : on ne le dechiffre pas deux fois.
  token ??= await getToken({ req, secret: process.env.NEXTAUTH_SECRET });

  if (!token) {
    if (isProtectedApi) {
      return new NextResponse(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      });
    }
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isStaffArea =
    pathStartsWithAny(pathname, STAFF_ONLY_PREFIXES) ||
    pathStartsWithAny(pathname, API_STAFF_ONLY_PREFIXES);

  if (isStaffArea && !token.isStaff) {
    if (isProtectedApi) {
      return new NextResponse(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      });
    }
    return NextResponse.redirect(new URL("/", req.url));
  }

  // Propage le pathname en header de requete : les Server Components n'ont pas
  // d'API native pour le lire. Le blocage de l'espace org est decide cote client
  // (OrgAccessGate, via usePathname) car le layout n'est pas re-rendu en navigation douce ;
  // ce header reste disponible aux Server Components qui en ont besoin.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

// Matcher large : les exceptions fines vivent dans isMaintenanceExempt (testable).
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
