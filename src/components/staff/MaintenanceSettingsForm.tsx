"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { Switch } from "@/components/ui/FormControls";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { MAINTENANCE_MESSAGE_MAX, type MaintenanceState } from "@/lib/maintenance-mode";

// Seule l'activation (passage de ouvert a ferme) demande confirmation.
export function needsConfirmation(wasEnabled: boolean, willEnable: boolean): boolean {
  return !wasEnabled && willEnable;
}

export function isMessageValid(message: string): boolean {
  return message.length <= MAINTENANCE_MESSAGE_MAX;
}

export function MaintenanceSettingsForm({ initial, canEdit }: { initial: MaintenanceState; canEdit: boolean }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [message, setMessage] = useState(initial.message ?? "");
  const [confirming, setConfirming] = useState(false);

  const save = useAsyncAction(
    async () => {
      const res = await fetch("/api/platform/settings/maintenance", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled, message: message.trim() === "" ? null : message.trim() }),
      });
      if (!res.ok) throw res;
    },
    {
      success: "Réglage enregistré.",
      error: "Échec de l'enregistrement du réglage.",
      onSuccess: () => {
        setConfirming(false);
        router.refresh();
      },
    },
  );

  const valid = isMessageValid(message);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid || !canEdit) return;
        if (needsConfirmation(initial.enabled, enabled)) setConfirming(true);
        else void save.run();
      }}
      className="max-w-2xl space-y-5"
    >
      <p className="text-sm text-slate-600">
        État actuel :{" "}
        <strong className={initial.enabled ? "text-red-600" : "text-green-700"}>
          {initial.enabled ? "site fermé aux non-staff" : "site ouvert"}
        </strong>
      </p>

      <Switch checked={enabled} onChange={(v) => canEdit && setEnabled(v)} label="Fermer le site aux non-staff" />

      <div>
        <label htmlFor="maintenance-message" className="mb-1 block text-sm font-medium text-slate-700">
          Message affiché
        </label>
        <textarea
          id="maintenance-message"
          value={message}
          rows={4}
          onChange={(e) => setMessage(e.target.value)}
          disabled={!canEdit || save.pending}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-navy"
        />
        <p className={`mt-1 text-xs ${valid ? "text-slate-400" : "text-red-600"}`}>
          {message.length} / {MAINTENANCE_MESSAGE_MAX} caractères (facultatif)
        </p>
      </div>

      <p className="text-xs text-slate-400">Le changement est pris en compte en 10 secondes au plus.</p>

      <div className="flex justify-end">
        <Button type="submit" loading={save.pending && !confirming} disabled={!canEdit || !valid}>
          Enregistrer
        </Button>
      </div>

      <Dialog
        open={confirming}
        title="Activer le mode maintenance"
        onClose={() => setConfirming(false)}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setConfirming(false)}>
              Annuler
            </Button>
            <Button type="button" loading={save.pending} onClick={() => void save.run()}>
              Activer la maintenance
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Le site sera fermé à tous les utilisateurs non-staff (pages et API). Le staff plateforme garde l&apos;accès.
        </p>
      </Dialog>
    </form>
  );
}
