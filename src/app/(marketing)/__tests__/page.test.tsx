import { describe, it, expect, vi } from "vitest";
import { renderToReadableStream } from "react-dom/server";

const redirect = vi.fn();
vi.mock("next/navigation", () => ({ redirect: (...a: unknown[]) => redirect(...a) }));

import HomePage from "../page";

async function renderHome() {
  const stream = await renderToReadableStream(await HomePage());
  await stream.allReady;
  return new Response(stream).text();
}

describe("page d'accueil marketing", () => {
  it("mentionne les rôles personnalisés selon l'organisation", async () => {
    const html = await renderHome();
    expect(html).toContain("rôles personnalisés selon votre organisation");
  });

  it("ne redirige jamais (un connecté reste sur l'accueil)", async () => {
    await renderHome();
    expect(redirect).not.toHaveBeenCalled();
  });
});
