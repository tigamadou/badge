import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { AcceptanceForm, type AcceptanceFormItem } from "@/components/legal/AcceptanceForm";
import {
  acceptanceUrl,
  computeRenderedText,
  getAcceptanceStatus,
  sanitizeReturnPath,
  type AcceptanceStatus,
} from "@/lib/legal/acceptance";
import { formatLegalDate } from "@/lib/legal/dates";
import { LEGAL_FALLBACK_CONTACT_EMAIL } from "@/lib/legal/registry";
import { renderLegalHtml } from "@/lib/legal/render";
import { loadLegalValues } from "@/lib/legal/variables";

export const metadata: Metadata = { title: "Conditions à accepter" };
export const dynamic = "force-dynamic";

type Loaded = { items: AcceptanceFormItem[]; closeAccountMailto: string | null };

async function load(userId: string): Promise<{ status: AcceptanceStatus; loaded: Loaded | null }> {
  const status = await getAcceptanceStatus(userId);
  const pending = [...status.blocking, ...status.upcoming];
  if (pending.length === 0) return { status, loaded: null };
  const [values, versions] = await Promise.all([
    loadLegalValues(),
    prisma.legalDocumentVersion.findMany({ where: { id: { in: pending.map((p) => p.versionId) } }, select: { id: true, body: true } }),
  ]);
  const bodies = new Map(versions.map((v) => [v.id, v.body]));
  const items = pending.map((p): AcceptanceFormItem => {
    const body = bodies.get(p.versionId) ?? "";
    const blocking = status.blocking.includes(p);
    const label = p.documentKey === "terms" ? "Conditions générales d'utilisation" : "Conditions de service";
    return {
      key: p.documentKey,
      versionId: p.versionId,
      versionNumber: p.versionNumber,
      orgId: p.orgId,
      orgName: p.orgName,
      title: `${label}, version ${p.versionNumber}${p.orgName ? `, pour l'organisation ${p.orgName}` : ""}`,
      html: renderLegalHtml(body, values),
      renderedTextHash: computeRenderedText(body, values).sha256,
      blocking,
      effectiveLabel: blocking ? null : formatLegalDate(p.effectiveAt),
    };
  });
  const contact = values["donnees.contact_email"] || values["contact.email"];
  const closeAccountMailto = contact
    ? `mailto:${contact}?subject=${encodeURIComponent("Demande de fermeture de mon compte")}`
    : null;
  return { status, loaded: { items, closeAccountMailto } };
}

export default async function AcceptancePage({ searchParams }: { searchParams: Promise<{ retour?: string | string[] }> }) {
  const params = await searchParams;
  const retour = sanitizeReturnPath(Array.isArray(params.retour) ? params.retour[0] : params.retour);

  const session = await getServerSession(authOptions);
  const userId = session?.user?.id as string | undefined;
  if (!userId) redirect(`/login?callbackUrl=${encodeURIComponent(acceptanceUrl(retour))}`);

  let result: Awaited<ReturnType<typeof load>> | null = null;
  try {
    result = await load(userId);
  } catch {
    result = null;
  }
  if (result && !result.loaded) redirect(retour);

  return (
    <main className="flex min-h-screen flex-col items-center bg-mist px-4 py-8 sm:px-6">
      <div className="w-full max-w-3xl">
        <Image src="/logo.png" alt="Badge" width={120} height={120} className="mb-6 h-14 w-auto object-contain" />
        <h1 className="text-[22px] font-semibold text-slate-900">Conditions à accepter</h1>
        {result?.loaded ? (
          <>
            <p className="mb-6 mt-2 text-sm text-slate-600">
              Pour continuer à utiliser Badge, lisez et acceptez les documents ci-dessous.
            </p>
            <AcceptanceForm items={result.loaded.items} retour={retour} closeAccountMailto={result.loaded.closeAccountMailto} />
          </>
        ) : (
          <div className="mt-4 rounded-xl border border-line bg-white p-5">
            <h2 className="text-base font-semibold text-navy">Document momentanément indisponible</h2>
            <p className="mt-2 text-sm text-slate-600">
              Les conditions ne peuvent pas être affichées pour le moment. Réessayez plus tard ou écrivez-nous à{" "}
              <a className="font-medium underline" href={`mailto:${LEGAL_FALLBACK_CONTACT_EMAIL}`}>
                {LEGAL_FALLBACK_CONTACT_EMAIL}
              </a>
              .
            </p>
            <div className="mt-4">
              <LogoutButton label="Se déconnecter" className="flex min-h-11 items-center gap-1.5 text-slate-600 hover:text-navy" />
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
