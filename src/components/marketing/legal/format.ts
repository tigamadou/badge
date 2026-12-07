import type { LegalChangeType } from "@prisma/client";

export const CHANGE_LABELS: Record<LegalChangeType, string> = {
  INITIAL: "Version initiale",
  MAJOR: "Modification majeure",
  MINOR: "Modification mineure",
};

export const STATUS_LABELS = {
  current: "En vigueur",
  upcoming: "À venir",
  superseded: "Remplacée",
  cancelled: "Annulée",
} as const;
