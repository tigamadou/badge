"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { formatLegalDate } from "@/lib/legal/dates";
import type { LegalVariableKey } from "@/lib/legal/variables";
import { saveDraft } from "./legal-actions";
import { canCancel, insertAtCursor, isDraftDirty, type LegalVersionRow, type VariableGroupView } from "./legal-form";
import { LegalEditor } from "./LegalEditor";
import { LegalHistory } from "./LegalHistory";
import { LegalCancelButton, LegalPublishForm } from "./LegalPublishForm";
import { LegalPreview } from "./LegalPreview";
import { LegalVariables } from "./LegalVariables";

export type LegalContentTabProps = {
  documentKey: string;
  label: string;
  requiresAcceptance: boolean;
  content: {
    draft: { body: string; updatedAt: string | null };
    versions: LegalVersionRow[];
    currentNumber: number | null;
    upcomingNumber: number | null;
  };
  variables: VariableGroupView[];
  maxLength: number;
  canEdit: boolean;
  canPublish: boolean;
  canReadAcceptances: boolean;
  /** Instant du rendu serveur (ISO). */
  now: string;
};

export function LegalContentTab(props: LegalContentTabProps) {
  const router = useRouter();
  const { documentKey, content } = props;
  const [text, setText] = useState(content.draft.body);
  const [saved, setSaved] = useState(content.draft.body);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dirty = isDraftDirty(text, saved);

  const save = useAsyncAction(
    async () => {
      await saveDraft(documentKey, text);
      return text;
    },
    {
      success: "Brouillon enregistré.",
      error: "Échec de l'enregistrement du brouillon.",
      onSuccess: (savedText) => {
        setSaved(savedText);
        router.refresh();
      },
    },
  );

  function insertVariable(key: LegalVariableKey) {
    const el = textareaRef.current;
    const insertion = `{{${key}}}`;
    const next = insertAtCursor(text, el?.selectionStart ?? text.length, el?.selectionEnd ?? text.length, insertion);
    setText(next.text);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(next.caret, next.caret);
    });
  }

  const upcoming = content.versions.find((v) => v.status === "UPCOMING");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
        <p>
          Version en vigueur : <strong className="text-navy">{content.currentNumber ? `version ${content.currentNumber}` : "aucune"}</strong>
        </p>
        {upcoming && (
          <div data-testid="legal-upcoming" className="flex flex-wrap items-center gap-3">
            <p>
              Version à venir : <strong className="text-navy">version {upcoming.number}</strong> (le {formatLegalDate(new Date(upcoming.effectiveAt))})
            </p>
            {canCancel(upcoming, props.canPublish) && <LegalCancelButton documentKey={documentKey} number={upcoming.number} />}
          </div>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <LegalEditor
          text={text}
          onChange={setText}
          dirty={dirty}
          canEdit={props.canEdit}
          saving={save.pending}
          onSave={() => void save.run()}
          maxLength={props.maxLength}
          textareaRef={textareaRef}
        />
        <LegalPreview documentKey={documentKey} text={text} />
      </div>

      {props.canPublish && (
        <LegalPublishForm
          documentKey={documentKey}
          label={props.label}
          requiresAcceptance={props.requiresAcceptance}
          dirty={dirty}
          hasUpcoming={upcoming !== undefined}
          now={props.now}
        />
      )}

      <LegalVariables groups={props.variables} canEdit={props.canEdit} onInsert={insertVariable} />

      <LegalHistory
        documentKey={documentKey}
        versions={content.versions}
        requiresAcceptance={props.requiresAcceptance}
        canReadAcceptances={props.canReadAcceptances}
      />
    </div>
  );
}
