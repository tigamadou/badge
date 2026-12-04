import type { OrderQueueRow } from "@/lib/print-sheets/order-queue";
import type { BatchReport } from "@/lib/print-sheets/batch";

// Planche en attente ou en cours : la ligne n'est ni cochable ni remplaçable.
export const isActiveRow = (row: OrderQueueRow) => row.sheet?.status === "PENDING" || row.sheet?.status === "RUNNING";

export const selectableIds = (rows: OrderQueueRow[]): string[] => rows.filter((r) => !isActiveRow(r)).map((r) => r.requestId);

// Lignes déjà dotées d'une planche : elles seraient remplacées.
export const countReplaced = (rows: OrderQueueRow[]): number => rows.filter((r) => r.sheet !== null).length;

// Portée de « Tout générer » : toute la file « À traiter » hors planches en cours.
export function queueBatchScope(rows: OrderQueueRow[]): { total: number; existing: number } {
  const eligible = rows.filter((r) => !isActiveRow(r));
  return { total: eligible.length, existing: countReplaced(eligible) };
}

export const replacedLabel = (n: number) =>
  n === 1 ? "1 planche existante sera remplacée" : `${n} planches existantes seront remplacées`;

export const concernedLabel = (n: number) => (n === 1 ? "1 commande concernée" : `${n} commandes concernées`);

export function reportSummary(report: Pick<BatchReport, "queued" | "skipped">): string {
  const queued = report.queued <= 1 ? `${report.queued} mise en file` : `${report.queued} mises en file`;
  if (report.skipped === 0) return queued;
  return `${queued}, ${report.skipped} ${report.skipped === 1 ? "ignorée" : "ignorées"}`;
}

export function skippedDetails(report: Pick<BatchReport, "results">): { requestId: string; label: string; message: string }[] {
  return report.results.flatMap((r) =>
    r.status === "SKIPPED" ? [{ requestId: r.requestId, label: r.reference ?? "Commande inconnue", message: r.message }] : [],
  );
}
