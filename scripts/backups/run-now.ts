// Outil de developpement : cree une sauvegarde MANUAL, l'execute dans ce processus (vrais mysqldump, bucket
// et FTP des reglages), puis telecharge l'archive dans backups/<fichier> pour tester la restauration.
import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { prisma } from "../../src/lib/prisma";
import { requestBackup } from "../../src/lib/backups/backups";
import { claimBackup, defaultRunDeps, runBackup } from "../../src/lib/backups/run-backup";
import { connectBackupFtp } from "../../src/lib/backups/ftp";
import { getBackupSettings } from "../../src/lib/backups/settings";

async function main(): Promise<void> {
  const requested = await requestBackup({ trigger: "MANUAL" });
  const claimed = await claimBackup({ workerId: "run-now", now: new Date() });
  if (!claimed || claimed.id !== requested.id) throw new Error("une autre sauvegarde est en attente");
  const outcome = await runBackup(claimed.id, "run-now", defaultRunDeps);
  const row = await prisma.backup.findUniqueOrThrow({ where: { id: claimed.id } });
  if (outcome !== "DONE" || !row.fileName) throw new Error(`sauvegarde ${outcome} : ${row.error ?? "sans détail"}`);

  const settings = await getBackupSettings();
  if (!settings) throw new Error("réglages absents");
  const ftp = await connectBackupFtp(settings);
  try {
    await mkdir("backups", { recursive: true });
    const stream = await ftp.download(row.fileName);
    await pipeline(stream, createWriteStream(`backups/${row.fileName}`));
  } finally {
    await ftp.close();
  }
  console.log(`Archive : backups/${row.fileName} (${row.objectCount} objet(s))`);
}

main()
  .catch((err) => {
    console.error("run-now échoué :", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
