import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/prisma";
import { makeBackupSettings } from "@/test/factories-backups";
import {
  ensureBackupSettings,
  getBackupSettings,
  isFtpConfigured,
  recordFtpCheck,
  toPublicBackupSettings,
  updateBackupSettings,
} from "../settings";

beforeEach(async () => {
  await prisma.backupSettings.deleteMany();
});

describe("getBackupSettings / isFtpConfigured", () => {
  it("null sans ligne, ligne complete avec le mot de passe", async () => {
    expect(await getBackupSettings()).toBeNull();
    const row = await makeBackupSettings();
    expect((await getBackupSettings())?.ftpPassword).toBe(row.ftpPassword);
  });

  it("exige hote, utilisateur et mot de passe", async () => {
    const row = await makeBackupSettings();
    expect(isFtpConfigured(null)).toBe(false);
    expect(isFtpConfigured({ ...row, ftpHost: "" })).toBe(false);
    expect(isFtpConfigured({ ...row, ftpUser: "" })).toBe(false);
    expect(isFtpConfigured({ ...row, ftpPassword: "" })).toBe(false);
    expect(isFtpConfigured({ ...row, ftpDirectory: "" })).toBe(true);
  });
});

describe("toPublicBackupSettings", () => {
  it("ne contient jamais le mot de passe", async () => {
    const row = await makeBackupSettings({ ftpPassword: "secret-unique-123" });
    const view = toPublicBackupSettings(row);
    expect(view.ftpPasswordSet).toBe(true);
    expect(view.ftpConfigured).toBe(true);
    expect(JSON.stringify(view)).not.toContain("secret-unique-123");
    expect(Object.keys(view)).not.toContain("ftpPassword");
    expect(toPublicBackupSettings({ ...row, ftpPassword: "" }).ftpPasswordSet).toBe(false);
  });

  it("calcule la prochaine execution et formate la date de test", async () => {
    const checked = new Date("2026-12-05T10:00:00Z");
    const row = await makeBackupSettings({ frequency: "DAILY", hour: 2, lastCheckAt: checked, lastCheckOk: true });
    const view = toPublicBackupSettings(row, new Date("2026-12-05T00:30:00Z"));
    expect(view.nextRunAt).toBe("2026-12-05T01:00:00.000Z");
    expect(view.lastCheckAt).toBe(checked.toISOString());
    expect(toPublicBackupSettings({ ...row, frequency: "DISABLED", lastCheckAt: null }).nextRunAt).toBeNull();
    expect(toPublicBackupSettings({ ...row, lastCheckAt: null }).lastCheckAt).toBeNull();
  });
});

describe("ensureBackupSettings", () => {
  it("cree aux defauts, idempotent", async () => {
    const a = await ensureBackupSettings();
    expect(a).toMatchObject({ id: "singleton", ftpPort: 21, ftpSecure: true, retention: 7, frequency: "DISABLED" });
    await ensureBackupSettings();
    expect(await prisma.backupSettings.count()).toBe(1);
  });
});

describe("updateBackupSettings", () => {
  it("cree la ligne si absente et met a jour les champs fournis", async () => {
    const { row, changedFields, ftpPasswordChanged } = await updateBackupSettings({ ftpHost: "h.test", retention: 3 });
    expect(row).toMatchObject({ ftpHost: "h.test", retention: 3, ftpPort: 21 });
    expect(changedFields).toEqual(["ftpHost", "retention"]);
    expect(ftpPasswordChanged).toBe(false);
  });

  it("mot de passe vide conserve, non vide remplace", async () => {
    await makeBackupSettings({ ftpPassword: "ancien" });
    const kept = await updateBackupSettings({ ftpPassword: "" });
    expect(kept.row.ftpPassword).toBe("ancien");
    expect(kept.ftpPasswordChanged).toBe(false);
    const replaced = await updateBackupSettings({ ftpPassword: "nouveau" });
    expect(replaced.row.ftpPassword).toBe("nouveau");
    expect(replaced.ftpPasswordChanged).toBe(true);
  });

  it("un changement de connexion efface le dernier test, pas les autres", async () => {
    const checked = new Date();
    const row = await makeBackupSettings({ lastCheckAt: checked, lastCheckOk: false, lastCheckError: "x" });
    const kept = await updateBackupSettings({ retention: 3, hour: 5, ftpHost: row.ftpHost });
    expect(kept.row.lastCheckOk).toBe(false);
    expect(kept.row.lastCheckAt).toEqual(checked);
    const cleared = await updateBackupSettings({ ftpHost: "autre.test" });
    expect(cleared.row).toMatchObject({ lastCheckAt: null, lastCheckOk: null, lastCheckError: null });
  });

  it("un nouveau mot de passe efface le test", async () => {
    await makeBackupSettings({ lastCheckAt: new Date(), lastCheckOk: true });
    const { row } = await updateBackupSettings({ ftpPassword: "autre" });
    expect(row.lastCheckOk).toBeNull();
  });
});

describe("recordFtpCheck", () => {
  it("memorise succes et echec, message tronque", async () => {
    const ok = await recordFtpCheck({ ok: true, error: null });
    expect(ok).toMatchObject({ lastCheckOk: true, lastCheckError: null });
    expect(ok.lastCheckAt).toBeInstanceOf(Date);
    const ko = await recordFtpCheck({ ok: false, error: "e".repeat(800) });
    expect(ko.lastCheckOk).toBe(false);
    expect(ko.lastCheckError).toHaveLength(500);
  });
});
