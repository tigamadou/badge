import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/prisma";
import { makeLegalAcceptance, makeLegalDraft, makeLegalVersion, makeOrg, makeUser } from "@/test/factories";
import { legalTextHash } from "@/lib/legal/render";

const LEGAL_SETTINGS_FIELDS = [
  "editeurDenomination", "editeurForme", "editeurCapital", "editeurRccm", "editeurIfu", "editeurAdresse",
  "editeurDirecteurPublication", "hebergeurNom", "hebergeurAdresse", "hebergeurPays", "donneesContactEmail",
  "donneesApdpReference", "contactEmail", "contactSupportEmail", "contactTelephone", "contactAdresse",
  "contactHoraires",
];

const hash = (c: string) => c.padEnd(64, "0").slice(0, 64);

async function makeVersion(documentKey = "terms", number = 1, publishedById: string | null = null) {
  return prisma.legalDocumentVersion.create({
    data: { documentKey, number, body: "corps", change: "INITIAL", effectiveAt: new Date(), publishedById },
  });
}

async function makeText(c = "a") {
  return prisma.legalRenderedText.create({ data: { sha256: hash(c), content: c } });
}

describe("schéma des pages légales", () => {
  it("impose l'unicité (documentKey, number)", async () => {
    await makeVersion("terms", 1);
    await expect(makeVersion("terms", 1)).rejects.toThrow();
    await expect(makeVersion("privacy", 1)).resolves.toBeTruthy();
  });

  it("impose l'unicité d'une acceptation (userId, versionId, scopeKey)", async () => {
    const user = await makeUser();
    const org = await makeOrg();
    const version = await makeVersion();
    const text = await makeText();
    const base = { userId: user.id, versionId: version.id, renderedTextHash: text.sha256 };
    await prisma.legalAcceptance.create({ data: base });
    await expect(prisma.legalAcceptance.create({ data: base })).rejects.toThrow();
    await expect(
      prisma.legalAcceptance.create({ data: { ...base, orgId: org.id, scopeKey: org.id } }),
    ).resolves.toBeTruthy();
  });

  it("supprimer un utilisateur supprime ses acceptations et détache les auteurs", async () => {
    const author = await makeUser();
    const user = await makeUser();
    const version = await makeVersion("terms", 1, author.id);
    await prisma.legalDocumentDraft.create({ data: { documentKey: "terms", body: "b", updatedById: author.id } });
    const text = await makeText();
    await prisma.legalAcceptance.create({
      data: { userId: user.id, versionId: version.id, renderedTextHash: text.sha256 },
    });
    await prisma.user.delete({ where: { id: user.id } });
    expect(await prisma.legalAcceptance.count()).toBe(0);
    await prisma.user.delete({ where: { id: author.id } });
    expect((await prisma.legalDocumentVersion.findUniqueOrThrow({ where: { id: version.id } })).publishedById).toBeNull();
    expect((await prisma.legalDocumentDraft.findUniqueOrThrow({ where: { documentKey: "terms" } })).updatedById).toBeNull();
  });

  it("supprimer une organisation met orgId à null", async () => {
    const user = await makeUser();
    const org = await makeOrg();
    const version = await makeVersion();
    const text = await makeText();
    const acc = await prisma.legalAcceptance.create({
      data: { userId: user.id, versionId: version.id, orgId: org.id, scopeKey: org.id, renderedTextHash: text.sha256 },
    });
    await prisma.organization.delete({ where: { id: org.id } });
    expect((await prisma.legalAcceptance.findUniqueOrThrow({ where: { id: acc.id } })).orgId).toBeNull();
  });

  it("refuse de supprimer une version ou un texte rendu référencé", async () => {
    const user = await makeUser();
    const version = await makeVersion();
    const text = await makeText();
    await prisma.legalAcceptance.create({
      data: { userId: user.id, versionId: version.id, renderedTextHash: text.sha256 },
    });
    await expect(prisma.legalDocumentVersion.delete({ where: { id: version.id } })).rejects.toThrow();
    await expect(prisma.legalRenderedText.delete({ where: { sha256: text.sha256 } })).rejects.toThrow();
  });

  it("PlatformSettings : les 17 champs légaux valent '' par défaut", async () => {
    await prisma.platformSettings.deleteMany();
    const row = (await prisma.platformSettings.upsert({
      where: { id: "singleton" },
      create: { id: "singleton" },
      update: {},
    })) as unknown as Record<string, unknown>;
    expect(LEGAL_SETTINGS_FIELDS).toHaveLength(17);
    for (const f of LEGAL_SETTINGS_FIELDS) expect(row[f]).toBe("");
  });

  it("les fabriques légales écrivent des lignes cohérentes", async () => {
    const user = await makeUser();
    const org = await makeOrg();
    const draft = await makeLegalDraft("terms");
    const version = await makeLegalVersion("terms");
    const own = await makeLegalAcceptance({ userId: user.id, versionId: version.id });
    const forOrg = await makeLegalAcceptance({ userId: user.id, versionId: version.id, orgId: org.id });
    expect(draft.documentKey).toBe("terms");
    expect(own.scopeKey).toBe("");
    expect(own.renderedTextHash).toBe(legalTextHash(version.body));
    expect(forOrg.scopeKey).toBe(org.id);
    expect(forOrg.renderedTextHash).toBe(own.renderedTextHash);
  });
});
