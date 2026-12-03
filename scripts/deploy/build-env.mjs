#!/usr/bin/env node
// Construit le fichier d'environnement de la stack a partir des secrets et variables
// de l'environnement GitHub (spec 41). Lance par le workflow de deploiement, sans
// dependance npm : `node scripts/deploy/build-env.mjs <prod|preprod> <sortie> [manifeste]`.
// Entrees : SECRETS_JSON (toJSON(secrets)) et VARS_JSON (toJSON(vars)).
// Ne jamais afficher une valeur : les erreurs ne citent que des noms de cles.
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ENVS = ["prod", "preprod"];
const TYPES = ["secret", "var"];
const PRESENCES = ["required", "optional", "required:prod"];
const SCOPES = ["all", "prod", "preprod"];
// Cles calculees : le conteneur rustfs et l'app partagent les memes identifiants.
const DERIVED = { RUSTFS_ACCESS_KEY: "S3_ACCESS_KEY", RUSTFS_SECRET_KEY: "S3_SECRET_KEY" };

function fail(message) {
  process.stderr.write(`build-env : ${message}\n`);
  process.exit(1);
}

function parseManifest(text) {
  const entries = [];
  const seen = new Set();
  text.split("\n").forEach((raw, index) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const [name, type, presence, scope, ...rest] = line.split(/\s+/);
    const where = `manifeste, ligne ${index + 1}`;
    if (!scope || rest.length) fail(`${where} : 4 colonnes attendues (NOM TYPE PRESENCE ENV)`);
    if (!/^[A-Z][A-Z0-9_]*$/.test(name)) fail(`${where} : nom invalide`);
    if (!TYPES.includes(type)) fail(`${where} : type inconnu pour ${name}`);
    if (!PRESENCES.includes(presence)) fail(`${where} : presence inconnue pour ${name}`);
    if (!SCOPES.includes(scope)) fail(`${where} : environnement inconnu pour ${name}`);
    if (name in DERIVED) fail(`${where} : ${name} est une cle derivee, a retirer du manifeste`);
    if (seen.has(name)) fail(`${where} : ${name} declaree deux fois`);
    seen.add(name);
    entries.push({ name, type, presence, scope });
  });
  return entries;
}

function readJson(variable) {
  try {
    const value = JSON.parse(process.env[variable] ?? "{}");
    if (value && typeof value === "object") return value;
  } catch {
    // le contenu n'est jamais affiche
  }
  fail(`${variable} n'est pas un objet JSON valide`);
}

function main() {
  const [env, output, manifestArg] = process.argv.slice(2);
  if (!ENVS.includes(env) || !output) {
    fail("usage : build-env.mjs <prod|preprod> <fichier-sortie> [manifeste]");
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const manifest = manifestArg ?? path.join(root, "deploy/env.manifest");
  const entries = parseManifest(readFileSync(manifest, "utf8"));
  const sources = { secret: readJson("SECRETS_JSON"), var: readJson("VARS_JSON") };

  const lines = [];
  const values = {};
  const missing = [];
  const invalid = [];
  for (const { name, type, presence, scope } of entries) {
    if (scope !== "all" && scope !== env) continue;
    const raw = sources[type][name];
    const value = typeof raw === "string" ? raw : "";
    const required = presence === "required" || (presence === "required:prod" && env === "prod");
    if (required && value === "") missing.push(name);
    if (/[\r\n']/.test(value)) invalid.push(name);
    values[name] = value;
    lines.push([name, value]);
  }
  for (const [name, source] of Object.entries(DERIVED)) {
    if (source in values) lines.push([name, values[source]]);
  }

  if (missing.length) fail(`valeurs obligatoires absentes ou vides pour ${env} : ${missing.join(", ")}`);
  if (invalid.length) {
    fail(`retour a la ligne ou apostrophe interdits dans la valeur de : ${invalid.join(", ")}`);
  }

  // Apostrophes : valeur litterale pour Compose (ni interpolation de $, ni commentaire #).
  const content = lines.map(([name, value]) => `${name}='${value}'`).join("\n") + "\n";
  writeFileSync(output, content, { mode: 0o600 });
  chmodSync(output, 0o600);
  process.stdout.write(`build-env : ${lines.length} variables ecrites pour ${env}\n`);
}

main();
