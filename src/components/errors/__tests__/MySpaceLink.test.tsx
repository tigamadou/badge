import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";

// Aucun DOM disponible : on pilote les hooks a la main pour executer l'effet.
const hooks = vi.hoisted(() => ({
  state: undefined as unknown,
  effect: undefined as undefined | (() => void | (() => void)),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (initial: unknown) => {
      if (hooks.state === undefined) hooks.state = initial;
      return [hooks.state, (v: unknown) => void (hooks.state = v)];
    },
    useEffect: (fn: () => void | (() => void)) => {
      hooks.effect = fn;
    },
  };
});

import { MySpaceLink } from "../MySpaceLink";

function stubSession(body: unknown, ok = true) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ ok, json: async () => body }),
  );
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("MySpaceLink", () => {
  beforeEach(() => {
    hooks.state = undefined;
    hooks.effect = undefined;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("rendu initial vide", () => {
    expect(MySpaceLink()).toBeNull();
  });

  it("affiche le lien Mon espace vers /select si une session existe", async () => {
    stubSession({ user: { id: "u1" } });
    expect(MySpaceLink()).toBeNull();
    hooks.effect!();
    await flush();
    expect(fetch).toHaveBeenCalledWith("/api/auth/session", { cache: "no-store" });
    const link = MySpaceLink() as ReactElement<{ href: string; children: string }>;
    expect(link.props.href).toBe("/select");
    expect(link.props.children).toBe("Mon espace");
  });

  it("reste vide sans session", async () => {
    stubSession({});
    MySpaceLink();
    hooks.effect!();
    await flush();
    expect(MySpaceLink()).toBeNull();
  });

  it("ne met pas l'etat a jour apres demontage", async () => {
    stubSession({ user: { id: "u1" } });
    MySpaceLink();
    const cleanup = hooks.effect!() as () => void;
    cleanup();
    await flush();
    expect(MySpaceLink()).toBeNull();
  });
});
