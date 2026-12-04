// Fabriques du lot sauvegardes : ecrivent dans la vraie base de test (jamais de mock de Prisma).
import { faker } from "@faker-js/faker";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

// Remplace la ligne unique des reglages de sauvegarde.
export async function makeBackupSettings(data: Partial<Prisma.BackupSettingsUncheckedCreateInput> = {}) {
  const values = {
    ftpHost: `ftp-${faker.string.alphanumeric(6).toLowerCase()}.test.local`,
    ftpPort: 21,
    ftpSecure: true,
    ftpUser: `user-${faker.string.alphanumeric(6).toLowerCase()}`,
    ftpPassword: `pw-${faker.string.alphanumeric(16)}`,
    ftpDirectory: `/bk-${faker.string.alphanumeric(6).toLowerCase()}`,
    ...data,
  };
  await prisma.backupSettings.deleteMany();
  return prisma.backupSettings.create({ data: { id: "singleton", ...values } });
}
