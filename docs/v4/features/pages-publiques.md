# Feature — Pages publiques et SEO

> **Statut : implémenté** (mission `sauvegardes-site-public`, lot `pages-seo`). Le code fait foi ; ce document décrit le
> design retenu. Spec : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md`.

## Objectif

Le super-admin règle depuis `/platform/pages` le titre, la description, l'image de partage et l'indexation de chacune
des dix pages publiques. Ces réglages alimentent les balises de chaque page, `sitemap.xml` et `robots.txt`.

## Registre

`src/lib/site-pages/registry.ts` porte les dix pages et leurs valeurs par défaut (titres et descriptions d'origine) :
`home` (`/`), `features` (`/fonctionnalites`), `pricing` (`/tarifs`), `about` (`/a-propos`), `contact` (`/contact`),
`legal-notice` (`/mentions-legales`), `privacy` (`/confidentialite`), `cookies` (`/cookies`), `terms` (`/cgu`),
`service-terms` (`/conditions-de-service`). Une clé hors registre répond 404
partout.

## Modèle

Table `SitePage` : une ligne par clé, créée à la première modification, qui ne stocke que les **surcharges** (`title`,
`description`, `ogImageKey`, `noindex`, `updatedById`). `resolveSitePage(key)` fusionne registre et surcharge : un champ
vide ou composé d'espaces retombe sur le défaut, une ligne absente ou une lecture en panne donnent les valeurs du
registre. Une page n'est donc jamais publiée sans titre.

Limites (`limits.ts`) : titre 60 (repère) / 120 (maximum), description 160 / 320.

## Règle d'environnement

Hors production réelle (`BADGE_ENV` différent de `prod`, y compris absent ou inconnu), le site entier est fermé aux
moteurs, quels que soient les réglages : `robots.txt` renvoie `Disallow: /`, le sitemap est vide et chaque page porte
`noindex, nofollow` (le layout racine aussi). `generateMetadata`, `sitemap.ts` et `robots.ts` sont dynamiques
(`connection()` / `force-dynamic`) : `BADGE_ENV` et `NEXTAUTH_URL` sont lus à l'exécution, rien n'est figé au build.

## Métadonnées

`buildSitePageMetadata(key)` alimente `generateMetadata` des dix pages : titre absolu, description, URL canonique,
Open Graph (`fr_FR`, image si présente), Twitter (`summary_large_image` avec image, sinon `summary`) et `robots`.
`metadataBase` vient de `NEXTAUTH_URL` (`siteBaseUrl()`), seule variable d'URL publique du projet ; sans valeur valide :
`http://localhost:3785`.

## Sitemap et robots

- `sitemap.xml` : en production, les pages dont l'indexation est effective (hors `noindex`), `lastModified` = date de
  la dernière modification quand elle existe ; hors production, vide.
- `robots.txt` : en production, `Disallow` `/platform`, `/org`, `/event`, `/account`, `/api`, `Allow`
  `/api/public/site-pages/` (l'image de partage reste lisible par les robots des réseaux sociaux) et `Sitemap`.

## Image de partage

Téléversée par `POST /api/platform/pages/[key]/image` (JPEG, PNG ou WebP, 5 Mo max), stockée par `src/lib/storage.ts`
sous `site-pages/<clé>/<uuid>.<ext>`, servie par la route publique à URL stable
`GET /api/public/site-pages/[key]/og-image` (`Cache-Control: public, max-age=300`). La clé de stockage n'est jamais
exposée. Une image remplacée, retirée ou rétablie est supprimée du stockage ; un échec de suppression de l'ancien objet
est journalisé et n'annule pas la modification.

## Routes plateforme

| Route | Méthode | Permission |
|-------|---------|------------|
| `/api/platform/pages` | GET | `site_pages.read` |
| `/api/platform/pages/[key]` | GET | `site_pages.read` |
| `/api/platform/pages/[key]` | PATCH, DELETE (rétablir) | `site_pages.update` |
| `/api/platform/pages/[key]/image` | POST, DELETE | `site_pages.update` |

Seul `SUPER_ADMIN` détient ces permissions. Erreurs : 404 `NOT_FOUND`, 400 `NO_FILE`, 415 `BAD_TYPE`, 413 `TOO_LARGE`,
422 pour un corps invalide.

## Audit

Chaque écriture appelle `logActivity({ type: "SITE_PAGE_UPDATED", targetId: <clé> })` avec `details.action`
(`update`, `reset`, `image-set`, `image-removed`) ; les valeurs de titre et description figurent dans `details.values`
pour `update` seulement, jamais la clé de stockage.

## Hors périmètre

Pas de CMS pour les cinq pages non légales (leur contenu reste dans le code). Le contenu des **cinq pages légales**
(`/mentions-legales`, `/confidentialite`, `/cookies`, `/cgu`, `/conditions-de-service`) est édité et versionné : voir
`pages-legales-et-acceptation.md`. Pas de métadonnées éditables pour `/e/[slug]`, `/login` ni `/register`.
