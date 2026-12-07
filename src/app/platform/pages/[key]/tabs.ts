export type PageTab = "referencement" | "contenu";

/** Onglet actif : « Contenu » n'existe que pour un document légal ; `referencement` par défaut. */
export function resolveTab(isLegal: boolean, onglet: string | string[] | undefined): PageTab {
  return isLegal && onglet === "contenu" ? "contenu" : "referencement";
}
