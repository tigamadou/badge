import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import type { Readable } from "node:stream";
import tar from "tar-stream";

vi.mock("@/lib/storage", () => ({
  listPrefix: vi.fn(async () => [{ key: "a/b.png", size: 3 }]),
  getFile: vi.fn(async () => ({ body: Buffer.from("abc"), contentType: "image/png" })),
}));

import { defaultArchiveDeps, createBackupArchive, isUnsafeKey, type ArchiveManifest } from "../archive";
import { makeArchiveDeps, type FakeObject } from "./helpers-execution";

let dir: string;
let dumpFile: string;
const dump = randomBytes(1000);
const now = new Date("2026-12-05T10:00:00Z");

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "archive-test-"));
  dumpFile = path.join(dir, "database.sql.gz");
  await writeFile(dumpFile, dump);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

async function extract(stream: Readable, slow = false): Promise<Map<string, Buffer>> {
  const files = new Map<string, Buffer>();
  const ex = tar.extract();
  const done = new Promise<void>((resolve, reject) => {
    ex.on("entry", (header, entryStream, next) => {
      const chunks: Buffer[] = [];
      entryStream.on("data", (c: unknown) => chunks.push(c as Buffer));
      entryStream.on("end", async () => {
        files.set(header.name, Buffer.concat(chunks));
        if (slow) await new Promise((r) => setTimeout(r, 5));
        next();
      });
      entryStream.on("error", reject);
    });
    ex.on("finish", resolve);
    ex.on("error", reject);
    stream.on("error", reject);
  });
  stream.pipe(ex);
  await done;
  return files;
}

const objects: FakeObject[] = [
  { key: "photos/vide.png", body: Buffer.alloc(0) },
  { key: "docs/gros.bin", body: randomBytes(3 * 1024 * 1024) },
  { key: "a.txt", body: Buffer.from("bonjour") },
];

