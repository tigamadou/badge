import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { paginate } from "@/lib/paginate";
import { redactSecret } from "./ftp";
import { getBackupSettings } from "./settings";

export type BackupRow = {
  id: string;
  trigger: "AUTO" | "MANUAL";
  status: "PENDING" | "RUNNING" | "DONE" | "FAILED";
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  sizeBytes: number | null;
  fileName: string | null;
  error: string | null;
};

export type BackupListResult = {
  backups: BackupRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export const BACKUP_ERROR_MAX = 300;

// Message d'echec expose : espaces normalises, borne, mot de passe FTP courant masque.
export function publicBackupError(error: string | null, secret: string): string | null {
  if (error === null) return null;
  const text = redactSecret(error, secret).replace(/\s+/g, " ").trim();
  return text.slice(0, BACKUP_ERROR_MAX) || null;
}

const ROW_SELECT = {
  id: true,
  trigger: true,
  status: true,
  createdAt: true,
  startedAt: true,
  finishedAt: true,
  sizeBytes: true,
  fileName: true,
  error: true,
} as const;

type BackupRecord = Prisma.BackupGetPayload<{ select: typeof ROW_SELECT }>;

function toRow(b: BackupRecord, secret: string): BackupRow {
  return {
    id: b.id,
    trigger: b.trigger,
    status: b.status,
    createdAt: b.createdAt.toISOString(),
    startedAt: b.startedAt?.toISOString() ?? null,
    finishedAt: b.finishedAt?.toISOString() ?? null,
    durationMs: b.startedAt && b.finishedAt ? b.finishedAt.getTime() - b.startedAt.getTime() : null,
    sizeBytes: b.sizeBytes === null ? null : Number(b.sizeBytes),
    fileName: b.fileName,
    error: publicBackupError(b.error, secret),
  };
}

// Lecture seule : ne cree jamais la ligne des reglages.
async function ftpSecret(): Promise<string> {
  return (await getBackupSettings())?.ftpPassword ?? "";
}

export async function listBackups(params: { page: number; pageSize: number }): Promise<BackupListResult> {
  const secret = await ftpSecret();
  const result = await paginate(
    params,
    () => prisma.backup.count(),
    ({ skip, take }) =>
      prisma.backup.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take, select: ROW_SELECT }),
  );
  return {
    backups: result.rows.map((b) => toRow(b, secret)),
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    totalPages: result.totalPages,
  };
}

// Forme exposee d'une ligne deja creee (route de creation).
export async function getBackupRow(id: string): Promise<BackupRow | null> {
  const found = await prisma.backup.findUnique({ where: { id }, select: ROW_SELECT });
  return found ? toRow(found, await ftpSecret()) : null;
}
