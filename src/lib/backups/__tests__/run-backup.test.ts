import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { existsSync } from "node:fs";
import { prisma } from "@/lib/prisma";
import { __mailTesting, type ResolvedTransport } from "@/lib/mail";
import { seedFactories } from "@/test/factories";
import { makeBackupSettings, makeFakeBackupFtp } from "@/test/factories-backups";
import { BACKUP_STALE_MS } from "@/lib/jobs/constants";
import tar from "tar-stream";
import { Readable } from "node:stream";
import { createBackupArchive } from "../archive";
import { connectBackupFtp } from "../ftp";
import { claimBackup, defaultRunDeps, recoverStaleBackups, releaseBackup, runBackup } from "../run-backup";
import { makeBackupRow, makeRunDeps } from "./helpers-execution";

seedFactories(7004);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const t0 = new Date("2026-12-05T10:00:00Z");

beforeEach(async () => {
  await prisma.backup.deleteMany();
  await prisma.notification.deleteMany();
  await makeBackupSettings();
});
afterEach(() => vi.restoreAllMocks());

async function claimed(data: Parameters<typeof makeBackupRow>[0] = {}, workerId = "w1") {
  await makeBackupRow(data);
  const row = await claimBackup({ workerId, now: t0 });
  expect(row).not.toBeNull();
  return row!;
}

describe("claimBackup", () => {
  it("prend la plus ancienne PENDING, nom de fichier UTC, une seule fois", async () => {
    const old = await makeBackupRow({ createdAt: new Date("2026-12-01T00:00:00Z") });
    await makeBackupRow({ status: "DONE", createdAt: new Date("2026-11-01T00:00:00Z") });
    const [a, b] = await Promise.all([claimBackup({ workerId: "w1", now: t0 }), claimBackup({ workerId: "w2", now: t0 })]);
    const got = [a, b].filter(Boolean);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({
      id: old.id, status: "RUNNING", attempts: 1, fileName: "badge-20261205-100000.tar", startedAt: t0, heartbeatAt: t0,
    });
    expect(await claimBackup({ workerId: "w1", now: t0 })).toBeNull();
  });

  it("conserve le nom de fichier d'un essai precedent", async () => {
    await makeBackupRow({ fileName: "badge-ancien.tar" });
    expect((await claimBackup({ workerId: "w", now: t0 }))!.fileName).toBe("badge-ancien.tar");
  });
});

