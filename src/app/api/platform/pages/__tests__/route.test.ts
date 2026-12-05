import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { makeStaff, seedFactories } from "@/test/factories";
import { makeSitePage } from "@/test/factories-pages-seo";
import * as admin from "@/lib/site-pages/admin";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
import { getServerSession } from "next-auth";
import { GET as listGET } from "../route";
import { GET, PATCH, DELETE } from "../[key]/route";
import { POST as imagePOST, DELETE as imageDELETE } from "../[key]/image/route";

seedFactories(8501);

const PNG = Buffer.from("89504e470d0a1a0a", "hex");
const ctx = (key: string) => ({ params: Promise.resolve({ key }) });
const json = (method: string, body: unknown) =>
  new NextRequest("http://localhost/api/platform/pages/x", {
    method,
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
const upload = (file?: Blob) => {
  const form = new FormData();
  if (file) form.set("file", file, "x");
  return new NextRequest("http://localhost/api/platform/pages/x/image", { method: "POST", body: form });
};
const plain = (method: string) => new NextRequest("http://localhost/api/platform/pages/x", { method });

let userId: string;
beforeEach(async () => {
  vi.restoreAllMocks();
  userId = (await makeStaff("SUPER_ADMIN")).id;
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: userId, isStaff: true } } as never);
});

describe("GET /api/platform/pages", () => {
  it("liste les huit pages sans clé de stockage", async () => {
    await makeSitePage("about", { ogImageKey: "site-pages/about/secret.png" });
    const res = await listGET(plain("GET"), { params: Promise.resolve({}) });
    const body = await res.json();
    expect(body.pages).toHaveLength(8);
    expect(JSON.stringify(body)).not.toContain("secret.png");
  });
});

describe("/api/platform/pages/[key]", () => {
  it("GET : une page, 404 pour une clé inconnue", async () => {
    expect((await (await GET(plain("GET"), ctx("about"))).json()).page.key).toBe("about");
    expect((await GET(plain("GET"), ctx("nope"))).status).toBe(404);
  });

  it("PATCH : ok, corps invalide, clé inconnue", async () => {
    const ok = await PATCH(json("PATCH", { title: "Nouveau" }), ctx("about"));
    expect(ok.status).toBe(200);
    expect((await ok.json()).page.title).toBe("Nouveau");
    expect((await PATCH(json("PATCH", {}), ctx("about"))).status).toBe(422);
    expect((await PATCH(plain("PATCH"), ctx("about"))).status).toBe(422);
    expect((await PATCH(json("PATCH", { title: "x" }), ctx("nope"))).status).toBe(404);
  });

  it("PATCH : une erreur de service typée est convertie", async () => {
    vi.spyOn(admin, "updateSitePage").mockRejectedValue(new admin.SitePageError("NOT_FOUND"));
    expect((await PATCH(json("PATCH", { title: "x" }), ctx("about"))).status).toBe(404);
  });

  it("PATCH : une erreur inattendue est relancée", async () => {
    vi.spyOn(admin, "updateSitePage").mockRejectedValue(new Error("boom"));
    await expect(PATCH(json("PATCH", { title: "x" }), ctx("about"))).rejects.toThrow("boom");
  });

  it("DELETE : rétablit les valeurs par défaut, 404 si clé inconnue", async () => {
    await makeSitePage("contact");
    const res = await DELETE(plain("DELETE"), ctx("contact"));
    expect(res.status).toBe(200);
    expect(await prisma.sitePage.count({ where: { key: "contact" } })).toBe(0);
    expect((await DELETE(plain("DELETE"), ctx("nope"))).status).toBe(404);
  });
});

describe("/api/platform/pages/[key]/image", () => {
  it("POST : fichier manquant, type interdit, trop gros, clé inconnue", async () => {
    expect((await imagePOST(upload(), ctx("home"))).status).toBe(400);
    expect((await imagePOST(upload(new Blob([PNG], { type: "application/pdf" })), ctx("home"))).status).toBe(415);
    const big = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/png" });
    expect((await imagePOST(upload(big), ctx("home"))).status).toBe(413);
    expect((await imagePOST(upload(new Blob([PNG], { type: "image/png" })), ctx("nope"))).status).toBe(404);
  });

  it("POST : HTML annoncé image/png -> 415 ; trop gros -> 413 sans lire le fichier", async () => {
    const html = new Blob(["<html><script>1</script></html>"], { type: "image/png" });
    expect((await imagePOST(upload(html), ctx("home"))).status).toBe(415);
    const read = vi.spyOn(Blob.prototype, "arrayBuffer");
    const big = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/png" });
    expect((await imagePOST(upload(big), ctx("home"))).status).toBe(413);
    expect(read).not.toHaveBeenCalled();
  });

  it("POST puis DELETE : téléverse puis retire, 404 sans image", async () => {
    expect((await imageDELETE(plain("DELETE"), ctx("home"))).status).toBe(404);
    const ok = await imagePOST(upload(new Blob([PNG], { type: "image/png" })), ctx("home"));
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.page.ogImagePath).toBe("/api/public/site-pages/home/og-image");
    expect(JSON.stringify(body)).not.toMatch(/ogImageKey|\.png/);
    expect((await imageDELETE(plain("DELETE"), ctx("home"))).status).toBe(200);
  });
});
