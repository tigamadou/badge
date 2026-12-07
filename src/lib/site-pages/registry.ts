export type SitePageDefinition = {
  key: string;
  path: string;
  label: string;
  defaultTitle: string;
  defaultDescription: string;
};

export const SITE_PAGES = [
  {
    key: "home",
    path: "/",
    label: "Accueil",
    defaultTitle: "Badge — Inscriptions, badges & contrôle d'accès pour vos événements",
    defaultDescription:
      "Collectez les inscriptions, modérez-les, générez des badges PDF avec QR code et contrôlez chaque entrée par scan, depuis une seule plateforme.",
  },
  {
    key: "features",
    path: "/fonctionnalites",
    label: "Fonctionnalités",
    defaultTitle: "Badge — Fonctionnalités",
    defaultDescription:
      "De l'inscription en ligne au contrôle d'accès sur site : tout ce qu'il faut pour gérer un événement de bout en bout.",
  },
  {
    key: "pricing",
    path: "/tarifs",
    label: "Tarifs",
    defaultTitle: "Badge — Tarifs",
    defaultDescription: "Des offres simples, à l'usage. Changez d'offre à tout moment.",
  },
  {
    key: "about",
    path: "/a-propos",
    label: "À propos",
    defaultTitle: "Badge — À propos",
    defaultDescription:
      "Badge est née d'un constat simple : gérer les inscriptions, imprimer des badges et contrôler les accès ne devrait pas être un patchwork d'outils.",
  },
  {
    key: "contact",
    path: "/contact",
    label: "Contact",
    defaultTitle: "Badge — Contact",
    defaultDescription:
      "Demandez une démonstration ou posez-nous vos questions. Notre équipe vous répond sous un jour ouvré.",
  },
  {
    key: "legal-notice",
    path: "/mentions-legales",
    label: "Mentions légales",
    defaultTitle: "Badge — Mentions légales",
    defaultDescription: "Mentions légales de la plateforme Badge.",
  },
  {
    key: "privacy",
    path: "/confidentialite",
    label: "Confidentialité",
    defaultTitle: "Badge — Politique de confidentialité",
    defaultDescription: "Comment Badge collecte, utilise et protège les données personnelles.",
  },
  {
    key: "cookies",
    path: "/cookies",
    label: "Cookies",
    defaultTitle: "Badge — Politique relative aux cookies",
    defaultDescription: "Les cookies et traceurs utilisés par la plateforme Badge.",
  },
  {
    key: "terms",
    path: "/cgu",
    label: "Conditions générales",
    defaultTitle: "Badge — Conditions générales d'utilisation",
    defaultDescription: "Conditions générales d'utilisation de la plateforme Badge.",
  },
  {
    key: "service-terms",
    path: "/conditions-de-service",
    label: "Conditions de service",
    defaultTitle: "Badge — Conditions de service",
    defaultDescription: "Conditions de service applicables aux organisations clientes de la plateforme Badge.",
  },
] as const satisfies readonly SitePageDefinition[];

export type SitePageKey = (typeof SITE_PAGES)[number]["key"];

export function isSitePageKey(value: string): value is SitePageKey {
  return SITE_PAGES.some((page) => page.key === value);
}

export function getRegistryPage(key: SitePageKey): SitePageDefinition {
  return SITE_PAGES.find((page) => page.key === key)!;
}
