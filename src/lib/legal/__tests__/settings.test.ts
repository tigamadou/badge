import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/prisma";
import { LEGAL_VARIABLES } from "@/lib/legal/variables";
import {
  LEGAL_SETTINGS_GROUPS,
  findEmptyFieldsInUse,
  findFieldsInUse,
  getPlatformContact,
  legalSettingsPatchSchema,
  loadLegalSettings,
  loadLegalSettingsSafe,
  updateLegalSettings,
} from "@/lib/legal/settings";
import { fillLegalSettings, makeLegalVersion, makeStaff } from "@/test/factories";

const past = new Date(Date.now() - 86_400_000);
const future = new Date(Date.now() + 10 * 86_400_000);

// La ligne singleton doit survivre aux tests (les autres fichiers la supposent présente) : champs légaux remis à vide.
async function resetSettings() {
  const empty = Object.fromEntries(LEGAL_VARIABLES.map((v) => [v.field, ""]));
  await prisma.platformSettings.upsert({ where: { id: "singleton" }, create: { id: "singleton", ...empty }, update: empty });
}

describe("legalSettingsPatchSchema", () => {
  it("accepte la chaîne vide et rogne les espaces", () => {
    const r = legalSettingsPatchSchema.parse({ "editeur.denomination": "  Acme  ", "contact.email": "" });
    expect(r).toEqual({ "editeur.denomination": "Acme", "contact.email": "" });
  });
  it("refuse un e-mail invalide", () => {
    expect(legalSettingsPatchSchema.safeParse({ "contact.email": "nope" }).success).toBe(false);
    expect(legalSettingsPatchSchema.safeParse({ "donnees.contact_email": "nope" }).success).toBe(false);
    expect(legalSettingsPatchSchema.safeParse({ "contact.support_email": "nope" }).success).toBe(false);
  });
  it("refuse un dépassement de longueur", () => {
    expect(legalSettingsPatchSchema.safeParse({ "contact.telephone": "1".repeat(51) }).success).toBe(false);
  });
  it("refuse une clé inconnue et un patch vide", () => {
    expect(legalSettingsPatchSchema.safeParse({ "foo.bar": "x" }).success).toBe(false);
    expect(legalSettingsPatchSchema.safeParse({}).success).toBe(false);
  });
});

describe("LEGAL_SETTINGS_GROUPS", () => {
  it("couvre exactement les variables du socle", () => {
    const keys = LEGAL_SETTINGS_GROUPS.flatMap((g) => g.fields.map((f) => f.key)).sort();
    expect(keys).toEqual(LEGAL_VARIABLES.map((v) => v.key).sort());
  });
  it("quatre groupes, types de champ attendus", () => {
    expect(LEGAL_SETTINGS_GROUPS.map((g) => g.id)).toEqual(["editeur", "hebergeur", "donnees", "contact"]);
    const all = LEGAL_SETTINGS_GROUPS.flatMap((g) => g.fields);
    expect(all.find((f) => f.key === "contact.telephone")!.kind).toBe("tel");
    expect(all.find((f) => f.key === "contact.email")!.kind).toBe("email");
    expect(all.find((f) => f.key === "editeur.adresse")!.kind).toBe("textarea");
    expect(all.find((f) => f.key === "editeur.rccm")!.kind).toBe("text");
  });
});

describe("lecture", () => {
  beforeEach(resetSettings);

  it("loadLegalSettings : valeurs vides sans ligne, valeurs lues sinon", async () => {
    expect((await loadLegalSettings())["contact.email"]).toBe("");
    await fillLegalSettings({ contactEmail: "a@b.fr" });
    expect((await loadLegalSettings())["contact.email"]).toBe("a@b.fr");
  });

  it("loadLegalSettingsSafe : repli vide si la lecture lève, valeurs sinon", async () => {
    const empty = await loadLegalSettingsSafe(async () => {
      throw new Error("db");
    });
    expect(Object.values(empty).every((x) => x === "")).toBe(true);
    expect(Object.keys(empty)).toHaveLength(LEGAL_VARIABLES.length);
    await fillLegalSettings({ contactEmail: "a@b.fr" });
    expect((await loadLegalSettingsSafe())["contact.email"]).toBe("a@b.fr");
  });

  it("getPlatformContact", async () => {
    const empty = getPlatformContact(await loadLegalSettings());
    expect(empty).toEqual({ email: "", supportEmail: "", phone: "", address: "", hours: "", privacyEmail: "" });
    await fillLegalSettings({
      contactEmail: "c@x.fr", contactSupportEmail: "s@x.fr", contactTelephone: "01", contactAdresse: "ad",
      contactHoraires: "9h", donneesContactEmail: "p@x.fr",
    });
    expect(getPlatformContact(await loadLegalSettings())).toEqual({
      email: "c@x.fr", supportEmail: "s@x.fr", phone: "01", address: "ad", hours: "9h", privacyEmail: "p@x.fr",
    });
  });
});

