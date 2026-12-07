import { describe, it, expect, beforeEach, afterAll, vi } from "vitest";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";

import { prisma } from "@/lib/prisma";
import { makeLegalVersion, makeOrg, makeOrgMember, makeStaff, seedFactories } from "@/test/factories";

vi.mock("@/lib/legal/acceptance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/acceptance")>();
  return { ...actual, recordAcceptance: vi.fn(actual.recordAcceptance) };
});

vi.mock("@/lib/recaptcha", () => ({
  verifyRecaptcha: vi.fn().mockResolvedValue({ ok: true }),
}));

import { verifyRecaptcha } from "@/lib/recaptcha";
import { LegalAcceptanceError, recordAcceptance } from "@/lib/legal/acceptance";
import { seedRecaptchaPlatform, clearRecaptchaPlatform } from "./recaptcha-platform";

async function cleanDb() {
  await prisma.activityLog.deleteMany();
  await prisma.legalAcceptance.deleteMany();
  await prisma.eventMembership.deleteMany();
  await prisma.orgMembership.deleteMany();
  await prisma.event.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.user.deleteMany();
}

function makeReq(body: unknown) {
  return new NextRequest("http://localhost/api/auth/setup-password", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

function makeRawReq(rawBody: string) {
  return new NextRequest("http://localhost/api/auth/setup-password", {
    method: "POST",
    body: rawBody,
    headers: { "content-type": "application/json" },
  });
}

describe("POST /api/auth/setup-password", () => {
  beforeEach(async () => {
    await cleanDb();
    await seedRecaptchaPlatform();
    vi.mocked(verifyRecaptcha).mockClear();
    vi.mocked(recordAcceptance).mockClear();
    seedFactories(4901);
  });

  afterAll(clearRecaptchaPlatform);

  it("returns 400 when body is invalid (missing token)", async () => {
    const { POST } = await import("@/app/api/auth/setup-password/route");
    const res = await POST(makeReq({ password: "secret123" }));
    expect(res.status).toBe(400);
  });

  it("returns 400 INVALID_BODY when the JSON body is malformed (req.json() rejects)", async () => {
    const { POST } = await import("@/app/api/auth/setup-password/route");
    const res = await POST(makeRawReq("{not-json"));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("INVALID_BODY");
  });

  it("returns 400 when password is too short", async () => {
    const { POST } = await import("@/app/api/auth/setup-password/route");
    const res = await POST(makeReq({ token: "whatever", password: "abc" }));
    expect(res.status).toBe(400);
  });

  it("returns 400 INVALID_OR_EXPIRED_TOKEN when token is unknown", async () => {
    const { POST } = await import("@/app/api/auth/setup-password/route");
    const res = await POST(makeReq({ token: "nope", password: "secret123" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("INVALID_OR_EXPIRED_TOKEN");
  });

  it("returns 400 INVALID_OR_EXPIRED_TOKEN when token is expired", async () => {
    const u = await prisma.user.create({
      data: {
        email: "exp@x.local",
        password: "",
        name: "Exp",
        inviteToken: "tok-expired",
        inviteTokenExpiry: new Date(Date.now() - 1000),
      },
    });
    const { POST } = await import("@/app/api/auth/setup-password/route");
    const res = await POST(makeReq({ token: "tok-expired", password: "secret123" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("INVALID_OR_EXPIRED_TOKEN");

    // Password ne doit pas avoir change
    const reloaded = await prisma.user.findUnique({ where: { id: u.id } });
    expect(reloaded?.password).toBe("");
    expect(reloaded?.inviteToken).toBe("tok-expired");
  });

  it("returns 400 INVALID_OR_EXPIRED_TOKEN when user is archived", async () => {
    await prisma.user.create({
      data: {
        email: "arch@x.local",
        password: "",
        name: "Arch",
        archived: true,
        archivedAt: new Date(),
        inviteToken: "tok-archived",
        inviteTokenExpiry: new Date(Date.now() + 24 * 3600 * 1000),
      },
    });
    const { POST } = await import("@/app/api/auth/setup-password/route");
    const res = await POST(makeReq({ token: "tok-archived", password: "secret123" }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("INVALID_OR_EXPIRED_TOKEN");
  });

  it("returns 200, persists hashed password, clears token, logs USER_PASSWORD_SET", async () => {
    const u = await prisma.user.create({
      data: {
        email: "ok@x.local",
        password: "",
        name: "OK",
        inviteToken: "tok-ok",
        inviteTokenExpiry: new Date(Date.now() + 24 * 3600 * 1000),
      },
    });
    const { POST } = await import("@/app/api/auth/setup-password/route");
    const res = await POST(makeReq({ token: "tok-ok", password: "secret123" }));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.email).toBe("ok@x.local");

    const updated = await prisma.user.findUnique({ where: { id: u.id } });
    expect(updated?.inviteToken).toBeNull();
    expect(updated?.inviteTokenExpiry).toBeNull();
    expect(updated?.password).not.toBe("");
    expect(updated?.password).not.toBe("secret123");
    expect(await bcrypt.compare("secret123", updated!.password)).toBe(true);

    const log = await prisma.activityLog.findFirst({
      where: { type: "USER_PASSWORD_SET" },
    });
    expect(log).not.toBeNull();
    expect(log?.userId).toBe(u.id);
    expect(log?.targetId).toBe(u.id);
    const details = log?.details as { setupViaInvite?: boolean } | null;
    expect(details?.setupViaInvite).toBe(true);
    // Le password ne doit JAMAIS apparaitre dans les details
    expect(JSON.stringify(log?.details ?? {})).not.toContain("secret123");
  });

  describe("reCAPTCHA", () => {
    async function seedInvitedUser(token: string) {
      return prisma.user.create({
        data: {
          email: `${token}@x.local`,
          password: "",
          name: "Invite",
          inviteToken: token,
          inviteTokenExpiry: new Date(Date.now() + 24 * 3600 * 1000),
        },
      });
    }

    it("transmet le jeton, la cle secrete et l'IP du client a la verification", async () => {
      await seedInvitedUser("tok-captcha-ok");
      const { POST } = await import("@/app/api/auth/setup-password/route");
      const req = new NextRequest("http://localhost/api/auth/setup-password", {
        method: "POST",
        body: JSON.stringify({ token: "tok-captcha-ok", password: "secret123", recaptchaToken: "jeton-google" }),
        headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" },
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      expect(verifyRecaptcha).toHaveBeenCalledWith({
        enabled: true,
        secretKey: "secret-key",
        token: "jeton-google",
        remoteIp: "203.0.113.9",
      });
    });

    it("refuse en 400 RECAPTCHA_* et laisse le compte intact quand la verification echoue", async () => {
      const u = await seedInvitedUser("tok-captcha-ko");
      vi.mocked(verifyRecaptcha).mockResolvedValueOnce({ ok: false, code: "MISSING_TOKEN" });
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

      const { POST } = await import("@/app/api/auth/setup-password/route");
      const res = await POST(makeReq({ token: "tok-captcha-ko", password: "secret123" }));

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.code).toBe("RECAPTCHA_MISSING_TOKEN");
      expect(warn).toHaveBeenCalledWith(
        "[recaptcha] verification refusee",
        expect.objectContaining({ route: "setup-password", code: "MISSING_TOKEN" }),
      );
      warn.mockRestore();

      const reloaded = await prisma.user.findUnique({ where: { id: u.id } });
      expect(reloaded?.password).toBe("");
      expect(reloaded?.inviteToken).toBe("tok-captcha-ko");
    });

    it("verifie le jeton avant de consulter l'invitation (pas d'indication sur la validite du lien)", async () => {
      vi.mocked(verifyRecaptcha).mockResolvedValueOnce({ ok: false, code: "LOW_SCORE" });
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

      const { POST } = await import("@/app/api/auth/setup-password/route");
      const res = await POST(makeReq({ token: "lien-inexistant", password: "secret123" }));

      expect((await res.json()).code).toBe("RECAPTCHA_LOW_SCORE");
      warn.mockRestore();
    });
  });

  describe("acceptation des conditions", () => {
    const invited = () => ({
      password: "",
      inviteToken: "tok-legal",
      inviteTokenExpiry: new Date(Date.now() + 24 * 3600 * 1000),
    });
    const post = async (body: Record<string, unknown>) => {
      const { POST } = await import("@/app/api/auth/setup-password/route");
      return POST(makeReq({ token: "tok-legal", password: "secret123", ...body }));
    };
    const unchanged = async (userId: string) => {
      const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
      expect(u.password).toBe("");
      expect(u.inviteToken).toBe("tok-legal");
    };

    it("un jeton invalide reste 400 avant tout controle d'acceptation", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      const { POST } = await import("@/app/api/auth/setup-password/route");
      const res = await POST(makeReq({ token: "nope", password: "secret123" }));
      expect(res.status).toBe(400);
      expect((await res.json()).code).toBe("INVALID_OR_EXPIRED_TOKEN");
    });

    it("refuse en 422 sans acceptTerms et laisse le compte intact", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      const org = await makeOrg();
      const user = await makeOrgMember(org.id, "AGENT", invited());
      const res = await post({});
      expect(res.status).toBe(422);
      const body = await res.json();
      expect(body.code).toBe("ACCEPTANCE_REQUIRED");
      expect(body.missing).toEqual([{ documentKey: "terms", orgId: null }]);
      await unchanged(user.id);
    });

    it("enregistre la preuve des CGU, une seule fois dans le journal", async () => {
      const version = await makeLegalVersion("terms", { change: "INITIAL" });
      const org = await makeOrg();
      const user = await makeOrgMember(org.id, "AGENT", invited());
      const res = await post({ acceptTerms: true });
      expect(res.status).toBe(200);
      const rows = await prisma.legalAcceptance.findMany({ where: { userId: user.id } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ versionId: version.id, orgId: null, scopeKey: "" });
      expect(await prisma.activityLog.count({ where: { type: "LEGAL_TERMS_ACCEPTED", userId: user.id } })).toBe(1);
      expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).inviteToken).toBeNull();
    });

    it("exige les conditions de service de l'organisation dont il est proprietaire", async () => {
      await makeLegalVersion("service-terms", { change: "INITIAL" });
      const org = await makeOrg();
      const user = await makeOrgMember(org.id, "OWNER", invited());

      const refused = await post({});
      expect(refused.status).toBe(422);
      expect((await refused.json()).missing).toEqual([{ documentKey: "service-terms", orgId: org.id }]);
      await unchanged(user.id);

      const ok = await post({ acceptServiceTermsOrgIds: [org.id] });
      expect(ok.status).toBe(200);
      const rows = await prisma.legalAcceptance.findMany({ where: { userId: user.id } });
      expect(rows.map((r) => r.orgId)).toEqual([org.id]);
    });

    it("exige une case par organisation possedee", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      await makeLegalVersion("service-terms", { change: "INITIAL" });
      const orgA = await makeOrg();
      const orgB = await makeOrg();
      const user = await makeOrgMember(orgA.id, "OWNER", invited());
      await prisma.orgMembership.create({
        data: {
          userId: user.id,
          orgId: orgB.id,
          role: "OWNER",
          roleId: (await prisma.orgMembership.findFirstOrThrow({ where: { userId: user.id } })).roleId,
        },
      });

      const partial = await post({ acceptTerms: true, acceptServiceTermsOrgIds: [orgA.id] });
      expect(partial.status).toBe(422);
      expect((await partial.json()).missing).toEqual([{ documentKey: "service-terms", orgId: orgB.id }]);
      expect(await prisma.legalAcceptance.count()).toBe(0);

      const full = await post({ acceptTerms: true, acceptServiceTermsOrgIds: [orgA.id, orgB.id] });
      expect(full.status).toBe(200);
      expect(await prisma.legalAcceptance.count({ where: { userId: user.id } })).toBe(3);
    });

    it("ne demande rien pour une organisation deja couverte par un autre proprietaire ni pour une organisation archivee", async () => {
      const version = await makeLegalVersion("service-terms", { change: "INITIAL" });
      const covered = await makeOrg();
      const archived = await makeOrg({ archived: true, archivedAt: new Date() });
      const other = await makeOrgMember(covered.id, "OWNER");
      await prisma.legalAcceptance.create({
        data: {
          userId: other.id,
          versionId: version.id,
          orgId: covered.id,
          scopeKey: covered.id,
          renderedTextHash: (await prisma.legalRenderedText.create({ data: { sha256: "a".repeat(64), content: "x" } })).sha256,
        },
      });
      const user = await makeOrgMember(covered.id, "OWNER", invited());
      await prisma.orgMembership.create({
        data: {
          userId: user.id,
          orgId: archived.id,
          role: "OWNER",
          roleId: (await prisma.orgMembership.findFirstOrThrow({ where: { userId: user.id } })).roleId,
        },
      });
      const res = await post({});
      expect(res.status).toBe(200);
      expect(await prisma.legalAcceptance.count({ where: { userId: user.id } })).toBe(0);
    });

    it("ignore l'id d'une organisation dont il n'est pas proprietaire", async () => {
      await makeLegalVersion("service-terms", { change: "INITIAL" });
      const org = await makeOrg();
      const foreign = await makeOrg();
      const user = await makeOrgMember(org.id, "AGENT", invited());
      const res = await post({ acceptServiceTermsOrgIds: [foreign.id, org.id] });
      expect(res.status).toBe(200);
      expect(await prisma.legalAcceptance.count({ where: { userId: user.id } })).toBe(0);
    });

    it("n'exige rien d'un staff plateforme", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      await makeLegalVersion("service-terms", { change: "INITIAL" });
      const staff = await makeStaff("SUPER_ADMIN", invited());
      const res = await post({});
      expect(res.status).toBe(200);
      expect(await prisma.legalAcceptance.count({ where: { userId: staff.id } })).toBe(0);
    });

    it("n'exige rien d'un compte deja a jour", async () => {
      const version = await makeLegalVersion("terms", { change: "INITIAL" });
      const user = await makeOrgMember((await makeOrg()).id, "AGENT", invited());
      const text = await prisma.legalRenderedText.create({ data: { sha256: "b".repeat(64), content: "x" } });
      await prisma.legalAcceptance.create({
        data: { userId: user.id, versionId: version.id, scopeKey: "", renderedTextHash: text.sha256 },
      });
      const res = await post({});
      expect(res.status).toBe(200);
      expect(recordAcceptance).not.toHaveBeenCalled();
    });

    it("n'exige rien quand aucune version n'est publiee", async () => {
      const user = await makeOrgMember((await makeOrg()).id, "OWNER", invited());
      const res = await post({});
      expect(res.status).toBe(200);
      expect(await prisma.legalAcceptance.count({ where: { userId: user.id } })).toBe(0);
    });

    it("annule le mot de passe si l'enregistrement de la preuve echoue", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      const user = await makeOrgMember((await makeOrg()).id, "AGENT", invited());
      vi.mocked(recordAcceptance).mockRejectedValueOnce(new Error("boom"));
      await expect(post({ acceptTerms: true })).rejects.toThrow("boom");
      await unchanged(user.id);
      expect(await prisma.activityLog.count({ where: { type: "USER_PASSWORD_SET" } })).toBe(0);
    });

    it("repond 503 LEGAL_SETTINGS_INCOMPLETE et laisse le compte intact quand les reglages legaux sont vides (A16)", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      const user = await makeOrgMember((await makeOrg()).id, "AGENT", invited());
      vi.mocked(recordAcceptance).mockRejectedValueOnce(new LegalAcceptanceError("TEXT_UNRESOLVED"));
      const res = await post({ acceptTerms: true });
      expect(res.status).toBe(503);
      expect((await res.json()).code).toBe("LEGAL_SETTINGS_INCOMPLETE");
      await unchanged(user.id);
    });

    it("propage une autre LegalAcceptanceError", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      await makeOrgMember((await makeOrg()).id, "AGENT", invited());
      vi.mocked(recordAcceptance).mockRejectedValueOnce(new LegalAcceptanceError("TEXT_CHANGED"));
      await expect(post({ acceptTerms: true })).rejects.toThrow("TEXT_CHANGED");
    });
  });
});
