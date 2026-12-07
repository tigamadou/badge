import Link from "next/link";
import { formatLegalDate } from "@/lib/legal/dates";
import { CHANGE_LABELS, STATUS_LABELS } from "./format";
import type { LegalHistoryEntry } from "./load-legal-page";

export function VersionHistory({ history, displayed, path }: { history: LegalHistoryEntry[]; displayed: number; path: string }) {
  return (
    <section aria-labelledby="historique-versions">
      <h2 id="historique-versions">Historique des versions</h2>
      <div className="overflow-x-auto">
        <table>
          <thead>
            <tr>
              <th scope="col">Version</th>
              <th scope="col">Type</th>
              <th scope="col">Publiée le</th>
              <th scope="col">En vigueur le</th>
              <th scope="col">Statut</th>
            </tr>
          </thead>
          <tbody>
            {history.map((entry) => (
              <tr key={entry.number} aria-current={entry.number === displayed ? "true" : undefined}>
                <td className={entry.number === displayed ? "font-semibold" : undefined}>
                  <Link href={`${path}?version=${entry.number}`}>{entry.number}</Link>
                  {entry.number === displayed ? " (affichée)" : ""}
                </td>
                <td>{CHANGE_LABELS[entry.change]}</td>
                <td>{formatLegalDate(entry.publishedAt)}</td>
                <td>{formatLegalDate(entry.effectiveAt)}</td>
                <td>{STATUS_LABELS[entry.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
