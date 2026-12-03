import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(__dirname, "../deploy/remote-deploy.sh");

let home: string;
let log: string;

type Opts = {
  failOn?: string; // motif d'arguments qui fait echouer le faux docker
  failTag?: string; // n'echoue sur failOn que si BADGE_TAG vaut ce tag
  dbRunning?: boolean;
  prevTag?: string;
  firstLaunch?: boolean; // aucun fichier en service
  tag?: string;
};

function dir(env: string) {
  return path.join(home, env, "badge");
}

function setup(env: string, opts: Opts) {
  const d = dir(env);
  mkdirSync(d, { recursive: true });
  const compose = env === "prod" ? "docker-compose.yml" : "docker-compose.preprod.yml";
  const envfile = env === "prod" ? ".env.production" : ".env.preprod";
  if (!opts.firstLaunch) {
    writeFileSync(path.join(d, compose), "compose: ancien\n");
    writeFileSync(path.join(d, envfile), "A='ancien'\n", { mode: 0o600 });
    if (env === "prod") writeFileSync(path.join(d, "Caddyfile"), "caddy ancien\n");
  }
  if (opts.prevTag) writeFileSync(path.join(d, ".deployed-tag"), `${opts.prevTag}\n`);
  writeFileSync(path.join(d, `${compose}.new`), "compose: nouveau\n");
  writeFileSync(path.join(d, `${envfile}.new`), "A='nouveau'\n", { mode: 0o600 });
  if (env === "prod") writeFileSync(path.join(d, "Caddyfile.new"), "caddy nouveau\n");

  const bin = path.join(home, "bin");
  mkdirSync(bin, { recursive: true });
  const fake = path.join(bin, "docker");
  writeFileSync(
    fake,
    [
      "#!/bin/sh",
      `echo "$* | tag=\${BADGE_TAG:-}" >> "${log}"`,
      opts.dbRunning ? `case "$*" in "ps --format"*) echo badge-db;; esac` : "",
      `case "$*" in *mysqldump*) echo "-- dump";; esac`,
      opts.failOn
        ? `case "$*" in *"${opts.failOn}"*) ${opts.failTag ? `[ "$BADGE_TAG" = "${opts.failTag}" ] && ` : ""}exit 1;; esac`
        : "",
      "exit 0",
      "",
    ].join("\n"),
  );
  chmodSync(fake, 0o755);
  return { bin, compose, envfile };
}

function snapshot(env: string) {
  const d = dir(env);
  const out: Record<string, string> = {};
  for (const f of readdirSync(d)) {
    const p = path.join(d, f);
    if (statSync(p).isFile()) out[f] = readFileSync(p, "utf8");
  }
  return out;
}

function run(env: string, opts: Opts = {}, args?: string[]) {
  const { bin, compose, envfile } = setup(env, opts);
  const before = snapshot(env);
  const caddyIno = existsSync(path.join(dir(env), "Caddyfile"))
    ? statSync(path.join(dir(env), "Caddyfile")).ino
    : null;
  const res = spawnSync("sh", ["-s", ...(args ?? [env, opts.tag ?? "v9.9.9"])], {
    input: readFileSync(SCRIPT),
    env: { NODE_ENV: "test", HOME: home, PATH: `${bin}:${process.env.PATH}` },
    encoding: "utf8",
  });
  const lines = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
  return {
    status: res.status,
    lines,
    output: `${res.stdout}${res.stderr}`,
    before,
    after: snapshot(env),
    caddyIno,
    compose,
    envfile,
  };
}

const idx = (lines: string[], pattern: string) => lines.findIndex((l) => l.includes(pattern));

