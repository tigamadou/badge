import MarkdownIt from "markdown-it";

const md = new MarkdownIt({ html: false, linkify: false, typographer: false });

// Liens autorisés : http, https, mailto et liens relatifs (jamais javascript:, data:, ni « //hôte »).
md.validateLink = (url: string) => {
  const trimmed = url.trim();
  if (trimmed.startsWith("//")) return false;
  return /^(https?:|mailto:)/i.test(trimmed) || !/^[a-z][a-z0-9+.-]*:/i.test(trimmed);
};

// Pas d'images : aucune ressource distante n'est chargée par le panneau.
md.disable("image");

md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
  const href = String(tokens[idx].attrGet("href"));
  if (/^https?:/i.test(href)) {
    tokens[idx].attrSet("target", "_blank");
    tokens[idx].attrSet("rel", "noopener noreferrer");
  }
  return self.renderToken(tokens, idx, options);
};

/** Rendu Markdown sans HTML brut ni image, liens filtrés ; le contenu est traité comme non fiable. */
export function renderSafeMarkdown(markdown: string): string {
  return md.render(markdown);
}
