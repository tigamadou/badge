"use client";

import type { Ref } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHead } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Feedback";

export function LegalEditor({
  text,
  onChange,
  dirty,
  canEdit,
  saving,
  onSave,
  maxLength,
  textareaRef,
}: {
  text: string;
  onChange: (text: string) => void;
  dirty: boolean;
  canEdit: boolean;
  saving: boolean;
  onSave: () => void;
  maxLength: number;
  textareaRef: Ref<HTMLTextAreaElement>;
}) {
  return (
    <Card className="min-w-0">
      <CardHead
        title="Brouillon"
        subtitle="Texte en Markdown ; les variables s'écrivent {{groupe.champ}}. Le HTML brut n'est pas pris en charge."
      />
      <CardBody className="space-y-3">
        {!canEdit && (
          <Alert tone="info">Cette page est affichée en lecture seule : vous n&apos;avez pas le droit de la modifier.</Alert>
        )}
        <label htmlFor="legal-body" className="sr-only">
          Texte du document (Markdown)
        </label>
        <textarea
          id="legal-body"
          ref={textareaRef}
          rows={22}
          value={text}
          maxLength={maxLength}
          disabled={!canEdit}
          onChange={(e) => onChange(e.target.value)}
          spellCheck
          className="block min-h-[24rem] w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-[13px] leading-relaxed focus:border-transparent focus:outline-none focus:ring-2 focus:ring-navy disabled:bg-slate-50"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            {text.length.toLocaleString("fr-FR")} / {maxLength.toLocaleString("fr-FR")} caractères
          </span>
          {dirty && <span className="font-medium text-warn">Modifications non enregistrées</span>}
        </div>
        {canEdit && (
          <div className="flex justify-end">
            <Button type="button" className="min-h-11" disabled={!dirty} loading={saving} onClick={onSave}>
              Enregistrer le brouillon
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
