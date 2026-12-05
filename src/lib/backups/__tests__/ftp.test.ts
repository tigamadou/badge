import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Readable } from "node:stream";
import { FTPError } from "basic-ftp";
import type { BackupSettingsRow } from "../settings";

// basic-ftp parle a un serveur externe : seul le Client est simule, FTPError reste le vrai.
const h = vi.hoisted(() => ({
  clients: [] as unknown[],
  behavior: {} as Record<string, (...args: unknown[]) => unknown>,
}));
vi.mock("basic-ftp", async (orig) => {
  const actual = await orig<typeof import("basic-ftp")>();
  class FakeClient {
    calls: Record<string, unknown[][]> = {};
    closed = 0;
    timeout: number | undefined;
    constructor(timeout?: number) {
      this.timeout = timeout;
      h.clients.push(this);
    }
    private rec(op: string, args: unknown[]) {
      (this.calls[op] ??= []).push(args);
      return h.behavior[op]?.(...args);
    }
    access(o: unknown) { return Promise.resolve(this.rec("access", [o])); }
    ensureDir(d: unknown) { return Promise.resolve(this.rec("ensureDir", [d])); }
    async uploadFrom(src: Readable, name: string) {
      this.rec("uploadFrom", [name]);
      for await (const _ of src) void _;
    }
    async size(n: string) { return (this.rec("size", [n]) as number) ?? 0; }
    async remove(n: string, ignore?: boolean) { return this.rec("remove", [n, ignore]); }
    async downloadTo(dest: NodeJS.WritableStream, n: string) {
      this.rec("downloadTo", [n]);
      dest.write(Buffer.from("contenu"));
    }
    close() { this.closed++; }
  }
  return { ...actual, Client: FakeClient };
});

import {
  BackupFtpError,
  checkBackupFtp,
  connectBackupFtp,
  overrideBackupFtp,
  redactSecret,
  type BackupFtp,
} from "../ftp";
import { makeFakeBackupFtp } from "@/test/factories-backups";

const PASSWORD = "Pw-Unique-9f8e7d";
const settings = {
  id: "singleton",
  ftpHost: "ftp.test",
  ftpPort: 2121,
  ftpSecure: true,
  ftpUser: "u",
  ftpPassword: PASSWORD,
  ftpDirectory: "/bk",
} as BackupSettingsRow;

type Fc = { calls: Record<string, unknown[][]>; closed: number; timeout: number };
const lastClient = () => h.clients[h.clients.length - 1] as Fc;
const ftpErr = (code: number, msg = "erreur") => new FTPError({ code, message: msg });

beforeEach(() => {
  h.clients.length = 0;
  h.behavior = {};
});
afterEach(() => overrideBackupFtp(null));

describe("connectBackupFtp (vrai client, Client simule)", () => {
  it("transmet les reglages, ouvre le dossier, delai de 30 s", async () => {
    await connectBackupFtp(settings);
    const c = lastClient();
    expect(c.timeout).toBe(30_000);
    expect(c.calls.access[0][0]).toEqual({ host: "ftp.test", port: 2121, user: "u", password: PASSWORD, secure: true });
    expect(c.calls.ensureDir[0][0]).toBe("/bk");
  });

  it("dossier vide : pas d'ensureDir", async () => {
    await connectBackupFtp({ ...settings, ftpDirectory: "" });
    expect(lastClient().calls.ensureDir).toBeUndefined();
  });

  it.each([
    ["reseau", Object.assign(new Error(`ECONNREFUSED ${PASSWORD}`), { code: "ECONNREFUSED" }), "connect", "Connexion au serveur FTP impossible"],
    ["delai", new Error("Timeout (control socket)"), "connect", "Connexion au serveur FTP impossible"],
    ["530", ftpErr(530, `530 Login incorrect ${PASSWORD}`), "auth", "Identifiant ou mot de passe refusé"],
    ["certificat par code", Object.assign(new Error("self signed"), { code: "DEPTH_ZERO_SELF_SIGNED_CERT" }), "connect", "certificat"],
    ["certificat par message", new Error("unable to verify the first certificate"), "connect", "désactivez FTPS"],
  ])("echec d'authentification/connexion : %s", async (_n, err, stage, text) => {
    h.behavior.access = () => { throw err; };
    const e = await connectBackupFtp(settings).catch((x) => x);
    expect(e).toBeInstanceOf(BackupFtpError);
    expect(e.stage).toBe(stage);
    expect(e.message).toContain(text);
    expect(e.message).not.toContain(PASSWORD);
    expect(lastClient().closed).toBe(1);
  });

  it("valeur non Error levee par le client", async () => {
    h.behavior.access = () => { throw "boom"; };
    const e = await connectBackupFtp(settings).catch((x) => x);
    expect(e.message).toContain("boom");
  });

  it("dossier inaccessible", async () => {
    h.behavior.ensureDir = () => { throw new Error(`550 refuse ${PASSWORD}`); };
    const e = await connectBackupFtp(settings).catch((x) => x);
    expect(e.stage).toBe("directory");
    expect(e.message).toContain("Dossier distant inaccessible");
    expect(e.message).not.toContain(PASSWORD);
    expect(lastClient().closed).toBe(1);
  });
});

