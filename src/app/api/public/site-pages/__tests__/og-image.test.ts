import { describe, it, expect } from "vitest";
import { NextRequest } from "next/server";
import { makeStaff, seedFactories } from "@/test/factories";
import { makeSitePage } from "@/test/factories-pages-seo";
import { setSitePageImage } from "@/lib/site-pages/admin";
import { prisma } from "@/lib/prisma";
import { GET } from "../[key]/og-image/route";

seedFactories(8601);

const call = (key: string) => GET(new NextRequest(`http://localhost/api/public/site-pages/${key}/og-image`), { params: Promise.resolve({ key }) });
const PNG = Buffer.from("89504e470d0a1a0a", "hex");

describe("GET /api/public/site-pages/[key]/og-image", () => {
  it("404 : clé hors registre, page sans ligne ou sans image", async () => {
    expect((await call("nope")).status).toBe(404);
    expect((await call("terms")).status).toBe(404);
    await makeSitePage("terms");
    expect((await call("terms")).status).toBe(404);
  });

  it("404 : objet absent du stockage", async () => {
    await makeSitePage("privacy", { ogImageKey: "site-pages/privacy/absent.png" });
    expect((await call("privacy")).status).toBe(404);
  });

  it("200 sans session, avec type et cache", async () => {
    const staff = await makeStaff("SUPER_ADMIN");
    await setSitePageImage("about", { body: PNG, mime: "image/png" }, { userId: staff.id });
    const res = await call("about");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(Buffer.from(await res.arrayBuffer()).equals(PNG)).toBe(true);
    expect(await prisma.sitePage.count({ where: { key: "about" } })).toBe(1);
  });
});
