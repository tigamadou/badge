import { beforeEach, describe, expect, it, vi } from "vitest";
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

const session = vi.hoisted(() => ({ pending: undefined as Promise<boolean> | undefined }));

vi.mock("../has-session", () => ({ hasSession: () => session.pending }));

function stubSession(connected: boolean) {
  session.pending = Promise.resolve(connected);
  return session.pending;
}

describe("MySpaceLink", () => {
  beforeEach(() => {
    hooks.state = undefined;
    hooks.effect = undefined;
  });

  it("rendu initial vide", () => {
    expect(MySpaceLink()).toBeNull();
  });

  it("affiche le lien Mon espace vers /select si une session existe", async () => {
    const pending = stubSession(true);
    expect(MySpaceLink()).toBeNull();
    hooks.effect!();
    await pending;
    await Promise.resolve();
    const link = MySpaceLink() as ReactElement<{ href: string; children: string }>;
    expect(link.props.href).toBe("/select");
    expect(link.props.children).toBe("Mon espace");
  });

  it("reste vide sans session", async () => {
    const pending = stubSession(false);
    MySpaceLink();
    hooks.effect!();
    await pending;
    await Promise.resolve();
    expect(MySpaceLink()).toBeNull();
  });

  it("ne met pas l'etat a jour apres demontage", async () => {
    const pending = stubSession(true);
    MySpaceLink();
    const cleanup = hooks.effect!() as () => void;
    cleanup();
    await pending;
    await Promise.resolve();
    expect(MySpaceLink()).toBeNull();
  });
});
