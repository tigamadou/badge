"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHead } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Alert } from "@/components/ui/Feedback";
import { RadioCards } from "@/components/ui/RadioCards";
import { Switch } from "@/components/ui/FormControls";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { toastError, toastSuccess } from "@/lib/toast";
import { cancelVersion, publishVersion, type PublishFailure } from "./legal-actions";
import { buildPublishBody, CHANGE_LABEL, defaultDay, describePublication, minDay, publishBlocker } from "./legal-form";

export type LegalPublishFormProps = {
  documentKey: string;
  label: string;
  requiresAcceptance: boolean;
  /** Le serveur publie le brouillon enregistré : un texte modifié bloque la publication. */
  dirty: boolean;
  hasUpcoming: boolean;
  /** Instant du rendu serveur (ISO) : même valeur à l'hydratation. */
  now: string;
  initialChange?: "MAJOR" | "MINOR";
};

const FIELD =
  "min-h-11 w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-navy";

export function LegalPublishForm(props: LegalPublishFormProps) {
  const router = useRouter();
  const now = new Date(props.now);
  const [change, setChange] = useState<"MAJOR" | "MINOR">(props.initialChange ?? "MINOR");
  const [day, setDay] = useState(() => defaultDay(now));
  const [notifyByEmail, setNotifyByEmail] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [failure, setFailure] = useState<PublishFailure | null>(null);

  const body = { change, day, notifyByEmail, requiresAcceptance: props.requiresAcceptance };
  const blocker = publishBlocker({ ...body, dirty: props.dirty, hasUpcoming: props.hasUpcoming, now });
  const summary = describePublication(body);
  const withDate = change === "MAJOR" && props.requiresAcceptance;

  const publish = useAsyncAction(() => publishVersion(props.documentKey, buildPublishBody(body)), {
    onSuccess: (result) => {
      setConfirming(false);
      if (result.ok) {
        setFailure(null);
        setChange("MINOR");
        setDay(defaultDay(now));
        setNotifyByEmail(false);
        toastSuccess(`Version ${result.version.number} publiée.`);
        router.refresh();
      } else if (result.status === 409 || result.status === 422) {
        setFailure(result);
      } else {
        toastError("Échec de la publication. Réessayez.");
      }
    },
  });

  return (
    <Card>
      <CardHead
        title="Publier une version"
        subtitle="Le brouillon enregistré devient une nouvelle version du document."
      />
      <CardBody className="space-y-4">
        <RadioCards
          name="Type de publication"
          value={change}
          onChange={(v) => setChange(v as "MAJOR" | "MINOR")}
          options={[
            {
              value: "MINOR",
              title: CHANGE_LABEL.MINOR,
              description: "Aucune nouvelle acceptation, entrée en vigueur immédiate, pas d'e-mail.",
            },
            {
              value: "MAJOR",
              title: CHANGE_LABEL.MAJOR,
              description: props.requiresAcceptance
                ? "Nouvelle acceptation demandée à la date d'entrée en vigueur."
                : "Entrée en vigueur immédiate.",
            },
          ]}
        />

        {withDate && (
          <div className="space-y-2">
            <label htmlFor="legal-effective-day" className="block text-sm font-medium text-slate-700">
              Date d&apos;entrée en vigueur
            </label>
            <input
              id="legal-effective-day"
              type="date"
              className={FIELD}
              value={day}
              min={minDay(now)}
              onChange={(e) => setDay(e.target.value)}
            />
            <p className="text-[13px] text-slate-500">
              Un e-mail sera envoyé aux personnes concernées. L&apos;acceptation sera redemandée à la connexion à partir de cette date.
            </p>
          </div>
        )}

        {change === "MAJOR" && !props.requiresAcceptance && (
          <Switch checked={notifyByEmail} onChange={setNotifyByEmail} label="Informer par e-mail" />
        )}

        {failure && <PublishFailureAlert failure={failure} />}

        {blocker && <p className="text-[13px] text-slate-500">{blocker}</p>}

        <div className="flex justify-end">
          <Button type="button" className="min-h-11" disabled={blocker !== null} onClick={() => setConfirming(true)}>
            Publier
          </Button>
        </div>
      </CardBody>

      <Dialog
        open={confirming}
        title="Publier une nouvelle version"
        onClose={() => setConfirming(false)}
        footer={
          <>
            <Button type="button" variant="secondary" className="min-h-11" onClick={() => setConfirming(false)}>
              Annuler
            </Button>
            <Button type="button" className="min-h-11" loading={publish.pending} onClick={() => void publish.run()}>
              Confirmer la publication
            </Button>
          </>
        }
      >
        <dl className="space-y-2">
          <div>
            <dt className="font-medium text-navy">Document</dt>
            <dd>{props.label}</dd>
          </div>
          <div>
            <dt className="font-medium text-navy">Type</dt>
            <dd>{summary.type}</dd>
          </div>
          <div>
            <dt className="font-medium text-navy">Entrée en vigueur</dt>
            <dd>{summary.effective}</dd>
          </div>
          <div>
            <dt className="font-medium text-navy">E-mails</dt>
            <dd>{summary.emails}</dd>
          </div>
        </dl>
      </Dialog>
    </Card>
  );
}

export function PublishFailureAlert({ failure }: { failure: Pick<PublishFailure, "message" | "unknown" | "empty"> }) {
  return (
    <Alert tone="err">
      <div className="space-y-1">
        <p>{failure.message}</p>
        {failure.unknown.length > 0 && <p>Variables inconnues : {failure.unknown.join(", ")}</p>}
        {failure.empty.length > 0 && <p>Variables vides : {failure.empty.join(", ")}</p>}
      </div>
    </Alert>
  );
}

export function LegalCancelButton({ documentKey, number }: { documentKey: string; number: number }) {
  const router = useRouter();
  const cancel = useAsyncAction(
    async () => {
      if (!window.confirm(`Annuler la version ${number} ? Elle n'entrera pas en vigueur.`)) return false;
      await cancelVersion(documentKey, number);
      return true;
    },
    {
      error: "Échec de l'annulation de la version.",
      onSuccess: (done) => {
        if (!done) return;
        toastSuccess("Version annulée.");
        router.refresh();
      },
    },
  );
  return (
    <Button type="button" variant="secondary" className="min-h-11" loading={cancel.pending} onClick={() => void cancel.run()}>
      Annuler la version {number}
    </Button>
  );
}
