import { PassThrough, Readable, Transform, pipeline } from "node:stream";
import { Client, FTPError } from "basic-ftp";
import type { BackupSettingsRow } from "./settings";

export const FTP_TIMEOUT_MS = 30_000;

export interface BackupFtp {
  upload(name: string, readable: Readable): Promise<number>;
  size(name: string): Promise<number | null>;
  download(name: string): Promise<Readable>;
  remove(name: string): Promise<void>;
  check(): Promise<void>;
  close(): Promise<void>;
}

export class BackupFtpError extends Error {
  constructor(
    readonly stage: "connect" | "auth" | "directory" | "write",
    message: string,
  ) {
    super(message);
    this.name = "BackupFtpError";
  }
}

export function redactSecret(message: string, secret: string): string {
  return secret === "" ? message : message.split(secret).join("***");
}

function rawDetail(err: unknown, secret: string): string {
  return redactSecret(err instanceof Error ? err.message : String(err), secret);
}

function isCertificateError(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return (typeof code === "string" && /cert/i.test(code)) || (err instanceof Error && /certificate/i.test(err.message));
}

function connectionError(err: unknown, secret: string): BackupFtpError {
  if (err instanceof FTPError && err.code === 530) {
    return new BackupFtpError("auth", `Identifiant ou mot de passe refusé : ${rawDetail(err, secret)}`);
  }
  if (isCertificateError(err)) {
    return new BackupFtpError(
      "connect",
      `Connexion au serveur FTP impossible : certificat non valide. Vérifiez le certificat du serveur ou désactivez FTPS (${rawDetail(err, secret)})`,
    );
  }
  return new BackupFtpError("connect", `Connexion au serveur FTP impossible : ${rawDetail(err, secret)}`);
}

const isMissingFile = (err: unknown) => err instanceof FTPError && err.code === 550;

function wrapClient(client: Client, secret: string): BackupFtp {
  let closed = false;
  return {
    async upload(name, readable) {
      let bytes = 0;
      const counter = new Transform({
        transform(chunk: Buffer, _enc, cb) {
          bytes += chunk.length;
          cb(null, chunk);
        },
      });
      pipeline(readable, counter, () => undefined);
      await client.uploadFrom(counter, name);
      return bytes;
    },
    async size(name) {
      try {
        return await client.size(name);
      } catch (err) {
        if (isMissingFile(err)) return null;
        throw err;
      }
    },
    async download(name) {
      const out = new PassThrough();
      client
        .downloadTo(out, name)
        .then(() => out.end())
        .catch((err: unknown) => out.destroy(err instanceof Error ? err : new Error(String(err))));
      return out;
    },
    async remove(name) {
      try {
        await client.remove(name);
      } catch (err) {
        if (!isMissingFile(err)) throw err;
      }
    },
    async check() {
      const name = `badge-test-${Date.now()}.tmp`;
      const content = Buffer.from("badge");
      try {
        await client.uploadFrom(Readable.from([content]), name);
        const size = await client.size(name);
        if (size !== content.length) throw new Error(`taille relue ${size} au lieu de ${content.length}`);
        await client.remove(name);
      } catch (err) {
        // Nettoyage au mieux : le temoin ne doit pas rester sur le serveur.
        await client.remove(name, true).catch(() => undefined);
        throw new BackupFtpError("write", `Écriture impossible dans le dossier : ${rawDetail(err, secret)}`);
      }
    },
    async close() {
      if (closed) return;
      closed = true;
      client.close();
    },
  };
}

async function realConnect(settings: BackupSettingsRow): Promise<BackupFtp> {
  const client = new Client(FTP_TIMEOUT_MS);
  try {
    await client.access({
      host: settings.ftpHost,
      port: settings.ftpPort,
      user: settings.ftpUser,
      password: settings.ftpPassword,
      secure: settings.ftpSecure,
    });
  } catch (err) {
    client.close();
    throw connectionError(err, settings.ftpPassword);
  }
  if (settings.ftpDirectory !== "") {
    try {
      await client.ensureDir(settings.ftpDirectory);
    } catch (err) {
      client.close();
      throw new BackupFtpError(
        "directory",
        `Dossier distant inaccessible : ${rawDetail(err, settings.ftpPassword)}`,
      );
    }
  }
  return wrapClient(client, settings.ftpPassword);
}

type Factory = (settings: BackupSettingsRow) => Promise<BackupFtp>;
let override: Factory | null = null;

// Tests uniquement : null retablit le vrai client.
export function overrideBackupFtp(factory: Factory | null): void {
  override = factory;
}

export function connectBackupFtp(settings: BackupSettingsRow): Promise<BackupFtp> {
  return (override ?? realConnect)(settings);
}

// Teste les reglages fournis ; ne leve jamais, le message est deja assaini.
export async function checkBackupFtp(
  settings: BackupSettingsRow,
): Promise<{ ok: true } | { ok: false; error: string }> {
  let ftp: BackupFtp | null = null;
  try {
    ftp = await connectBackupFtp(settings);
    await ftp.check();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: rawDetail(err, settings.ftpPassword) };
  } finally {
    await ftp?.close();
  }
}
