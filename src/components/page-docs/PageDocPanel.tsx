"use client";

import { useEffect, useRef, type AnimationEventHandler, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { X } from "lucide-react";
import { Spinner } from "@/components/ui/Feedback";
import { formatEventDate } from "@/lib/format-date";
import { DocBody } from "./DocBody";

export interface PanelDoc {
  title: string;
  updatedAt: string;
  html: string;
  docsHref: string;
}

export type PanelState = { status: "loading" } | { status: "error" } | { status: "ready"; doc: PanelDoc };

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

const EXIT_MARGIN_MS = 150;
const EXIT_FALLBACK_MS = 300;

/** Delai de secours avant demontage : null si aucune animation de sortie ne viendra. */
export function exitDelayMs(animationName: string, animationDuration: string): number | null {
  const name = animationName.trim();
  if (name === "" || name === "none") return null;
  const durations = animationDuration.split(",").map((raw) => {
    const v = raw.trim();
    const n = Number.parseFloat(v);
    if (Number.isNaN(n)) return Number.NaN;
    return v.endsWith("ms") ? n : v.endsWith("s") ? n * 1000 : Number.NaN;
  });
  if (durations.length === 0 || durations.some(Number.isNaN)) return EXIT_FALLBACK_MS;
  return Math.max(...durations) + EXIT_MARGIN_MS;
}

/** Contenu du panneau selon l'état de chargement (exporté pour les tests de rendu statique). */
export function PageDocPanelContent({ state, onRetry }: { state: PanelState; onRetry: () => void }): ReactNode {
  if (state.status === "loading") {
    return (
      <div className="flex justify-center py-10" role="status" aria-label="Chargement de l'aide">
        <Spinner />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="flex flex-col items-start gap-3 py-4 text-sm text-slate-600" role="alert">
        <p>La documentation de cette page n&apos;a pas pu être chargée.</p>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-navy hover:bg-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy"
        >
          Réessayer
        </button>
      </div>
    );
  }
  return (
    <>
      <DocBody html={state.doc.html} />
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-400">
        <span>Mise à jour le {formatEventDate(`${state.doc.updatedAt}T12:00:00`)}</span>
        <Link href={state.doc.docsHref} className="font-medium text-navy underline">
          Toute la documentation
        </Link>
      </div>
    </>
  );
}

/** Panneau latéral (plein écran sous `sm`) : focus piégé, Échap ferme. Le parent rend le focus au bouton. */
export function PageDocPanel({
  title,
  state,
  onClose,
  onRetry,
  closing = false,
  onExited,
}: {
  title: string;
  state: PanelState;
  onClose: () => void;
  onRetry: () => void;
  closing?: boolean;
  onExited?: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!closing) closeRef.current?.focus();
  }, [closing]);

  // Sortie : on demonte a la fin de l'animation, ou apres un delai de secours si animationend ne vient pas.
  useEffect(() => {
    if (!closing || !onExited) return;
    const box = panelRef.current;
    const style = box ? getComputedStyle(box) : null;
    const delay = style ? exitDelayMs(style.animationName, style.animationDuration) : null;
    if (delay === null) {
      onExited();
      return;
    }
    const timer = setTimeout(onExited, delay);
    return () => clearTimeout(timer);
  }, [closing, onExited]);

  useEffect(() => {
    if (closing) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!panelRef.current?.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose, closing]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <PanelFrame
      title={title}
      panelRef={panelRef}
      closeRef={closeRef}
      onClose={onClose}
      closing={closing}
      onBoxAnimationEnd={(e) => {
        if (closing && e.target === e.currentTarget) onExited?.();
      }}
    >
      <PageDocPanelContent state={state} onRetry={onRetry} />
    </PanelFrame>,
    document.body,
  );
}

/** Calque et boîte du panneau (exporté pour les tests de rendu statique). */
export function PanelFrame({
  title,
  onClose,
  children,
  panelRef,
  closeRef,
  closing = false,
  onBoxAnimationEnd,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  closing?: boolean;
  onBoxAnimationEnd?: AnimationEventHandler<HTMLDivElement>;
  panelRef?: RefObject<HTMLDivElement | null>;
  closeRef?: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div
      data-state={closing ? "closed" : "open"}
      aria-hidden={closing ? true : undefined}
      className={closing ? "pointer-events-none fixed inset-0 z-50" : "fixed inset-0 z-50"}
    >
      <div className="page-doc-overlay absolute inset-0 bg-black/30" aria-hidden="true" onClick={onClose} />
      <div
        ref={panelRef}
        onAnimationEnd={onBoxAnimationEnd}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="page-doc-drawer absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-xl sm:max-w-md lg:max-w-lg"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 className="min-w-0 truncate text-base font-semibold text-navy">{title}</h2>
          <button
            ref={closeRef}
            type="button"
            aria-label="Fermer l'aide"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-mist hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}
