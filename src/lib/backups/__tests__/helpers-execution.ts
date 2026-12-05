// Aides de test propres au lot « execution » des sauvegardes (le faux FTP vient de factories-backups).
import { faker } from "@faker-js/faker";
import type { Backup, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { writeFile } from "node:fs/promises";
import { createBackupArchive, type ArchiveDeps } from "../archive";
import type { BackupFtp } from "../ftp";
import type { RunDeps } from "../run-backup";

export function makeBackupRow(data: Partial<Prisma.BackupUncheckedCreateInput> = {}): Promise<Backup> {
  return prisma.backup.create({
    data: { trigger: "MANUAL", status: "PENDING", ...data },
  });
}

export type FakeObject = { key: string; body: Buffer };

export function makeObjects(count = 3): FakeObject[] {
  return Array.from({ length: count }, (_, i) => ({
    key: `uploads/${faker.string.alphanumeric(6)}-${i}.bin`,
    body: Buffer.from(faker.string.alphanumeric(20 + i)),
  }));
}

// Faux acces au bucket : les objets sont en memoire.
export function makeArchiveDeps(
  objects: FakeObject[] = makeObjects(),
  hooks: { missing?: string[]; fail?: Record<string, Error> } = {},
): ArchiveDeps {
  return {
    async listObjects() {
      return objects.map((o) => ({ key: o.key, size: o.body.length }));
    },
    async readObject(key) {
      const failure = hooks.fail?.[key];
      if (failure) throw failure;
      if (hooks.missing?.includes(key)) {
        throw Object.assign(new Error("NoSuchKey"), { name: "NoSuchKey" });
      }
      const found = objects.find((o) => o.key === key);
      if (!found) throw Object.assign(new Error("NoSuchKey"), { name: "NoSuchKey" });
      return found.body;
    },
  };
}

// Faux `RunDeps` : dump factice (ecrit un petit fichier), archive reelle sur objets en memoire, FTP injecte.
export function makeRunDeps(
  ftp: BackupFtp,
  over: Partial<RunDeps> & { objects?: FakeObject[] } = {},
): RunDeps {
  const { objects, ...rest } = over;
  const archiveDeps = makeArchiveDeps(objects ?? makeObjects());
  return {
    connectFtp: async () => ftp,
    async dump({ outFile }) {
      await writeFile(outFile, "faux dump");
      return { bytes: 9 };
    },
    createArchive: (opts) => createBackupArchive({ ...opts, deps: archiveDeps }),
    now: () => new Date("2026-12-05T10:00:00Z"),
    appVersion: "test",
    ...rest,
  };
}
