import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";

import { prisma } from "@/lib/prisma";
import { hashToken, EMAIL_VERIFY_TTL_MS } from "@/lib/auth-tokens";
import { resetRateLimitForTests } from "@/lib/rate-limit";
import { makeLegalVersion, seedFactories } from "@/test/factories";

vi.mock("@/lib/mail", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/mail")>();
  return {
    ...actual,
    sendAccountVerifyEmail: vi.fn(),
    sendAccountPasswordReset: vi.fn(),
    sendRegistrationConfirmation: vi.fn(),
    sendRegistrationResubmitted: vi.fn(),
    sendStatusNotification: vi.fn(),
    sendBadgePrintedNotification: vi.fn(),
  };
});

vi.mock("@/lib/legal/acceptance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/legal/acceptance")>();
  return { ...actual, recordAcceptance: vi.fn(actual.recordAcceptance) };
});

vi.mock("@/lib/recaptcha", () => ({
  verifyRecaptcha: vi.fn().mockResolvedValue({ ok: true }),
}));

import { sendAccountVerifyEmail } from "@/lib/mail";
import { verifyRecaptcha } from "@/lib/recaptcha";
import { LegalAcceptanceError, recordAcceptance } from "@/lib/legal/acceptance";

function makeRawReq(rawBody: string): NextRequest {
  return new NextRequest("http://localhost/api/auth/register", {
    method: "POST",
    body: rawBody,
    headers: { "content-type": "application/json" },
  });
}

async function seedPlatform() {
  await prisma.platformSettings.upsert({
    where: { id: "singleton" },
    create: {
      id: "singleton",
      smtpHost: "localhost",
      smtpPort: 587,
      smtpFrom: "noreply@v2-11-register.test",
      smtpUser: "",
      smtpPassword: "",
      smtpSecure: false,
      recaptchaEnabled: false,
      recaptchaSiteKey: "",
      recaptchaSecretKey: "",
    },
    update: { recaptchaEnabled: false },
  });
}

// Les cas hors acceptation cochent la case par defaut ; `acceptTerms` explicite l'emporte.
function makeReq(body: Record<string, unknown>, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ acceptTerms: true, ...body }),
    headers: { "content-type": "application/json", ...headers },
  });
}