beforeEach(() => {
  home = mkdtempSync(path.join(tmpdir(), "remote-deploy-"));
  log = path.join(home, "docker.log");
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

describe("remote-deploy.sh", () => {
  it("est syntaxiquement valide", () => {
    expect(spawnSync("sh", ["-n", SCRIPT]).status).toBe(0);
  });

  it("refuse un environnement inconnu ou un tag invalide, sans rien appeler", () => {
    for (const args of [["staging", "v1"], ["prod", ""], ["prod", "v1;rm -rf /"], ["prod", "a b"]]) {
      const r = run("prod", {}, args);
      expect(r.status).toBe(1);
      expect(r.lines).toEqual([]);
      expect(r.after).toEqual(r.before);
    }
  });

  it("prod, premier lancement : sequence complete dans l'ordre, sans sauvegarde ni retour arriere possible", () => {
    const r = run("prod", { firstLaunch: true });
    expect(r.status).toBe(0);
    expect(r.lines.some((l) => l.includes("mysqldump"))).toBe(false);
    const order = [
      "compose -p badge --project-directory",
      "caddy validate",
      "compose -p badge -f docker-compose.yml up -d --wait --wait-timeout 300 --remove-orphans | tag=v9.9.9",
      "run --rm tools yarn tsx scripts/migrate-roles.ts",
      "exec badge-caddy caddy reload",
      "image prune -f",
    ].map((p) => idx(r.lines, p));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(r.after["docker-compose.yml"]).toBe("compose: nouveau\n");
    expect(r.after[".env.production"]).toBe("A='nouveau'\n");
    expect(r.after["Caddyfile"]).toBe("caddy nouveau\n");
    expect(r.after[".deployed-tag"]).toBe("v9.9.9\n");
    expect(r.after["Caddyfile.new"]).toBeUndefined();
  });

  it("prod : anciens fichiers gardes en .prev, fichier d'environnement en 600, Caddyfile reecrit sur place", () => {
    const r = run("prod", { prevTag: "v1.0.0" });
    expect(r.status).toBe(0);
    expect(r.after["docker-compose.yml.prev"]).toBe("compose: ancien\n");
    expect(r.after[".env.production.prev"]).toBe("A='ancien'\n");
    expect(statSync(path.join(dir("prod"), ".env.production")).mode & 0o777).toBe(0o600);
    expect(statSync(path.join(dir("prod"), "Caddyfile")).ino).toBe(r.caddyIno);
  });

  it("prod, base en marche : sauvegarde compressee avant le pull, 7 sauvegardes au plus", () => {
    const backups = path.join(dir("prod"), "backups");
    mkdirSync(backups, { recursive: true });
    for (let i = 0; i < 9; i++) {
      const f = path.join(backups, `pre-deploy-old${i}-20260101-00000${i}.sql.gz`);
      writeFileSync(f, "x");
      // Anciennes sauvegardes datees d'il y a quelques jours : l'ordre de `ls -t` ne depend
      // pas de la precision des horodatages du systeme de fichiers.
      const past = new Date(Date.now() - (10 - i) * 86_400_000);
      utimesSync(f, past, past);
    }
    const r = run("prod", { dbRunning: true, prevTag: "v1.0.0" });
    expect(r.status).toBe(0);
    expect(idx(r.lines, "mysqldump")).toBeLessThan(idx(r.lines, "pull"));
    const files = readdirSync(backups);
    expect(files.length).toBe(7);
    expect(files.some((f) => f.startsWith("pre-deploy-v9.9.9-"))).toBe(true);
  });

  for (const [etape, failOn] of [
    ["la sauvegarde", "mysqldump"],
    ["le pull", "pull"],
    ["la validation du Caddyfile", "caddy validate"],
  ]) {
    it(`prod : un echec pendant ${etape} ne modifie aucun fichier en service et ne demarre rien`, () => {
      const r = run("prod", { failOn, dbRunning: true, prevTag: "v1.0.0" });
      expect(r.status).toBe(1);
      expect(r.output).toContain("rien n'a ete modifie");
      for (const f of ["docker-compose.yml", ".env.production", "Caddyfile", ".deployed-tag"]) {
        expect(r.after[f]).toBe(r.before[f]);
      }
      expect(r.lines.some((l) => l.includes(" up "))).toBe(false);
    });
  }

  it("prod : echec du demarrage avec un tag precedent, retour automatique complet", () => {
    const r = run("prod", { failOn: "up -d", failTag: "v9.9.9", prevTag: "v1.0.0" });
    expect(r.status).toBe(1);
    const ups = r.lines.filter((l) => l.includes("up -d --wait"));
    expect(ups).toHaveLength(2);
    expect(ups[0]).toContain("tag=v9.9.9");
    expect(ups[1]).toContain("tag=v1.0.0");
    expect(r.lines.some((l) => l.includes("logs --tail 100"))).toBe(true);
    expect(r.after["docker-compose.yml"]).toBe("compose: ancien\n");
    expect(r.after[".env.production"]).toBe("A='ancien'\n");
    expect(r.after[".deployed-tag"]).toBe("v1.0.0\n");
    expect(r.after["Caddyfile"]).toBe("caddy ancien\n");
    expect(r.output).toContain("Retour a v1.0.0 effectue");
    expect(r.lines.some((l) => l.includes("migrate-roles"))).toBe(false);
  });

  it("prod : echec du retour arriere signale", () => {
    const r = run("prod", { failOn: "up -d", prevTag: "v1.0.0" });
    expect(r.status).toBe(1);
    expect(r.output).toContain("le retour a v1.0.0 a aussi echoue");
  });

  it("prod : echec du demarrage sans tag precedent, pas de retour arriere", () => {
    const r = run("prod", { failOn: "up -d" });
    expect(r.status).toBe(1);
    expect(r.lines.filter((l) => l.includes("up -d --wait"))).toHaveLength(1);
    expect(r.after[".deployed-tag"]).toBeUndefined();
  });

  it("prod : echec de migrate-roles, sortie en erreur sans retour arriere", () => {
    const r = run("prod", { failOn: "migrate-roles", prevTag: "v1.0.0" });
    expect(r.status).toBe(1);
    expect(r.lines.filter((l) => l.includes("up -d --wait"))).toHaveLength(1);
    expect(r.after[".deployed-tag"]).toBe("v9.9.9\n");
    expect(r.output).toContain("migrate-roles a echoue");
  });

  it("preprod : pas de sauvegarde ni de Caddy ; arret, seed-demo apres le pull, puis demarrage", () => {
    const r = run("preprod", { dbRunning: true, prevTag: "pre-v1" });
    expect(r.status).toBe(0);
    expect(r.lines.some((l) => l.includes("mysqldump") || l.includes("caddy"))).toBe(false);
    const f = "compose -p badge-preprod -f docker-compose.preprod.yml";
    const order = [
      "pull",
      `${f} stop app worker`,
      `${f} run --rm seed-demo`,
      `${f} up -d --wait`,
      "migrate-roles",
    ].map((p) => idx(r.lines, p));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(order.every((i) => i >= 0)).toBe(true);
  });

  it("preprod : echec de seed-demo, arret sans demarrage", () => {
    const r = run("preprod", { failOn: "seed-demo" });
    expect(r.status).toBe(1);
    expect(r.output).toContain("ERREUR : seed-demo a echoue");
    expect(r.output).toContain("app et worker restent arretes");
    expect(r.lines.some((l) => l.includes("up -d"))).toBe(false);
  });

  it("preprod : echec du demarrage, pas de retour arriere", () => {
    const r = run("preprod", { failOn: "up -d", prevTag: "pre-v1" });
    expect(r.status).toBe(1);
    expect(r.lines.filter((l) => l.includes("up -d --wait"))).toHaveLength(1);
  });

  it("refuse de demarrer si un fichier .new manque", () => {
    const { bin } = setup("prod", {});
    rmSync(path.join(dir("prod"), "Caddyfile.new"));
    const res = spawnSync("sh", ["-s", "prod", "v9.9.9"], {
      input: readFileSync(SCRIPT),
      env: { NODE_ENV: "test", HOME: home, PATH: `${bin}:${process.env.PATH}` },
      encoding: "utf8",
    });
    expect(res.status).toBe(1);
    expect(`${res.stderr}`).toContain("Caddyfile.new absent");
  });
});
