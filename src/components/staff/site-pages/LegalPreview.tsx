"use client";

import { useEffect, useState } from "react";
import { Card, CardBody, CardHead } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Feedback";
import { DocBody } from "@/components/page-docs/DocBody";
import { fetchPreview, type PreviewResult } from "./legal-actions";
import { createDebouncer, createLatest } from "./legal-form";

const DEBOUNCE_MS = 400;

export function LegalPreview({ documentKey, text }: { documentKey: string; text: string }) {
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const latest = createLatest();
    const debouncer = createDebouncer(DEBOUNCE_MS);
    debouncer.schedule(() => {
      const id = latest.next();
      fetchPreview(documentKey, text)
        .then((result) => {
          if (!latest.isLatest(id)) return;
          setPreview(result);
          setFailed(false);
        })
        .catch(() => {
          if (latest.isLatest(id)) setFailed(true);
        });
    });
    return () => {
      debouncer.cancel();
      // Une réponse en vol d'un rendu périmé ne doit plus rien écrire.
      latest.next();
    };
  }, [documentKey, text]);

  return (
    <Card className="min-w-0">
      <CardHead title="Aperçu" subtitle="Rendu avec les valeurs actuelles des variables." />
      <CardBody className="space-y-3">
        <div data-testid="legal-preview" className="space-y-3">
          {failed && <Alert tone="err">L&apos;aperçu n&apos;a pas pu être calculé. Il se mettra à jour à la prochaine modification.</Alert>}
          {preview ? <DocBody html={preview.html} /> : <p className="text-sm text-slate-400">Aperçu en cours de chargement…</p>}
          {preview && preview.unknown.length > 0 && (
            <Alert tone="err">
              <span>
                Variables inconnues : <strong>{preview.unknown.join(", ")}</strong>
              </span>
            </Alert>
          )}
          {preview && preview.empty.length > 0 && (
            <Alert tone="warn">
              <span>
                Variables vides : <strong>{preview.empty.join(", ")}</strong>
              </span>
            </Alert>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
