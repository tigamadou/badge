import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  OPEN_STATE,
  createMaintenanceStateReader,
  fetchMaintenanceStateOverHttp,
  internalBaseUrl,
  isApiPath,
  isMaintenanceExempt,
  readMaintenanceState,
} from "@/lib/maintenance-mode";

describe("isMaintenanceExempt", () => {
  it.each([
    "/login",
    "/maintenance",
    "/api/health",
    "/api/internal/maintenance",
    "/api/auth",
    "/api/auth/signin",
    "/api/auth/session",
    "/api/webhooks/fedapay",
    "/_next/static/x.js",
    "/org/o1/subscription/return",
    "/org/o1/subscription/return/",
    "/event/e1/print/r1/return",
    "/event/e1/print/r1/return/",
    "/logo.png",
    "/icon.jpeg",
    "/robots.txt",
    "/sitemap.xml",
  ])("exempte %s", (p) => expect(isMaintenanceExempt(p)).toBe(true));

  it.each([
    "/",
    "/verify/BADGE",
    "/api/public/verify/BADGE",
    "/api/platform/x",
    "/org/o1/subscription",
    "/org/o1/subscription/return/extra",
    "/loginx",
    "/api/authx",
    "/event/e1/print/r1",
    "/select",
    "/register",
  ])("n'exempte pas %s", (p) => expect(isMaintenanceExempt(p)).toBe(false));
});

describe("isApiPath", () => {
  it("reconnait /api et ses sous-chemins", () => {
    expect(isApiPath("/api")).toBe(true);
    expect(isApiPath("/api/x")).toBe(true);
    expect(isApiPath("/apix")).toBe(false);
    expect(isApiPath("/")).toBe(false);
  });
});

describe("readMaintenanceState", () => {
  beforeEach(async () => {
    await prisma.platformSettings.deleteMany({ where: { id: "singleton" } });
  });

  it("ligne absente : ouvert", async () => {
    expect(await readMaintenanceState(prisma)).toEqual(OPEN_STATE);
  });

  it("actif avec message", async () => {
    await prisma.platformSettings.create({
      data: { id: "singleton", maintenanceEnabled: true, maintenanceMessage: "  Retour à 18 h  " },
    });
    expect(await readMaintenanceState(prisma)).toEqual({ enabled: true, message: "Retour à 18 h" });
  });

  it("message blanc : null", async () => {
    await prisma.platformSettings.create({
      data: { id: "singleton", maintenanceEnabled: true, maintenanceMessage: "   " },
    });
    expect(await readMaintenanceState(prisma)).toEqual({ enabled: true, message: null });
  });
});

describe("createMaintenanceStateReader", () => {
  it("met en cache 10 s puis relit", async () => {
    let t = 0;
    const fetchState = vi.fn(async () => ({ enabled: true, message: null }));
    const read = createMaintenanceStateReader({ fetchState, now: () => t });
    await read();
    t = 9_999;
    await read();
    expect(fetchState).toHaveBeenCalledTimes(1);
    t = 10_000;
    await read();
    expect(fetchState).toHaveBeenCalledTimes(2);
  });

  it("regroupe les lectures simultanées", async () => {
    const fetchState = vi.fn(async () => ({ enabled: false, message: null }));
    const read = createMaintenanceStateReader({ fetchState, now: () => 0 });
    await Promise.all([read(), read(), read()]);
    expect(fetchState).toHaveBeenCalledTimes(1);
  });

  it("exception : ouvert, relu après failureTtlMs seulement", async () => {
    let t = 0;
    const fetchState = vi.fn(async () => {
      throw new Error("down");
    });
    const read = createMaintenanceStateReader({ fetchState, now: () => t, failureTtlMs: 5_000 });
    expect(await read()).toEqual(OPEN_STATE);
    t = 4_999;
    await read();
    expect(fetchState).toHaveBeenCalledTimes(1);
    t = 5_000;
    await read();
    expect(fetchState).toHaveBeenCalledTimes(2);
  });

  it.each([[{ enabled: "x" }], [null], ["texte"]])("valeur invalide %j : ouvert", async (bad) => {
    const read = createMaintenanceStateReader({ fetchState: (async () => bad) as never });
    expect(await read()).toEqual(OPEN_STATE);
  });

  it("utilise les valeurs par défaut (horloge et ttl)", async () => {
    const fetchState = vi.fn(async () => ({ enabled: true, message: "m" }));
    const read = createMaintenanceStateReader({ fetchState });
    await read();
    await read();
    expect(fetchState).toHaveBeenCalledTimes(1);
  });
});

describe("fetchMaintenanceStateOverHttp", () => {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it("succès, avec no-store et signal", async () => {
    const f = vi.fn(async () => json({ enabled: true, message: "m" }));
    const state = await fetchMaintenanceStateOverHttp("http://h:1", f as never);
    expect(state).toEqual({ enabled: true, message: "m" });
    expect(f).toHaveBeenCalledWith("http://h:1/api/internal/maintenance", {
      cache: "no-store",
      signal: expect.any(AbortSignal),
    });
  });

  it("500 : lève", async () => {
    await expect(fetchMaintenanceStateOverHttp("http://h", (async () => json({}, 500)) as never)).rejects.toThrow();
  });

  it("JSON invalide : lève", async () => {
    await expect(
      fetchMaintenanceStateOverHttp("http://h", (async () => new Response("<html>")) as never),
    ).rejects.toThrow();
  });

  it("forme inattendue : lève", async () => {
    await expect(
      fetchMaintenanceStateOverHttp("http://h", (async () => json({ enabled: "oui", message: null })) as never),
    ).rejects.toThrow("unexpected shape");
  });

  it("délai dépassé : lève", async () => {
    const f = (async (_u: string, init: RequestInit) =>
      new Promise((_, reject) => {
        init.signal!.addEventListener("abort", () => reject(new Error("aborted")));
      })) as never;
    await expect(fetchMaintenanceStateOverHttp("http://h", f, 10)).rejects.toThrow();
  });

  it("utilise fetch global par défaut", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ enabled: false, message: null })));
    expect(await fetchMaintenanceStateOverHttp("http://h")).toEqual(OPEN_STATE);
    vi.unstubAllGlobals();
  });
});

describe("internalBaseUrl", () => {
  it("INTERNAL_APP_URL, PORT, défaut 3000", () => {
    expect(internalBaseUrl({ INTERNAL_APP_URL: "http://app:3000", PORT: "1" })).toBe("http://app:3000");
    expect(internalBaseUrl({ PORT: "3785" })).toBe("http://127.0.0.1:3785");
    expect(internalBaseUrl({})).toBe("http://127.0.0.1:3000");
  });
});

describe("constantes", () => {
  it("message par défaut en français", () => {
    expect(DEFAULT_MAINTENANCE_MESSAGE).toMatch(/maintenance/);
  });
});
