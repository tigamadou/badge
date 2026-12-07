"use client";

import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHead } from "@/components/ui/Card";
import type { LegalVariableKey } from "@/lib/legal/variables";
import type { VariableGroupView } from "./legal-form";

export function LegalVariables({
  groups,
  canEdit,
  onInsert,
}: {
  groups: VariableGroupView[];
  canEdit: boolean;
  onInsert: (key: LegalVariableKey) => void;
}) {
  return (
    <Card>
      <details open>
        <summary className="flex min-h-11 cursor-pointer items-center px-6 py-3 text-sm font-semibold text-navy">
          Variables disponibles
        </summary>
        <div className="border-t border-slate-100">
          <CardHead title="Valeurs actuelles" subtitle="Elles viennent des réglages de la plateforme ; une valeur vide bloque la publication." />
          <CardBody className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {groups.map((group) => (
              <section key={group.group} aria-label={group.title} className="min-w-0">
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{group.title}</h4>
                <ul className="space-y-3">
                  {group.variables.map((variable) => (
                    <li key={variable.key} className="min-w-0 text-[13px]">
                      <p className="font-medium text-slate-700">{variable.label}</p>
                      <code className="break-all text-[12px] text-slate-500">{`{{${variable.key}}}`}</code>
                      <p className={`mt-0.5 break-words ${variable.empty ? "text-warn" : "text-slate-600"}`}>
                        {variable.empty ? "vide — bloque la publication" : variable.value}
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        className="mt-1 min-h-11"
                        disabled={!canEdit}
                        onClick={() => onInsert(variable.key)}
                      >
                        Insérer<span className="sr-only"> {variable.label}</span>
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </CardBody>
        </div>
      </details>
    </Card>
  );
}
