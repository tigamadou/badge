import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DialogPanel } from "@/components/ui/Dialog";
import type { OrderQueueRow } from "@/lib/print-sheets/order-queue";
import type { LayoutOption } from "@/components/staff/print/GenerationForm";
import {
  BatchFooter,
  BatchForm,
  BatchReportView,
  canSubmitBatch,
  type BatchScope,
} from "../GenerateBatchDialog";

const row = (id: string, status: "DONE" | null): OrderQueueRow => ({
  requestId: id,
  reference: id,
  status: "PAID",
  eventId: "e",
  eventTitle: "E",
  orgName: "O",
  badgeCount: 1,
  badgePages: 1,
  paidAt: null,
  sheet: status
    ? { generationId: "g", status, layoutName: null, duplex: false, badgeCount: 1, sheetCount: 1, pageCount: 1, completedAt: null, error: null, downloadUrl: null }
    : null,
});

const layouts = [{ id: "l1", name: "A4" }] as unknown as LayoutOption[];

function render(scope: BatchScope, layoutList: LayoutOption[] = layouts, confirmed = false) {
  const existing = scope.kind === "ids" ? scope.rows.filter((r) => r.sheet).length : scope.existing;
  const layoutId = layoutList[0]?.id ?? "";
  return renderToStaticMarkup(
    <DialogPanel
      title="Générer les planches"
      onClose={() => {}}
      footer={
        <BatchFooter
          canSubmit={canSubmitBatch(layoutId !== "", existing, confirmed)}
          pending={false}
          onCancel={() => {}}
          onSubmit={() => {}}
        />
      }
    >
      <BatchForm
        scope={scope}
        layouts={layoutList}
        layoutId={layoutId}
        onLayoutChange={() => {}}
        confirmed={confirmed}
        onConfirmedChange={() => {}}
      />
    </DialogPanel>,
  );
}

describe("GenerateBatchDialog", () => {
  it("envoi en cours : Annuler inactif", () => {
    const html = renderToStaticMarkup(
      <BatchFooter canSubmit pending onCancel={() => {}} onSubmit={() => {}} />,
    );
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Annuler<\/button>/);
  });

  it("sélection sans planche : pas d'avertissement et Générer actif", () => {
    const html = render({ kind: "ids", rows: [row("a", null), row("b", null), row("c", null)] });
    expect(html).toContain("3 commandes concernées");
    expect(html).not.toContain("remplacée");
    expect(html).not.toContain("Je confirme le remplacement");
    expect(html).toContain("Recto-verso imposé par le template de chaque commande");
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""[^>]*>Générer<\/button>/);
  });

  it("planches existantes : avertissement, confirmation et Générer inactif", () => {
    const html = render({ kind: "ids", rows: [row("a", "DONE"), row("b", "DONE")] });
    expect(html).toContain("2 planches existantes seront remplacées");
    expect(html).toContain("Je confirme le remplacement");
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Générer<\/button>/);
  });

  it("confirmation cochée : Générer actif", () => {
    const html = render({ kind: "ids", rows: [row("a", "DONE")] }, layouts, true);
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""[^>]*>Générer<\/button>/);
  });

  it("Tout générer : portée annoncée", () => {
    const html = render({ kind: "all", total: 40, existing: 1 });
    expect(html).toContain("40 commandes concernées");
    expect(html).toContain("1 planche existante sera remplacée");
  });

  it("aucun gabarit : message et Générer inactif", () => {
    const html = render({ kind: "ids", rows: [row("a", null)] }, []);
    expect(html).toContain("Aucun gabarit : créez-en un dans « Gabarits » avant de générer.");
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Générer<\/button>/);
  });

  it("bilan : résumé et commandes ignorées", () => {
    const html = renderToStaticMarkup(
      <BatchReportView
        report={{
          queued: 1,
          skipped: 1,
          results: [
            { requestId: "1", reference: "PR-1", status: "QUEUED", generationId: "g" },
            { requestId: "2", reference: "PR-2", status: "SKIPPED", reason: "GENERATION_IN_PROGRESS", message: "déjà en cours" },
          ],
        }}
      />,
    );
    expect(html).toContain("1 mise en file, 1 ignorée");
    expect(html).toContain("PR-2");
    expect(html).toContain("déjà en cours");
  });
});
