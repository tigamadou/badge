// Dump de la base : mysqldump compresse. Le mot de passe passe par un fichier 0600
// (--defaults-extra-file), jamais en argument ni en variable d'environnement.
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { createGzip } from "node:zlib";

export class DumpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DumpError";
  }
}

export type DatabaseCredentials = {
  host: string;
  port: string;
  user: string;
  password: string;
  database: string;
  // Reprend le choix de l'operateur dans DATABASE_URL (`sslaccept=accept_invalid_certs`, comme pour Prisma) ;
  // sinon le client verifie le certificat du serveur.
  acceptInvalidCerts: boolean;
};

export function parseDatabaseUrl(url: string): DatabaseCredentials {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: u.port || "3306",
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, "")),
    acceptInvalidCerts: u.searchParams.get("sslaccept") === "accept_invalid_certs",
  };
}

export function scrubSecrets(text: string, secrets: string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (secret === "") continue;
    for (const variant of new Set([secret, encodeURIComponent(secret)])) {
      out = out.split(variant).join("***");
    }
  }
  return out;
}

// Fichier [client] en mode 0600, dans `dir` ; reutilise par le script de restauration.
export async function writeMysqlDefaultsFile(dir: string, creds: DatabaseCredentials): Promise<string> {
  const file = path.join(dir, "client.cnf");
  const quote = (v: string) => `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  const body = [
    "[client]",
    `host=${creds.host}`,
    `port=${creds.port}`,
    `user=${quote(creds.user)}`,
    `password=${quote(creds.password)}`,
    ...(creds.acceptInvalidCerts ? ["ssl-verify-server-cert=0"] : []),
    "",
  ].join("\n");
  await writeFile(file, body, { mode: 0o600 });
  return file;
}

const STDERR_MAX = 4000;

export async function dumpDatabase(opts: {
  outFile: string;
  tmpDir: string;
  databaseUrl?: string;
  command?: string;
  args?: string[];
}): Promise<{ bytes: number }> {
  const url = opts.databaseUrl ?? process.env.DATABASE_URL ?? "";
  let creds: DatabaseCredentials;
  try {
    creds = parseDatabaseUrl(url);
  } catch {
    throw new DumpError("DATABASE_URL absente ou invalide");
  }
  const secrets = [creds.password];
  const credDir = await mkdtemp(path.join(opts.tmpDir, "cred-"));
  try {
    const defaultsFile = await writeMysqlDefaultsFile(credDir, creds);
    const child = spawn(
      opts.command ?? "mysqldump",
      [
        ...(opts.args ?? []),
        `--defaults-extra-file=${defaultsFile}`,
        "--single-transaction",
        "--routines",
        "--triggers",
        creds.database,
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < STDERR_MAX) stderr = (stderr + chunk.toString()).slice(0, STDERR_MAX);
    });
    const exited = new Promise<number | null>((resolve, reject) => {
      child.once("error", reject);
      child.once("close", resolve);
    });
    // Evite un rejet non gere si le binaire est absent avant que `exited` soit attendu.
    exited.catch(() => undefined);
    try {
      await pipeline(child.stdout, createGzip(), createWriteStream(opts.outFile));
      const code = await exited;
      if (code !== 0) throw new DumpError(`mysqldump a échoué (code ${code}) : ${stderr.trim()}`);
    } catch (err) {
      child.kill();
      const detail = err instanceof Error ? err.message : String(err);
      throw new DumpError(scrubSecrets(detail, secrets));
    }
    return { bytes: (await stat(opts.outFile)).size };
  } finally {
    await rm(credDir, { recursive: true, force: true });
  }
}