describe("operations du client", () => {
  const connect = () => connectBackupFtp(settings);

  it("upload compte les octets lus", async () => {
    const ftp = await connect();
    const n = await ftp.upload("a.zip", Readable.from([Buffer.from("abc"), Buffer.from("defgh")]));
    expect(n).toBe(8);
    expect(lastClient().calls.uploadFrom[0][0]).toBe("a.zip");
  });

  it("size : valeur, null sur 550, relance sinon", async () => {
    const ftp = await connect();
    h.behavior.size = () => 42;
    expect(await ftp.size("a")).toBe(42);
    h.behavior.size = () => { throw ftpErr(550); };
    expect(await ftp.size("a")).toBeNull();
    h.behavior.size = () => { throw ftpErr(421); };
    await expect(ftp.size("a")).rejects.toThrow();
  });

  it("download relaie le contenu et propage les erreurs", async () => {
    const ftp = await connect();
    const chunks: Buffer[] = [];
    for await (const c of await ftp.download("a")) chunks.push(c as Buffer);
    expect(Buffer.concat(chunks).toString()).toBe("contenu");
    h.behavior.downloadTo = () => { throw new Error("coupure"); };
    const stream = await ftp.download("a");
    await expect((async () => { for await (const _ of stream) void _; })()).rejects.toThrow("coupure");
    h.behavior.downloadTo = () => { throw "texte"; };
    const s2 = await ftp.download("a");
    await expect((async () => { for await (const _ of s2) void _; })()).rejects.toThrow("texte");
  });

  it("remove ignore le 550 et relance le reste", async () => {
    const ftp = await connect();
    await ftp.remove("a");
    expect(lastClient().calls.remove[0][0]).toBe("a");
    h.behavior.remove = () => { throw ftpErr(550); };
    await expect(ftp.remove("a")).resolves.toBeUndefined();
    h.behavior.remove = () => { throw ftpErr(500); };
    await expect(ftp.remove("a")).rejects.toThrow();
  });

  it("check : ecrit, relit la taille, supprime", async () => {
    const ftp = await connect();
    h.behavior.size = () => 5;
    await ftp.check();
    const c = lastClient();
    expect(c.calls.uploadFrom[0][0]).toMatch(/^badge-test-\d+\.tmp$/);
    expect(c.calls.remove[0][0]).toBe(c.calls.uploadFrom[0][0]);
  });

  it("check : taille incoherente, temoin supprime", async () => {
    const ftp = await connect();
    h.behavior.size = () => 3;
    const e = await ftp.check().catch((x) => x);
    expect(e).toBeInstanceOf(BackupFtpError);
    expect(e.stage).toBe("write");
    expect(e.message).toContain("Écriture impossible dans le dossier");
    expect(lastClient().calls.remove[0][1]).toBe(true);
  });

  it("check : suppression refusee, ecriture refusee, nettoyage en echec", async () => {
    const ftp = await connect();
    h.behavior.size = () => 5;
    h.behavior.remove = (_n, ignore) => { throw new Error(`553 ${PASSWORD} ${ignore ? "i" : "n"}`); };
    const e = await ftp.check().catch((x) => x);
    expect(e.stage).toBe("write");
    expect(e.message).not.toContain(PASSWORD);
    h.behavior.uploadFrom = () => { throw new Error("quota"); };
    const e2 = await ftp.check().catch((x) => x);
    expect(e2.message).toContain("quota");
  });

  it("close idempotent", async () => {
    const ftp = await connect();
    await ftp.close();
    await ftp.close();
    expect(lastClient().closed).toBe(1);
  });
});

describe("redactSecret", () => {
  it("remplace chaque occurrence ; secret vide : inchange", () => {
    expect(redactSecret("a s b s", "s")).toBe("a *** b ***");
    expect(redactSecret("abc", "")).toBe("abc");
  });
});

describe("checkBackupFtp / overrideBackupFtp", () => {
  it("succes : check puis close", async () => {
    const fake = makeFakeBackupFtp();
    overrideBackupFtp(async () => fake);
    expect(await checkBackupFtp(settings)).toEqual({ ok: true });
    expect(fake.calls.check).toBe(1);
    expect(fake.calls.close).toBe(1);
  });

  it("echec de check : close appele, message assaini, ne leve pas", async () => {
    const fake = makeFakeBackupFtp({ failOn: { check: new Error(`bad ${PASSWORD}`) } });
    overrideBackupFtp(async () => fake);
    const r = await checkBackupFtp(settings);
    expect(r).toEqual({ ok: false, error: "bad ***" });
    expect(fake.calls.close).toBe(1);
  });

  it("echec de connexion : pas de close", async () => {
    overrideBackupFtp(async () => { throw new BackupFtpError("connect", "Connexion au serveur FTP impossible"); });
    expect(await checkBackupFtp(settings)).toEqual({ ok: false, error: "Connexion au serveur FTP impossible" });
  });

  it("null retablit le vrai client", async () => {
    const fake: BackupFtp = makeFakeBackupFtp();
    overrideBackupFtp(async () => fake);
    expect(await connectBackupFtp(settings)).toBe(fake);
    overrideBackupFtp(null);
    expect(await connectBackupFtp(settings)).not.toBe(fake);
  });
});
