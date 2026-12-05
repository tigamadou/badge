// Restauration locale d'une archive de sauvegarde : objets d'abord, base ensuite (un echec laisse la base
// intacte). A lancer par `make restore-backup FILE=<archive>` ; destructif, jamais sur un serveur.
import { spawn } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import tar from "tar-stream";
import { parseDatabaseUrl, scrubSecrets, writeMysqlDefaultsFile } from "../../src/lib/backups/dump";
import { isUnsafeKey, type ArchiveManifest } from "../../src/lib/backups/archive";
import { uploadFile } from "../../src/lib/storage";

const MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
};
const mimeFor = (key: string) => MIME[path.extname(key).toLowerCase()] ?? "application/octet-stream";

async function readAll(stream: AsyncIterable<unknown>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Uint8Array));
  return Buffer.concat(chunks);
}

async function importDump(dumpFile: string, tmpDir: string): Promise<void> {
  const creds = parseDatabaseUrl(process.env.DATABASE_URL ?? "");
  // Restauration locale uniquement : le MySQL du conteneur dev presente un certificat auto-signe.
  const defaults = await writeMysqlDefaultsFile(tmpDir, { ...creds, acceptInvalidCerts: true });
  const child = spawn("mysql", [`--defaults-extra-file=${defaults}`, creds.database], {
    stdio: ["pipe", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (c: Buffer) => {
    stderr = (stderr + c.toString()).slice(0, 4000);
  });
  const exited = new Promise<number | null>((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });
  await pipeline(createReadStream(dumpFile), createGunzip(), child.stdin);
  const code = await exited;
  if (code !== 0) throw new Error(`import mysql échoué (code ${code}) : ${scrubSecrets(stderr, [creds.password])}`);
}

async function main(): Promise<void> {
  const file = process.argv[2];
  if (!file) throw new Error("Usage : yarn tsx scripts/backups/restore.ts <archive.tar>");
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "badge-restore-"));
  try {
    const dumpFile = path.join(tmpDir, "database.sql.gz");
    let restored = 0;
    let manifest: ArchiveManifest | null = null;
    const extract = tar.extract();
    const done = new Promise<void>((resolve, reject) => {
      extract.on("finish", resolve);
      extract.on("error", reject);
    });
    extract.on("entry", (header, stream, next) => {
      (async () => {
        if (header.name === "database.sql.gz") {
          await pipeline(stream, createWriteStream(dumpFile));
        } else if (header.name === "manifest.json") {
          manifest = JSON.parse((await readAll(stream)).toString()) as ArchiveManifest;
        } else if (header.name.startsWith("objects/")) {
          const key = header.name.slice("objects/".length);
          if (isUnsafeKey(key)) throw new Error(`clé d'objet refusée : ${key}`);
          await uploadFile(key, await readAll(stream), mimeFor(key));
          restored += 1;
        } else {
          stream.resume();
        }
      })().then(() => next(), (err) => extract.destroy(err instanceof Error ? err : new Error(String(err))));
    });
    createReadStream(file).on("error", (e) => extract.destroy(e)).pipe(extract);
    await done;

    const m = manifest as ArchiveManifest | null;
    if (!m) throw new Error("archive incomplète : manifest.json absent");
    if (restored !== m.objectCount) {
      throw new Error(`objets restaurés : ${restored}, attendus : ${m.objectCount}`);
    }
    await importDump(dumpFile, tmpDir);
    console.log(`Restauration terminée : base importée, ${restored} objet(s) restauré(s).`);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Restauration échouée :", err instanceof Error ? err.message : err);
  process.exit(1);
});
