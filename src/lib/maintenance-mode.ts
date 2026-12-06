// Mode maintenance : decision et lecture d'etat. Ce module est charge par le middleware
// (runtime edge) : aucun import de Prisma ni de module Node ; la lecture de la base recoit
// le client en parametre. Si l'etat est illisible, le site reste OUVERT (jamais de
// fermeture par erreur).

export type MaintenanceState = { enabled: boolean; message: string | null };

export const OPEN_STATE: MaintenanceState = { enabled: false, message: null };
export const DEFAULT_MAINTENANCE_MESSAGE =
  "Le site est momentanément indisponible pour cause de maintenance.";
export const MAINTENANCE_MESSAGE_MAX = 500;
export const MAINTENANCE_CACHE_TTL_MS = 10_000;
export const MAINTENANCE_RETRY_AFTER_SECONDS = 120;
const FAILURE_TTL_MS = 5_000;
const FETCH_TIMEOUT_MS = 2_000;

const EXEMPT_EQUALS = ["/login", "/maintenance", "/api/health", "/api/internal/maintenance", "/api/auth"];
const EXEMPT_PREFIXES = ["/api/auth/", "/api/webhooks/", "/_next/"];
const EXEMPT_PATTERNS = [
  /^\/org\/[^/]+\/subscription\/return\/?$/,
  /^\/event\/[^/]+\/print\/[^/]+\/return\/?$/,
];
const STATIC_FILE = /\.(png|jpe?g|gif|svg|webp|ico|avif|woff2?|ttf|otf|css|js|map|txt|xml|webmanifest)$/i;

export function isMaintenanceExempt(pathname: string): boolean {
  if (EXEMPT_EQUALS.includes(pathname)) return true;
  if (EXEMPT_PREFIXES.some((p) => pathname.startsWith(p))) return true;
  if (EXEMPT_PATTERNS.some((r) => r.test(pathname))) return true;
  const last = pathname.slice(pathname.lastIndexOf("/") + 1);
  return STATIC_FILE.test(last);
}

export function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

type SettingsDb = {
  platformSettings: {
    findUnique(args: {
      where: { id: string };
      select: { maintenanceEnabled: true; maintenanceMessage: true };
    }): Promise<{ maintenanceEnabled: boolean; maintenanceMessage: string | null } | null>;
  };
};

export async function readMaintenanceState(db: SettingsDb): Promise<MaintenanceState> {
  const row = await db.platformSettings.findUnique({
    where: { id: "singleton" },
    select: { maintenanceEnabled: true, maintenanceMessage: true },
  });
  if (!row) return OPEN_STATE;
  return { enabled: row.maintenanceEnabled, message: row.maintenanceMessage?.trim() || null };
}

function isValidState(v: unknown): v is MaintenanceState {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return typeof s.enabled === "boolean" && (s.message === null || typeof s.message === "string");
}

export function createMaintenanceStateReader(opts: {
  fetchState: () => Promise<MaintenanceState>;
  now?: () => number;
  ttlMs?: number;
  failureTtlMs?: number;
}): () => Promise<MaintenanceState> {
  const now = opts.now ?? Date.now;
  const ttlMs = opts.ttlMs ?? MAINTENANCE_CACHE_TTL_MS;
  const failureTtlMs = opts.failureTtlMs ?? FAILURE_TTL_MS;
  let cached: { state: MaintenanceState; expiresAt: number } | null = null;
  let inflight: Promise<MaintenanceState> | null = null;

  async function load(): Promise<MaintenanceState> {
    try {
      const state = await opts.fetchState();
      if (!isValidState(state)) throw new Error("invalid state");
      cached = { state, expiresAt: now() + ttlMs };
      return state;
    } catch {
      cached = { state: OPEN_STATE, expiresAt: now() + failureTtlMs };
      return OPEN_STATE;
    }
  }

  return async () => {
    if (cached && now() < cached.expiresAt) return cached.state;
    if (!inflight) {
      inflight = load().finally(() => {
        inflight = null;
      });
    }
    return inflight;
  };
}

export async function fetchMaintenanceStateOverHttp(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = FETCH_TIMEOUT_MS,
): Promise<MaintenanceState> {
  const res = await fetchImpl(`${baseUrl}/api/internal/maintenance`, {
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`maintenance state: HTTP ${res.status}`);
  const json: unknown = await res.json();
  if (!isValidState(json)) throw new Error("maintenance state: unexpected shape");
  return { enabled: json.enabled, message: json.message };
}

export function internalBaseUrl(env: { INTERNAL_APP_URL?: string; PORT?: string }): string {
  return env.INTERNAL_APP_URL || `http://127.0.0.1:${env.PORT || 3000}`;
}
