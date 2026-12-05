"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Card, CardHead, CardBody } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Feedback";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import type { BackupsPageData } from "./backups-view";

const FREQUENCIES = [
  { value: "DISABLED", label: "Désactivée" },
  { value: "DAILY", label: "Quotidienne" },
  { value: "WEEKLY", label: "Hebdomadaire" },
  { value: "MONTHLY", label: "Mensuelle" },
];
const WEEKDAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const SELECT_CLASS =
  "w-full px-3 py-2 border rounded-lg text-sm border-slate-300 focus:outline-none focus:ring-2 focus:ring-navy focus:border-transparent";

function Field({ label, children }: { label: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="mb-4">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700 mb-1">
        {label}
      </label>
      {children(id)}
    </div>
  );
}

export function ScheduleCard({ data }: { data: BackupsPageData }) {
  const { settings, canManage, nextRunLabel } = data;
  const router = useRouter();
  const [form, setForm] = useState({
    frequency: settings.frequency as string,
    hour: String(settings.hour),
    weekday: String(settings.weekday),
    dayOfMonth: String(settings.dayOfMonth),
    retention: String(settings.retention),
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  const save = useAsyncAction(
    async () => {
      const res = await fetch("/api/platform/backups/settings", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          frequency: form.frequency,
          hour: Number(form.hour),
          weekday: Number(form.weekday),
          dayOfMonth: Number(form.dayOfMonth),
          retention: Number(form.retention),
        }),
      });
      if (!res.ok) throw res;
    },
    {
      success: "Planification enregistrée.",
      error: "Échec de l'enregistrement de la planification.",
      onSuccess: () => router.refresh(),
    },
  );

  // Valeur enregistree : l'avertissement et la date suivent la base, pas le brouillon.
  const active = settings.frequency !== "DISABLED";

  return (
    <fieldset disabled={!canManage} className="min-w-0 border-0 p-0">
      <Card>
        <CardHead title="Planification" subtitle="Sauvegardes automatiques, en heure du Bénin (Africa/Porto-Novo)." />
        <CardBody className="space-y-4">
          {!canManage && (
            <Alert tone="info">Ces réglages sont affichés en lecture seule : vous n&apos;avez pas le droit de les modifier.</Alert>
          )}
          <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            <Field label="Périodicité">
              {(id) => (
                <select id={id} className={SELECT_CLASS} value={form.frequency} onChange={(e) => set({ frequency: e.target.value })}>
                  {FREQUENCIES.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Input
              label="Heure (0-23, heure du Bénin (Africa/Porto-Novo))"
              type="number"
              min={0}
              max={23}
              value={form.hour}
              onChange={(e) => set({ hour: e.target.value })}
            />
            {form.frequency === "WEEKLY" && (
              <Field label="Jour de la semaine">
                {(id) => (
                  <select id={id} className={SELECT_CLASS} value={form.weekday} onChange={(e) => set({ weekday: e.target.value })}>
                    {WEEKDAYS.map((d, i) => (
                      <option key={d} value={i + 1}>
                        {d}
                      </option>
                    ))}
                  </select>
                )}
              </Field>
            )}
            {form.frequency === "MONTHLY" && (
              <Input
                label="Jour du mois (1-28)"
                type="number"
                min={1}
                max={28}
                value={form.dayOfMonth}
                onChange={(e) => set({ dayOfMonth: e.target.value })}
              />
            )}
            <Input
              label="Rétention (nombre de sauvegardes automatiques conservées)"
              type="number"
              min={1}
              value={form.retention}
              onChange={(e) => set({ retention: e.target.value })}
            />
          </div>
          <p className="text-sm text-slate-600" data-testid="next-run">
            {active && nextRunLabel
              ? `Prochaine exécution : ${nextRunLabel} (heure du Bénin)`
              : "Aucune : sauvegardes automatiques désactivées"}
          </p>
          {active && !settings.ftpConfigured && (
            <Alert tone="warn">Aucune sauvegarde ne partira tant que le serveur FTP n&apos;est pas configuré.</Alert>
          )}
          {canManage && (
            <div className="flex justify-end">
              <Button onClick={save.run} loading={save.pending}>
                Enregistrer
              </Button>
            </div>
          )}
        </CardBody>
      </Card>
    </fieldset>
  );
}
