import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const ROOT = path.resolve(__dirname, "../..");
const SCRIPT = path.join(ROOT, "scripts/deploy/build-env.mjs");
const MANIFEST = path.join(ROOT, "deploy/env.manifest");

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "build-env-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function writeManifest(lines: string[]): string {
  const file = path.join(dir, "env.manifest");
  writeFileSync(file, ["# commentaire", "", ...lines].join("\n") + "\n");
  return file;
}

function run(
  env: string,
  secrets: Record<string, string>,
  vars: Record<string, string>,
  manifest = MANIFEST,
) {
  const out = path.join(dir, `.env.${env}`);
  const res = spawnSync("node", [SCRIPT, env, out, manifest], {
    env: { NODE_ENV: "test", PATH: process.env.PATH, SECRETS_JSON: JSON.stringify(secrets), VARS_JSON: JSON.stringify(vars) },
    encoding: "utf8",
  });
  const content = existsSync(out) ? readFileSync(out, "utf8") : null;
  return { status: res.status, output: `${res.stdout}${res.stderr}`, content, out };
}

const SMALL = [
  "DB_PASS    secret  required       all",
  "SITE_URL   var     required       all",
  "SMTP_HOST  var     required:prod  all",
  "NICKNAME   var     optional       all",
  "S3_ACCESS_KEY secret required all",
  "S3_SECRET_KEY secret required all",
  "ONLY_PROD  var     optional       prod",
];
const SECRETS = { DB_PASS: "s3cr3t-db-XYZ", S3_ACCESS_KEY: "ak-XYZ", S3_SECRET_KEY: "sk-XYZ" };
const VARS = { SITE_URL: "https://exemple.tld", SMTP_HOST: "smtp.exemple.tld", ONLY_PROD: "p" };

