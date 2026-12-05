import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { chmod, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { DumpError, dumpDatabase, parseDatabaseUrl, scrubSecrets, writeMysqlDefaultsFile } from "../dump";

const fixture = path.join(__dirname, "fake-mysqldump.cjs");
const PASSWORD = "p@ss/w0rd secret";
const url = `mysql://root:${encodeURIComponent(PASSWORD)}@db.local:3307/badge_x`;
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "dump-test-"));
});
afterEach(async () => {
  delete process.env.FAKE_DUMP_MODE;
  delete process.env.FAKE_DUMP_REPORT;
  delete process.env.FAKE_DUMP_LEAK;
  await rm(dir, { recursive: true, force: true });
});

const run = (extra: Partial<Parameters<typeof dumpDatabase>[0]> = {}) =>
  dumpDatabase({ outFile: path.join(dir, "out.sql.gz"), tmpDir: dir, databaseUrl: url, command: process.execPath, args: [fixture], ...extra });

describe("dumpDatabase", () => {
  it("produit un SQL compresse, sans mot de passe en argument, fichier 0600 supprime ensuite", async () => {
    process.env.FAKE_DUMP_REPORT = path.join(dir, "report.json");
    const { bytes } = await run();
    expect(bytes).toBe((await stat(path.join(dir, "out.sql.gz"))).size);
    expect(gunzipSync(readFileSync(path.join(dir, "out.sql.gz"))).toString()).toContain("CREATE TABLE");
    const report = JSON.parse(readFileSync(process.env.FAKE_DUMP_REPORT, "utf8"));
    expect(report.args.join(" ")).not.toContain(PASSWORD);
    expect(report.args.join(" ")).not.toContain("secret");
    expect(report.args.some((a: string) => a.startsWith("-p"))).toBe(false);
    expect(report.args).toContain("badge_x");
    expect(report.fileMode).toBe("600");
    expect(report.fileContent).toContain("port=3307");
    expect(report.fileContent).not.toContain("ssl-verify-server-cert");
    expect(readdirSync(dir).filter((f) => f.startsWith("cred-"))).toEqual([]);
  });

  it("echec du binaire : erreur nettoyee, fichier d'identifiants supprime", async () => {
    process.env.FAKE_DUMP_MODE = "fail";
    process.env.FAKE_DUMP_LEAK = PASSWORD;
    const err = await run().catch((e) => e);
    expect(err).toBeInstanceOf(DumpError);
    expect(err.message).toContain("code 2");
    expect(err.message).not.toContain(PASSWORD);
    expect(err.message).toContain("***");
    expect(readdirSync(dir).filter((f) => f.startsWith("cred-"))).toEqual([]);
  });

  it("binaire inexistant : erreur nettoyee", async () => {
    const err = await run({ command: "/nonexistent/mysqldump", args: [] }).catch((e) => e);
    expect(err).toBeInstanceOf(DumpError);
    expect(err.message).toContain("ENOENT");
  });

  it("URL absente ou invalide", async () => {
    await expect(run({ databaseUrl: "pas une url" })).rejects.toThrow("DATABASE_URL");
    const saved = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      await expect(run({ databaseUrl: undefined })).rejects.toThrow("DATABASE_URL");
    } finally {
      process.env.DATABASE_URL = saved;
    }
  });

  it("sans commande ni arguments : lance `mysqldump` du PATH", async () => {
    const bin = path.join(dir, "bin");
    await mkdtemp(path.join(dir, "x-"));
    const { mkdir } = await import("node:fs/promises");
    await mkdir(bin);
    await writeFile(path.join(bin, "mysqldump"), `#!/bin/sh\nexec "${process.execPath}" "${fixture}" "$@"\n`);
    await chmod(path.join(bin, "mysqldump"), 0o755);
    const savedPath = process.env.PATH;
    process.env.PATH = `${bin}:${savedPath}`;
    try {
      const { bytes } = await dumpDatabase({ outFile: path.join(dir, "d.sql.gz"), tmpDir: dir, databaseUrl: url });
      expect(bytes).toBeGreaterThan(0);
    } finally {
      process.env.PATH = savedPath;
    }
  });

  it("utilise DATABASE_URL par defaut", async () => {
    process.env.FAKE_DUMP_REPORT = path.join(dir, "report.json");
    await run({ databaseUrl: undefined });
    expect(existsSync(process.env.FAKE_DUMP_REPORT)).toBe(true);
  });
});

describe("parseDatabaseUrl", () => {
  it("decode le mot de passe et applique le port par defaut", () => {
    expect(parseDatabaseUrl(url)).toEqual({ host: "db.local", port: "3307", user: "root", password: PASSWORD, database: "badge_x", acceptInvalidCerts: false });
    expect(parseDatabaseUrl("mysql://u:p@h/db").port).toBe("3306");
    expect(parseDatabaseUrl("mysql://u:p@h/db?sslaccept=accept_invalid_certs").acceptInvalidCerts).toBe(true);
  });
});

describe("writeMysqlDefaultsFile", () => {
  it("echappe guillemets et antislashs, mode 0600", async () => {
    const f = await writeMysqlDefaultsFile(dir, { host: "h", port: "1", user: "u", password: 'a"b\\c', database: "d", acceptInvalidCerts: true });
    expect(readFileSync(f, "utf8")).toContain('password="a\\"b\\\\c"');
    expect(readFileSync(f, "utf8")).toContain("ssl-verify-server-cert=0");
    expect((await stat(f)).mode & 0o777).toBe(0o600);
  });
});

describe("scrubSecrets", () => {
  it("remplace toutes les occurrences, ignore les secrets vides, gere l'encodage URL", () => {
    expect(scrubSecrets("a SEC b SEC", ["SEC", ""])).toBe("a *** b ***");
    expect(scrubSecrets("x p%40ss y", ["p@ss"])).toBe("x *** y");
  });
});
