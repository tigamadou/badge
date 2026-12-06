import { renderSafeMarkdown } from "@/lib/markdown/safe-render";

/** Rendu Markdown sans HTML brut ; les corps viennent du dépôt mais sont traités comme non fiables. */
export function renderDocHtml(markdown: string): string {
  return renderSafeMarkdown(markdown);
}
