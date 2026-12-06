import type { Prisma } from "@prisma/client";
import { Readable } from "node:stream";
import { Client } from "basic-ftp";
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

// Enregistre les reglages du serveur `ftp` en memorisant ceux d'avant ; renvoie la restauration.
export async function seedFtpSettings(): Promise<() => Promise<void>> {
  const previous = await getDb().backupSettings.findUnique({ where: { id: "singleton" } });
  await seedBackupSettings();
  return async () => {
    await resetBackupSettings();
    if (previous) await getDb().backupSettings.create({ data: previous });
  };
}

// Vrai si le fichier est present dans le dossier distant de l'agent.
export async function remoteBackupExists(fileName: string): Promise<boolean> {
  const { ftpHost, ftpPort, ftpUser, ftpPassword, ftpDirectory } = e2eFtpSettings() as Required<
    Pick<Prisma.BackupSettingsUncheckedCreateInput, "ftpHost" | "ftpPort" | "ftpUser" | "ftpPassword" | "ftpDirectory">
  >;
  const client = new Client(15_000);
  try {
    await client.access({ host: ftpHost, port: ftpPort, user: ftpUser, password: ftpPassword, secure: false });
    await client.cd(ftpDirectory);
    return (await client.list()).some((f) => f.name === fileName);
  } catch {
    return false;
  } finally {
    client.close();
  }
}

// Depose un fichier dans le dossier distant de l'agent (sauvegarde factice pour les e2e sans worker).
export async function uploadRemoteBackup(fileName: string, content: Buffer): Promise<void> {
  const s = e2eFtpSettings() as Required<Pick<Prisma.BackupSettingsUncheckedCreateInput, "ftpHost" | "ftpPort" | "ftpUser" | "ftpPassword" | "ftpDirectory">>;
  const client = new Client(15_000);
  try {
    await client.access({ host: s.ftpHost, port: s.ftpPort, user: s.ftpUser, password: s.ftpPassword, secure: false });
    await client.ensureDir(s.ftpDirectory);
    await client.uploadFrom(Readable.from([content]), fileName);
  } finally {
    client.close();
  }
}

// Ligne Backup inseree directement (par defaut une sauvegarde manuelle en echec).
export function createTestBackup(data: Partial<Prisma.BackupUncheckedCreateInput> = {}) {
  return getDb().backup.create({ data: { trigger: "MANUAL", status: "FAILED", ...data } });
}

// Les e2e tournent sur une base d'agent dediee : toutes les lignes Backup sont retirees.
export async function deleteTestBackups(): Promise<void> {
  await getDb().backup.deleteMany();
}
