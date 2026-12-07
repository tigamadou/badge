import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  makeLegalVersion, makeOrg, makeOrgMember, makeStaff, makeUser, seedFactories,
} from "@/test/factories";
import { claimEmailJobs } from "@/lib/jobs/process-batch";
import { parseEmailPayload } from "@/lib/jobs/email-payload";
import { EMAIL_PRIORITY_VALUE } from "@/lib/jobs/constants";
import { LEGAL_EMAIL_KIND } from "@/lib/jobs/email-kinds";
import { enqueueVersionNotice, selectRecipients } from "../notify";

seedFactories(4703);

const verified = { emailVerifiedAt: new Date() };
const run = (id: string, opts?: { batchSize?: number }) =>
  prisma.$transaction((tx) => enqueueVersionNotice(id, tx, opts));
const future = () => new Date(Date.now() + 5 * 86_400_000);

describe("selectRecipients", () => {
  it("terms : exclut archivés, bloqués, non vérifiés et staff", async () => {
    const ok = await makeUser({ ...verified, email: "Ok@Test.Local" });
    await makeUser({ ...verified, archived: true });
    await makeUser({ ...verified, blocked: true });
    await makeUser({});
    await makeStaff("SUPER_ADMIN", verified);
    expect(await selectRecipients("terms")).toEqual([{ id: ok.id, email: "ok@test.local" }]);
  });

  it("documents informatifs : même sélection que terms", async () => {
    const ok = await makeUser(verified);
    for (const key of ["legal-notice", "privacy", "cookies"] as const) {
      expect((await selectRecipients(key)).map((r) => r.id)).toEqual([ok.id]);
    }
  });

  it("service-terms : propriétaires d'organisations actives seulement", async () => {
    const org = await makeOrg();
    const archived = await makeOrg({ archived: true });
    const owner = await makeOrgMember(org.id, "OWNER");
    await makeOrgMember(org.id, "MANAGER");
    await makeOrgMember(archived.id, "OWNER");
    const legacy = await makeUser({});
    await prisma.orgMembership.create({ data: { userId: legacy.id, orgId: org.id, role: "OWNER" } });
    const blocked = await makeOrgMember(org.id, "OWNER", { blocked: true });
    const staffOwner = await makeStaff("SUPER_ADMIN");
    await prisma.orgMembership.create({ data: { userId: staffOwner.id, orgId: org.id, role: "OWNER" } });
    const ids = (await selectRecipients("service-terms")).map((r) => r.id).sort();
    expect(ids).toEqual([owner.id, legacy.id].sort());
    expect(ids).not.toContain(blocked.id);
  });

  it("parcourt plusieurs pages et accepte une transaction", async () => {
    const stamp = Date.now();
    await prisma.user.createMany({
      data: Array.from({ length: 1003 }, (_, i) => ({
        email: `bulk${i}-${stamp}@test.local`, password: "x", name: `U${i}`, firstName: "U", lastName: String(i), ...verified,
      })),
    });
    expect(await prisma.$transaction((tx) => selectRecipients("terms", tx))).toHaveLength(1003);
  });
});

