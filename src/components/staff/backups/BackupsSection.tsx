"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Table } from "@/components/ui/Table";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import type { BackupListResult, BackupRow } from "@/lib/backups/list";
import { BackupStatusPill } from "./BackupStatusPill";
import { formatDuration, formatSize, TRIGGER_LABELS } from "./backup-format";
import { BACKUP_REFRESH_INTERVAL_MS, fetchBackupsPage, hasActiveBackup } from "./backups-poll";

const dateFmt = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });

// Bloc « Sauvegardes » de /platform/backups : liste paginee, creation, telechargement, suppression.
export function BackupsSection({
  initial,
  canManage,
  ftpConfigured,
}: {
  initial: BackupListResult;
  canManage: boolean;
  ftpConfigured: boolean;
}) {
  const router = useRouter();
  // Lignes rafraichies par polling, valables tant que les donnees serveur n'ont pas change.
  const [polled, setPolled] = useState<{ from: BackupListResult; rows: BackupRow[] } | null>(null);
  const rows = polled && polled.from === initial ? polled.rows : initial.backups;
  const [target, setTarget] = useState<BackupRow | null>(null);
  const inFlight = useRef(false);
  const active = hasActiveBackup(rows);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      const fresh = await fetchBackupsPage(initial.page, initial.pageSize);
      if (fresh) setPolled({ from: initial, rows: fresh.backups });
    } finally {
      inFlight.current = false;
    }
  }, [initial]);

  // Toutes les 5 s tant qu'une sauvegarde est en attente ou en cours, onglet visible.
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, BACKUP_REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [active, refresh]);

  const create = useAsyncAction(
    async () => {
      const res = await fetch("/api/platform/backups", { method: "POST" });
      if (!res.ok) throw res;
    },
    { success: "Sauvegarde lancée.", error: "Impossible de lancer la sauvegarde.", onSuccess: () => router.refresh() },
  );
  const remove = useAsyncAction(
    async (id: string) => {
      const res = await fetch(`/api/platform/backups/${id}`, { method: "DELETE" });
      if (!res.ok) throw res;
    },
    {
      success: "Sauvegarde supprimée.",
      error: "Impossible de supprimer la sauvegarde.",
      onSuccess: () => {
        setTarget(null);
        router.refresh();
      },
    },
  );

  const columns = [
    { key: "date", header: "Date", render: (r: BackupRow) => dateFmt.format(new Date(r.createdAt)) },
    { key: "trigger", header: "Déclenchement", render: (r: BackupRow) => TRIGGER_LABELS[r.trigger] },
    { key: "size", header: "Taille", render: (r: BackupRow) => formatSize(r.sizeBytes) },
    { key: "duration", header: "Durée", render: (r: BackupRow) => formatDuration(r.durationMs) },
    { key: "status", header: "Statut", render: (r: BackupRow) => <BackupStatusPill status={r.status} error={r.error} /> },
    ...(canManage
      ? [
          {
            key: "actions",
            header: "Actions",
            render: (r: BackupRow) => (
              <div className="flex items-center gap-3">
                {r.status === "DONE" && (
                  <a
                    href={`/api/platform/backups/${r.id}/download`}
                    download
                    className="text-[13px] font-medium text-navy hover:underline"
                  >
                    Télécharger
                  </a>
                )}
                {(r.status === "DONE" || r.status === "FAILED") && (
                  <Button type="button" variant="link" className="text-rose-600" onClick={() => setTarget(r)}>
                    Supprimer
                  </Button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <Card>
      <CardBody className="px-0 py-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <h2 className="text-base font-semibold text-navy">Sauvegardes</h2>
          {canManage && (
            <div className="flex flex-wrap items-center gap-3">
              {!ftpConfigured && <p className="text-sm text-slate-500">Configurez d&apos;abord le serveur FTP.</p>}
              <Button
                type="button"
                disabled={active || !ftpConfigured}
                loading={create.pending}
                onClick={() => void create.run()}
              >
                Nouvelle sauvegarde
              </Button>
            </div>
          )}
        </div>
        {rows.length === 0 ? (
          <p className="px-6 py-6 text-center text-sm text-slate-400">Aucune sauvegarde pour le moment.</p>
        ) : (
          <Table data={rows} keyExtractor={(r) => r.id} columns={columns} />
        )}
      </CardBody>
      {canManage && (
        <Modal
          open={target !== null}
          title="Supprimer la sauvegarde ?"
          confirmLabel="Supprimer"
          confirmVariant="danger"
          confirmLoading={remove.pending}
          onConfirm={() => target && void remove.run(target.id)}
          onCancel={() => setTarget(null)}
        >
          {target?.fileName
            ? `Le fichier ${target.fileName} sera supprimé du serveur FTP. Cette action est irréversible.`
            : "Cette sauvegarde en échec sera supprimée de la liste. Cette action est irréversible."}
        </Modal>
      )}
    </Card>
  );
}
