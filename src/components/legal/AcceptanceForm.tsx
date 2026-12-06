"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { Button } from "@/components/ui/Button";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { ActionError } from "@/lib/toast";

export type AcceptanceFormItem = {
  key: "terms" | "service-terms";
  versionId: string;
  versionNumber: number;
  orgId: string | null;
  orgName: string | null;
  title: string;
  /** Rendu sûr (Markdown sans HTML brut) produit côté serveur par `renderLegal`. */
  html: string;
  renderedTextHash: string;
  blocking: boolean;
  /** Date d'entrée en vigueur formatée, pour une version à venir. */
  effectiveLabel: string | null;
};

export const TEXT_CHANGED_MESSAGE = "Le texte a changé, la page va être rechargée.";

export const itemKey = (item: Pick<AcceptanceFormItem, "versionId" | "orgId">) => `${item.versionId}|${item.orgId ?? ""}`;

export function canSubmit(items: AcceptanceFormItem[], checked: Record<string, boolean>): boolean {
  return items.every((item) => !item.blocking || checked[itemKey(item)] === true);
}

export function buildPayload(items: AcceptanceFormItem[], checked: Record<string, boolean>, retour: string) {
  return {
    items: items
      .filter((item) => item.blocking || checked[itemKey(item)] === true)
      .map((item) => ({ versionId: item.versionId, orgId: item.orgId, renderedTextHash: item.renderedTextHash })),
    retour,
  };
}

const ERROR_MESSAGES: Record<string, string> = {
  RATE_LIMITED: "Trop de tentatives, réessayez dans une minute.",
  NOT_AUTHENTICATED: "Votre session a expiré. Reconnectez-vous.",
  INVALID_ITEM: "Ce document n'est plus à accepter. La page va être rechargée.",
  MISSING_ITEMS: "Un document est à accepter en plus. La page va être rechargée.",
  NOTHING_TO_ACCEPT: "Rien à accepter pour le moment.",
};

export function errorMessageFor(code: string | undefined): string {
  return (code && ERROR_MESSAGES[code]) || "L'acceptation a échoué. Réessayez.";
}

export function checkboxLabel(item: AcceptanceFormItem): string {
  return item.key === "terms"
    ? "J'ai lu et j'accepte les conditions générales d'utilisation."
    : `J'ai lu et j'accepte les conditions de service au nom de l'organisation ${item.orgName ?? ""}.`.replace(" .", ".");
}

export function AcceptanceForm({
  items,
  retour,
  closeAccountMailto,
}: {
  items: AcceptanceFormItem[];
  retour: string;
  closeAccountMailto: string | null;
}) {
  const router = useRouter();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const { run, pending } = useAsyncAction(
    async () => {
      const res = await fetch("/api/legal/accept", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildPayload(items, checked, retour)),
      });
      const body = (await res.json().catch(() => ({}))) as { code?: string; redirectTo?: string };
      if (res.ok) return body.redirectTo ?? "/select";
      if (res.status === 409 || body.code === "INVALID_ITEM" || body.code === "MISSING_ITEMS") {
        setNotice(res.status === 409 ? TEXT_CHANGED_MESSAGE : errorMessageFor(body.code));
        setTimeout(() => router.refresh(), 1500);
        return null;
      }
      throw new ActionError(errorMessageFor(body.code));
    },
    { onSuccess: (redirectTo) => redirectTo && router.replace(redirectTo) },
  );

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        void run();
      }}
    >
      {items.map((item) => {
        const key = itemKey(item);
        const headingId = `heading-${key.replace(/[^a-zA-Z0-9]/g, "")}`;
        return (
          <section key={key} aria-labelledby={headingId} className="rounded-xl border border-line bg-white p-4 sm:p-5">
            <h2 id={headingId} className="text-base font-semibold text-navy">
              {item.title}
            </h2>
            {item.effectiveLabel ? (
              <p className="mt-1 text-[13px] text-slate-500">Entre en vigueur le {item.effectiveLabel}</p>
            ) : null}
            <div
              tabIndex={0}
              role="region"
              aria-label={`Texte : ${item.title}`}
              className="legal-prose mt-3 max-h-72 overflow-y-auto rounded-lg border border-line bg-mist px-4 py-3 break-words focus-visible:outline-2 focus-visible:outline-navy"
              dangerouslySetInnerHTML={{ __html: item.html }}
            />
            <label className="mt-4 flex min-h-11 cursor-pointer items-start gap-3 text-sm text-slate-800">
              <input
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-navy"
                checked={checked[key] === true}
                onChange={(event) => setChecked((prev) => ({ ...prev, [key]: event.target.checked }))}
              />
              <span>
                {checkboxLabel(item)}
                {item.blocking ? null : <span className="text-slate-500"> (facultatif : accepter en avance)</span>}
              </span>
            </label>
          </section>
        );
      })}

      {notice ? (
        <p role="alert" className="rounded-lg border border-warn/20 bg-warn-soft px-4 py-3 text-[13px] text-warn">
          {notice}
        </p>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Button type="submit" className="min-h-11" disabled={!canSubmit(items, checked)} loading={pending}>
          Accepter et continuer
        </Button>
        <div className="flex flex-col gap-2 text-[13px] sm:flex-row sm:items-center sm:gap-4">
          <LogoutButton label="Se déconnecter" className="flex min-h-11 items-center gap-1.5 text-slate-600 hover:text-navy" />
          {closeAccountMailto ? (
            <a href={closeAccountMailto} className="flex min-h-11 items-center text-slate-600 underline hover:text-navy">
              Demander la fermeture de mon compte
            </a>
          ) : null}
        </div>
      </div>
    </form>
  );
}