describe("runBackup : reussite", () => {
  it("DONE, taille, objectCount, archive lisible contenant le dump", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const ftp = makeFakeBackupFtp();
    expect(await runBackup(row.id, "w1", makeRunDeps(ftp))).toBe("DONE");
    const after = await prisma.backup.findUniqueOrThrow({ where: { id: row.id } });
    const file = ftp.files.get(row.fileName!)!;
    expect(after).toMatchObject({ status: "DONE", objectCount: 3, error: null, lockedBy: null });
    expect(after.sizeBytes).toBe(BigInt(file.length));
    expect(after.finishedAt).not.toBeNull();
    const names: string[] = [];
    const ex = tar.extract();
    const done = new Promise<void>((resolve) => ex.on("finish", resolve));
    ex.on("entry", (h, s, next) => {
      names.push(h.name);
      s.on("end", next);
      s.resume();
    });
    Readable.from([file]).pipe(ex);
    await done;
    expect(names[0]).toBe("database.sql.gz");
    expect(names.at(-1)).toBe("manifest.json");
    expect(ftp.calls.close).toBe(1);
  });

  it("afterSuccess appele pour AUTO seulement, son echec est ignore", async () => {
    const afterSuccess = vi.fn(async () => {
      throw new Error("retention KO");
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const auto = await claimed({ trigger: "AUTO" });
    expect(await runBackup(auto.id, "w1", makeRunDeps(makeFakeBackupFtp(), { afterSuccess }))).toBe("DONE");
    expect(afterSuccess).toHaveBeenCalledTimes(1);
    expect((afterSuccess.mock.calls[0] as unknown[])[0]).toMatchObject({ id: auto.id, status: "DONE" });
    const manual = await claimed({ trigger: "MANUAL" });
    await runBackup(manual.id, "w1", makeRunDeps(makeFakeBackupFtp(), { afterSuccess }));
    expect(afterSuccess).toHaveBeenCalledTimes(1);
  });
});

describe("runBackup : echecs", () => {
  it("taille distante incoherente : fichier partiel supprime, MANUAL FAILED", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const ftp = makeFakeBackupFtp({ sizeOverride: 1 });
    expect(await runBackup(row.id, "w1", makeRunDeps(ftp))).toBe("FAILED");
    expect(ftp.files.has(row.fileName!)).toBe(false);
    const after = await prisma.backup.findUniqueOrThrow({ where: { id: row.id } });
    expect(after.status).toBe("FAILED");
    expect(after.error).toContain("taille distante incohérente");
    expect(after.finishedAt).not.toBeNull();
  });

  it("taille distante absente", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    expect(await runBackup(row.id, "w1", makeRunDeps(makeFakeBackupFtp({ sizeOverride: null })))).toBe("FAILED");
    expect((await prisma.backup.findUniqueOrThrow({ where: { id: row.id } })).error).toContain("absent");
  });

  it("echec d'envoi : fermeture, AUTO reessaie puis echoue definitivement", async () => {
    const row = await claimed({ trigger: "AUTO" });
    const ftp = makeFakeBackupFtp({ failOn: { upload: new Error("connexion perdue") } });
    expect(await runBackup(row.id, "w1", makeRunDeps(ftp))).toBe("RETRY");
    const retry = await prisma.backup.findUniqueOrThrow({ where: { id: row.id } });
    expect(retry).toMatchObject({ status: "PENDING", lockedBy: null, heartbeatAt: null, attempts: 1 });
    expect(retry.error).toContain("connexion perdue");
    expect(ftp.calls.close).toBe(1);

    const onFinalFailure = vi.fn(async () => undefined);
    const again = (await claimBackup({ workerId: "w1", now: t0 }))!;
    expect(again.attempts).toBe(2);
    expect(await runBackup(again.id, "w1", makeRunDeps(ftp, { onFinalFailure }))).toBe("FAILED");
    expect(onFinalFailure).toHaveBeenCalledTimes(1);
    expect(await prisma.activityLog.count({ where: { type: "BACKUP_FAILED", targetId: row.id } })).toBe(1);
  });

  it("echec du dump : dossier temporaire supprime", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    let tmp = "";
    const deps = makeRunDeps(makeFakeBackupFtp(), {
      async dump({ tmpDir }) {
        tmp = tmpDir;
        expect(existsSync(tmpDir)).toBe(true);
        throw new Error("mysqldump KO");
      },
    });
    expect(await runBackup(row.id, "w1", deps)).toBe("FAILED");
    expect(tmp).not.toBe("");
    expect(existsSync(tmp)).toBe(false);
  });

  it("reglages absents ou FTP non configure", async () => {
    await prisma.backupSettings.deleteMany();
    const row = await claimed({ trigger: "MANUAL" });
    expect(await runBackup(row.id, "w1", makeRunDeps(makeFakeBackupFtp()))).toBe("FAILED");
    expect((await prisma.backup.findUniqueOrThrow({ where: { id: row.id } })).error).toContain("FTP");
  });

  it("aucun secret dans Backup.error, les journaux ni l'appel de notification", async () => {
    const dbPassword = new URL(process.env.DATABASE_URL!).password;
    const settings = (await prisma.backupSettings.findFirstOrThrow())!;
    const row = await claimed({ trigger: "MANUAL" });
    const logSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const onFinalFailure = vi.fn(async (b: { error: string | null }) => {
      void b;
      throw new Error(`echec ${settings.ftpPassword} ${dbPassword}`);
    });
    const deps = makeRunDeps(makeFakeBackupFtp(), {
      async dump() {
        throw new Error(`auth ${settings.ftpPassword} et ${dbPassword}`);
      },
      onFinalFailure,
    });
    expect(await runBackup(row.id, "w1", deps)).toBe("FAILED");
    const after = await prisma.backup.findUniqueOrThrow({ where: { id: row.id } });
    expect(after.error).not.toContain(settings.ftpPassword);
    expect(after.error).not.toContain(dbPassword);
    expect(after.error).toContain("***");
    expect(onFinalFailure.mock.calls[0][0].error).not.toContain(settings.ftpPassword);
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain(settings.ftpPassword);
    expect(JSON.stringify(logSpy.mock.calls)).not.toContain(dbPassword);
    expect(logSpy).toHaveBeenCalled();
    const log = await prisma.activityLog.findFirstOrThrow({ where: { type: "BACKUP_FAILED", targetId: row.id } });
    expect(JSON.stringify(log.details)).not.toContain(settings.ftpPassword);
  });

  it("DATABASE_URL invalide : pas de secret a masquer, l'echec reste enregistre", async () => {
    const saved = process.env.DATABASE_URL;
    process.env.DATABASE_URL = "pas une url";
    try {
      const row = await claimed({ trigger: "MANUAL" });
      expect(await runBackup(row.id, "w1", makeRunDeps(makeFakeBackupFtp(), { async dump() { throw new Error("x"); } }))).toBe("FAILED");
    } finally {
      process.env.DATABASE_URL = saved;
    }
  });

  it("erreur qui n'est pas une Error", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const deps = makeRunDeps(makeFakeBackupFtp(), { async dump() { throw "texte brut"; } });
    expect(await runBackup(row.id, "w1", deps)).toBe("FAILED");
    expect((await prisma.backup.findUniqueOrThrow({ where: { id: row.id } })).error).toBe("texte brut");
  });

  it("echecs de nettoyage ignores : suppression du partiel et fermeture", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const ftp = makeFakeBackupFtp({ failOn: { remove: new Error("remove KO") } });
    ftp.close = async () => {
      throw new Error("close KO");
    };
    expect(await runBackup(row.id, "w1", makeRunDeps(ftp))).toBe("FAILED");
    expect((await prisma.backup.findUniqueOrThrow({ where: { id: row.id } })).error).toContain("remove KO");
  });

  it("ligne sans nom de fichier : un nom est calcule", async () => {
    await makeBackupRow({ status: "RUNNING", lockedBy: "w1", attempts: 1, heartbeatAt: t0 });
    const row = await prisma.backup.findFirstOrThrow();
    const ftp = makeFakeBackupFtp();
    expect(await runBackup(row.id, "w1", makeRunDeps(ftp))).toBe("DONE");
    expect([...ftp.files.keys()]).toEqual(["badge-20261205-100000.tar"]);
  });

  it("version applicative : celle du deps, sinon de l'environnement, sinon unknown", async () => {
    const versions: string[] = [];
    const spy = (ftp: ReturnType<typeof makeFakeBackupFtp>, appVersion?: string) =>
      makeRunDeps(ftp, {
        appVersion,
        createArchive: (o) => {
          versions.push(o.appVersion);
          return createBackupArchive(o);
        },
      });
    vi.stubEnv("npm_package_version", "7.7.7");
    await runBackup((await claimed({ trigger: "MANUAL" })).id, "w1", spy(makeFakeBackupFtp()));
    vi.stubEnv("npm_package_version", "");
    delete process.env.npm_package_version;
    await runBackup((await claimed({ trigger: "MANUAL" })).id, "w1", spy(makeFakeBackupFtp()));
    await runBackup((await claimed({ trigger: "MANUAL" })).id, "w1", spy(makeFakeBackupFtp(), "1.2.3"));
    vi.unstubAllEnvs();
    expect(versions).toEqual(["7.7.7", "unknown", "1.2.3"]);
  });

  it("l'erreur est tronquee a 2000 caracteres", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const deps = makeRunDeps(makeFakeBackupFtp(), { async dump() { throw new Error("e".repeat(5000)); } });
    await runBackup(row.id, "w1", deps);
    expect((await prisma.backup.findUniqueOrThrow({ where: { id: row.id } })).error).toHaveLength(2000);
  });
});

