import { z } from "zod";
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { logActivity } from "@/lib/activity-log";
import { LEGAL_DOCUMENTS } from "./registry";
import {
  LEGAL_VARIABLES,
  extractVariables,
  loadLegalValues,
  type LegalSettingsField,
  type LegalValues,
  type LegalVariableGroup,
  type LegalVariableKey,
} from "./variables";
import { getCurrentVersion, getUpcomingVersion } from "./versions-read";

export type LegalSettingsValues = LegalValues;

export type LegalSettingsFieldDef = {
  key: LegalVariableKey;
  label: string;
  kind: "text" | "email" | "tel" | "textarea";
  maxLength: number;
};

export type LegalSettingsGroup = { id: LegalVariableGroup; title: string; fields: LegalSettingsFieldDef[] };

const GROUP_TITLES: [LegalVariableGroup, string][] = [
  ["editeur", "Éditeur"],
  ["hebergeur", "Hébergeur"],
  ["donnees", "Données personnelles"],
  ["contact", "Contact"],
];

// Libellés, types et longueurs viennent de LEGAL_VARIABLES : une seule source pour les clés.
export const LEGAL_SETTINGS_GROUPS: LegalSettingsGroup[] = GROUP_TITLES.map(([id, title]) => ({
  id,
  title,
  fields: LEGAL_VARIABLES.filter((v) => v.group === id).map((v) => ({
    key: v.key,
    label: v.label,
    kind: v.kind === "email" ? "email" : v.key === "contact.telephone" ? "tel" : v.maxLength >= 500 ? "textarea" : "text",
    maxLength: v.maxLength,
  })),
}));

const fieldSchema = (kind: "text" | "email", maxLength: number) => {
  const base = z.string().trim().max(maxLength);
  return kind === "email" ? base.refine((s) => s === "" || z.string().email().safeParse(s).success, "E-mail invalide") : base;
};

export const legalSettingsPatchSchema = z
  .object(
    Object.fromEntries(LEGAL_VARIABLES.map((v) => [v.key, fieldSchema(v.kind, v.maxLength).optional()])) as Record<
      LegalVariableKey,
      z.ZodOptional<z.ZodType<string>>
    >,
  )
  .strict()
  .refine((p) => Object.keys(p).length > 0, "Aucune modification");

export type LegalSettingsPatch = Partial<Record<LegalVariableKey, string>>;

export type LegalFieldUsage = {
  key: LegalVariableKey;
  pages: { documentKey: string; label: string; path: string; state: "current" | "upcoming" }[];
};

export const loadLegalSettings = (): Promise<LegalSettingsValues> => loadLegalValues();

export async function loadLegalSettingsSafe(
  read: () => Promise<LegalSettingsValues> = loadLegalSettings,
): Promise<LegalSettingsValues> {
  try {
    return await read();
  } catch {
    return Object.fromEntries(LEGAL_VARIABLES.map((v) => [v.key, ""])) as LegalSettingsValues;
  }
}

/** Champs de `keys` cités par une version en vigueur ou à venir d'un des cinq documents. */
export async function findFieldsInUse(keys: LegalVariableKey[]): Promise<LegalFieldUsage[]> {
  if (keys.length === 0) return [];
  const usage = new Map<LegalVariableKey, LegalFieldUsage["pages"]>();
  for (const doc of LEGAL_DOCUMENTS) {
    const states = [
      ["current", await getCurrentVersion(doc.key)],
      ["upcoming", await getUpcomingVersion(doc.key)],
    ] as const;
    for (const [state, version] of states) {
      if (!version) continue;
      const cited = extractVariables(version.body);
      for (const key of keys) {
        if (!cited.includes(key)) continue;
        usage.set(key, [...(usage.get(key) ?? []), { documentKey: doc.key, label: doc.label, path: doc.path, state }]);
      }
    }
  }
  return keys.filter((k) => usage.has(k)).map((key) => ({ key, pages: usage.get(key)! }));
}

export function findEmptyFieldsInUse(values: LegalSettingsValues): Promise<LegalFieldUsage[]> {
  const empty = LEGAL_VARIABLES.filter((v) => values[v.key].trim() === "").map((v) => v.key);
  return findFieldsInUse(empty);
}

export type UpdateLegalSettingsResult =
  | { ok: true; values: LegalSettingsValues; changed: LegalVariableKey[] }
  | { ok: false; conflicts: LegalFieldUsage[] };

export async function updateLegalSettings(
  patch: LegalSettingsPatch,
  ctx: { userId: string; req?: NextRequest },
): Promise<UpdateLegalSettingsResult> {
  const before = await loadLegalSettings();
  const changes = LEGAL_VARIABLES.flatMap((v) => {
    const next = patch[v.key]?.trim();
    return next !== undefined && next !== before[v.key] ? [{ variable: v, next }] : [];
  });
  if (changes.length === 0) return { ok: true, values: before, changed: [] };

  const emptied = changes.filter((c) => c.next === "" && before[c.variable.key].trim() !== "").map((c) => c.variable.key);
  const conflicts = await findFieldsInUse(emptied);
  if (conflicts.length > 0) return { ok: false, conflicts };

  const data = Object.fromEntries(changes.map((c) => [c.variable.field, c.next])) as Partial<Record<LegalSettingsField, string>>;
  await prisma.platformSettings.upsert({
    where: { id: "singleton" },
    create: { id: "singleton", ...data },
    update: data,
  });
  const changed = changes.map((c) => c.variable.key);
  await logActivity({
    type: "PLATFORM_LEGAL_SETTINGS_UPDATED",
    userId: ctx.userId,
    details: Object.fromEntries(changes.map((c) => [c.variable.key, c.next])),
    req: ctx.req,
  });
  return { ok: true, values: await loadLegalSettings(), changed };
}

export function getPlatformContact(values: LegalSettingsValues) {
  return {
    email: values["contact.email"],
    supportEmail: values["contact.support_email"],
    phone: values["contact.telephone"],
    address: values["contact.adresse"],
    hours: values["contact.horaires"],
    privacyEmail: values["donnees.contact_email"],
  };
}
