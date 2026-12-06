import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import {
  MaintenanceSettingsForm,
  isMessageValid,
  needsConfirmation,
} from "@/components/staff/MaintenanceSettingsForm";

describe("needsConfirmation", () => {
  it("seulement à l'activation", () => {
    expect(needsConfirmation(false, true)).toBe(true);
    expect(needsConfirmation(true, true)).toBe(false);
    expect(needsConfirmation(true, false)).toBe(false);
    expect(needsConfirmation(false, false)).toBe(false);
  });
});

describe("isMessageValid", () => {
  it("refuse plus de 500 caractères", () => {
    expect(isMessageValid("a".repeat(500))).toBe(true);
    expect(isMessageValid("a".repeat(501))).toBe(false);
  });
});

describe("MaintenanceSettingsForm", () => {
  it("rend l'interrupteur, le message, le compteur et l'état", () => {
    const html = renderToStaticMarkup(
      <MaintenanceSettingsForm initial={{ enabled: true, message: "Retour à 18 h" }} canEdit />,
    );
    expect(html).toContain("Fermer le site aux non-staff");
    expect(html).toContain("Message affiché");
    expect(html).toContain("Retour à 18 h");
    expect(html).toContain("site fermé aux non-staff");
    expect(html).toContain("13 / 500");
    expect(html).toContain("10 secondes au plus");
    expect(html).toContain('aria-checked="true"');
  });

  it("désactive le formulaire sans droit", () => {
    const html = renderToStaticMarkup(<MaintenanceSettingsForm initial={{ enabled: false, message: null }} canEdit={false} />);
    expect(html).toContain("site ouvert");
    expect(html).toMatch(/<textarea[^>]*disabled/);
  });
});