describe("build-env.mjs", () => {
  it("lit les secrets et les variables, dans l'ordre du manifeste, entre apostrophes", () => {
    const { status, content } = run("prod", SECRETS, VARS, writeManifest(SMALL));
    expect(status).toBe(0);
    expect(content).toBe(
      [
        "DB_PASS='s3cr3t-db-XYZ'",
        "SITE_URL='https://exemple.tld'",
        "SMTP_HOST='smtp.exemple.tld'",
        "NICKNAME=''",
        "S3_ACCESS_KEY='ak-XYZ'",
        "S3_SECRET_KEY='sk-XYZ'",
        "ONLY_PROD='p'",
        "RUSTFS_ACCESS_KEY='ak-XYZ'",
        "RUSTFS_SECRET_KEY='sk-XYZ'",
        "",
      ].join("\n"),
    );
  });

  it("ecrit le fichier en 600", () => {
    const { out } = run("prod", SECRETS, VARS, writeManifest(SMALL));
    expect(statSync(out).mode & 0o777).toBe(0o600);
  });

  it("ignore une valeur rangee du mauvais cote (secret declare, fourni en variable)", () => {
    const { status, output, content } = run(
      "prod",
      { S3_ACCESS_KEY: "a", S3_SECRET_KEY: "b" },
      { ...VARS, DB_PASS: "ne-doit-pas-servir" },
      writeManifest(SMALL),
    );
    expect(status).toBe(1);
    expect(output).toContain("DB_PASS");
    expect(output).not.toContain("ne-doit-pas-servir");
    expect(content).toBeNull();
  });

  it("respecte la colonne ENV", () => {
    const { content } = run("preprod", SECRETS, VARS, writeManifest(SMALL));
    expect(content).not.toContain("ONLY_PROD");
  });

  it("required:prod est facultatif hors prod", () => {
    const vars = { SITE_URL: "https://exemple.tld" };
    expect(run("preprod", SECRETS, vars, writeManifest(SMALL)).status).toBe(0);
    const prod = run("prod", SECRETS, vars, writeManifest(SMALL));
    expect(prod.status).toBe(1);
    expect(prod.output).toContain("SMTP_HOST");
  });

  it("cles obligatoires absentes ou vides : liste les noms, jamais les valeurs, aucun fichier", () => {
    const { status, output, content } = run(
      "prod",
      { S3_ACCESS_KEY: "ak-XYZ", S3_SECRET_KEY: "" },
      { SITE_URL: "https://exemple.tld", SMTP_HOST: "smtp.exemple.tld" },
      writeManifest(SMALL),
    );
    expect(status).toBe(1);
    expect(output).toContain("DB_PASS");
    expect(output).toContain("S3_SECRET_KEY");
    expect(output).not.toContain("ak-XYZ");
    expect(output).not.toContain("smtp.exemple.tld");
    expect(content).toBeNull();
  });

  it("refuse un retour a la ligne ou une apostrophe dans une valeur, en nommant la cle", () => {
    for (const bad of ["a\nb", "a\rb", "it's"]) {
      const { status, output, content } = run(
        "prod",
        { ...SECRETS, DB_PASS: bad },
        VARS,
        writeManifest(SMALL),
      );
      expect(status).toBe(1);
      expect(output).toContain("DB_PASS");
      expect(output).not.toContain(bad);
      expect(content).toBeNull();
    }
  });

  it("refuse une ligne de manifeste invalide", () => {
    for (const line of ["X secrets required all", "X secret maybe all", "X secret required staging", "X secret"]) {
      const { status, output } = run("prod", SECRETS, VARS, writeManifest([line]));
      expect(status).toBe(1);
      expect(output).toContain("manifeste");
    }
  });

  it("refuse une cle derivee declaree dans le manifeste, ou declaree deux fois", () => {
    expect(run("prod", SECRETS, VARS, writeManifest([...SMALL, "RUSTFS_ACCESS_KEY secret required all"])).status).toBe(1);
    expect(run("prod", SECRETS, VARS, writeManifest([...SMALL, "DB_PASS secret required all"])).status).toBe(1);
  });

  it("refuse un environnement inconnu ou des arguments manquants", () => {
    expect(run("staging", SECRETS, VARS, writeManifest(SMALL)).status).toBe(1);
    expect(spawnSync("node", [SCRIPT]).status).toBe(1);
  });

  it("refuse un JSON de secrets invalide sans l'afficher", () => {
    const res = spawnSync("node", [SCRIPT, "prod", path.join(dir, "out"), writeManifest(SMALL)], {
      env: { NODE_ENV: "test", PATH: process.env.PATH, SECRETS_JSON: "{pas-du-json-XYZ", VARS_JSON: "{}" },
      encoding: "utf8",
    });
    expect(res.status).toBe(1);
    expect(`${res.stdout}${res.stderr}`).not.toContain("pas-du-json-XYZ");
  });
});

describe("deploy/env.manifest", () => {
  it("liste exactement les cles de .env.production.example, cles derivees a part", () => {
    const keys = (text: string) =>
      text
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"));
    const manifest = keys(readFileSync(MANIFEST, "utf8")).map((l) => l.split(/\s+/)[0]);
    const example = keys(readFileSync(path.join(ROOT, ".env.production.example"), "utf8")).map(
      (l) => l.split("=")[0],
    );
    expect([...manifest, "RUSTFS_ACCESS_KEY", "RUSTFS_SECRET_KEY"].sort()).toEqual([...example].sort());
  });

  it("le manifeste du depot produit un fichier complet avec des valeurs factices", () => {
    const lines = readFileSync(MANIFEST, "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .map((l) => l.split(/\s+/));
    const secrets: Record<string, string> = {};
    const vars: Record<string, string> = {};
    for (const [name, type] of lines) (type === "secret" ? secrets : vars)[name] = `v-${name}`;
    const { status, content } = run("prod", secrets, vars);
    expect(status).toBe(0);
    for (const [name] of lines) expect(content).toContain(`${name}='v-${name}'`);
  });
});
