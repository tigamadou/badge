import type { Prisma } from "@prisma/client";
import { createTestStaff, getDb, type TestUser } from "./db";

// Serveur FTP de test de la stack (service `ftp`, FTP simple : pas de FTPS) ; un dossier distant par agent.
export function e2eFtpSettings(): Prisma.BackupSettingsUncheckedCreateInput {
  return {
    id: "singleton",
    ftpHost: "ftp",
    ftpPort: 21,
    ftpSecure: false,
    ftpUser: "badge",
    ftpPassword: "badge",
    ftpDirectory: `/badge-${process.env.AGENT_LOT ?? "dev"}`,
  };
}

export async function resetBackupSettings(): Promise<void> {
  await getDb().backupSettings.deleteMany();
}

// Remplace la ligne unique des reglages.
export async function seedBackupSettings(data: Partial<Prisma.BackupSettingsUncheckedCreateInput> = {}): Promise<void> {
  await resetBackupSettings();
  await getDb().backupSettings.create({ data: { ...e2eFtpSettings(), ...data } });
}

const READ_ONLY_ROLE = "e2e-backups-lecture";

// Staff qui peut consulter les sauvegardes sans les gerer (role personnalise de la plateforme).
export async function createBackupsReaderStaff(scope: string): Promise<TestUser> {
  const db = getDb();
  const user = await createTestStaff({ scope, role: "STAFF_OBSERVER" });
  const role = await db.role.create({
    data: {
      scope: "PLATFORM",
      name: READ_ONLY_ROLE,
      permissions: { create: [{ permission: "platform.access" }, { permission: "backups.read" }] },
    },
  });
  await db.user.update({ where: { id: user.id }, data: { platformRoleId: role.id, staffRole: null } });
  return user;
}

export async function deleteBackupsReaderRole(): Promise<void> {
  await getDb().role.deleteMany({ where: { name: READ_ONLY_ROLE, systemKey: null } });
}
