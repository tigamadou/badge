import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { buildEmail, resolveTransporter } from "@/lib/mail";
import { buildBaseUrl, escapeHtml } from "@/lib/mail-helpers";
import { LEGAL_EMAIL_KIND } from "@/lib/jobs/email-kinds";
import { EMAIL_PRIORITY_VALUE } from "@/lib/jobs/constants";
import { formatLegalDate } from "./dates";
import { getLegalDocument, type LegalDocumentKey } from "./registry";

export const NOTIFY_BATCH_SIZE = 500;
const READ_PAGE_SIZE = 1000;

type Recipient = { id: string; email: string };

// Même critère que assertNotLastOwner : rôle système OWNER, ou rôle hérité OWNER sans roleId.
const OWNER_MEMBERSHIP: Prisma.OrgMembershipWhereInput = {
  organization: { archived: false },
  OR: [{ roleRef: { systemKey: "OWNER" } }, { roleId: null, role: "OWNER" }],
};

function recipientFilter(key: LegalDocumentKey): Prisma.UserWhereInput {
  const base: Prisma.UserWhereInput = { archived: false, blocked: false, isStaff: false };
  if (key === "service-terms") return { ...base, orgMemberships: { some: OWNER_MEMBERSHIP } };
  return { ...base, emailVerifiedAt: { not: null } };
}

export async function selectRecipients(
  key: LegalDocumentKey,
  tx?: Prisma.TransactionClient,
): Promise<Recipient[]> {
  const client = tx ?? prisma;
  const where = recipientFilter(key);
  const recipients: Recipient[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await client.user.findMany({
      where,
      select: { id: true, email: true },
      orderBy: { id: "asc" },
      take: READ_PAGE_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    // `User.email` est unique (collation insensible à la casse) : minuscules suffisent à garantir une adresse une seule fois.
    for (const user of page) recipients.push({ id: user.id, email: user.email.trim().toLowerCase() });
    if (page.length < READ_PAGE_SIZE) return recipients;
    cursor = page[page.length - 1].id;
  }
}

async function buildNotice(version: { documentKey: string; number: number; change: string; effectiveAt: Date }, now: Date) {
  const doc = getLegalDocument(version.documentKey as LegalDocumentKey);
  const ctx = await resolveTransporter({});
  const baseUrl = buildBaseUrl({ BASE_URL: process.env.BASE_URL, NEXTAUTH_URL: process.env.NEXTAUTH_URL });
  const label = escapeHtml(doc.label);
  const nature = version.change === "MAJOR" ? "modification substantielle" : "correction mineure";
  const when =
    version.effectiveAt.getTime() > now.getTime()
      ? `Elle entrera en vigueur le ${escapeHtml(formatLegalDate(version.effectiveAt))}.`
      : "Elle est en vigueur dès maintenant.";
  const acceptance = doc.requiresAcceptance
    ? "<p>Vous serez invité(e) à l'accepter à votre prochaine connexion après cette date.</p>"
    : "";
  const link = `${baseUrl}${doc.path}?version=${version.number}`;
  const body = `<p>Bonjour,</p>
<p>Le document « ${label} » a fait l'objet d'une ${nature}. ${when}</p>
<p><a href="${escapeHtml(link)}">Consulter la nouvelle version</a></p>
${acceptance}`;
  return {
    subject: `${doc.label} : nouvelle version`,
    html: buildEmail({ title: doc.label, body, ctx }),
  };
}

/**
 * Enfile l'e-mail unique d'une version dans la transaction de l'appelant. La réclamation
 * (`emailsEnqueuedAt` nul -> posé) rend l'opération rejouable sans effet.
 */
export async function enqueueVersionNotice(
  versionId: string,
  tx: Prisma.TransactionClient,
  opts: { batchSize?: number; now?: Date } = {},
): Promise<{ enqueued: number }> {
  const { batchSize = NOTIFY_BATCH_SIZE, now = new Date() } = opts;
  const version = await tx.legalDocumentVersion.findUnique({ where: { id: versionId } });
  if (!version) return { enqueued: 0 };

  const claimed = await tx.legalDocumentVersion.updateMany({
    where: { id: versionId, emailsEnqueuedAt: null, cancelledAt: null, notifyByEmail: true },
    data: { emailsEnqueuedAt: now },
  });
  if (claimed.count === 0) return { enqueued: 0 };

  const key = version.documentKey as LegalDocumentKey;
  const recipients = await selectRecipients(key, tx);
  if (recipients.length === 0) return { enqueued: 0 };

  const { subject, html } = await buildNotice(version, now);
  for (let i = 0; i < recipients.length; i += batchSize) {
    await tx.job.createMany({
      data: recipients.slice(i, i + batchSize).map((r) => ({
        type: "EMAIL" as const,
        kind: LEGAL_EMAIL_KIND.VERSION_PUBLISHED,
        recipient: r.email,
        priority: EMAIL_PRIORITY_VALUE.low,
        payload: { to: r.email, subject, html, kind: LEGAL_EMAIL_KIND.VERSION_PUBLISHED, ctx: {} },
      })),
    });
  }
  return { enqueued: recipients.length };
}