describe("runBackup : verrou et battement", () => {
  it("ligne inconnue ou reprise par un autre worker : LOCK_LOST", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    expect(await runBackup("nope", "w1", makeRunDeps(makeFakeBackupFtp()))).toBe("LOCK_LOST");
    expect(await runBackup(row.id, "autre", makeRunDeps(makeFakeBackupFtp()))).toBe("LOCK_LOST");
  });

  it("verrou perdu pendant l'envoi : LOCK_LOST sans ecriture", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const ftp = makeFakeBackupFtp();
    const upload = ftp.upload.bind(ftp);
    ftp.upload = async (name, readable) => {
      await prisma.backup.update({ where: { id: row.id }, data: { lockedBy: "autre" } });
      await sleep(80);
      return upload(name, readable);
    };
    expect(await runBackup(row.id, "w1", makeRunDeps(ftp, { beatIntervalMs: 10 }))).toBe("LOCK_LOST");
    const after = await prisma.backup.findUniqueOrThrow({ where: { id: row.id } });
    expect(after).toMatchObject({ status: "RUNNING", lockedBy: "autre", error: null });
  });

  it("verrou perdu apres le dump : l'envoi n'a pas lieu", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const ftp = makeFakeBackupFtp();
    const deps = makeRunDeps(ftp, {
      beatIntervalMs: 10,
      async dump() {
        await prisma.backup.update({ where: { id: row.id }, data: { lockedBy: "autre" } });
        await sleep(60);
        return { bytes: 0 };
      },
    });
    expect(await runBackup(row.id, "w1", deps)).toBe("LOCK_LOST");
    expect(ftp.calls.upload).toEqual([]);
  });

  it("verrou perdu juste avant l'ecriture finale : LOCK_LOST", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const ftp = makeFakeBackupFtp();
    const size = ftp.size.bind(ftp);
    ftp.size = async (n) => {
      await prisma.backup.update({ where: { id: row.id }, data: { lockedBy: "autre" } });
      return size(n);
    };
    expect(await runBackup(row.id, "w1", makeRunDeps(ftp))).toBe("LOCK_LOST");
    expect((await prisma.backup.findUniqueOrThrow({ where: { id: row.id } })).status).toBe("RUNNING");
  });

  it("verrou perdu pendant l'echec : aucune ecriture", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const deps = makeRunDeps(makeFakeBackupFtp(), {
      async dump() {
        await prisma.backup.update({ where: { id: row.id }, data: { lockedBy: "autre" } });
        throw new Error("KO");
      },
    });
    expect(await runBackup(row.id, "w1", deps)).toBe("LOCK_LOST");
    expect((await prisma.backup.findUniqueOrThrow({ where: { id: row.id } })).error).toBeNull();
  });

  it("verrou perdu pendant un essai AUTO : pas de retour a PENDING", async () => {
    const row = await claimed({ trigger: "AUTO" });
    const deps = makeRunDeps(makeFakeBackupFtp(), {
      async dump() {
        await prisma.backup.update({ where: { id: row.id }, data: { lockedBy: "autre" } });
        throw new Error("KO");
      },
    });
    expect(await runBackup(row.id, "w1", deps)).toBe("LOCK_LOST");
  });

  it("battement ecrit pendant un envoi lent", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const ftp = makeFakeBackupFtp();
    const upload = ftp.upload.bind(ftp);
    let beatSeen: Date | null = null;
    ftp.upload = async (name, readable) => {
      await sleep(120);
      beatSeen = (await prisma.backup.findUniqueOrThrow({ where: { id: row.id } })).heartbeatAt;
      return upload(name, readable);
    };
    await runBackup(row.id, "w1", makeRunDeps(ftp, { beatIntervalMs: 10, now: () => new Date() }));
    expect(beatSeen).not.toBeNull();
    expect(beatSeen!.getTime()).not.toBe(t0.getTime());
  });

  it("une erreur de battement transitoire est ignoree", async () => {
    const row = await claimed({ trigger: "MANUAL" });
    const ftp = makeFakeBackupFtp();
    const upload = ftp.upload.bind(ftp);
    ftp.upload = async (name, readable) => {
      await sleep(50);
      return upload(name, readable);
    };
    let calls = 0;
    const deps = makeRunDeps(ftp, {
      beatIntervalMs: 10,
      now: () => {
        calls += 1;
        if (calls === 2) throw new Error("horloge");
        return t0;
      },
    });
    expect(await runBackup(row.id, "w1", deps)).toBe("DONE");
  });
});

