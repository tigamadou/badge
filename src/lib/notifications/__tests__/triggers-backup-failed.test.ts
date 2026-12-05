import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { __mailTesting, type ResolvedTransport } from "@/lib/mail";
import { enqueueEmail } from "@/lib/jobs/enqueue-email";
import { notifyBackupFailed } from "../triggers";
import { makeUser } from "./helpers";

vi.mock("@/lib/jobs/enqueue-email", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/jobs/enqueue-email")>()),
  enqueueEmail: vi.fn(async () => undefined),
}));

beforeEach(() => {
  vi.mocked(enqueueEmail).mockReset();
  vi.mocked(enqueueEmail).mockResolvedValue(undefined);
  __mailTesting.setResolveTransporter(
    async () =>
      ({ transporter: {}, from: "x@y", contactEmail: "", contactPhone: "", settings: {} }) as unknown as ResolvedTransport,
  );
});
afterEach(() => {
  __mailTesting.reset();
  vi.restoreAllMocks();
});

const backup = { id: "b1", trigger: "AUTO" as const, attempts: 2 };

describe("notifyBackupFailed", () => {
  it("notifie le SUPER_ADMIN et enfile un e-mail ; ni STAFF_ADMIN, ni compte bloque ou archive", async () => {
    const sa = await makeUser({ staffRole: "SUPER_ADMIN" });
    await makeUser({ staffRole: "STAFF_ADMIN" });
    await makeUser({ staffRole: "SUPER_ADMIN", blocked: true });
    await makeUser({ staffRole: "SUPER_ADMIN", archived: true });
    await notifyBackupFailed(backup);
    const rows = await prisma.notification.findMany({ where: { type: "BACKUP_FAILED" } });
    expect(rows.map((r) => r.userId)).toEqual([sa.id]);
    expect(rows[0]).toMatchObject({ scope: "PLATFORM", href: "/platform/backups", title: "Sauvegarde en échec" });
    expect(enqueueEmail).toHaveBeenCalledTimes(1);
  });

  it("ne reprend aucun texte d'erreur dans le contenu", async () => {
    await makeUser({ staffRole: "SUPER_ADMIN" });
    await notifyBackupFailed({ ...backup, trigger: "MANUAL", error: "mot de passe ***" } as typeof backup);
    const row = await prisma.notification.findFirstOrThrow({ where: { type: "BACKUP_FAILED" } });
    expect(row.body).not.toContain("***");
    expect(row.body).toContain("manuelle");
  });

  it("un echec d'enfilement ne leve pas", async () => {
    await makeUser({ staffRole: "SUPER_ADMIN" });
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.mocked(enqueueEmail).mockRejectedValue(new Error("file KO"));
    await expect(notifyBackupFailed(backup)).resolves.toBeUndefined();
  });
});
