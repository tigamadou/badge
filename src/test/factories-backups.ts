// Fabriques du lot sauvegardes : ecrivent dans la vraie base de test (jamais de mock de Prisma).
import { Readable } from "node:stream";
import { faker } from "@faker-js/faker";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { BackupFtp } from "@/lib/backups/ftp";
import type { BackupSettingsRow } from "@/lib/backups/settings";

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

// ---------- Faux serveur FTP (officiel pour tous les lots de sauvegarde) ----------

export type FakeBackupFtp = BackupFtp & {
  files: Map<string, Buffer>;
  calls: { upload: string[]; size: string[]; download: string[]; remove: string[]; check: number; close: number };
  failOn: FakeBackupFtpOptions["failOn"];
};
export type FakeBackupFtpOptions = {
  files?: Record<string, Buffer | string>;
  failOn?: Partial<Record<"connect" | "upload" | "size" | "download" | "remove" | "check", Error>>;
  sizeOverride?: number | null;
};

export function makeFakeBackupFtp(opts: FakeBackupFtpOptions = {}): FakeBackupFtp {
  const files = new Map<string, Buffer>(Object.entries(opts.files ?? {}).map(([k, v]) => [k, Buffer.from(v)]));
  const failOn = opts.failOn ?? {};
  const calls = { upload: [] as string[], size: [] as string[], download: [] as string[], remove: [] as string[], check: 0, close: 0 };
  const fail = (op: keyof typeof failOn) => {
    if (failOn[op]) throw failOn[op];
  };
  return {
    files,
    calls,
    failOn,
    async upload(name, readable) {
      calls.upload.push(name);
      fail("upload");
      const chunks: Buffer[] = [];
      for await (const chunk of readable) chunks.push(Buffer.from(chunk));
      const data = Buffer.concat(chunks);
      files.set(name, data);
      return data.length;
    },
    async size(name) {
      calls.size.push(name);
      fail("size");
      if (opts.sizeOverride !== undefined) return opts.sizeOverride;
      return files.get(name)?.length ?? null;
    },
    async download(name) {
      calls.download.push(name);
      fail("download");
      return Readable.from([files.get(name) ?? Buffer.alloc(0)]);
    },
    async remove(name) {
      calls.remove.push(name);
      fail("remove");
      files.delete(name);
    },
    async check() {
      calls.check++;
      fail("check");
    },
    async close() {
      calls.close++;
    },
  };
}

// Fabrique a passer a overrideBackupFtp : leve l'erreur `failOn.connect` si elle est programmee.
export function fakeBackupFtpFactory(fake: FakeBackupFtp): (settings: BackupSettingsRow) => Promise<BackupFtp> {
  return async () => {
    if (fake.failOn?.connect) throw fake.failOn.connect;
    return fake;
  };
}

// Ligne Backup en base de test ; par defaut une sauvegarde manuelle reussie.
export function makeBackup(data: Partial<Prisma.BackupUncheckedCreateInput> = {}) {
  const startedAt = data.startedAt ?? faker.date.recent({ days: 5 });
  const stamp = new Date(startedAt as Date).toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
  return prisma.backup.create({
    data: {
      trigger: "MANUAL",
      status: "DONE",
      fileName: `badge-${stamp}.tar`,
      sizeBytes: BigInt(faker.number.int({ min: 1_000, max: 5_000_000 })),
      startedAt,
      finishedAt: new Date(new Date(startedAt as Date).getTime() + faker.number.int({ min: 1_000, max: 120_000 })),
      ...data,
    },
  });
}
