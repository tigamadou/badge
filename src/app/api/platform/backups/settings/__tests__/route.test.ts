import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { makeStaff, makeUser } from "@/test/factories";
import { makeBackupSettings } from "@/test/factories-backups";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { GET, PATCH } from "../route";

const PASSWORD = "Pw-Route-Unique-42";
const ctx = { params: Promise.resolve({}) };

async function as(role: "SUPER_ADMIN" | "STAFF_ADMIN") {
  const u = await makeStaff(role);
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: u.id, email: u.email, isStaff: true } } as never);
  return u;
}
const patch = (body: unknown, raw = false) =>
  PATCH(
    new NextRequest("http://localhost/api/platform/backups/settings", {
      method: "PATCH",
      body: raw ? (body as string) : JSON.stringify(body),
      headers: { "content-type": "application/json" },
    }),
    ctx,
  );
const get = () => GET(new NextRequest("http://localhost/api/platform/backups/settings"), ctx);

beforeEach(async () => {
  vi.mocked(getServerSession).mockReset();
  await prisma.backupSettings.deleteMany();
});

describe("permissions", () => {
  it("401 sans session, 403 non staff et STAFF_ADMIN, 200 SUPER_ADMIN", async () => {
    vi.mocked(getServerSession).mockResolvedValue(null as never);
    expect((await get()).status).toBe(401);
    const plain = await makeUser();
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: plain.id } } as never);
    expect((await get()).status).toBe(403);
    await as("STAFF_ADMIN");
    expect((await get()).status).toBe(403);
    expect((await patch({ retention: 3 })).status).toBe(403);
    await as("SUPER_ADMIN");
    expect((await get()).status).toBe(200);
    expect((await patch({ retention: 3 })).status).toBe(200);
  });
});

describe("GET", () => {
  it("vue publique sans le mot de passe", async () => {
    await as("SUPER_ADMIN");
    await makeBackupSettings({ ftpPassword: PASSWORD });
    const res = await get();
    const text = await res.text();
    expect(JSON.parse(text).settings.ftpPasswordSet).toBe(true);
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain("\"ftpPassword\"");
  });

  it("cree la ligne aux defauts", async () => {
    await as("SUPER_ADMIN");
    const { settings } = await (await get()).json();
    expect(settings).toMatchObject({ ftpPort: 21, ftpSecure: true, ftpPasswordSet: false, nextRunAt: null });
  });
});

describe("PATCH", () => {
  it("enregistre, conserve ou remplace le mot de passe, calcule la prochaine execution", async () => {
    await as("SUPER_ADMIN");
    await makeBackupSettings({ ftpPassword: "ancien-pw" });
    let res = await patch({ ftpHost: "h.test", ftpPassword: "", frequency: "DAILY", hour: 3 });
    let body = await res.json();
    expect(body.settings).toMatchObject({ ftpHost: "h.test", frequency: "DAILY", hour: 3, ftpPasswordSet: true });
    expect(body.settings.nextRunAt).toEqual(expect.any(String));
    expect((await prisma.backupSettings.findUnique({ where: { id: "singleton" } }))?.ftpPassword).toBe("ancien-pw");

    res = await patch({ ftpPassword: PASSWORD });
    const text = await res.text();
    expect(text).not.toContain(PASSWORD);
    expect((await prisma.backupSettings.findUnique({ where: { id: "singleton" } }))?.ftpPassword).toBe(PASSWORD);

    body = await (await patch({ frequency: "DISABLED" })).json();
    expect(body.settings.nextRunAt).toBeNull();
  });

  it.each([
    ["champ inconnu", { lastCheckOk: true }],
    ["port 0", { ftpPort: 0 }],
    ["port 65536", { ftpPort: 65536 }],
    ["heure 24", { hour: 24 }],
    ["jour du mois 29", { dayOfMonth: 29 }],
    ["jour de semaine 0", { weekday: 0 }],
    ["jour de semaine 8", { weekday: 8 }],
    ["retention 0", { retention: 0 }],
    ["frequence inconnue", { frequency: "HOURLY" }],
    ["valide + invalide", { ftpHost: "x.test", hour: 99 }],
  ])("%s : 400 sans ecriture ni audit", async (_n, body) => {
    await as("SUPER_ADMIN");
    await makeBackupSettings({ ftpHost: "avant.test" });
    const res = await patch(body);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("VALIDATION");
    expect((await prisma.backupSettings.findUnique({ where: { id: "singleton" } }))?.ftpHost).toBe("avant.test");
    expect(await prisma.activityLog.count({ where: { type: "BACKUP_SETTINGS_UPDATED" } })).toBe(0);
  });

  it("corps vide : NOTHING_TO_UPDATE ; non JSON : 400", async () => {
    await as("SUPER_ADMIN");
    const res = await patch({});
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("NOTHING_TO_UPDATE");
    const bad = await patch("pas du json", true);
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe("VALIDATION");
  });

  it("audit sans la valeur du mot de passe", async () => {
    const u = await as("SUPER_ADMIN");
    await patch({ ftpHost: "h.test", ftpPassword: PASSWORD });
    const rows = await prisma.activityLog.findMany({ where: { type: "BACKUP_SETTINGS_UPDATED" } });
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(u.id);
    expect(rows[0].details).toMatchObject({ changedFields: ["ftpHost", "ftpPassword"], ftpPasswordChanged: true, values: { ftpHost: "h.test" } });
    expect(JSON.stringify(rows[0].details)).not.toContain(PASSWORD);
  });

  it("changer l'hote efface le dernier test, changer la retention le conserve", async () => {
    await as("SUPER_ADMIN");
    await makeBackupSettings({ lastCheckAt: new Date(), lastCheckOk: true });
    let { settings } = await (await patch({ retention: 9 })).json();
    expect(settings.lastCheckOk).toBe(true);
    ({ settings } = await (await patch({ ftpHost: "nouveau.test" })).json());
    expect(settings).toMatchObject({ lastCheckOk: null, lastCheckAt: null });
  });
});
