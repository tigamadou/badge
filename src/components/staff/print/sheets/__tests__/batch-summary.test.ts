import { describe, expect, it } from "vitest";
import type { OrderQueueRow } from "@/lib/print-sheets/order-queue";
import {
  concernedLabel,
  countReplaced,
  isActiveRow,
  queueBatchScope,
  replacedLabel,
  reportSummary,
  selectableIds,
  skippedDetails,
} from "../batch-summary";

type Status = "PENDING" | "RUNNING" | "DONE" | "FAILED";
const row = (id: string, status: Status | null): OrderQueueRow => ({
  requestId: id,
  reference: id.toUpperCase(),
  status: "PAID",
  eventId: "e",
  eventTitle: "E",
  orgName: "O",
  badgeCount: 1,
  badgePages: 1,
  paidAt: null,
  sheet: status
    ? { generationId: `g-${id}`, status, layoutName: null, duplex: false, badgeCount: 1, sheetCount: null, pageCount: null, completedAt: null, error: null, downloadUrl: null }
    : null,
});

const rows = [row("a", null), row("b", "RUNNING"), row("c", "PENDING"), row("d", "FAILED"), row("e", "DONE")];

describe("sélection", () => {
  it("exclut les lignes actives", () => {
    expect(rows.filter(isActiveRow).map((r) => r.requestId)).toEqual(["b", "c"]);
    expect(selectableIds(rows)).toEqual(["a", "d", "e"]);
    expect(selectableIds([])).toEqual([]);
  });

  it("compte les planches remplacées", () => {
    expect(countReplaced(rows)).toBe(4);
    expect(countReplaced([row("a", null)])).toBe(0);
  });

  it("calcule la portée de « Tout générer » sur les lignes non actives", () => {
    expect(queueBatchScope(rows)).toEqual({ total: 3, existing: 2 });
    expect(queueBatchScope([])).toEqual({ total: 0, existing: 0 });
  });
});

describe("libellés", () => {
  it("accorde les planches remplacées", () => {
    expect(replacedLabel(1)).toBe("1 planche existante sera remplacée");
    expect(replacedLabel(3)).toBe("3 planches existantes seront remplacées");
  });

  it("accorde les commandes concernées", () => {
    expect(concernedLabel(1)).toBe("1 commande concernée");
    expect(concernedLabel(0)).toBe("0 commandes concernées");
    expect(concernedLabel(12)).toBe("12 commandes concernées");
  });

  it("résume le bilan", () => {
    expect(reportSummary({ queued: 12, skipped: 2 })).toBe("12 mises en file, 2 ignorées");
    expect(reportSummary({ queued: 1, skipped: 1 })).toBe("1 mise en file, 1 ignorée");
    expect(reportSummary({ queued: 1, skipped: 0 })).toBe("1 mise en file");
    expect(reportSummary({ queued: 0, skipped: 3 })).toBe("0 mise en file, 3 ignorées");
  });

  it("détaille les commandes ignorées", () => {
    const results = [
      { requestId: "1", reference: "PR-1", status: "QUEUED", generationId: "g" },
      { requestId: "2", reference: "PR-2", status: "SKIPPED", reason: "GENERATION_IN_PROGRESS", message: "déjà en cours" },
      { requestId: "3", reference: null, status: "SKIPPED", reason: "PRINT_REQUEST_NOT_FOUND", message: "introuvable" },
    ] as const;
    expect(skippedDetails({ results: [...results] })).toEqual([
      { requestId: "2", label: "PR-2", message: "déjà en cours" },
      { requestId: "3", label: "Commande inconnue", message: "introuvable" },
    ]);
  });
});
