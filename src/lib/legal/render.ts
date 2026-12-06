import { createHash } from "node:crypto";
import { renderSafeMarkdown } from "@/lib/markdown/safe-render";
import { resolveVariables } from "./variables";

export type RenderedLegal = { html: string; text: string; unknown: string[]; empty: string[] };

/** `text` : Markdown avec variables résolues ; `html` : rendu sûr de `text`. */
export function renderLegal(body: string, values: Partial<Record<string, string>>): RenderedLegal {
  const { text, unknown, empty } = resolveVariables(body, values);
  return { html: renderSafeMarkdown(text), text, unknown, empty };
}

export function renderLegalHtml(body: string, values: Partial<Record<string, string>>): string {
  return renderLegal(body, values).html;
}

/** Empreinte sha256 (hex) du texte résolu, en UTF-8 : preuve de ce qui a été accepté. */
export function legalTextHash(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
