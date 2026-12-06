import { describe, expect, it } from "vitest";
import { backupFailedMessage } from "../messages";

describe("backupFailedMessage", () => {
  it("décrit une sauvegarde automatique", () => {
    const m = backupFailedMessage({ trigger: "AUTO", attempts: 2 });
    expect(m.title).toBe("Sauvegarde en échec");
    expect(m.body).toBe("La sauvegarde automatique a échoué après 2 tentative(s).");
    expect(m.href).toBe("/platform/backups");
    expect(m.primaryLabel).toBe("Voir les sauvegardes");
    expect(m.body).toContain(m.anchor);
    expect(m.links).toEqual([]);
  });

  it("décrit une sauvegarde manuelle sans texte brut", () => {
    const m = backupFailedMessage({ trigger: "MANUAL", attempts: 1 });
    expect(m.body).toBe("La sauvegarde manuelle a échoué après 1 tentative(s).");
    expect(m.body).not.toContain("null");
    expect(m.body).toContain(m.anchor);
  });
});
