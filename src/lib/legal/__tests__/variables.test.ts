import { describe, it, expect } from "vitest";
import { fillLegalSettings } from "@/test/factories";
import { prisma } from "@/lib/prisma";
import {
  LEGAL_SETTINGS_FIELDS,
  LEGAL_VARIABLES,
  extractVariables,
  isLegalVariableKey,
  loadLegalValues,
  resolveVariables,
  toLegalValues,
} from "@/lib/legal/variables";

describe("LEGAL_VARIABLES", () => {
  it("compte 17 entrées aux clés et champs uniques", () => {
    expect(LEGAL_VARIABLES).toHaveLength(17);
    expect(new Set(LEGAL_VARIABLES.map((x) => x.key)).size).toBe(17);
    expect(new Set(LEGAL_VARIABLES.map((x) => x.field)).size).toBe(17);
    expect(LEGAL_SETTINGS_FIELDS).toEqual(LEGAL_VARIABLES.map((x) => x.field));
  });

  it("aligne les longueurs sur les colonnes", () => {
    const max = (key: string) => LEGAL_VARIABLES.find((x) => x.key === key)!.maxLength;
    for (const k of ["editeur.adresse", "hebergeur.adresse", "contact.adresse", "donnees.apdp_reference"]) expect(max(k)).toBe(500);
    expect(max("contact.telephone")).toBe(50);
    expect(max("editeur.rccm")).toBe(255);
  });

  it("marque les trois adresses e-mail", () => {
    expect(LEGAL_VARIABLES.filter((x) => x.kind === "email").map((x) => x.key)).toEqual([
      "donnees.contact_email",
      "contact.email",
      "contact.support_email",
    ]);
  });

  it("dérive le groupe de la clé", () => {
    for (const x of LEGAL_VARIABLES) expect(x.key.startsWith(`${x.group}.`)).toBe(true);
  });
});

describe("isLegalVariableKey", () => {
  it("reconnaît les clés de la liste fermée", () => {
    expect(isLegalVariableKey("contact.email")).toBe(true);
    expect(isLegalVariableKey("contact.nom")).toBe(false);
  });
});

describe("extractVariables", () => {
  it("renvoie les noms distincts dans l'ordre, inconnus compris, espaces tolérés", () => {
    expect(extractVariables("{{ b.x }} et {{a.y}} puis {{b.x}} {{  c.z  }}")).toEqual(["b.x", "a.y", "c.z"]);
  });

  it("renvoie une liste vide sans variable", () => {
    expect(extractVariables("rien {ici} ni {{ }}")).toEqual([]);
  });
});

describe("resolveVariables", () => {
  it("remplace une variable connue et non vide", () => {
    const r = resolveVariables("Éditeur : {{editeur.denomination}}.", { "editeur.denomination": "Acme" });
    expect(r).toEqual({ text: "Éditeur : Acme.", unknown: [], empty: [] });
  });

  it("remplace une variable vide ou blanche par une chaîne vide et la liste sans doublon", () => {
    const r = resolveVariables("a{{contact.email}}b{{ contact.email }}c{{contact.horaires}}", {
      "contact.email": "",
      "contact.horaires": "   ",
    });
    expect(r).toEqual({ text: "abc", unknown: [], empty: ["contact.email", "contact.horaires"] });
  });

  it("traite une clé absente des valeurs comme vide", () => {
    expect(resolveVariables("{{contact.email}}", {}).empty).toEqual(["contact.email"]);
  });

  it("laisse une variable inconnue en place et la liste sans doublon", () => {
    const r = resolveVariables("{{ foo.bar }} {{foo.bar}} {{baz}}", {});
    expect(r.text).toBe("{{ foo.bar }} {{foo.bar}} {{baz}}");
    expect(r.unknown).toEqual(["foo.bar", "baz"]);
  });

  it("échappe les métacaractères Markdown de la valeur", () => {
    const r = resolveVariables("{{editeur.denomination}}", { "editeur.denomination": "A*B_[x](y) #1 <b> | ~ \\ ` + ! { }" });
    expect(r.text).toBe("A\\*B\\_\\[x\\]\\(y\\) \\#1 \\<b\\> \\| \\~ \\\\ \\` \\+ \\! \\{ \\}");
  });

  it("ne réévalue pas une variable contenue dans une valeur", () => {
    const r = resolveVariables("{{editeur.denomination}}", {
      "editeur.denomination": "{{editeur.forme}}",
      "editeur.forme": "SARL",
    });
    expect(r.text).toBe("\\{\\{editeur.forme\\}\\}");
    expect(extractVariables(r.text)).toEqual([]);
  });

  it("ramène les retours à la ligne à une espace", () => {
    const r = resolveVariables("{{contact.adresse}}", { "contact.adresse": "1 rue A\r\nCotonou\n\nBénin" });
    expect(r.text).toBe("1 rue A Cotonou Bénin");
  });
});

describe("toLegalValues", () => {
  it("renvoie 17 chaînes vides pour null", () => {
    const values = toLegalValues(null);
    expect(Object.keys(values)).toHaveLength(17);
    expect(Object.values(values).every((x) => x === "")).toBe(true);
  });

  it("indexe par clé de variable", () => {
    const values = toLegalValues({ editeurDenomination: "Acme", contactEmail: "a@b.fr" });
    expect(values["editeur.denomination"]).toBe("Acme");
    expect(values["contact.email"]).toBe("a@b.fr");
    expect(values["contact.horaires"]).toBe("");
  });
});

describe("loadLegalValues", () => {
  it("renvoie 17 chaînes vides sans ligne PlatformSettings", async () => {
    await prisma.platformSettings.deleteMany();
    const values = await loadLegalValues();
    expect(Object.keys(values)).toHaveLength(17);
    expect(Object.values(values).every((x) => x === "")).toBe(true);
  });

  it("lit le singleton", async () => {
    await fillLegalSettings({ editeurDenomination: "X" });
    const values = await loadLegalValues();
    expect(values["editeur.denomination"]).toBe("X");
    const others = Object.entries(values).filter(([k]) => k !== "editeur.denomination");
    expect(others).toHaveLength(16);
    expect(others.every(([, x]) => x.length > 0)).toBe(true);
  });
});
