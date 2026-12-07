import { prisma } from "@/lib/prisma";

export type LegalVariableKey =
  | "editeur.denomination" | "editeur.forme" | "editeur.capital" | "editeur.rccm" | "editeur.ifu"
  | "editeur.adresse" | "editeur.directeur_publication"
  | "hebergeur.nom" | "hebergeur.adresse" | "hebergeur.pays"
  | "donnees.contact_email" | "donnees.apdp_reference"
  | "contact.email" | "contact.support_email" | "contact.telephone" | "contact.adresse" | "contact.horaires";

// Champ Prisma de PlatformSettings portant la valeur de la variable.
export type LegalSettingsField =
  | "editeurDenomination" | "editeurForme" | "editeurCapital" | "editeurRccm" | "editeurIfu"
  | "editeurAdresse" | "editeurDirecteurPublication"
  | "hebergeurNom" | "hebergeurAdresse" | "hebergeurPays"
  | "donneesContactEmail" | "donneesApdpReference"
  | "contactEmail" | "contactSupportEmail" | "contactTelephone" | "contactAdresse" | "contactHoraires";

export type LegalVariableGroup = "editeur" | "hebergeur" | "donnees" | "contact";

export type LegalVariable = {
  key: LegalVariableKey;
  field: LegalSettingsField;
  group: LegalVariableGroup;
  label: string;
  kind: "text" | "email";
  maxLength: number;
};

export type LegalValues = Record<LegalVariableKey, string>;

const v = (
  key: LegalVariableKey,
  field: LegalSettingsField,
  group: LegalVariableGroup,
  label: string,
  kind: "text" | "email" = "text",
  maxLength = 255,
): LegalVariable => ({ key, field, group, label, kind, maxLength });

export const LEGAL_VARIABLES: readonly LegalVariable[] = [
  v("editeur.denomination", "editeurDenomination", "editeur", "Dénomination sociale"),
  v("editeur.forme", "editeurForme", "editeur", "Forme juridique"),
  v("editeur.capital", "editeurCapital", "editeur", "Capital social"),
  v("editeur.rccm", "editeurRccm", "editeur", "Numéro RCCM"),
  v("editeur.ifu", "editeurIfu", "editeur", "Numéro IFU"),
  v("editeur.adresse", "editeurAdresse", "editeur", "Adresse du siège", "text", 500),
  v("editeur.directeur_publication", "editeurDirecteurPublication", "editeur", "Directeur de la publication"),
  v("hebergeur.nom", "hebergeurNom", "hebergeur", "Nom de l'hébergeur"),
  v("hebergeur.adresse", "hebergeurAdresse", "hebergeur", "Adresse de l'hébergeur", "text", 500),
  v("hebergeur.pays", "hebergeurPays", "hebergeur", "Pays de l'hébergeur"),
  v("donnees.contact_email", "donneesContactEmail", "donnees", "Contact données personnelles", "email"),
  v("donnees.apdp_reference", "donneesApdpReference", "donnees", "Référence APDP", "text", 500),
  v("contact.email", "contactEmail", "contact", "E-mail de contact", "email"),
  v("contact.support_email", "contactSupportEmail", "contact", "E-mail du support", "email"),
  v("contact.telephone", "contactTelephone", "contact", "Téléphone", "text", 50),
  v("contact.adresse", "contactAdresse", "contact", "Adresse postale", "text", 500),
  v("contact.horaires", "contactHoraires", "contact", "Horaires"),
];

export const LEGAL_SETTINGS_FIELDS: readonly LegalSettingsField[] = LEGAL_VARIABLES.map((x) => x.field);

export function isLegalVariableKey(value: string): value is LegalVariableKey {
  return LEGAL_VARIABLES.some((x) => x.key === value);
}

const VARIABLE_PATTERN = /\{\{\s*([^{}\s]+)\s*\}\}/g;

/** Noms distincts des variables du corps, dans l'ordre d'apparition (inconnues comprises). */
export function extractVariables(body: string): string[] {
  const names: string[] = [];
  for (const match of body.matchAll(VARIABLE_PATTERN)) {
    if (!names.includes(match[1])) names.push(match[1]);
  }
  return names;
}

// Une valeur ne doit ni injecter du Markdown ni recréer une variable : retours à la ligne aplatis, métacaractères échappés.
function escapeMarkdown(value: string): string {
  return value.trim().replace(/\s*[\r\n]+\s*/g, " ").replace(/[\\`*_{}[\]()#+!|<>~]/g, "\\$&");
}

export function resolveVariables(
  body: string,
  values: Partial<Record<string, string>>,
): { text: string; unknown: string[]; empty: string[] } {
  const unknown: string[] = [];
  const empty: string[] = [];
  const text = body.replace(VARIABLE_PATTERN, (whole, name: string) => {
    if (!isLegalVariableKey(name)) {
      if (!unknown.includes(name)) unknown.push(name);
      return whole;
    }
    const value = values[name] ?? "";
    if (value.trim() === "") {
      if (!empty.includes(name)) empty.push(name);
      return "";
    }
    return escapeMarkdown(value);
  });
  return { text, unknown, empty };
}

export function toLegalValues(settings: Partial<Record<LegalSettingsField, string>> | null): LegalValues {
  const values = {} as LegalValues;
  for (const variable of LEGAL_VARIABLES) values[variable.key] = settings?.[variable.field] ?? "";
  return values;
}

export async function loadLegalValues(): Promise<LegalValues> {
  const settings = await prisma.platformSettings.findUnique({ where: { id: "singleton" } });
  return toLegalValues(settings);
}
