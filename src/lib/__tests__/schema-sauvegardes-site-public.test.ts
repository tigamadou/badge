import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { ActivityType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { makeUser, seedFactories } from "@/test/factories";

beforeAll(() => seedFactories(4601));

afterEach(async () => {
  const settings = await prisma.platformSettings.findUnique({ where: { id: "singleton" } });
  if (settings) {
    await prisma.platformSettings.update({
      where: { id: "singleton" },
      data: { maintenanceEnabled: false, maintenanceMessage: null },
    });
  }
});

describe("schema : sauvegardes, pages publiques, maintenance", () => {
  it("PlatformSettings : maintenance desactivee par defaut, modifiable", async () => {
    const created = await prisma.platformSettings.upsert({
      where: { id: "singleton" },
      update: {},
      create: { id: "singleton" },
    });
    expect(created.maintenanceEnabled).toBe(false);
    expect(created.maintenanceMessage).toBeNull();
    await prisma.platformSettings.update({
      where: { id: "singleton" },
      data: { maintenanceEnabled: true, maintenanceMessage: "Retour dans une heure" },
    });
    const read = await prisma.platformSettings.findUniqueOrThrow({ where: { id: "singleton" } });
    expect(read.maintenanceEnabled).toBe(true);
    expect(read.maintenanceMessage).toBe("Retour dans une heure");
  });

  it("BackupSettings : valeurs par defaut", async () => {
    const s = await prisma.backupSettings.create({ data: { id: "singleton" } });
    expect(s).toMatchObject({
      ftpHost: "",
      ftpPort: 21,
      ftpSecure: true,
      ftpUser: "",
      ftpPassword: "",
      ftpDirectory: "",
      frequency: "DISABLED",
      hour: 2,
      weekday: 1,
      dayOfMonth: 1,
      retention: 7,
      lastCheckAt: null,
      lastCheckOk: null,
      lastCheckError: null,
    });
  });

  it("Backup : defauts, BigInt et SetNull sur createdBy", async () => {
    const user = await makeUser();
    const b = await prisma.backup.create({ data: { trigger: "MANUAL", createdById: user.id } });
    expect(b.status).toBe("PENDING");
    expect(b.attempts).toBe(0);
    await prisma.backup.update({ where: { id: b.id }, data: { sizeBytes: BigInt(5_000_000_000) } });
    const read = await prisma.backup.findUniqueOrThrow({ where: { id: b.id } });
    expect(read.sizeBytes).toBe(BigInt(5_000_000_000));
    await prisma.user.delete({ where: { id: user.id } });
    const after = await prisma.backup.findUniqueOrThrow({ where: { id: b.id } });
    expect(after.createdById).toBeNull();
  });

  it("SitePage : defauts, cle unique et SetNull sur updatedBy", async () => {
    const user = await makeUser();
    const p = await prisma.sitePage.create({ data: { key: "home", updatedById: user.id } });
    expect(p).toMatchObject({ noindex: false, title: null, description: null, ogImageKey: null });
    await expect(prisma.sitePage.create({ data: { key: "home" } })).rejects.toMatchObject({ code: "P2002" });
    await prisma.user.delete({ where: { id: user.id } });
    const after = await prisma.sitePage.findUniqueOrThrow({ where: { id: p.id } });
    expect(after.updatedById).toBeNull();
  });

  it("ActivityLog et Notification : nouveaux types", async () => {
    const types: ActivityType[] = [
      "BACKUP_SETTINGS_UPDATED",
      "BACKUP_FTP_TESTED",
      "BACKUP_REQUESTED",
      "BACKUP_DOWNLOADED",
      "BACKUP_DELETED",
      "BACKUP_FAILED",
      "SITE_PAGE_UPDATED",
      "MAINTENANCE_UPDATED",
    ];
    for (const type of types) {
      const log = await prisma.activityLog.create({ data: { type } });
      expect(log.type).toBe(type);
    }
    const user = await makeUser();
    const n = await prisma.notification.create({
      data: { userId: user.id, type: "BACKUP_FAILED", scope: "PLATFORM", title: "t", body: "b" },
    });
    expect(n.type).toBe("BACKUP_FAILED");
  });
});