describe("enqueueVersionNotice", () => {
  it("un job par destinataire, priorité basse, payload relisible", async () => {
    const a = await makeUser(verified);
    await makeUser(verified);
    const version = await makeLegalVersion("terms", { notifyByEmail: true, effectiveAt: future() });
    expect(await run(version.id)).toEqual({ enqueued: 2 });
    const jobs = await prisma.job.findMany();
    expect(jobs).toHaveLength(2);
    for (const job of jobs) {
      expect(job.kind).toBe(LEGAL_EMAIL_KIND.VERSION_PUBLISHED);
      expect(job.priority).toBe(EMAIL_PRIORITY_VALUE.low);
      expect(job.priority).toBeLessThan(0);
      const payload = parseEmailPayload(job.payload)!;
      expect(payload.to).toBe(job.recipient);
      expect(payload.subject).toBe("Conditions générales d'utilisation : nouvelle version");
      expect(payload.html).toContain("modification substantielle");
      expect(payload.html).toContain(`/cgu?version=${version.number}`);
      expect(payload.html).toContain("Vous serez invité(e) à l'accepter");
      expect(payload.html).toMatch(/\d{2}\/\d{2}\/\d{4}/);
    }
    expect(jobs.map((j) => j.recipient)).toContain(a.email.toLowerCase());
    expect((await prisma.legalDocumentVersion.findUniqueOrThrow({ where: { id: version.id } })).emailsEnqueuedAt).not.toBeNull();
  });

  it("document informatif : correction mineure sans phrase d'acceptation, en vigueur maintenant", async () => {
    await makeUser(verified);
    const version = await makeLegalVersion("privacy", { change: "MINOR", notifyByEmail: true });
    await run(version.id);
    const payload = parseEmailPayload((await prisma.job.findFirstOrThrow()).payload)!;
    expect(payload.html).toContain("correction mineure");
    expect(payload.html).toContain("en vigueur dès maintenant");
    expect(payload.html).not.toContain("accepter");
  });

  it("est idempotent", async () => {
    await makeUser(verified);
    const version = await makeLegalVersion("terms", { notifyByEmail: true });
    await run(version.id);
    const first = (await prisma.legalDocumentVersion.findUniqueOrThrow({ where: { id: version.id } })).emailsEnqueuedAt;
    expect(await run(version.id)).toEqual({ enqueued: 0 });
    expect(await prisma.job.count()).toBe(1);
    expect((await prisma.legalDocumentVersion.findUniqueOrThrow({ where: { id: version.id } })).emailsEnqueuedAt).toEqual(first);
  });

  it("n'envoie rien sans notifyByEmail, pour une version annulée ou inconnue", async () => {
    await makeUser(verified);
    const silent = await makeLegalVersion("terms", { notifyByEmail: false });
    const cancelled = await makeLegalVersion("terms", { notifyByEmail: true, cancelledAt: new Date() });
    expect(await run(silent.id)).toEqual({ enqueued: 0 });
    expect(await run(cancelled.id)).toEqual({ enqueued: 0 });
    expect(await run("inconnue")).toEqual({ enqueued: 0 });
    expect(await prisma.job.count()).toBe(0);
  });

  it("pose la réclamation même sans destinataire", async () => {
    const version = await makeLegalVersion("terms", { notifyByEmail: true });
    expect(await run(version.id)).toEqual({ enqueued: 0 });
    expect((await prisma.legalDocumentVersion.findUniqueOrThrow({ where: { id: version.id } })).emailsEnqueuedAt).not.toBeNull();
  });

  it("insère par paquets", async () => {
    for (let i = 0; i < 5; i++) await makeUser(verified);
    const version = await makeLegalVersion("terms", { notifyByEmail: true });
    expect(await run(version.id, { batchSize: 2 })).toEqual({ enqueued: 5 });
    expect(await prisma.job.count()).toBe(5);
  });

  it("annule tout en cas d'échec dans la transaction", async () => {
    await makeUser(verified);
    const version = await makeLegalVersion("terms", { notifyByEmail: true });
    await expect(
      prisma.$transaction(async (tx) => {
        await enqueueVersionNotice(version.id, tx);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await prisma.job.count()).toBe(0);
    expect((await prisma.legalDocumentVersion.findUniqueOrThrow({ where: { id: version.id } })).emailsEnqueuedAt).toBeNull();
  });

  it("passe derrière un job normal dans la file", async () => {
    await makeUser(verified);
    const version = await makeLegalVersion("terms", { notifyByEmail: true });
    await run(version.id);
    await prisma.job.create({ data: { type: "EMAIL", kind: "x", payload: {}, priority: EMAIL_PRIORITY_VALUE.normal } });
    const [first] = await claimEmailJobs({ workerId: "w", limit: 1, now: new Date() });
    expect(first.kind).toBe("x");
  });
});