describe("releaseBackup", () => {
  it("rend la sauvegarde sans consommer d'essai, une seule fois", async () => {
    const row = await claimed({});
    expect(await releaseBackup(row.id, "autre")).toBe(false);
    expect(await releaseBackup(row.id, "w1")).toBe(true);
    expect(await prisma.backup.findUniqueOrThrow({ where: { id: row.id } })).toMatchObject({
      status: "PENDING", lockedBy: null, attempts: 0,
    });
    expect(await releaseBackup(row.id, "w1")).toBe(false);
  });
});

describe("recoverStaleBackups", () => {
  const stale = new Date(t0.getTime() - BACKUP_STALE_MS - 1000);
  const fresh = new Date(t0.getTime() - 1000);

  it("orpheline avec essais restants : PENDING ; epuisee : FAILED et notification ; recente ignoree", async () => {
    const autoRetry = await makeBackupRow({ trigger: "AUTO", status: "RUNNING", attempts: 1, lockedBy: "w", heartbeatAt: stale });
    const autoDead = await makeBackupRow({ trigger: "AUTO", status: "RUNNING", attempts: 2, lockedBy: "w", heartbeatAt: stale });
    const manualDead = await makeBackupRow({ trigger: "MANUAL", status: "RUNNING", attempts: 1, lockedBy: "w", heartbeatAt: stale });
    const recent = await makeBackupRow({ trigger: "MANUAL", status: "RUNNING", attempts: 1, lockedBy: "w", heartbeatAt: fresh });
    const onFinalFailure = vi.fn(async () => undefined);
    expect(await recoverStaleBackups(t0, onFinalFailure)).toBe(3);
    const status = async (id: string) => (await prisma.backup.findUniqueOrThrow({ where: { id } }));
    expect((await status(autoRetry.id)).status).toBe("PENDING");
    expect(await status(autoDead.id)).toMatchObject({ status: "FAILED", error: "sauvegarde interrompue trop de fois", finishedAt: t0 });
    expect((await status(manualDead.id)).status).toBe("FAILED");
    expect((await status(recent.id)).status).toBe("RUNNING");
    expect(onFinalFailure).toHaveBeenCalledTimes(2);
    expect(await prisma.activityLog.count({ where: { type: "BACKUP_FAILED", targetId: { in: [autoDead.id, manualDead.id] } } })).toBe(2);
  });

  it("une ligne reprise entre-temps n'est pas ecrasee, ni notifiee", async () => {
    await makeBackupRow({ trigger: "MANUAL", status: "RUNNING", attempts: 1, lockedBy: "w", heartbeatAt: stale });
    const onFinalFailure = vi.fn(async () => undefined);
    const findMany = prisma.backup.findMany.bind(prisma.backup);
    vi.spyOn(prisma.backup, "findMany").mockImplementation((async (args: { where: { trigger: string } }) => {
      const rows = await findMany(args as never);
      if (args.where.trigger === "MANUAL") await prisma.backup.updateMany({ data: { heartbeatAt: t0 } });
      return rows;
    }) as never);
    expect(await recoverStaleBackups(t0, onFinalFailure)).toBe(0);
    expect(onFinalFailure).not.toHaveBeenCalled();
  });

  it("sans fonction de notification explicite : defaut", async () => {
    await makeBackupRow({ trigger: "MANUAL", status: "RUNNING", attempts: 1, lockedBy: "w", heartbeatAt: stale });
    expect(await recoverStaleBackups(t0)).toBe(1);
  });
});