describe("POST /api/auth/register", () => {
  beforeEach(async () => {
    resetRateLimitForTests();
    seedFactories(4801);
    vi.mocked(sendAccountVerifyEmail).mockClear();
    vi.mocked(recordAcceptance).mockClear();
    await seedPlatform();
  });

  it("returns 201 and creates the user with a hashed email verify token (~24h)", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    const before = Date.now();
    const res = await POST(
      makeReq({
        email: "alice@v2-11-register.test",
        password: "password123",
        name: "Alice",
      }),
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(typeof json.userId).toBe("string");

    const user = await prisma.user.findUnique({ where: { id: json.userId } });
    expect(user).not.toBeNull();
    expect(user?.email).toBe("alice@v2-11-register.test");
    expect(user?.password).not.toBe("password123");
    expect(user?.emailVerifyToken).toBeTruthy();
    // Token stored is a hash, not the plain token.
    expect(user!.emailVerifyToken!.length).toBe(64); // sha256 hex = 64 chars

    // expiry ~24h from now
    expect(user?.emailVerifyTokenExpiry).toBeInstanceOf(Date);
    const exp = user!.emailVerifyTokenExpiry!.getTime();
    expect(exp).toBeGreaterThanOrEqual(before + EMAIL_VERIFY_TTL_MS - 1000);
    expect(exp).toBeLessThanOrEqual(Date.now() + EMAIL_VERIFY_TTL_MS + 1000);

    // mail sent with plain token (we receive the plain token argument)
    expect(vi.mocked(sendAccountVerifyEmail)).toHaveBeenCalledTimes(1);
    const [userIdArg, plainToken] = vi.mocked(sendAccountVerifyEmail).mock.calls[0]!;
    expect(userIdArg).toBe(json.userId);
    expect(typeof plainToken).toBe("string");
    expect(plainToken.length).toBeGreaterThanOrEqual(40);
    // The hash of the plain token must match what's stored.
    expect(hashToken(plainToken)).toBe(user!.emailVerifyToken);

    // activity log
    const log = await prisma.activityLog.findFirst({
      where: { type: "USER_REGISTERED", userId: json.userId },
    });
    expect(log).not.toBeNull();
  });

  it("returns 409 when the email is already taken", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    await prisma.user.create({
      data: {
        email: "dup@v2-11-register.test",
        password: "h",
        name: "Existing",
      },
    });
    const res = await POST(
      makeReq({
        email: "dup@v2-11-register.test",
        password: "password123",
        name: "Dup",
      }),
    );
    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.code).toBe("EMAIL_TAKEN");
  });

  it("returns 400 when the password is too short", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(
      makeReq({
        email: "shortpw@v2-11-register.test",
        password: "abc",
        name: "Short",
      }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("INVALID_BODY");
  });

  it("returns 400 when the email is invalid", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(
      makeReq({
        email: "not-an-email",
        password: "password123",
        name: "Bad",
      }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("INVALID_BODY");
  });

  it("returns 400 INVALID_BODY when the JSON body is malformed (req.json() rejects)", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(makeRawReq("{not-json"));
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("INVALID_BODY");
  });

  it("returns 400 RECAPTCHA_* when recaptcha verification fails", async () => {
    vi.mocked(verifyRecaptcha).mockResolvedValueOnce({ ok: false, code: "LOW_SCORE" });
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(
      makeReq({
        email: "recaptcha-ko@v2-11-register.test",
        password: "password123",
        name: "Ko",
      }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.code).toBe("RECAPTCHA_LOW_SCORE");
    const user = await prisma.user.findUnique({
      where: { email: "recaptcha-ko@v2-11-register.test" },
    });
    expect(user).toBeNull();
  });

  it("returns 403 EMAIL_BLOCKED when the email is platform-blocked", async () => {
    const email = "blocked@v2-11-register.test";
    await prisma.blockedEmail.create({
      data: { email, eventId: null, reason: "test" },
    });
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(
      makeReq({ email, password: "password123", name: "Blocked" }),
    );
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.code).toBe("EMAIL_BLOCKED");
    const user = await prisma.user.findUnique({ where: { email } });
    expect(user).toBeNull();
  });

  it("returns 429 RATE_LIMITED after exceeding the request quota", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    let last;
    for (let i = 0; i < 11; i++) {
      last = await POST(
        makeReq({
          email: `quota-${i}@v2-11-register.test`,
          password: "password123",
          name: "Quota",
        }),
      );
    }
    expect(last!.status).toBe(429);
    const json = await last!.json();
    expect(json.code).toBe("RATE_LIMITED");
    expect(last!.headers.get("Retry-After")).toBeTruthy();
  });

  it("propage un next interne jusqu'au lien de verification", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(
      makeReq({
        email: "next-ok@v2-11-register.test",
        password: "password123",
        name: "Awa",
        next: "/e/salon-2026/register",
      }),
    );
    expect(res.status).toBe(201);
    expect(sendAccountVerifyEmail).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      "/e/salon-2026/register",
    );
  });

  it("ignore un next externe sans faire echouer l'inscription", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(
      makeReq({
        email: "next-evil@v2-11-register.test",
        password: "password123",
        name: "Awa",
        next: "https://evil.example/phish",
      }),
    );
    expect(res.status).toBe(201);
    expect(sendAccountVerifyEmail).toHaveBeenCalledWith(expect.any(String), expect.any(String), null);
  });

  it("accepte next: null, envoye par le formulaire quand il n'y a pas de destination", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(
      makeReq({
        email: "next-null@v2-11-register.test",
        password: "password123",
        name: "Awa",
        next: null,
      }),
    );
    expect(res.status).toBe(201);
    expect(sendAccountVerifyEmail).toHaveBeenCalledWith(expect.any(String), expect.any(String), null);
  });

  it("envoie sans destination quand next est absent", async () => {
    const { POST } = await import("@/app/api/auth/register/route");
    const res = await POST(
      makeReq({
        email: "next-absent@v2-11-register.test",
        password: "password123",
        name: "Awa",
      }),
    );
    expect(res.status).toBe(201);
    expect(sendAccountVerifyEmail).toHaveBeenCalledWith(expect.any(String), expect.any(String), null);
  });

  describe("acceptation des CGU", () => {
    const body = { email: "cgu@v2-11-register.test", password: "password123", name: "Cgu" };

    it.each([
      ["absent", undefined],
      ["false", false],
    ])("renvoie 422 ACCEPTANCE_REQUIRED quand acceptTerms est %s", async (_label, value) => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      const { POST } = await import("@/app/api/auth/register/route");
      const res = await POST(makeReq({ ...body, acceptTerms: value }));
      expect(res.status).toBe(422);
      const json = await res.json();
      expect(json.code).toBe("ACCEPTANCE_REQUIRED");
      expect(json.missing).toEqual([{ documentKey: "terms", orgId: null }]);
      expect(await prisma.user.findUnique({ where: { email: body.email } })).toBeNull();
      expect(sendAccountVerifyEmail).not.toHaveBeenCalled();
    });

    it("enregistre la preuve avec IP et agent, une seule fois dans le journal", async () => {
      const version = await makeLegalVersion("terms", { change: "INITIAL" });
      const { POST } = await import("@/app/api/auth/register/route");
      const res = await POST(makeReq(body, { "x-forwarded-for": "203.0.113.7", "user-agent": "vitest-agent" }));
      expect(res.status).toBe(201);
      const { userId } = await res.json();
      const rows = await prisma.legalAcceptance.findMany({ where: { userId } });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        versionId: version.id,
        scopeKey: "",
        orgId: null,
        ipAddress: "203.0.113.7",
        userAgent: "vitest-agent",
      });
      expect(rows[0]!.renderedTextHash.length).toBeGreaterThan(0);
      expect(await prisma.activityLog.count({ where: { type: "LEGAL_TERMS_ACCEPTED", userId } })).toBe(1);
    });

    it("vise la version exigee, pas une version a venir", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      const major = await makeLegalVersion("terms", { change: "MAJOR" });
      await makeLegalVersion("terms", {
        change: "MAJOR",
        effectiveAt: new Date(Date.now() + 30 * 86_400_000),
      });
      const { POST } = await import("@/app/api/auth/register/route");
      const res = await POST(makeReq(body));
      expect(res.status).toBe(201);
      const { userId } = await res.json();
      const rows = await prisma.legalAcceptance.findMany({ where: { userId } });
      expect(rows.map((r) => r.versionId)).toEqual([major.id]);
    });

    it("exige la case meme sans version publiee, puis inscrit sans preuve", async () => {
      const { POST } = await import("@/app/api/auth/register/route");
      const refused = await POST(makeReq({ ...body, acceptTerms: undefined }));
      expect(refused.status).toBe(422);
      const ok = await POST(makeReq(body));
      expect(ok.status).toBe(201);
      expect(await prisma.legalAcceptance.count()).toBe(0);
      expect(recordAcceptance).not.toHaveBeenCalled();
    });

    it("annule tout si l'enregistrement de la preuve echoue (aucun compte, aucun e-mail)", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      vi.mocked(recordAcceptance).mockRejectedValueOnce(new Error("boom"));
      const { POST } = await import("@/app/api/auth/register/route");
      await expect(POST(makeReq(body))).rejects.toThrow("boom");
      expect(await prisma.user.findUnique({ where: { email: body.email } })).toBeNull();
      expect(sendAccountVerifyEmail).not.toHaveBeenCalled();
    });

    it("repond 503 LEGAL_SETTINGS_INCOMPLETE sans creer de compte quand les reglages legaux sont vides (A16)", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      vi.mocked(recordAcceptance).mockRejectedValueOnce(new LegalAcceptanceError("TEXT_UNRESOLVED"));
      const { POST } = await import("@/app/api/auth/register/route");
      const res = await POST(makeReq(body));
      expect(res.status).toBe(503);
      expect((await res.json()).code).toBe("LEGAL_SETTINGS_INCOMPLETE");
      expect(await prisma.user.findUnique({ where: { email: body.email } })).toBeNull();
      expect(sendAccountVerifyEmail).not.toHaveBeenCalled();
    });

    it("propage une autre LegalAcceptanceError", async () => {
      await makeLegalVersion("terms", { change: "INITIAL" });
      vi.mocked(recordAcceptance).mockRejectedValueOnce(new LegalAcceptanceError("TEXT_CHANGED"));
      const { POST } = await import("@/app/api/auth/register/route");
      await expect(POST(makeReq(body))).rejects.toThrow("TEXT_CHANGED");
    });

    it("repond 422 avant 409 : un refus ne revele pas l'existence d'un compte", async () => {
      await prisma.user.create({ data: { email: body.email, password: "h", name: "Existing" } });
      const { POST } = await import("@/app/api/auth/register/route");
      const res = await POST(makeReq({ ...body, acceptTerms: undefined }));
      expect(res.status).toBe(422);
    });
  });
});
