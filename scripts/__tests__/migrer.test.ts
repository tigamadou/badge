import { describe, it, expect, afterEach, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

vi.setConfig({ testTimeout: 120_000 });

const ROOT = path.resolve(__dirname, "../..");
const SCRIPT = path.resolve(__dirname, "../db/migrer.sh");
const BASE = "20261203120000_base";
const MIGRATIONS = readdirSync(path.join(ROOT, "prisma/migrations"), { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const created: string[] = [];
const tmpDirs: string[] = [];
let admin: PrismaClient | undefined;

function adminClient() {
  admin ??= new PrismaClient();
  return admin;
}

function scratchUrl(suffix: string) {
  const url = new URL(process.env.DATABASE_URL as string);
  const base = url.pathname.slice(1).replace(/_test$/, "");
  url.pathname = `/${base}_migrer_${suffix}_${process.pid}_test`;
  return url.toString();
}

function dbName(url: string) {
  return new URL(url).pathname.slice(1);
}

async function createDb(url: string) {
  const name = dbName(url);
  if (!name.endsWith("_test")) throw new Error(`base refusee : ${name}`);
  await adminClient().$executeRawUnsafe(`DROP DATABASE IF EXISTS \`${name}\``);
  await adminClient().$executeRawUnsafe(`CREATE DATABASE \`${name}\``);
  created.push(url);
}

async function dropDb(url: string) {
  const name = dbName(url);
  if (!name.endsWith("_test")) throw new Error(`base refusee : ${name}`);
  await adminClient().$executeRawUnsafe(`DROP DATABASE IF EXISTS \`${name}\``);
}

function prisma(args: string[], input?: string) {
  return spawnSync("npx", ["prisma", ...args], { cwd: ROOT, encoding: "utf8", input });
}

function sql(url: string, statement: string) {
  const r = prisma(["db", "execute", "--url", url, "--stdin"], statement);
  if (r.status !== 0) throw new Error(`db execute : ${r.stderr}${r.stdout}`);
}

function legacyBase(url: string) {
  const diff = prisma([
    "migrate",
    "diff",
    "--from-empty",
    "--to-schema-datamodel",
    "prisma/schema.prisma",
    "--script",
  ]);
  if (diff.status !== 0) throw new Error(`migrate diff : ${diff.stderr}`);
  sql(url, diff.stdout);
}

function sameAsSchema(url: string, schema = "prisma/schema.prisma") {
  return prisma([
    "migrate",
    "diff",
    "--from-url",
    url,
    "--to-schema-datamodel",
    schema,
    "--exit-code",
  ]).status;
}

async function query<T>(url: string, statement: string): Promise<T[]> {
  const client = new PrismaClient({ datasourceUrl: url });
  try {
    return (await client.$queryRawUnsafe(statement)) as T[];
  } finally {
    await client.$disconnect();
  }
}

async function count(url: string, table: string) {
  const rows = await query<{ n: bigint }>(url, `SELECT COUNT(*) AS n FROM \`${table}\``);
  return Number(rows[0].n);
}

async function hasMigrationTable(url: string) {
  const rows = await query<{ n: bigint }>(
    url,
    "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = '_prisma_migrations'",
  );
  return Number(rows[0].n) > 0;
}

function run(args: string[], env: Record<string, string | undefined>) {
  const merged: Record<string, string | undefined> = { ...process.env, ...env };
  for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k];
  return spawnSync("sh", [SCRIPT, ...args], {
    cwd: ROOT,
    encoding: "utf8",
    env: merged as NodeJS.ProcessEnv,
  });
}

function tmpPrisma(extra: Record<string, string> = {}, withoutBase = false, baseOnly = false) {
  const dir = mkdtempSync(path.join(tmpdir(), "migrer-"));
  tmpDirs.push(dir);
  cpSync(path.join(ROOT, "prisma"), path.join(dir, "prisma"), { recursive: true });
  if (baseOnly) {
    for (const name of MIGRATIONS) {
      if (name !== BASE) rmSync(path.join(dir, "prisma/migrations", name), { recursive: true });
    }
  }
  if (withoutBase) rmSync(path.join(dir, "prisma/migrations", BASE), { recursive: true });
  for (const [name, content] of Object.entries(extra)) {
    mkdirSync(path.join(dir, "prisma/migrations", name), { recursive: true });
    writeFileSync(path.join(dir, "prisma/migrations", name, "migration.sql"), content);
  }
  return path.join(dir, "prisma/schema.prisma");
}

function fakePrisma(body: string) {
  const dir = mkdtempSync(path.join(tmpdir(), "migrer-fake-"));
  tmpDirs.push(dir);
  const file = path.join(dir, "prisma");
  writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return file;
}

afterEach(async () => {
  while (created.length) await dropDb(created.pop() as string);
  while (tmpDirs.length) rmSync(tmpDirs.pop() as string, { recursive: true, force: true });
});

describe("migrer.sh", () => {
  it("applique les migrations sur une base vide", async () => {
    const url = scratchUrl("vide");
    await createDb(url);
    const r = run([], { DATABASE_URL: url });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("migrer : base vide, application des migrations.");
    const rows = await query<{ migration_name: string }>(
      url,
      "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name",
    );
    expect(rows.map((x) => x.migration_name)).toEqual(MIGRATIONS);
    expect(sameAsSchema(url)).toBe(0);
  });

  it("bascule une base existante sans perte puis reste idempotent", async () => {
    const url = scratchUrl("bascule");
    await createDb(url);
    legacyBase(url);
    sql(
      url,
      "INSERT INTO BlockedEmail (id, email, createdAt) VALUES ('t1', 'a@example.test', NOW(3))",
    );

    const schema = tmpPrisma({}, false, true);
    const r = run([], { DATABASE_URL: url, MIGRER_SCHEMA: schema });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(
      "migrer : base existante sans historique de migrations, vérification du schéma avant bascule.",
    );
    expect(r.stdout).toContain(`migrer : schéma conforme, migration de base ${BASE} marquée appliquée.`);
    expect(await count(url, "BlockedEmail")).toBe(1);
    const rows = await query<{ migration_name: string; finished_at: Date | null }>(
      url,
      "SELECT migration_name, finished_at FROM _prisma_migrations",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].migration_name).toBe(BASE);
    expect(rows[0].finished_at).not.toBeNull();

    const again = run([], { DATABASE_URL: url, MIGRER_SCHEMA: schema });
    expect(again.status).toBe(0);
    expect(again.stdout).toContain(
      "migrer : base déjà suivie par Prisma, application des migrations en attente.",
    );
    expect(await count(url, "_prisma_migrations")).toBe(1);
    expect(await count(url, "BlockedEmail")).toBe(1);
  });

  it("refuse une divergence de schema (code 3) sans rien marquer", async () => {
    const url = scratchUrl("diverge");
    await createDb(url);
    legacyBase(url);
    sql(url, "ALTER TABLE BlockedEmail ADD COLUMN extra INT NULL");

    const r = run([], { DATABASE_URL: url, MIGRER_SCHEMA: tmpPrisma({}, false, true) });
    expect(r.status).toBe(3);
    expect(r.stderr).toContain(
      "migrer : le schéma de la base diffère de prisma/schema.prisma. Aucune modification n'a été faite ; le développeur doit trancher.",
    );
    expect(await hasMigrationTable(url)).toBe(false);
    const cols = await query<{ n: bigint }>(
      url,
      "SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'BlockedEmail' AND column_name = 'extra'",
    );
    expect(Number(cols[0].n)).toBe(1);
    expect(run(["--etat"], { DATABASE_URL: url }).stdout.trim()).toBe("sans-historique");
  });

  it("refuse la bascule si d'autres migrations existent (code 4)", async () => {
    const url = scratchUrl("trop");
    await createDb(url);
    legacyBase(url);
    const schema = tmpPrisma({ "20261204000000_autre": "SELECT 1;\n" }, false, true);

    const r = run([], { DATABASE_URL: url, MIGRER_SCHEMA: schema });
    expect(r.status).toBe(4);
    expect(r.stderr).toContain("migrer : bascule refusée, prisma/migrations contient d'autres migrations");
    expect(r.stderr).toContain("20261204000000_autre");
    expect(r.stderr).toContain("Aucune modification n'a été faite.");
    expect(await hasMigrationTable(url)).toBe(false);
  });

  it("applique une migration en plus sur une base deja migree", async () => {
    const url = scratchUrl("plus");
    await createDb(url);
    const base = tmpPrisma({}, false, true);
    expect(run([], { DATABASE_URL: url, MIGRER_SCHEMA: base }).status).toBe(0);
    const schema = tmpPrisma({ "20261204000000_autre": "CREATE TABLE autre_t (id INT);\n" }, false, true);

    const r = run([], { DATABASE_URL: url, MIGRER_SCHEMA: schema });
    expect(r.status).toBe(0);
    expect(r.stdout).toContain("migrer : migrations appliquées.");
    expect(await count(url, "_prisma_migrations")).toBe(2);
  });

  it("sort en 1 si migrate deploy echoue, sans reinitialiser la base", async () => {
    const url = scratchUrl("casse");
    await createDb(url);
    expect(run([], { DATABASE_URL: url }).status).toBe(0);
    const schema = tmpPrisma({ "20261204000001_casse": "CE N'EST PAS DU SQL;\n" });

    const r = run([], { DATABASE_URL: url, MIGRER_SCHEMA: schema });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("migrer : échec de l'application des migrations.");
    const done = await query<{ migration_name: string }>(
      url,
      `SELECT migration_name FROM _prisma_migrations WHERE migration_name = '${BASE}' AND finished_at IS NOT NULL`,
    );
    expect(done).toHaveLength(1);
    expect(await count(url, "User")).toBe(0);
  });

  it("sort en 1 si le marquage de la migration de base echoue", async () => {
    const url = scratchUrl("marque");
    await createDb(url);
    legacyBase(url);
    const r = run([], {
      DATABASE_URL: url,
      MIGRER_SCHEMA: tmpPrisma({}, false, true),
      MIGRER_PRISMA: fakePrisma('case "$*" in *diff*) exit 0;; *) exit 1;; esac'),
    });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("migrer : échec du marquage de la migration de base.");
  });

  it("sort en 1 si la comparaison du schema est impossible", async () => {
    const url = scratchUrl("cmp");
    await createDb(url);
    legacyBase(url);
    const r = run([], { DATABASE_URL: url, MIGRER_SCHEMA: tmpPrisma({}, false, true), MIGRER_PRISMA: fakePrisma("exit 1") });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("migrer : impossible de comparer le schéma de la base.");
    expect(await hasMigrationTable(url)).toBe(false);
  });

  it("detecte les erreurs de configuration (code 2)", async () => {
    const url = scratchUrl("conf");
    await createDb(url);

    const noUrl = run([], { DATABASE_URL: undefined });
    expect(noUrl.status).toBe(2);
    expect(noUrl.stderr).toContain("migrer : DATABASE_URL est absente.");

    const opt = run(["--zzz"], { DATABASE_URL: url });
    expect(opt.status).toBe(2);
    expect(opt.stderr).toContain("migrer : option inconnue : --zzz.");

    const missing = path.join(tmpdir(), "inexistant", "schema.prisma");
    const noSchema = run([], { DATABASE_URL: url, MIGRER_SCHEMA: missing });
    expect(noSchema.status).toBe(2);
    expect(noSchema.stderr).toContain(`migrer : schéma introuvable : ${missing}.`);

    const schema = tmpPrisma({}, true);
    const noBase = run([], { DATABASE_URL: url, MIGRER_SCHEMA: schema });
    expect(noBase.status).toBe(2);
    expect(noBase.stderr).toContain(
      `migrer : migration de base introuvable : ${path.join(path.dirname(schema), "migrations", BASE, "migration.sql")}.`,
    );
    expect(await hasMigrationTable(url)).toBe(false);
  });

  it("--etat affiche l'etat sans rien ecrire", async () => {
    const url = scratchUrl("etat");
    await createDb(url);
    expect(run(["--etat"], { DATABASE_URL: url }).stdout.trim()).toBe("vide");
    legacyBase(url);
    const r = run(["--etat"], { DATABASE_URL: url });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe("sans-historique");
    expect(run(["--etat"], { DATABASE_URL: url }).stdout.trim()).toBe("sans-historique");
    expect(await hasMigrationTable(url)).toBe(false);
    expect(run([], { DATABASE_URL: url, MIGRER_SCHEMA: tmpPrisma({}, false, true) }).status).toBe(0);
    expect(run(["--etat"], { DATABASE_URL: url }).stdout.trim()).toBe("migree");
  });

  it("sort en 1 si la base est inaccessible", () => {
    const r = run([], { DATABASE_URL: "mysql://root:x@127.0.0.1:1/x" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("migrer : impossible de lire l'état de la base.");
  });

  it("ne contient aucune commande destructive", () => {
    const text = readFileSync(SCRIPT, "utf8");
    for (const interdit of ["db push", "--accept-data-loss", "--force-reset", "migrate reset"]) {
      expect(text).not.toContain(interdit);
    }
  });
});
