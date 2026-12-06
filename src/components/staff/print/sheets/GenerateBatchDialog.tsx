"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Select } from "@/components/ui/Select";
import { Checkbox } from "@/components/ui/FormControls";
import type { LayoutOption } from "@/components/staff/print/GenerationForm";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import type { OrderQueueRow } from "@/lib/print-sheets/order-queue";
import type { BatchReport } from "@/lib/print-sheets/batch";
import {
  concernedLabel,
  countReplaced,
  replacedLabel,
  reportSummary,
  skippedDetails,
} from "@/components/staff/print/sheets/batch-summary";

export type BatchScope =
  | { kind: "ids"; rows: OrderQueueRow[] }
  | { kind: "all"; total: number; existing: number };

const scopeCounts = (scope: BatchScope) =>
  scope.kind === "ids" ? { total: scope.rows.length, existing: countReplaced(scope.rows) } : scope;

// Bouton « Générer » actif : un gabarit choisi et, si des planches sont remplacées, leur remplacement confirmé.
export const canSubmitBatch = (hasLayout: boolean, existing: number, confirmed: boolean) =>
  hasLayout && (existing === 0 || confirmed);

// Corps de la phase de saisie (exporté pour les tests de rendu statique).
export function BatchForm({
  scope,
  layouts,
  layoutId,
  onLayoutChange,
  confirmed,
  onConfirmedChange,
}: {
  scope: BatchScope;
  layouts: LayoutOption[];
  layoutId: string;
  onLayoutChange: (id: string) => void;
  confirmed: boolean;
  onConfirmedChange: (v: boolean) => void;
}) {
  const { total, existing } = scopeCounts(scope);
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">{concernedLabel(total)}</p>
      <Select
        label="Gabarit"
        value={layoutId}
        onChange={(e) => onLayoutChange(e.target.value)}
        options={layouts.map((l) => ({ value: l.id, label: l.name }))}
      />
      {layouts.length === 0 && (
        <p className="text-sm text-slate-400">Aucun gabarit : créez-en un dans « Gabarits » avant de générer.</p>
      )}
      <p className="text-sm text-slate-500">Recto-verso imposé par le template de chaque commande.</p>
      {existing > 0 && (
        <div className="space-y-2 rounded-lg border border-warn/40 bg-warn/5 p-3">
          <p className="text-sm text-warn">{replacedLabel(existing)}.</p>
          <Checkbox checked={confirmed} onChange={onConfirmedChange} label="Je confirme le remplacement" />
        </div>
      )}
    </div>
  );
}

// Pied de la phase de saisie (exporté pour les tests de rendu statique).
export function BatchFooter({
  canSubmit,
  pending,
  onCancel,
  onSubmit,
}: {
  canSubmit: boolean;
  pending: boolean;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  return (
    <>
      <Button type="button" variant="secondary" disabled={pending} onClick={onCancel}>
        Annuler
      </Button>
      <Button type="button" disabled={!canSubmit} loading={pending} onClick={onSubmit}>
        Générer
      </Button>
    </>
  );
}

// Bilan de la phase 2 (exporté pour les tests de rendu statique).
export function BatchReportView({ report }: { report: BatchReport }) {
  const details = skippedDetails(report);
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-navy">{reportSummary(report)}</p>
      {details.length > 0 && (
        <ul className="space-y-1 text-sm text-slate-600">
          {details.map((d) => (
            <li key={d.requestId}>
              <span className="font-medium">{d.label}</span> : {d.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Génération groupée : saisie (gabarit, annonce, confirmation) puis bilan par commande.
export function GenerateBatchDialog({
  scope,
  layouts,
  onClose,
  onDone,
}: {
  scope: BatchScope;
  layouts: LayoutOption[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [layoutId, setLayoutId] = useState(layouts[0]?.id ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [report, setReport] = useState<BatchReport | null>(null);
  const { existing } = scopeCounts(scope);

  const submit = useAsyncAction(
    async () => {
      const selection =
        scope.kind === "ids"
          ? { mode: "IDS", requestIds: scope.rows.map((r) => r.requestId) }
          : { mode: "ALL_PENDING" };
      const res = await fetch("/api/platform/print/sheets/batch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ layoutId, selection }),
      });
      if (!res.ok) throw res;
      return (await res.json()) as BatchReport;
    },
    { error: "Échec du lancement de la génération.", onSuccess: setReport },
  );

  // Fermer pendant l'envoi perdrait le bilan alors que les planches sont mises en file.
  const close = report ? onDone : submit.pending ? () => {} : onClose;

  return (
    <Dialog
      open
      title="Générer les planches"
      onClose={close}
      footer={
        report ? (
          <Button type="button" onClick={onDone}>
            Fermer
          </Button>
        ) : (
          <BatchFooter
            canSubmit={canSubmitBatch(layoutId !== "", existing, confirmed)}
            pending={submit.pending}
            onCancel={onClose}
            onSubmit={() => void submit.run()}
          />
        )
      }
    >
      {report ? (
        <BatchReportView report={report} />
      ) : (
        <BatchForm
          scope={scope}
          layouts={layouts}
          layoutId={layoutId}
          onLayoutChange={setLayoutId}
          confirmed={confirmed}
          onConfirmedChange={setConfirmed}
        />
      )}
    </Dialog>
  );
}
