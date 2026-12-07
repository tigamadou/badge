import { describe, it, expect, beforeEach } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@/lib/prisma";
import { fillLegalSettings, seedFactories } from "@/test/factories";
import { LEGAL_DOCUMENT_KEYS } from "../registry";
import { LEGAL_VARIABLES, extractVariables, loadLegalValues, resolveVariables } from "../variables";
import { getCurrentVersion, getRequiredVersion } from "../versions-read";

seedFactories(4705);

const MIGRATIONS = join(process.cwd(), "prisma/migrations");
const dir = readdirSync(MIGRATIONS).find((d) => d.endsWith("_legal_initial_content"))!;
const statements = readFileSync(join(MIGRATIONS, dir, "migration.sql"), "utf8")
  .split(";\n")
  .filter((s) => s.trim() !== "");

const apply = async () => {
  for (const sql of statements) await prisma.$executeRawUnsafe(`${sql};`);
};

beforeEach(async () => {
  await prisma.legalDocumentVersion.deleteMany();
  await prisma.legalDocumentDraft.deleteMany();
});

describe("migration legal_initial_content", () => {
  it("contient dix instructions et date d'après la migration du schéma", () => {
    expect(statements).toHaveLength(10);
    expect(dir > readdirSync(MIGRATIONS).find((d) => d.endsWith("_legal_schema"))!).toBe(true);
  });

  it("crée une version 1 INITIAL en vigueur et un brouillon identique par document", async () => {
    await apply();
    const now = new Date(Date.now() + 1000);
    for (const key of LEGAL_DOCUMENT_KEYS) {
      const current = await getCurrentVersion(key, now);
      expect(current).toMatchObject({ number: 1, change: "INITIAL", notifyByEmail: false, publishedById: null, emailsEnqueuedAt: null, cancelledAt: null });
      const draft = await prisma.legalDocumentDraft.findUniqueOrThrow({ where: { documentKey: key } });
      expect(draft.body).toBe(current!.body);
      expect(draft.updatedById).toBeNull();
    }
    for (const key of ["terms", "service-terms"] as const) {
      expect((await getRequiredVersion(key, now))?.number).toBe(1);
    }
    expect(await prisma.job.count()).toBe(0);
  });

  it("n'emploie que des variables connues, toutes résolubles, sans HTML ni lien dangereux", async () => {
    await apply();
    await fillLegalSettings();
    const values = await loadLegalValues();
    const known = LEGAL_VARIABLES.map((v) => v.key as string);
    for (const { body } of await prisma.legalDocumentVersion.findMany()) {
      for (const name of extractVariables(body)) expect(known).toContain(name);
      const { unknown, empty } = resolveVariables(body, values);
      expect(unknown).toEqual([]);
      expect(empty).toEqual([]);
      expect(body).not.toContain("<");
      expect(body.toLowerCase()).not.toContain("javascript:");
      expect(body.trim()).not.toBe("");
    }
  });

  it("est idempotent et n'écrase pas un brouillon modifié", async () => {
    await apply();
    await prisma.legalDocumentDraft.update({ where: { documentKey: "terms" }, data: { body: "Modifié par le panel" } });
    await apply();
    expect(await prisma.legalDocumentVersion.count()).toBe(5);
    expect(await prisma.legalDocumentDraft.count()).toBe(5);
    expect((await prisma.legalDocumentDraft.findUniqueOrThrow({ where: { documentKey: "terms" } })).body).toBe("Modifié par le panel");
  });

  it("le texte des CGU reprend les neuf sections et les variables de l'éditeur", async () => {
    await apply();
    const { body } = await prisma.legalDocumentVersion.findFirstOrThrow({ where: { documentKey: "terms" } });
    for (let i = 1; i <= 10; i++) expect(body).toContain(`## ${i}. `);
    expect(body).toContain("{{editeur.denomination}} fournit");
    expect(body).toContain("{{contact.email}}");
  });
});
