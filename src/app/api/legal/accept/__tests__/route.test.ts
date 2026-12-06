import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { resetRateLimitForTests } from "@/lib/rate-limit";
import { computeRenderedText } from "@/lib/legal/acceptance";
import { toLegalValues } from "@/lib/legal/variables";
import { systemRoleId } from "@/lib/permissions/db";
import { fillLegalSettings, makeLegalVersion, makeOrg, makeStaff, makeUser, seedFactories } from "@/test/factories";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { POST } from "../route";

const past = new Date(Date.now() - 86_400_000);
const future = new Date(Date.now() + 10 * 86_400_000);

type Item = { versionId: string; orgId?: string | null; renderedTextHash: string };

const call = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest("http://localhost/api/legal/accept", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

const login = (u: { id: string }) => vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id } } as never);

async function hashOf(version: { body: string }) {
  const settings = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
  return computeRenderedText(version.body, toLegalValues(settings)).sha256;
}

async function owner(orgId: string) {
  const user = await makeUser();
  await prisma.orgMembership.create({
    data: { userId: user.id, orgId, roleId: await systemRoleId(prisma, "OWNER"), role: "OWNER" },
  });
  return user;
}

beforeEach(async () => {
  seedFactories(4703);
  resetRateLimitForTests();
  vi.mocked(getServerSession).mockReset();
  await fillLegalSettings();
});

