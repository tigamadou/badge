import { describe, it, expect, afterEach, vi } from "vitest";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

vi.setConfig({ testTimeout: 120_000 });

const ROOT = path.resolve(__dirname, "../..");
const SCRIPT = path.resolve(__dirname, "../db/etat-base.mjs");

const created: string[] = [];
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

function run(env: Record<string, string>) {
  return spawnSync("node", [SCRIPT], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

afterEach(async () => {
  while (created.length) await dropDb(created.pop() as string);
});

describe("etat-base.mjs", () => {
  it("classe une base creee et vide en vide", async () => {
    const url = scratchUrl("etat_vide");
    await createDb(url);
    const r = run({ DATABASE_URL: url });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe("vide");
  });

  it("classe une base sans _prisma_migrations en sans-historique", async () => {
    const url = scratchUrl("etat_legacy");
    await createDb(url);
    legacyBase(url);
    const r = run({ DATABASE_URL: url });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe("sans-historique");
  });

  it("classe une base avec _prisma_migrations en migree", async () => {
    const url = scratchUrl("etat_migree");
    await createDb(url);
    legacyBase(url);
    sql(url, "CREATE TABLE _prisma_migrations (id INT)");
    const r = run({ DATABASE_URL: url });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe("migree");
  });

  it("classe une base avec _prisma_migrations seule en migree", async () => {
    const url = scratchUrl("etat_seule");
    await createDb(url);
    sql(url, "CREATE TABLE _prisma_migrations (id INT)");
    const r = run({ DATABASE_URL: url });
    expect(r.status).toBe(0);
    expect(r.stdout.trim()).toBe("migree");
  });

  it("sort en 1 avec un message si la base est injoignable", () => {
    const r = run({ DATABASE_URL: "mysql://root:x@127.0.0.1:1/x" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("migrer : impossible de lire l'état de la base.");
  });
});
