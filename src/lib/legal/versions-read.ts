import type { LegalDocumentVersion } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getLegalDocument, type LegalDocumentKey } from "./registry";

// Lecture seule : une version annulée n'est jamais en vigueur ni à venir. Les erreurs de base sont propagées
// (le repli est l'affaire des pages).

/** Version en vigueur : plus grand numéro non annulé dont `effectiveAt <= now`. */
export function getCurrentVersion(key: LegalDocumentKey, now: Date = new Date()): Promise<LegalDocumentVersion | null> {
  return prisma.legalDocumentVersion.findFirst({
    where: { documentKey: key, cancelledAt: null, effectiveAt: { lte: now } },
    orderBy: { number: "desc" },
  });
}

/** Version à venir : plus grand numéro non annulé dont `effectiveAt > now`. */
export function getUpcomingVersion(key: LegalDocumentKey, now: Date = new Date()): Promise<LegalDocumentVersion | null> {
  return prisma.legalDocumentVersion.findFirst({
    where: { documentKey: key, cancelledAt: null, effectiveAt: { gt: now } },
    orderBy: { number: "desc" },
  });
}

/** Version exigée : dernière MAJOR/INITIAL en vigueur ; null si le document n'exige pas d'acceptation. */
export async function getRequiredVersion(
  key: LegalDocumentKey,
  now: Date = new Date(),
): Promise<LegalDocumentVersion | null> {
  if (!getLegalDocument(key).requiresAcceptance) return null;
  return prisma.legalDocumentVersion.findFirst({
    where: { documentKey: key, cancelledAt: null, effectiveAt: { lte: now }, change: { in: ["INITIAL", "MAJOR"] } },
    orderBy: { number: "desc" },
  });
}

/** Une version précise, annulée comprise. */
export function getVersion(key: LegalDocumentKey, number: number): Promise<LegalDocumentVersion | null> {
  return prisma.legalDocumentVersion.findUnique({ where: { documentKey_number: { documentKey: key, number } } });
}

/** Toutes les versions d'une clé, numéro décroissant, annulées comprises. */
export function listVersions(key: LegalDocumentKey): Promise<LegalDocumentVersion[]> {
  return prisma.legalDocumentVersion.findMany({ where: { documentKey: key }, orderBy: { number: "desc" } });
}