describe("updateLegalSettings", () => {
  beforeEach(resetSettings);

  it("crée la ligne singleton si absente, écrit les colonnes liées, audite", async () => {
    const u = await makeStaff("SUPER_ADMIN");
    await prisma.platformSettings.deleteMany({ where: { id: "singleton" } });
    const r = await updateLegalSettings(
      { "editeur.denomination": "Acme", "hebergeur.pays": "Bénin" },
      { userId: u.id },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.changed.sort()).toEqual(["editeur.denomination", "hebergeur.pays"]);
    expect(r.values["editeur.denomination"]).toBe("Acme");
    const row = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(row.editeurDenomination).toBe("Acme");
    expect(row.hebergeurPays).toBe("Bénin");
    const logs = await prisma.activityLog.findMany({ where: { type: "PLATFORM_LEGAL_SETTINGS_UPDATED" } });
    expect(logs).toHaveLength(1);
    expect(logs[0].userId).toBe(u.id);
    expect(logs[0].details).toEqual({ "editeur.denomination": "Acme", "hebergeur.pays": "Bénin" });
  });

  it("aucune écriture ni audit si rien ne change", async () => {
    const u = await makeStaff("SUPER_ADMIN");
    await fillLegalSettings({ editeurDenomination: "Acme" });
    const r = await updateLegalSettings({ "editeur.denomination": "Acme" }, { userId: u.id });
    expect(r).toMatchObject({ ok: true, changed: [] });
    expect(await prisma.activityLog.count({ where: { type: "PLATFORM_LEGAL_SETTINGS_UPDATED" } })).toBe(0);
  });

  it("ne liste que les champs réellement modifiés", async () => {
    const u = await makeStaff("SUPER_ADMIN");
    await fillLegalSettings({ editeurDenomination: "Acme", editeurForme: "SARL" });
    const r = await updateLegalSettings({ "editeur.denomination": "Acme", "editeur.forme": "SA" }, { userId: u.id });
    expect(r).toMatchObject({ ok: true, changed: ["editeur.forme"] });
  });

  describe("règle champ utilisé", () => {
    it("vider un champ cité par la version en vigueur : conflit current", async () => {
      const u = await makeStaff("SUPER_ADMIN");
      await fillLegalSettings({ editeurDenomination: "Acme" });
      await makeLegalVersion("legal-notice", { body: "Éditeur {{editeur.denomination}}", effectiveAt: past });
      const r = await updateLegalSettings({ "editeur.denomination": "  " }, { userId: u.id });
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.conflicts).toEqual([
        {
          key: "editeur.denomination",
          pages: [{ documentKey: "legal-notice", label: "Mentions légales", path: "/mentions-legales", state: "current" }],
        },
      ]);
    });

    it("version à venir : conflit upcoming", async () => {
      const u = await makeStaff("SUPER_ADMIN");
      await fillLegalSettings({ editeurDenomination: "Acme" });
      await makeLegalVersion("privacy", { body: "{{ editeur.denomination }}", effectiveAt: future });
      const r = await updateLegalSettings({ "editeur.denomination": "" }, { userId: u.id });
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.conflicts[0].pages[0].state).toBe("upcoming");
    });

    it("annulée, brouillon seul, champ non cité, déjà vide, remplacement : pas de conflit", async () => {
      const u = await makeStaff("SUPER_ADMIN");
      await fillLegalSettings({ editeurDenomination: "Acme", editeurForme: "" });
      await makeLegalVersion("cookies", { body: "{{editeur.denomination}}", effectiveAt: past, cancelledAt: new Date() });
      await makeLegalVersion("terms", { body: "rien", effectiveAt: past });
      const r1 = await updateLegalSettings({ "editeur.denomination": "" }, { userId: u.id });
      expect(r1.ok).toBe(true);

      await fillLegalSettings({ editeurDenomination: "Acme", editeurForme: "" });
      await makeLegalVersion("terms", { body: "{{editeur.denomination}} {{editeur.forme}}", effectiveAt: past });
      const r2 = await updateLegalSettings({ "editeur.forme": "" }, { userId: u.id });
      expect(r2).toMatchObject({ ok: true, changed: [] });
      const r3 = await updateLegalSettings({ "editeur.denomination": "Autre" }, { userId: u.id });
      expect(r3.ok).toBe(true);
    });

    it("tout ou rien : aucun champ écrit en cas de conflit", async () => {
      const u = await makeStaff("SUPER_ADMIN");
      await fillLegalSettings({ editeurDenomination: "Acme", editeurForme: "SARL" });
      await makeLegalVersion("legal-notice", { body: "{{editeur.denomination}}", effectiveAt: past });
      const r = await updateLegalSettings({ "editeur.denomination": "", "editeur.forme": "SA" }, { userId: u.id });
      expect(r.ok).toBe(false);
      const row = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
      expect(row.editeurDenomination).toBe("Acme");
      expect(row.editeurForme).toBe("SARL");
      expect(await prisma.activityLog.count({ where: { type: "PLATFORM_LEGAL_SETTINGS_UPDATED" } })).toBe(0);
    });
  });
});

describe("findFieldsInUse / findEmptyFieldsInUse", () => {
  beforeEach(resetSettings);

  it("findFieldsInUse liste en vigueur et à venir, ignore les clés non demandées", async () => {
    await makeLegalVersion("terms", { body: "{{editeur.rccm}} {{editeur.ifu}}", effectiveAt: past });
    await makeLegalVersion("terms", { body: "{{editeur.rccm}}", effectiveAt: future });
    const r = await findFieldsInUse(["editeur.rccm"]);
    expect(r).toHaveLength(1);
    expect(r[0].pages.map((p) => p.state).sort()).toEqual(["current", "upcoming"]);
    expect(await findFieldsInUse([])).toEqual([]);
  });

  it("findEmptyFieldsInUse : vide cité listé ; vide non cité, rempli ou annulé non listé", async () => {
    await fillLegalSettings({ editeurRccm: "R1", editeurIfu: "", editeurForme: "" });
    await makeLegalVersion("terms", { body: "{{editeur.rccm}} {{editeur.ifu}}", effectiveAt: past });
    await makeLegalVersion("cookies", { body: "{{editeur.forme}}", effectiveAt: past, cancelledAt: new Date() });
    const r = await findEmptyFieldsInUse(await loadLegalSettings());
    expect(r.map((x) => x.key)).toEqual(["editeur.ifu"]);
    expect(r[0].pages[0]).toMatchObject({ documentKey: "terms", state: "current" });
  });
});