describe("createBackupArchive", () => {
  it("contient le dump, les objets octet pour octet et le manifeste en dernier", async () => {
    const { stream, result } = createBackupArchive({ dumpFile, now, appVersion: "9.9.9", deps: makeArchiveDeps(objects) });
    const files = await extract(stream);
    expect(await result).toEqual({ objectCount: 3, objectBytes: 3 * 1024 * 1024 + 7 });
    expect([...files.keys()].at(-1)).toBe("manifest.json");
    expect(files.get("database.sql.gz")!.equals(dump)).toBe(true);
    for (const o of objects) expect(files.get(`objects/${o.key}`)!.equals(o.body)).toBe(true);
    const manifest = JSON.parse(files.get("manifest.json")!.toString()) as ArchiveManifest;
    expect(manifest).toMatchObject({
      createdAt: now.toISOString(),
      appVersion: "9.9.9",
      database: { file: "database.sql.gz", bytes: 1000 },
      objectCount: 3,
    });
    expect(manifest.objects).toHaveLength(3);
  });

  it("un objet disparu est ignore et absent du manifeste", async () => {
    const { stream, result } = createBackupArchive({
      dumpFile, now, appVersion: "1", deps: makeArchiveDeps(objects, { missing: ["a.txt"] }),
    });
    const files = await extract(stream);
    expect((await result).objectCount).toBe(2);
    expect(files.has("objects/a.txt")).toBe(false);
    expect(JSON.parse(files.get("manifest.json")!.toString()).objects.map((o: { key: string }) => o.key)).not.toContain("a.txt");
  });

  it("autre erreur de lecture : le flux et le resultat echouent", async () => {
    const { stream, result } = createBackupArchive({
      dumpFile, now, appVersion: "1", deps: makeArchiveDeps(objects, { fail: { "a.txt": new Error("boom") } }),
    });
    await expect(extract(stream)).rejects.toThrow();
    await expect(result).rejects.toThrow("boom");
  });

  it.each([
    ["NotFound", Object.assign(new Error("x"), { name: "NotFound" })],
    ["404 sans nom", Object.assign(new Error("x"), { $metadata: { httpStatusCode: 404 } })],
  ])("objet disparu signale par %s : ignore", async (_label, error) => {
    const { stream, result } = createBackupArchive({
      dumpFile, now, appVersion: "1", deps: makeArchiveDeps(objects, { fail: { "a.txt": error } }),
    });
    await extract(stream);
    expect((await result).objectCount).toBe(2);
  });

  it("rejet qui n'est pas une Error : le flux echoue quand meme", async () => {
    const deps = makeArchiveDeps(objects);
    deps.readObject = async () => {
      throw "texte";
    };
    const { stream, result } = createBackupArchive({ dumpFile, now, appVersion: "1", deps });
    await expect(extract(stream)).rejects.toThrow("texte");
    await expect(result).rejects.toBe("texte");
  });

  it("annulation pendant la lecture des objets : le resultat echoue, sans lire tout le bucket", async () => {
    const ctrl = new AbortController();
    const deps = makeArchiveDeps(objects);
    const read = deps.readObject;
    const reads: string[] = [];
    deps.readObject = async (key) => {
      reads.push(key);
      ctrl.abort();
      return read(key);
    };
    const { stream, result } = createBackupArchive({ dumpFile, now, appVersion: "1", signal: ctrl.signal, deps });
    stream.on("error", () => undefined);
    await expect(result).rejects.toThrow();
    expect(reads).toHaveLength(1);
  });

  it("cle dangereuse refusee", async () => {
    const bad = [{ key: "../etc/passwd", body: Buffer.from("x") }];
    const { stream, result } = createBackupArchive({ dumpFile, now, appVersion: "1", deps: makeArchiveDeps(bad) });
    await expect(extract(stream)).rejects.toThrow();
    await expect(result).rejects.toThrow("refusée");
    expect(isUnsafeKey("/abs")).toBe(true);
    expect(isUnsafeKey("a/../b")).toBe(true);
    expect(isUnsafeKey("a..b/c.png")).toBe(false);
  });

  it("signal annule : flux detruit", async () => {
    const ctrl = new AbortController();
    const { stream, result } = createBackupArchive({
      dumpFile, now, appVersion: "1", signal: ctrl.signal, deps: makeArchiveDeps(objects),
    });
    const closed = new Promise((r) => stream.once("close", r));
    stream.on("error", () => undefined);
    ctrl.abort();
    await closed;
    expect(stream.destroyed).toBe(true);
    await result.catch(() => undefined);
  });

  it("flux ferme par le consommateur : l'archive s'arrete", async () => {
    const { stream, result } = createBackupArchive({ dumpFile, now, appVersion: "1", deps: makeArchiveDeps(objects) });
    stream.on("error", () => undefined);
    stream.destroy();
    await expect(result).rejects.toThrow();
  });

  it("bucket vide : dump et manifeste seulement", async () => {
    const { stream, result } = createBackupArchive({ dumpFile, now, appVersion: "1", deps: makeArchiveDeps([]) });
    const files = await extract(stream);
    expect([...files.keys()]).toEqual(["database.sql.gz", "manifest.json"]);
    expect(await result).toEqual({ objectCount: 0, objectBytes: 0 });
  });

  it("consommation lente : tout arrive intact", async () => {
    const { stream } = createBackupArchive({ dumpFile, now, appVersion: "1", deps: makeArchiveDeps(objects) });
    const files = await extract(stream, true);
    expect(files.get("objects/docs/gros.bin")!.equals(objects[1].body)).toBe(true);
  });

  it("dump illisible : echec", async () => {
    const { stream, result } = createBackupArchive({ dumpFile: path.join(dir, "absent"), now, appVersion: "1", deps: makeArchiveDeps([]) });
    stream.on("error", () => undefined);
    await expect(result).rejects.toThrow();
  });
});

describe("defaultArchiveDeps", () => {
  it("liste le bucket entier et lit le corps", async () => {
    const storage = await import("@/lib/storage");
    expect(await defaultArchiveDeps.listObjects()).toEqual([{ key: "a/b.png", size: 3 }]);
    expect(storage.listPrefix).toHaveBeenCalledWith("");
    expect((await defaultArchiveDeps.readObject("a/b.png")).toString()).toBe("abc");
  });
});
