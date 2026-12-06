"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Card, CardHead, CardBody } from "@/components/ui/Card";
import { Switch } from "@/components/ui/FormControls";
import { Alert } from "@/components/ui/Feedback";
import { toastError, toastSuccess } from "@/lib/toast";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import type { BackupsPageData } from "./backups-view";

export function FtpSettingsCard({ data }: { data: BackupsPageData }) {
  const { settings, canManage, lastCheckLabel } = data;
  const router = useRouter();
  const [form, setForm] = useState({
    ftpHost: settings.ftpHost,
    ftpPort: String(settings.ftpPort),
    ftpSecure: settings.ftpSecure,
    ftpUser: settings.ftpUser,
    ftpPassword: "",
    ftpDirectory: settings.ftpDirectory,
  });

  const dirty =
    form.ftpHost !== settings.ftpHost ||
    form.ftpPort !== String(settings.ftpPort) ||
    form.ftpSecure !== settings.ftpSecure ||
    form.ftpUser !== settings.ftpUser ||
    form.ftpPassword !== "" ||
    form.ftpDirectory !== settings.ftpDirectory;

  const save = useAsyncAction(
    async () => {
      // Mot de passe vide : non envoye, la valeur enregistree est conservee.
      const payload: Record<string, unknown> = {
        ftpHost: form.ftpHost,
        ftpPort: Number(form.ftpPort),
        ftpSecure: form.ftpSecure,
        ftpUser: form.ftpUser,
        ftpDirectory: form.ftpDirectory,
      };
      if (form.ftpPassword) payload.ftpPassword = form.ftpPassword;
      const res = await fetch("/api/platform/backups/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw res;
    },
    {
      success: "Réglages du serveur FTP enregistrés.",
      error: "Échec de l'enregistrement des réglages.",
      onSuccess: () => {
        setForm((f) => ({ ...f, ftpPassword: "" }));
        router.refresh();
      },
    },
  );

  const test = useAsyncAction(
    async () => {
      const res = await fetch("/api/platform/backups/test-ftp", { method: "POST" });
      if (!res.ok) throw res;
      return (await res.json()) as { ok: boolean; error?: string };
    },
    {
      error: "Échec du test de connexion.",
      onSuccess: (r) => {
        if (r.ok) toastSuccess("Connexion au serveur FTP réussie.");
        else toastError(r.error ?? "Connexion au serveur FTP impossible.");
        router.refresh();
      },
    },
  );

  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  let status = "Jamais testé";
  if (settings.lastCheckOk === true) status = `Dernier test : ${lastCheckLabel} (heure du Bénin) — réussi`;
  if (settings.lastCheckOk === false) {
    status = `Dernier test : ${lastCheckLabel} (heure du Bénin) — échec : ${settings.lastCheckError}`;
  }

  return (
    <fieldset disabled={!canManage} className="min-w-0 border-0 p-0">
      <Card>
        <CardHead title="Serveur FTP" subtitle="Destination des archives de sauvegarde." />
        <CardBody className="space-y-4">
          {!canManage && (
            <Alert tone="info">Ces réglages sont affichés en lecture seule : vous n&apos;avez pas le droit de les modifier.</Alert>
          )}
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Input label="Hôte" value={form.ftpHost} onChange={(e) => set({ ftpHost: e.target.value })} />
            <Input
              label="Port"
              type="number"
              min={1}
              max={65535}
              value={form.ftpPort}
              onChange={(e) => set({ ftpPort: e.target.value })}
            />
            <Input label="Utilisateur" value={form.ftpUser} onChange={(e) => set({ ftpUser: e.target.value })} />
            <Input
              label={`Mot de passe${settings.ftpPasswordSet ? " (rempli — saisir pour remplacer)" : ""}`}
              type="password"
              autoComplete="new-password"
              value={form.ftpPassword}
              onChange={(e) => set({ ftpPassword: e.target.value })}
            />
          </div>
          <Input
            label="Dossier distant"
            value={form.ftpDirectory}
            onChange={(e) => set({ ftpDirectory: e.target.value })}
            placeholder="/sauvegardes (vide : racine du compte)"
          />
          <Switch checked={form.ftpSecure} onChange={(v) => set({ ftpSecure: v })} label="FTPS (connexion chiffrée)" />
          {!form.ftpSecure && (
            <Alert tone="warn">
              FTPS désactivé : les données, dont le mot de passe, transitent en clair sur le réseau.
            </Alert>
          )}
          <p className="text-sm text-slate-600" data-testid="ftp-check-status">
            {status}
          </p>
          {canManage && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] text-slate-400">Le test porte sur les réglages enregistrés.</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  onClick={test.run}
                  loading={test.pending}
                  disabled={dirty || !settings.ftpConfigured}
                >
                  Tester la connexion
                </Button>
                <Button onClick={save.run} loading={save.pending}>
                  Enregistrer
                </Button>
              </div>
            </div>
          )}
        </CardBody>
      </Card>
    </fieldset>
  );
}
