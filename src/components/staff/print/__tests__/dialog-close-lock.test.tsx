import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import type { OrderQueueRow } from "@/lib/print-sheets/order-queue";
import type { LayoutOption } from "@/components/staff/print/GenerationForm";

// Rendu statique (environnement node, sans DOM) : les états internes sont pilotés par ces drapeaux.
const state = vi.hoisted(() => ({
  busy: false,
  pending: false,
  report: null as unknown,
  dialogOnClose: null as null | (() => void),
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: ((initial: unknown) => {
      // Les dialogues ne déclarent qu'un état booléen (envoi) et un état « bilan » nullable.
      if (typeof initial === "boolean" && state.busy) return [true, () => {}];
      if (initial === null && state.report) return [state.report, () => {}];
      return actual.useState(initial as never);
    }) as unknown as typeof actual.useState,
  };
});

vi.mock("@/components/ui/Dialog", () => ({
  Dialog: ({ onClose, footer }: { onClose: () => void; footer: ReactNode }) => {
    state.dialogOnClose = onClose;
    return <div>{footer}</div>;
  },
}));

vi.mock("@/hooks/useAsyncAction", () => ({
  useAsyncAction: () => ({ run: async () => {}, pending: state.pending }),
}));

vi.mock("@/components/staff/print/SheetPreview", () => ({ SheetPreview: () => null }));

import { ApplyCreditDialog } from "../ApplyCreditDialog";
import { GenerateOrderSheetDialog } from "../sheets/GenerateOrderSheetDialog";
import { GenerateBatchDialog } from "../sheets/GenerateBatchDialog";

const cancelDisabled = (html: string) => /<button[^>]*\sdisabled=""[^>]*>Annuler<\/button>/.test(html);

const layouts = [{ id: "l1", name: "A4" }] as unknown as LayoutOption[];
const row = {
  requestId: "r1",
  reference: "CMD-1",
  eventId: "e1",
  badgeCount: 2,
  badgePages: 1,
} as unknown as OrderQueueRow;

beforeEach(() => {
  state.busy = false;
  state.pending = false;
  state.report = null;
  state.dialogOnClose = null;
});

describe("ApplyCreditDialog : fermeture pendant l'envoi", () => {
  const render = (onClose: () => void) =>
    renderToStaticMarkup(
      <ApplyCreditDialog open requestId="r1" available={100} grossTotal={100} onClose={onClose} onApplied={() => {}} />,
    );

  it("envoi en cours : onClose du Dialog sans effet et Annuler inactif", () => {
    state.busy = true;
    const onClose = vi.fn();
    const html = render(onClose);
    state.dialogOnClose?.();
    expect(onClose).not.toHaveBeenCalled();
    expect(cancelDisabled(html)).toBe(true);
  });

  it("hors envoi : onClose du Dialog appelle onClose et Annuler actif", () => {
    const onClose = vi.fn();
    const html = render(onClose);
    state.dialogOnClose?.();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(cancelDisabled(html)).toBe(false);
  });
});

describe("GenerateOrderSheetDialog : fermeture pendant l'envoi", () => {
  const render = (onClose: () => void) =>
    renderToStaticMarkup(
      <GenerateOrderSheetDialog row={row} layouts={layouts} regenerate={false} onClose={onClose} onDone={() => {}} />,
    );

  it("envoi en cours : onClose du Dialog sans effet et Annuler inactif", () => {
    state.pending = true;
    const onClose = vi.fn();
    const html = render(onClose);
    state.dialogOnClose?.();
    expect(onClose).not.toHaveBeenCalled();
    expect(cancelDisabled(html)).toBe(true);
  });

  it("hors envoi : onClose du Dialog appelle onClose et Annuler actif", () => {
    const onClose = vi.fn();
    const html = render(onClose);
    state.dialogOnClose?.();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(cancelDisabled(html)).toBe(false);
  });
});

describe("GenerateBatchDialog : fermeture pendant l'envoi", () => {
  const render = (onClose: () => void, onDone: () => void) =>
    renderToStaticMarkup(
      <GenerateBatchDialog scope={{ kind: "all", total: 2, existing: 0 }} layouts={layouts} onClose={onClose} onDone={onDone} />,
    );

  it("envoi en cours, sans bilan : onClose du Dialog sans effet et Annuler inactif", () => {
    state.pending = true;
    const onClose = vi.fn();
    const onDone = vi.fn();
    const html = render(onClose, onDone);
    state.dialogOnClose?.();
    expect(onClose).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(cancelDisabled(html)).toBe(true);
  });

  it("hors envoi : onClose du Dialog appelle onClose et Annuler actif", () => {
    const onClose = vi.fn();
    const onDone = vi.fn();
    const html = render(onClose, onDone);
    state.dialogOnClose?.();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
    expect(cancelDisabled(html)).toBe(false);
  });

  it("bilan affiché : la fermeture du Dialog appelle onDone", () => {
    state.report = { generated: 1, skipped: [], replaced: 0, total: 1 };
    const onClose = vi.fn();
    const onDone = vi.fn();
    render(onClose, onDone);
    state.dialogOnClose?.();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});