describe("POST /api/legal/accept", () => {
  it("401 sans session", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null as never);
    const res = await call({ items: [] });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "NOT_AUTHENTICATED" });
  });

  it("400 corps invalide", async () => {
    login(await makeUser());
    expect((await call("pas du json")).status).toBe(400);
    expect((await call({ items: [{ versionId: "x", renderedTextHash: "court" }] })).status).toBe(400);
  });

  it("422 NOTHING_TO_ACCEPT : liste vide, rien en attente, staff", async () => {
    const user = await makeUser();
    login(user);
    expect(await (await call({ items: [] })).json()).toEqual({ code: "NOTHING_TO_ACCEPT" });
    const v = await makeLegalVersion("terms", { body: "CGU", effectiveAt: past, cancelledAt: past });
    const res = await call({ items: [{ versionId: v.id, renderedTextHash: "a".repeat(64) }] });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ code: "NOTHING_TO_ACCEPT" });
    const staff = await makeStaff("SUPER_ADMIN");
    login(staff);
    const live = await makeLegalVersion("terms", { body: "CGU 2", effectiveAt: past });
    const r = await call({ items: [{ versionId: live.id, renderedTextHash: await hashOf(live) }] });
    expect(await r.json()).toEqual({ code: "NOTHING_TO_ACCEPT" });
  });

  it("200 : CGU seules, écrit acceptation, IP et agent ; réponse minimale", async () => {
    const user = await makeUser();
    login(user);
    const v = await makeLegalVersion("terms", { body: "CGU {{contact.email}}", effectiveAt: past });
    const res = await call(
      { items: [{ versionId: v.id, renderedTextHash: await hashOf(v) }], retour: "/account" },
      { "x-forwarded-for": "10.0.0.1", "user-agent": "Vitest" },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, redirectTo: "/account" });
    const row = await prisma.legalAcceptance.findFirstOrThrow({ where: { userId: user.id } });
    expect(row).toMatchObject({ versionId: v.id, ipAddress: "10.0.0.1", userAgent: "Vitest" });
  });

  it("200 : CGU et deux organisations en une requête, rejeu sans doublon", async () => {
    const orgA = await makeOrg({ name: "A" });
    const orgB = await makeOrg({ name: "B" });
    const user = await owner(orgA.id);
    await prisma.orgMembership.create({
      data: { userId: user.id, orgId: orgB.id, roleId: await systemRoleId(prisma, "OWNER"), role: "OWNER" },
    });
    login(user);
    const terms = await makeLegalVersion("terms", { body: "CGU", effectiveAt: past });
    const service = await makeLegalVersion("service-terms", { body: "CS", effectiveAt: past });
    const items: Item[] = [
      { versionId: terms.id, renderedTextHash: await hashOf(terms) },
      { versionId: service.id, orgId: orgA.id, renderedTextHash: await hashOf(service) },
      { versionId: service.id, orgId: orgB.id, renderedTextHash: await hashOf(service) },
    ];
    expect((await call({ items })).status).toBe(200);
    expect(await prisma.legalAcceptance.count()).toBe(3);
    const replay = await call({ items, retour: "//evil.com" });
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ ok: true, redirectTo: "/select" });
    expect(await prisma.legalAcceptance.count()).toBe(3);
    expect(await prisma.activityLog.count({ where: { type: "LEGAL_TERMS_ACCEPTED" } })).toBe(3);
  });

  it("422 INVALID_ITEM : organisation dont on n'est pas propriétaire, version d'un autre document ; rien d'écrit", async () => {
    const mine = await makeOrg();
    const other = await makeOrg();
    const user = await owner(mine.id);
    login(user);
    const terms = await makeLegalVersion("terms", { body: "CGU", effectiveAt: past });
    const service = await makeLegalVersion("service-terms", { body: "CS", effectiveAt: past });
    const privacy = await makeLegalVersion("privacy", { body: "P", effectiveAt: past });
    const th = await hashOf(terms);
    const sh = await hashOf(service);
    for (const items of [
      [{ versionId: terms.id, renderedTextHash: th }, { versionId: service.id, orgId: other.id, renderedTextHash: sh }],
      [{ versionId: terms.id, renderedTextHash: th }, { versionId: privacy.id, renderedTextHash: th }],
      [{ versionId: terms.id, orgId: mine.id, renderedTextHash: th }],
    ]) {
      const res = await call({ items });
      expect(res.status).toBe(422);
      expect(await res.json()).toEqual({ code: "INVALID_ITEM" });
    }
    expect(await prisma.legalAcceptance.count()).toBe(0);
  });

  it("422 MISSING_ITEMS : un élément bloquant manque ; rien d'écrit", async () => {
    const org = await makeOrg();
    const user = await owner(org.id);
    login(user);
    const terms = await makeLegalVersion("terms", { body: "CGU", effectiveAt: past });
    await makeLegalVersion("service-terms", { body: "CS", effectiveAt: past });
    const res = await call({ items: [{ versionId: terms.id, renderedTextHash: await hashOf(terms) }] });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ code: "MISSING_ITEMS" });
    expect(await prisma.legalAcceptance.count()).toBe(0);
  });

  it("409 TEXT_CHANGED : hash périmé, rien d'écrit même pour les autres éléments", async () => {
    const org = await makeOrg();
    const user = await owner(org.id);
    login(user);
    const terms = await makeLegalVersion("terms", { body: "CGU {{contact.email}}", effectiveAt: past });
    const service = await makeLegalVersion("service-terms", { body: "CS", effectiveAt: past });
    const staleTerms = await hashOf(terms);
    const sh = await hashOf(service);
    await fillLegalSettings({ contactEmail: "nouveau@exemple.test" });
    const res = await call({
      items: [
        { versionId: service.id, orgId: org.id, renderedTextHash: sh },
        { versionId: terms.id, renderedTextHash: staleTerms },
      ],
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: "TEXT_CHANGED" });
    expect(await prisma.legalAcceptance.count()).toBe(0);
    expect(await prisma.legalRenderedText.count()).toBe(0);
  });

  it("422 INVALID_ITEM quand le texte n'est plus résoluble", async () => {
    const user = await makeUser();
    login(user);
    const terms = await makeLegalVersion("terms", { body: "CGU {{contact.email}}", effectiveAt: past });
    const hash = await hashOf(terms);
    await prisma.platformSettings.deleteMany();
    const res = await call({ items: [{ versionId: terms.id, renderedTextHash: hash }] });
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ code: "INVALID_ITEM" });
  });

  it("remonte une erreur inattendue", async () => {
    const user = await makeUser();
    login(user);
    const terms = await makeLegalVersion("terms", { body: "CGU", effectiveAt: past });
    const spy = vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("boom"));
    await expect(call({ items: [{ versionId: terms.id, renderedTextHash: await hashOf(terms) }] })).rejects.toThrow("boom");
    spy.mockRestore();
  });

  it("acceptation anticipée d'une version à venir (case facultative)", async () => {
    const user = await makeUser();
    login(user);
    const now = await makeLegalVersion("terms", { body: "CGU 1", effectiveAt: past });
    const next = await makeLegalVersion("terms", { body: "CGU 2", effectiveAt: future });
    const res = await call({
      items: [
        { versionId: now.id, renderedTextHash: await hashOf(now) },
        { versionId: next.id, renderedTextHash: await hashOf(next) },
      ],
    });
    expect(res.status).toBe(200);
    expect(await prisma.legalAcceptance.count()).toBe(2);
  });

  it("429 au-delà de 20 requêtes par minute", async () => {
    login(await makeUser());
    for (let i = 0; i < 20; i++) await call({ items: [] });
    const res = await call({ items: [] });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ code: "RATE_LIMITED" });
  });
});
