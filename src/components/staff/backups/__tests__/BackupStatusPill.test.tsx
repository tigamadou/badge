import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { BackupStatusPill } from "../BackupStatusPill";

describe("BackupStatusPill", () => {
  it("spinner seulement pour les etats actifs", () => {
    expect(renderToStaticMarkup(<BackupStatusPill status="PENDING" />)).toContain("En attente…");
    expect(renderToStaticMarkup(<BackupStatusPill status="RUNNING" />)).toContain("En cours…");
    expect(renderToStaticMarkup(<BackupStatusPill status="PENDING" />)).toContain("animate-spin");
    expect(renderToStaticMarkup(<BackupStatusPill status="DONE" />)).not.toContain("animate-spin");
  });

  it("message d'erreur seulement pour FAILED", () => {
    expect(renderToStaticMarkup(<BackupStatusPill status="DONE" error="x" />)).not.toContain("x</p>");
    expect(renderToStaticMarkup(<BackupStatusPill status="FAILED" error="Connexion refusée." />)).toContain("Connexion refusée.");
    const html = renderToStaticMarkup(<BackupStatusPill status="FAILED" />);
    expect(html).toContain("Échec");
    expect(html).toContain("Erreur inconnue.");
  });
});
