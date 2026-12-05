// Archive tar en flux : dump compresse, objets du bucket (un par un, jamais sur disque), manifest.json en dernier.
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { promisify } from "node:util";
import { PassThrough, type Readable } from "node:stream";
import tar, { type Header } from "tar-stream";
import { getFile, listPrefix } from "@/lib/storage";

type EntryHeader = Partial<Header> & Pick<Header, "name">;

export type ArchiveDeps = {
  listObjects(): Promise<Array<{ key: string; size: number }>>;
  readObject(key: string): Promise<Buffer>;
};

export const defaultArchiveDeps: ArchiveDeps = {
  listObjects: () => listPrefix(""),
  async readObject(key) {
    return (await getFile(key)).body;
  },
};

export type ArchiveManifest = {
  createdAt: string;
  appVersion: string;
  database: { file: string; bytes: number };
  objectCount: number;
  objectBytes: number;
  objects: Array<{ key: string; size: number }>;
};

export const ARCHIVE_DB_FILE = "database.sql.gz";

export function isUnsafeKey(key: string): boolean {
  return key.startsWith("/") || key.split("/").includes("..");
}

function isMissingObject(err: unknown): boolean {
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number } } | null;
  return e?.name === "NoSuchKey" || e?.name === "NotFound" || e?.$metadata?.httpStatusCode === 404;
}

export function createBackupArchive(opts: {
  dumpFile: string;
  now: Date;
  appVersion: string;
  deps?: ArchiveDeps;
  signal?: AbortSignal;
}): { stream: Readable; result: Promise<{ objectCount: number; objectBytes: number }> } {
  const deps = opts.deps ?? defaultArchiveDeps;
  const pack = tar.pack();
  const stream = new PassThrough();
  // Les erreurs sont portees par `result` et par `stream` : pas d'evenement non ecoute sur le packer.
  pack.on("error", () => undefined);
  pack.pipe(stream);
  let destroyed = false;
  const destroy = (err: Error) => {
    if (destroyed) return;
    destroyed = true;
    pack.destroy(err);
    stream.destroy(err);
  };
  stream.once("close", () => destroy(new Error("archive fermée")));
  opts.signal?.addEventListener("abort", () => destroy(new Error("archive annulée")), { once: true });

  type EntryCallback = (err?: Error | null) => void;
  const entryWithBody = promisify((header: EntryHeader, body: Buffer, cb: EntryCallback) => {
    pack.entry(header, body, cb);
  });
  const addBuffer = (name: string, body: Buffer) => entryWithBody({ name, size: body.length }, body);

  // Le callback de l'entree n'est appele qu'une fois le contenu ecrit : contre-pression respectee.
  const entryWithStream = promisify((header: EntryHeader, source: Readable, cb: EntryCallback) => {
    source.once("error", cb);
    source.pipe(pack.entry(header, cb));
  });
  const addDump = async () => {
    const size = (await stat(opts.dumpFile)).size;
    await entryWithStream({ name: ARCHIVE_DB_FILE, size }, createReadStream(opts.dumpFile));
    return size;
  };

  const result = (async () => {
    const dumpBytes = await addDump();
    const listed = await deps.listObjects();
    const objects: Array<{ key: string; size: number }> = [];
    for (const { key } of listed) {
      if (isUnsafeKey(key)) throw new Error(`clé d'objet refusée : ${key}`);
      let body: Buffer;
      try {
        body = await deps.readObject(key);
      } catch (err) {
        if (isMissingObject(err)) continue;
        throw err;
      }
      await addBuffer(`objects/${key}`, body);
      objects.push({ key, size: body.length });
    }
    const objectBytes = objects.reduce((sum, o) => sum + o.size, 0);
    const manifest: ArchiveManifest = {
      createdAt: opts.now.toISOString(),
      appVersion: opts.appVersion,
      database: { file: ARCHIVE_DB_FILE, bytes: dumpBytes },
      objectCount: objects.length,
      objectBytes,
      objects,
    };
    await addBuffer("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2)));
    pack.finalize();
    return { objectCount: objects.length, objectBytes };
  })();
  result.catch((err: unknown) => destroy(err instanceof Error ? err : new Error(String(err))));
  return { stream, result };
}