describe("defaultRunDeps : retention et notification", () => {
  const withDefaults = (ftp: ReturnType<typeof makeFakeBackupFtp>) =>
    makeRunDeps(ftp, { afterSuccess: defaultRunDeps.afterSuccess, onFinalFailure: defaultRunDeps.onFinalFailure });

  it("AUTO reussie : la retention est appliquee ; MANUAL : rien n'est supprime", async () => {
    await prisma.backupSettings.update({ where: { id: "singleton" }, data: { retention: 1 } });
    const ftp = makeFakeBackupFtp({ files: { "old.tar": "x" } });
    await makeBackupRow({ trigger: "AUTO", status: "DONE", fileName: "old.tar", createdAt: new Date("2026-01-01T00:00:00Z") });
    const manual = await claimed({ trigger: "MANUAL" });
    expect(await runBackup(manual.id, "w1", withDefaults(ftp))).toBe("DONE");
    expect(ftp.files.has("old.tar")).toBe(true);
    await prisma.backup.delete({ where: { id: manual.id } });

    const auto = await claimed({ trigger: "AUTO" });
    expect(await runBackup(auto.id, "w1", withDefaults(ftp))).toBe("DONE");
    expect(ftp.files.has("old.tar")).toBe(false);
    expect(await prisma.backup.count({ where: { trigger: "AUTO", status: "DONE" } })).toBe(1);
  });

  it("retention sans reglages : garde la derniere", async () => {
    const ftp = makeFakeBackupFtp();
    await prisma.backupSettings.deleteMany();
    await defaultRunDeps.afterSuccess!(await makeBackupRow({ trigger: "AUTO", status: "DONE" }), ftp);
    expect(await prisma.backup.count()).toBe(1);
  });

  it("echec definitif : notification creee pour un SUPER_ADMIN", async () => {
    const sa = await prisma.user.create({
      data: { email: `sa-${Date.now()}@x.test`, password: "x", name: "SA", isStaff: true, staffRole: "SUPER_ADMIN" },
    });
    __mailTesting.setResolveTransporter(
      async () =>
        ({ transporter: {}, from: "x@y", contactEmail: "", contactPhone: "", settings: {} }) as unknown as ResolvedTransport,
    );
    const row = await claimed({ trigger: "MANUAL" });
    const deps = withDefaults(makeFakeBackupFtp({ failOn: { upload: new Error("KO") } }));
    expect(await runBackup(row.id, "w1", deps)).toBe("FAILED");
    __mailTesting.reset();
    const notif = await prisma.notification.findFirst({ where: { userId: sa.id, type: "BACKUP_FAILED" } });
    expect(notif).not.toBeNull();
  });
});

describe("defaultRunDeps", () => {
  it("branche les vraies fonctions", async () => {
    expect(defaultRunDeps.connectFtp).toBe(connectBackupFtp);
    expect(defaultRunDeps.createArchive).toBe(createBackupArchive);
    expect(defaultRunDeps.now()).toBeInstanceOf(Date);
    await defaultRunDeps.dump({ outFile: "/nonexistent/dir/out.gz", tmpDir: "/nonexistent" }).catch(() => undefined);
  });
});
