import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { BackupsSection } from "../BackupsSection";
import type { BackupListResult, BackupRow } from "@/lib/backups/list";

const row = (over: Partial<BackupRow> = {}): BackupRow => ({
  id: "b1",
  trigger: "MANUAL",
  status: "DONE",
  createdAt: "2026-12-05T10:00:00.000Z",
  startedAt: "2026-12-05T10:00:01.000Z",
  finishedAt: "2026-12-05T10:03:06.000Z",
  durationMs: 185_000,
  sizeBytes: 4300,
  fileName: "badge-20261205-100000.tar",
  error: null,
  ...over,
});
const list = (...backups: BackupRow[]): BackupListResult => ({
  backups,
  total: backups.length,
  page: 1,
  pageSize: 10,
  totalPages: 1,
});
const render = (initial: BackupListResult, canManage = true, ftpConfigured = true) =>
  renderToStaticMarkup(<BackupsSection initial={initial} canManage={canManage} ftpConfigured={ftpConfigured} />);

describe("BackupsSection", () => {
  it("colonnes et valeurs formatees, actions d'une ligne reussie", () => {
    const html = render(list(row()));
    for (const h of ["Date", "Déclenchement", "Taille", "Durée", "Statut", "Actions"]) expect(html).toContain(h);
    expect(html).toContain("Manuelle");
    expect(html).toContain("4,2 Ko");
    expect(html).toContain("3 min 05 s");
    expect(html).toContain("Réussie");
    expect(html).toContain("Télécharger");
    expect(html).toContain('href="/api/platform/backups/b1/download"');
    expect(html).toContain("Supprimer");
  });

  it("ligne automatique", () => {
    expect(render(list(row({ trigger: "AUTO" })))).toContain("Automatique");
  });

  it("en attente et en cours : spinner, aucune action, bouton desactive", () => {
    for (const status of ["PENDING", "RUNNING"] as const) {
      const html = render(list(row({ status, sizeBytes: null, durationMs: null, fileName: null })));
      expect(html).toContain("animate-spin");
      expect(html).not.toContain("Télécharger");
      expect(html).not.toMatch(/>Supprimer</);
      expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Nouvelle sauvegarde<\/button>/);
    }
  });

  it("en echec : message, Supprimer sans Telecharger", () => {
    const html = render(list(row({ status: "FAILED", error: "Connexion FTP refusée.", fileName: null })));
    expect(html).toContain("Connexion FTP refusée.");
    expect(html).toContain("Supprimer");
    expect(html).not.toContain("Télécharger");
  });

  it("sans backups.manage : tableau visible, aucun bouton", () => {
    const html = render(list(row()), false);
    expect(html).toContain("Réussie");
    expect(html).not.toContain("Nouvelle sauvegarde");
    expect(html).not.toContain("Télécharger");
    expect(html).not.toContain("Supprimer");
    expect(html).not.toContain("Actions");
  });

  it("bouton actif quand rien n'est actif et FTP configure", () => {
    const html = render(list(row()));
    expect(html).not.toMatch(/<button[^>]*\sdisabled=""[^>]*>Nouvelle sauvegarde<\/button>/);
    expect(html).not.toContain("Configurez d");
  });

  it("FTP non configure : bouton desactive et aide", () => {
    const html = render(list(row()), true, false);
    expect(html).toMatch(/<button[^>]*\sdisabled=""[^>]*>Nouvelle sauvegarde<\/button>/);
    expect(html).toContain("Configurez d&#x27;abord le serveur FTP.");
  });

  it("liste vide", () => {
    expect(render(list())).toContain("Aucune sauvegarde pour le moment.");
  });
});
