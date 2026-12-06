import { prisma } from "@/lib/prisma";
import { EventImagesNoncompliantError } from "@/lib/event-image-compliance";
import { GenerationError, createGeneration, type GenerationErrorCode } from "./generations";
import { listOrderRefsToGenerate } from "./order-queue";

// Plafond d'une sélection par identifiants (« Tout générer » n'en a pas).
export const BATCH_MAX_REQUESTS = 500;

export type BatchSelection = { mode: "IDS"; requestIds: string[] } | { mode: "ALL_PENDING" };

export type BatchSkipReason = GenerationErrorCode | "EVENT_IMAGES_NONCOMPLIANT" | "INTERNAL_ERROR";

export type BatchItemResult =
  | { requestId: string; reference: string | null; status: "QUEUED"; generationId: string }
  | { requestId: string; reference: string | null; status: "SKIPPED"; reason: BatchSkipReason; message: string };

export type BatchReport = { queued: number; skipped: number; results: BatchItemResult[] };

type OrderRef = { id: string; reference: string | null; eventId: string | null };

async function resolveRefs(selection: BatchSelection): Promise<OrderRef[]> {
  if (selection.mode === "ALL_PENDING") {
    // Une planche déjà en attente ou en cours n'est pas « à générer » : elle n'est ni mise en file
    // ni comptée parmi les ignorées.
    const refs = await listOrderRefsToGenerate();
    const busy = await prisma.printSheetGeneration.findMany({
      where: { printRequestId: { in: refs.map((r) => r.id) }, status: { in: ["PENDING", "RUNNING"] } },
      select: { printRequestId: true },
    });
    const busyIds = new Set(busy.map((g) => g.printRequestId));
    return refs.filter((r) => !busyIds.has(r.id));
  }
  const ids = [...new Set(selection.requestIds)];
  const found = await prisma.printRequest.findMany({
    where: { id: { in: ids } },
    select: { id: true, reference: true, eventId: true },
  });
  const byId = new Map(found.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id) ?? { id, reference: null, eventId: null });
}

// Génère les planches de plusieurs commandes, une par une : chaque commande passe par
// `createGeneration` (mêmes contrôles, même audit) et un refus n'arrête pas les suivantes.
export async function createBatchGenerations(input: {
  layoutId: string;
  selection: BatchSelection;
  userId: string;
}): Promise<BatchReport> {
  const layout = await prisma.printSheetLayout.findUnique({ where: { id: input.layoutId } });
  if (!layout || layout.archived) throw new GenerationError("LAYOUT_NOT_FOUND", "Gabarit introuvable");

  const refs = await resolveRefs(input.selection);
  const results: BatchItemResult[] = [];
  for (const ref of refs) {
    const skipped = (reason: BatchSkipReason, message: string): BatchItemResult => ({
      requestId: ref.id,
      reference: ref.reference,
      status: "SKIPPED",
      reason,
      message,
    });
    if (!ref.eventId) {
      results.push(skipped("PRINT_REQUEST_NOT_FOUND", "Commande d'impression introuvable"));
      continue;
    }
    try {
      const generation = await createGeneration({
        eventId: ref.eventId,
        layoutId: input.layoutId,
        selection: { mode: "REQUEST" },
        duplex: false,
        userId: input.userId,
        printRequestId: ref.id,
      });
      results.push({ requestId: ref.id, reference: ref.reference, status: "QUEUED", generationId: generation.id });
    } catch (err) {
      if (err instanceof GenerationError) {
        results.push(skipped(err.code, err.message));
      } else if (err instanceof EventImagesNoncompliantError) {
        results.push(skipped("EVENT_IMAGES_NONCOMPLIANT", "Les images de l'évènement ne respectent pas le format du template."));
      } else {
        console.error("Génération groupée : erreur inattendue", ref.id, err);
        results.push(skipped("INTERNAL_ERROR", "Erreur inattendue."));
      }
    }
  }
  const queued = results.filter((r) => r.status === "QUEUED").length;
  return { queued, skipped: results.length - queued, results };
}
