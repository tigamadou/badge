"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Feedback";
import { Card, CardBody, CardHead } from "@/components/ui/Card";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import type { LegalFieldUsage, LegalSettingsGroup, LegalSettingsValues } from "@/lib/legal/settings";

type Values = Record<string, string>;

// Même règle que le schéma serveur : vide ou adresse valide.
export function isEmailValid(value: string): boolean {
  const v = value.trim();
  return v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

export function invalidEmailKeys(fields: { key: string; kind: string }[], values: Values): string[] {
  return fields.filter((f) => f.kind === "email" && !isEmailValid(values[f.key] ?? "")).map((f) => f.key);
}

/** Champs modifiés seulement, valeurs rognées. */
export function buildPatch(initial: Values, current: Values): Values {
  const patch: Values = {};
  for (const [key, value] of Object.entries(current)) {
    if (value.trim() !== (initial[key] ?? "")) patch[key] = value.trim();
  }
  return patch;
}

const FIELD_CLASS =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-navy disabled:bg-slate-50";

export function LegalSettingsForm({
  groups,
  initial,
  canEdit,
  emptyInUse,
}: {
  groups: LegalSettingsGroup[];
  initial: LegalSettingsValues;
  canEdit: boolean;
  emptyInUse: LegalFieldUsage[];
}) {
  const router = useRouter();
  const [values, setValues] = useState<Values>({ ...initial });
  const [conflict, setConflict] = useState<{ message: string; keys: string[] } | null>(null);
  const [saved, setSaved] = useState(false);

  const allFields = groups.flatMap((g) => g.fields);
  const badEmails = invalidEmailKeys(allFields, values);
  const patch = buildPatch(initial, values);
  const usage = new Map(emptyInUse.map((u) => [u.key as string, u]));

  const save = useAsyncAction(
    async () => {
      setConflict(null);
      setSaved(false);
      const res = await fetch("/api/platform/settings/legal", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.status === 409) {
        const body = (await res.json().catch(() => null)) as { message?: string; conflicts?: { key: string }[] } | null;
        setConflict({
          message: body?.message ?? "Ce champ est utilisé par une page légale et ne peut pas être vidé.",
          keys: body?.conflicts?.map((c) => c.key) ?? [],
        });
        return;
      }
      if (!res.ok) throw res;
      setSaved(true);
      router.refresh();
    },
    { error: "Échec de l'enregistrement des informations." },
  );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!canEdit || badEmails.length > 0 || Object.keys(patch).length === 0) return;
        void save.run();
      }}
      className="space-y-6"
    >
      {!canEdit && <Alert tone="info">Lecture seule : vous n&apos;avez pas le droit de modifier ces informations.</Alert>}
      {emptyInUse.length > 0 && (
        <Alert tone="warn">
          Des champs vides sont utilisés par une page légale en vigueur ou à venir ; la page affiche « [non renseigné] »
          tant qu&apos;ils ne sont pas remplis :{" "}
          {emptyInUse
            .map((u) => `${allFields.find((f) => f.key === u.key)?.label ?? u.key} (${u.pages.map((p) => p.label).join(", ")})`)
            .join(" ; ")}
          .
        </Alert>
      )}
      {conflict && <Alert tone="err">{conflict.message}</Alert>}
      {saved && <Alert tone="success">Informations enregistrées.</Alert>}

      {groups.map((group) => (
        <Card key={group.id}>
          <CardHead title={group.title} />
          <CardBody>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {group.fields.map((f) => {
                const id = `legal-${f.key}`;
                const value = values[f.key] ?? "";
                const invalid = badEmails.includes(f.key);
                const inUse = usage.get(f.key);
                const conflicting = conflict?.keys.includes(f.key);
                const common = {
                  id,
                  value,
                  maxLength: f.maxLength,
                  disabled: !canEdit || save.pending,
                  onChange: (e: { target: { value: string } }) => {
                    setSaved(false);
                    setValues((v) => ({ ...v, [f.key]: e.target.value }));
                  },
                  className: `${FIELD_CLASS} ${invalid || conflicting ? "border-rose-400" : ""}`,
                  "aria-invalid": invalid || conflicting || undefined,
                };
                return (
                  <div key={f.key} className={f.kind === "textarea" ? "md:col-span-2" : ""}>
                    <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
                      {f.label}
                    </label>
                    {f.kind === "textarea" ? (
                      <textarea rows={3} {...common} />
                    ) : (
                      <input type={f.kind === "text" ? "text" : f.kind} {...common} />
                    )}
                    <p className="mt-1 text-xs text-slate-400">
                      {value.length} / {f.maxLength} caractères
                    </p>
                    {invalid && <p className="mt-1 text-xs text-rose-600">Adresse e-mail invalide.</p>}
                    {inUse && (
                      <p className="mt-1 text-xs text-gold-strong">
                        Vide, mais cité par : {inUse.pages.map((p) => p.label).join(", ")}.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </CardBody>
        </Card>
      ))}

      <div className="flex justify-end">
        <Button
          type="submit"
          loading={save.pending}
          disabled={!canEdit || badEmails.length > 0 || Object.keys(patch).length === 0}
        >
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
