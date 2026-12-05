import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { MaintenanceNotice } from "@/components/maintenance/MaintenanceNotice";
import { DEFAULT_MAINTENANCE_MESSAGE } from "@/lib/maintenance-mode";

describe("MaintenanceNotice", () => {
  it("affiche le titre et le message personnalisé", () => {
    const html = renderToStaticMarkup(<MaintenanceNotice message="Retour à 18 h" />);
    expect(html).toContain("Site en maintenance");
    expect(html).toContain("Retour à 18 h");
    expect(html).toContain("Nous revenons très rapidement.");
  });

  it("message null : texte par défaut", () => {
    expect(renderToStaticMarkup(<MaintenanceNotice message={null} />)).toContain(DEFAULT_MAINTENANCE_MESSAGE);
  });

  it("échappe le HTML du message", () => {
    const html = renderToStaticMarkup(<MaintenanceNotice message="<script>alert(1)</script>" />);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });
});
