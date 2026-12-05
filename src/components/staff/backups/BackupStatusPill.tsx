import { Spinner } from "@/components/ui/Feedback";
import type { BackupRow } from "@/lib/backups/list";

const STYLE: Record<BackupRow["status"], string> = {
  PENDING: "bg-gold-soft text-gold-strong",
  RUNNING: "bg-mist text-navy",
  DONE: "bg-turquoise-soft text-turquoise-strong",
  FAILED: "bg-rose-50 text-rose-700",
};

const LABEL: Record<BackupRow["status"], string> = {
  PENDING: "En attente…",
  RUNNING: "En cours…",
  DONE: "Réussie",
  FAILED: "Échec",
};

// État d'une sauvegarde : spinner tant qu'elle est en attente ou en cours, message d'échec sinon.
export function BackupStatusPill({ status, error }: { status: BackupRow["status"]; error?: string | null }) {
  return (
    <div className="space-y-1">
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-medium ${STYLE[status]}`}>
        {(status === "PENDING" || status === "RUNNING") && <Spinner size={12} />}
        {LABEL[status]}
      </span>
      {status === "FAILED" && <p className="max-w-xs break-words text-xs text-rose-600">{error ?? "Erreur inconnue."}</p>}
    </div>
  );
}
