// Logique pure de l'onglet « Contenu » (testable sans DOM). Aucune dépendance Prisma : types seulement.
import { defaultEffectiveAt, formatLegalDate, minEffectiveAt, startOfLegalDay } from "@/lib/legal/dates";
import { LEGAL_VARIABLES, type LegalVariableGroup, type LegalVariableKey } from "@/lib/legal/variables";
import type { LegalVersionDto } from "@/lib/legal/publish";

export type LegalVersionRow = LegalVersionDto & { acceptanceCount: number | null };
export type LegalChange = LegalVersionDto["change"];
export type LegalStatus = LegalVersionDto["status"];

export const STATUS_LABEL: Record<LegalStatus, string> = {
  CURRENT: "En vigueur",
  UPCOMING: "À venir",
  CANCELLED: "Annulée",
  PAST: "Remplacée",
};

export const CHANGE_LABEL: Record<LegalChange, string> = {
  INITIAL: "Version initiale",
  MINOR: "Correction mineure",
  MAJOR: "Modification substantielle",
};

/** Le serveur tranche (acceptations, version échue) : l'interface propose l'annulation de toute version à venir. */
export function canCancel(row: Pick<LegalVersionRow, "status">, canPublish: boolean): boolean {
  return canPublish && row.status === "UPCOMING";
}

const GROUPS: { group: LegalVariableGroup; title: string }[] = [
  { group: "editeur", title: "Éditeur" },
  { group: "hebergeur", title: "Hébergeur" },
  { group: "donnees", title: "Données personnelles" },
  { group: "contact", title: "Contact" },
];

export type VariableGroupView = {
  group: LegalVariableGroup;
  title: string;
  variables: { key: LegalVariableKey; label: string; value: string; empty: boolean }[];
};

export function groupVariables(values: Partial<Record<LegalVariableKey, string>>): VariableGroupView[] {
  return GROUPS.map(({ group, title }) => ({
    group,
    title,
    variables: LEGAL_VARIABLES.filter((v) => v.group === group).map((v) => {
      const value = values[v.key] ?? "";
      return { key: v.key, label: v.label, value, empty: value.trim() === "" };
    }),
  }));
}

/** Remplace la sélection (ou insère au curseur) ; `caret` est la position après l'insertion. */
export function insertAtCursor(text: string, selectionStart: number, selectionEnd: number, insertion: string) {
  const start = Math.max(0, Math.min(selectionStart, text.length));
  const end = Math.max(start, Math.min(selectionEnd, text.length));
  return { text: text.slice(0, start) + insertion + text.slice(end), caret: start + insertion.length };
}

// Jour local (fuseau du chantier) au format de <input type="date"> : formatLegalDate donne JJ/MM/AAAA.
function dayValue(date: Date): string {
  const [dd, mm, yyyy] = formatLegalDate(date).split("/");
  return `${yyyy}-${mm}-${dd}`;
}

export const minDay = (now: Date) => dayValue(minEffectiveAt(now));
export const defaultDay = (now: Date) => dayValue(defaultEffectiveAt(now));

/** Jour saisi -> minuit local en ISO ; `null` si le format est invalide. */
export function effectiveAtFromDay(day: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const noon = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(noon.getTime()) || noon.toISOString().slice(0, 10) !== day) return null;
  return startOfLegalDay(noon).toISOString();
}

/** Les jours `YYYY-MM-DD` se comparent comme des chaînes. */
export function isDayAllowed(day: string, now: Date): boolean {
  return effectiveAtFromDay(day) !== null && day >= minDay(now);
}

export type PublishPayload = { change: "MAJOR" | "MINOR"; effectiveAt?: string; notifyByEmail?: boolean };

export function buildPublishBody(input: {
  change: "MAJOR" | "MINOR";
  day: string;
  notifyByEmail: boolean;
  requiresAcceptance: boolean;
}): PublishPayload {
  if (input.change === "MINOR") return { change: "MINOR" };
  if (input.requiresAcceptance) {
    const effectiveAt = effectiveAtFromDay(input.day);
    return { change: "MAJOR", ...(effectiveAt ? { effectiveAt } : {}), notifyByEmail: true };
  }
  return { change: "MAJOR", notifyByEmail: input.notifyByEmail };
}

/** « Dernière réponse gagne » : une réponse n'est retenue que si aucune requête plus récente n'est partie. */
export function createLatest() {
  let current = 0;
  return { next: () => ++current, isLatest: (id: number) => id === current };
}

/** Anti-rebond : seule la dernière tâche planifiée s'exécute après `ms`. */
export function createDebouncer(ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  return {
    schedule(task: () => void) {
      cancel();
      timer = setTimeout(() => {
        timer = undefined;
        task();
      }, ms);
    },
    cancel,
  };
}

export const isDraftDirty = (text: string, saved: string) => text !== saved;

export const MSG_SAVE_FIRST = "Enregistrez le brouillon avant de publier.";
export const MSG_UPCOMING_EXISTS = "Une version à venir existe : annulez-la avant d'en publier une nouvelle.";
export const MSG_DATE_REQUIRED = "Choisissez une date d'entrée en vigueur à partir de demain.";

/** Pourquoi « Publier » est désactivé (null = possible) ; le serveur reste l'autorité. */
export function publishBlocker(input: {
  dirty: boolean;
  hasUpcoming: boolean;
  change: "MAJOR" | "MINOR";
  requiresAcceptance: boolean;
  day: string;
  now: Date;
}): string | null {
  if (input.dirty) return MSG_SAVE_FIRST;
  if (input.hasUpcoming) return MSG_UPCOMING_EXISTS;
  if (input.change === "MAJOR" && input.requiresAcceptance && !isDayAllowed(input.day, input.now)) return MSG_DATE_REQUIRED;
  return null;
}

/** Résumé de la confirmation : type, date d'entrée en vigueur, envoi d'e-mails. */
export function describePublication(input: {
  change: "MAJOR" | "MINOR";
  day: string;
  notifyByEmail: boolean;
  requiresAcceptance: boolean;
}): { type: string; effective: string; emails: string } {
  if (input.change === "MINOR") {
    return { type: CHANGE_LABEL.MINOR, effective: "immédiate", emails: "aucun e-mail" };
  }
  if (input.requiresAcceptance) {
    const iso = effectiveAtFromDay(input.day);
    return {
      type: CHANGE_LABEL.MAJOR,
      effective: iso ? `le ${formatLegalDate(new Date(iso))}` : "à la date choisie",
      emails: "e-mail envoyé aux personnes concernées, acceptation redemandée à la connexion",
    };
  }
  return {
    type: CHANGE_LABEL.MAJOR,
    effective: "immédiate",
    emails: input.notifyByEmail ? "e-mail envoyé aux personnes concernées" : "aucun e-mail",
  };
}

/** Colonne et valeur des acceptations : document à accepter ET permission de les lire. */
export const showAcceptances = (requiresAcceptance: boolean, canReadAcceptances: boolean) =>
  requiresAcceptance && canReadAcceptances;
