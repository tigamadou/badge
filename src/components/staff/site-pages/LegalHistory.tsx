"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHead } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Alert, EmptyState, Spinner } from "@/components/ui/Feedback";
import { DocBody } from "@/components/page-docs/DocBody";
import { formatLegalDate } from "@/lib/legal/dates";
import { fetchPreview, fetchVersion } from "./legal-actions";
import { CHANGE_LABEL, showAcceptances, STATUS_LABEL, type LegalVersionRow } from "./legal-form";

const day = (iso: string) => formatLegalDate(new Date(iso));

export type LegalHistoryProps = {
  documentKey: string;
  versions: LegalVersionRow[];
  requiresAcceptance: boolean;
  canReadAcceptances: boolean;
};

export function LegalHistory(props: LegalHistoryProps) {
  const [reading, setReading] = useState<number | null>(null);
  const withAcceptances = showAcceptances(props.requiresAcceptance, props.canReadAcceptances);

  return (
    <Card>
      <CardHead title="Historique des versions" subtitle="Les versions publiées de ce document, de la plus récente à la plus ancienne." />
      <CardBody className="p-0">
        {props.versions.length === 0 ? (
          <EmptyState icon="file" title="Aucune version publiée" />
        ) : (
          <>
            <div className="hidden overflow-x-auto xl:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-navy text-left text-xs uppercase tracking-wider text-white">
                    <th className="px-4 py-3 font-semibold">Version</th>
                    <th className="px-4 py-3 font-semibold">Type</th>
                    <th className="px-4 py-3 font-semibold">Publiée le</th>
                    <th className="px-4 py-3 font-semibold">En vigueur le</th>
                    <th className="px-4 py-3 font-semibold">État</th>
                    {withAcceptances && <th className="px-4 py-3 font-semibold">Acceptations</th>}
                    <th className="px-4 py-3 font-semibold">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {props.versions.map((v) => (
                    <tr key={v.id} className="border-b border-slate-100">
                      <td className="px-4 py-3 font-medium text-navy">Version {v.number}</td>
                      <td className="px-4 py-3">{CHANGE_LABEL[v.change]}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-500">{day(v.publishedAt)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-500">{day(v.effectiveAt)}</td>
                      <td className="whitespace-nowrap px-4 py-3">{STATUS_LABEL[v.status]}</td>
                      {withAcceptances && <td className="px-4 py-3">{v.acceptanceCount ?? 0}</td>}
                      <td className="px-4 py-3 text-right">
                        <Button type="button" variant="secondary" className="min-h-11" onClick={() => setReading(v.number)}>
                          Lire<span className="sr-only"> la version {v.number}</span>
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="grid gap-3 p-4 sm:grid-cols-2 xl:hidden">
              {props.versions.map((v) => (
                <li key={v.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium text-navy">Version {v.number}</p>
                    <span className="flex-none text-xs text-slate-500">{STATUS_LABEL[v.status]}</span>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{CHANGE_LABEL[v.change]}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Publiée le {day(v.publishedAt)} · En vigueur le {day(v.effectiveAt)}
                  </p>
                  {withAcceptances && <p className="mt-1 text-xs text-slate-500">Acceptations : {v.acceptanceCount ?? 0}</p>}
                  <Button type="button" variant="secondary" className="mt-3 min-h-11" onClick={() => setReading(v.number)}>
                    Lire<span className="sr-only"> la version {v.number}</span>
                  </Button>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardBody>
      <VersionReader documentKey={props.documentKey} number={reading} onClose={() => setReading(null)} />
    </Card>
  );
}

function VersionReader({ documentKey, number, onClose }: { documentKey: string; number: number | null; onClose: () => void }) {
  return (
    <Dialog open={number !== null} title={`Version ${number ?? ""}`} onClose={onClose}>
      <p className="mb-3 text-xs text-slate-400">Variables affichées avec leurs valeurs actuelles.</p>
      {number !== null && <VersionBody key={number} documentKey={documentKey} number={number} />}
    </Dialog>
  );
}

// Remonté à chaque version (key) : l'état de chargement repart de zéro sans setState dans l'effet.
function VersionBody({ documentKey, number }: { documentKey: string; number: number }) {
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    fetchVersion(documentKey, number)
      .then((version) => fetchPreview(documentKey, version.body))
      .then((preview) => live && setHtml(preview.html))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [documentKey, number]);

  if (failed) return <Alert tone="err">Impossible de charger cette version. Réessayez.</Alert>;
  if (html === null) return <Spinner />;
  return <DocBody html={html} />;
}
