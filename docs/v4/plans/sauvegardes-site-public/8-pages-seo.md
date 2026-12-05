# Pages publiques et SEO (lot pages-seo) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : le super-admin règle depuis `/platform/pages` le titre, la description, l'image de partage et
l'indexation de chacune des huit pages publiques ; ces réglages alimentent les balises de chaque page, un `sitemap.xml`
et un `robots.txt`. Hors production réelle (`BADGE_ENV` différent de `prod`), le site entier est fermé aux moteurs
(`Disallow: /` et `noindex`), quels que soient les réglages. Une page SEO vide ne remplace jamais le titre par défaut.

**Architecture** : un registre en code (`src/lib/site-pages/registry.ts`) porte les huit pages et leurs valeurs par
défaut (titres et descriptions actuels). La table `SitePage` (une ligne par clé, créée à la première modification,
fournie par `socle`) ne stocke que les surcharges ; `resolveSitePage(key)` fusionne registre et surcharge (champ vide =
défaut) et applique la règle d'environnement. Un helper `buildSitePageMetadata(key)` alimente `generateMetadata` des
huit pages. Un service d'écriture (`src/lib/site-pages/admin.ts`) porte modification, rétablissement et image, avec audit
`SITE_PAGE_UPDATED` ; les routes `/api/platform/pages/**` ne font que l'enrober sous `withStaffAuth`. L'image de partage
est stockée par `src/lib/storage.ts` sous `site-pages/<clé>/<uuid>.<ext>` et servie par une route publique à URL stable
`/api/public/site-pages/<clé>/og-image` (les logos et photos sont servis par `/api/files/[...path]`, qui ne protège que
des préfixes sensibles ; une URL stable évite d'exposer la clé de stockage et de changer l'URL à chaque téléversement).
`metadataBase` vient de `NEXTAUTH_URL`, la seule variable d'URL publique réellement utilisée par le projet
(`.env.example`, `mail.ts`, `payments.ts` ; il n'existe pas de `NEXT_PUBLIC_APP_URL`).

**Stack** : Next.js 16 (App Router, `generateMetadata`, `MetadataRoute.sitemap` / `robots`), React 19, Tailwind 4,
Prisma 6 (MySQL 8), zod, Vitest 4, Playwright.

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot 8 sur 11.

## Signalements au coordinateur

- **Pas de contradiction avec la spec ni avec un contrat.** Précisions de conception à connaître :
  - Les environnements réels posent `BADGE_ENV` (`dev` dans `docker-compose.dev.yml`, `preprod` et `prod` dans
    `docker-compose.preprod.yml` / `docker-compose.yml`). Le plan traite l'absence ou une valeur inconnue comme « pas
    la production » (fermé), par sûreté.
  - `BADGE_ENV` et `NEXTAUTH_URL` sont lus à l'exécution : `generateMetadata` des pages, `generateMetadata` du layout
    racine, `sitemap.ts` et `robots.ts` doivent être **dynamiques** (appel de `connection()` de `next/server`, et
    `export const dynamic = "force-dynamic"` pour `sitemap.ts` / `robots.ts`), sinon Next.js les fige au build avec les
    valeurs de l'image (une même image peut servir préproduction et production).
  - Après `site-public`, le layout `(marketing)` lit déjà la session : les pages sont déjà dynamiques. Coût d'une lecture `SitePage` par page vue (une requête
    indexée sur `key`, dédoublonnée par `React.cache` ; en cas d'erreur de lecture, valeurs par défaut du registre).
  - `src/app/(marketing)/__tests__/**` appartient à `site-public` (lecture seule ici) ; `page.test.tsx` n'est pas touché (il rend le
    composant, pas les métadonnées). S'il casse, le signaler dans l'issue.
  - Le lot `maintenance` (middleware) fermera aussi `/api/public/site-pages/**` aux non-staff : un robot de partage
    verrait un 503 pendant la maintenance, comportement voulu.
  - `robots.txt` interdit `/api`, mais l'image de partage doit rester lisible par les robots de réseaux sociaux : une
    règle `Allow: /api/public/site-pages/` est ajoutée (plus spécifique, donc prioritaire).
- **Aucun fichier hors lot n'est nécessaire.** `src/lib/storage.ts`, `src/lib/badge-env.ts`,
  `src/app/api/files/[...path]/route.ts`, `src/components/staff/StaffShell.tsx` (entrée « Pages », fournie par `socle`)
  restent en lecture seule.
- **Le lot ne contient pas deux sous-ensembles indépendants** : registre → lecture/résolution → métadonnées / sitemap /
  robots → écriture et routes → écran → pages et docs forment une chaîne. Taille importante (10 tâches) mais cohérente ;
  pas de scission recommandée.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-pages-seo` · **Base** : `feature/sauvegardes-site-public` · **Profil** : complet
- **Dépendances** : `socle` (modèle `SitePage`, permissions `site_pages.read` / `site_pages.update`,
  `ActivityType.SITE_PAGE_UPDATED`, entrée de menu `/platform/pages`, `permission-matrix.shared.ts`) et `site-public`
  (redirection retirée de `src/app/(marketing)/page.tsx`) ; lots fusionnés dans la base avant de démarrer.
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ✅ terminé · Prochaine tâche : aucune

- [x] **Tâche 1** Registre des huit pages, limites, règle d'environnement · `feature/sauvegardes-site-public-pages-seo`
  - [x] Vérifier le contrat du socle (modèle, permissions, `ActivityType`, matrice) contre le code fusionné
  - [x] `registry.ts`, `limits.ts`, `env.ts` et leurs tests
- [x] **Tâche 2** Fabriques et résolution des métadonnées effectives
  - [x] `src/test/factories-pages-seo.ts`
  - [x] `resolve.ts` (défaut, surcharge, champ vide, `noindex`, environnement, lecture en panne)
- [x] **Tâche 3** Helper `generateMetadata`, `metadataBase`, `sitemap.ts`, `robots.ts`
- [x] **Tâche 4** Service d'écriture avec audit (modifier, rétablir, image)
- [x] **Tâche 5** Routes API plateforme, route publique de l'image, matrice de permissions
- [x] **Tâche 6** Les huit pages publiques passent par `generateMetadata`
- [x] **Tâche 7** Écran « Pages » : liste, formulaire, compteurs, aperçu, image, rétablissement
- [x] **Tâche 8** Docs de page, doc de fonctionnalité, `make generate`
- [x] **Tâche 9** e2e et contrôle visuel
- [x] **Tâche 10** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/lib/site-pages/**` [nouveau] (registre, limites, environnement, résolution, métadonnées, service d'écriture, `__tests__/`)
- `src/app/platform/pages/**` [nouveau] (liste et formulaire)
- `src/app/api/platform/pages/**` [nouveau]
- `src/app/api/public/site-pages/**` [nouveau] (image de partage)
- `src/app/api/platform/__tests__/permission-matrix-pages-seo.test.ts` [nouveau]
- `src/components/staff/site-pages/**` [nouveau]
- `src/app/(marketing)/**/page.tsx` (huit pages : `generateMetadata`)
- `src/app/layout.tsx` (`metadataBase`, robots hors production)
- `src/app/sitemap.ts` [nouveau]
- `src/app/robots.ts` [nouveau]
- `src/content/page-docs/platform/pages/**` [nouveau]
- `src/content/page-docs/platform/pages.md` [nouveau]
- `src/test/factories-pages-seo.ts` [nouveau]
- `e2e/platform/site-pages.spec.ts` [nouveau]
- `e2e/helpers/site-pages.ts` [nouveau]
- `docs/v4/features/pages-publiques.md` [nouveau]
- `src/content/page-docs/index.generated.ts` (régénéré par `make generate`, jamais édité à la main)
- `src/content/page-docs/manifest.generated.ts` (idem)
- `docs/v4/plans/sauvegardes-site-public/8-pages-seo.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `prisma/schema.prisma`, `prisma/migrations/**`, `src/lib/permissions/**`, `src/lib/activity-labels.ts` (lot `socle`).
  Un besoin de schéma (champ manquant sur `SitePage`) se signale dans l'issue, jamais corrigé ici.
- `src/app/api/platform/__tests__/permission-matrix.shared.ts` (moteur `GROUPS`, `Row`, `runMatrix`, lot `socle`) et
  `permission-matrix.test.ts`.
- `src/components/staff/StaffShell.tsx` et les autres shells (entrée de menu « Pages » déjà fournie par `socle`).
- `src/lib/storage.ts`, `src/lib/badge-env.ts`, `src/lib/activity-log.ts`, `src/lib/with-staff-auth.ts`,
  `src/app/api/files/[...path]/route.ts`, `src/app/platform/page-guard.ts`, `src/app/platform/layout.tsx`.
- `src/test/factories.ts`, `e2e/helpers/db.ts`, `e2e/helpers/auth.ts`, `e2e/helpers/nav.ts`, `e2e/helpers/audit.ts`.
- `src/app/(marketing)/layout.tsx`, `src/components/marketing/**`, `src/app/(marketing)/__tests__/**` (lot `site-public`),
  `src/middleware.ts` (lot `maintenance`), `src/test-setup.ts` (vide déjà `SitePage`, fait par `socle`).
- Les specs, plans et fichiers des autres lots.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `badge_pages_seo_test` dédiée (jamais une base de
dev), aucun mock de la base ni de Prisma (seuls se mockent la session NextAuth et, si besoin, le stockage S3 ; préférer
le RustFS du lot, bucket `badge-pages-seo-test`), données par fabriques (`@faker-js/faker`, graine fixée par fichier,
`src/test/factories-pages-seo.ts`), couverture 100 % sur `src/lib/**` et `src/app/api/**`. Au minimum : ne jamais
modifier le code de production pour faire passer un test (s'arrêter et le signaler) ; couverture de 100 % du code
modifié ; pas de `retry` ni de contournement pour masquer une instabilité ; toutes les commandes passent par `make`.

Contraintes propres au lot :
- Chaque route plateforme passe par `withStaffAuth` avec `site_pages.read` (lecture) ou `site_pages.update`
  (écriture) ; chaque action d'écriture appelle `logActivity({ type: "SITE_PAGE_UPDATED", … })`.
- Une page SEO vide ne doit jamais effacer le titre par défaut : titre et description vides (ou d'espaces) = défaut.
- Uploads : 5 Mo max, JPEG / PNG / WebP (`isAllowedMime(mime, "photo")`, `MAX_UPLOAD_BYTES`), erreurs alignées sur
  `/api/platform/upload` (400 `NO_FILE`, 415 `BAD_TYPE`, 413 `TOO_LARGE`).
- Un clé de page inconnue (hors registre) répond 404 partout (jamais de ligne `SitePage` hors registre).
- Aucune valeur secrète n'est concernée ; l'URL de stockage de l'image n'est jamais exposée (seulement l'URL publique
  stable).
- Textes d'interface en français avec accents ; code et identifiants en anglais ; commentaires de code en français ;
  messages de commit en français ASCII.
- Doc de page à jour dans le même changement (`make docs-check` vert), fichiers générés jamais édités à la main.
- Rien ne se déploie ; aucune étape serveur.

## Points de revue

1. Le registre reprend **mot pour mot** les titres et descriptions actuels des huit pages (`git grep` avant/après : plus
   aucun `export const metadata` dans `src/app/(marketing)/**`).
2. `resolveSitePage` : champ vide, espaces seuls, ligne absente, lecture en panne → valeurs du registre ; hors `prod`,
   `noindex` forcé et sitemap vide, y compris si `BADGE_ENV` est absent ou inconnu.
3. `generateMetadata` du layout, des pages, `sitemap.ts` et `robots.ts` sont dynamiques (rien de figé au build).
4. `robots.txt` : en production `Disallow` `/platform`, `/org`, `/event`, `/account`, `/api`, `Allow`
   `/api/public/site-pages/`, `Sitemap`; hors production `Disallow: /` seul.
5. Toutes les routes `/api/platform/pages/**` vérifient la permission ; la matrice (`permission-matrix-pages-seo`)
   couvre refus et autorisation ; l'audit n'écrit ni clé de stockage ni binaire.
6. L'image remplacée ou retirée est supprimée du stockage ; un échec de suppression de l'ancien objet n'annule pas la
   modification (journalisé, non bloquant).

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : registre des huit pages, limites, règle d'environnement

**Fichiers :**
- Créer : `src/lib/site-pages/registry.ts`, `src/lib/site-pages/limits.ts`, `src/lib/site-pages/env.ts`
- Test : `src/lib/site-pages/__tests__/registry.test.ts`, `src/lib/site-pages/__tests__/env.test.ts`

**Interfaces :**
- Consomme : `readBadgeEnv()` de `src/lib/badge-env.ts` ; `process.env.NEXTAUTH_URL`.
- Produit :
  - `registry.ts` : `SITE_PAGES` (tableau readonly de `{ key, path, label, defaultTitle, defaultDescription }`, huit
    entrées : `home` → `/`, `features` → `/fonctionnalites`, `pricing` → `/tarifs`, `about` → `/a-propos`,
    `contact` → `/contact`, `legal-notice` → `/mentions-legales`, `privacy` → `/confidentialite`, `terms` → `/cgu`),
    `type SitePageKey`, `isSitePageKey(value: string)`, `getRegistryPage(key)`.
  - `limits.ts` : `TITLE_HINT = 60`, `TITLE_MAX = 120`, `DESCRIPTION_HINT = 160`, `DESCRIPTION_MAX = 320`.
  - `env.ts` : `isIndexingAllowed(env?)` (vrai seulement si `readBadgeEnv(env) === "prod"`), `siteBaseUrl(env?)` (URL de
    `NEXTAUTH_URL` sans barre finale ; absente ou invalide : `http://localhost:3785`, jamais d'exception).

- [ ] **Étape 1** : relire le contrat du socle (`prisma/schema.prisma` : modèle `SitePage` et champs `key`, `title`,
  `description`, `ogImageKey`, `noindex`, `updatedAt`, `updatedById` ; permissions du catalogue ; `ActivityType` ;
  `permission-matrix.shared.ts`). Écart avec 9.3 : s'arrêter et le signaler dans l'issue. Relever les titres et
  descriptions actuels dans les huit `page.tsx` (`export const metadata`).
- [ ] **Étape 2** : écrire les tests, les voir échouer : huit clés uniques, chemins uniques commençant par `/`, titres et
  descriptions non vides dans les limites (`TITLE_MAX`, `DESCRIPTION_MAX`) ; valeurs par défaut identiques aux textes
  actuels (copiés dans le test) ; `isSitePageKey` ; `isIndexingAllowed` (`prod` vrai ; `preprod`, `dev`, absent, `PROD`
  inconnu-casse OK selon `readBadgeEnv`, valeur invalide : faux) ; `siteBaseUrl` (avec/sans barre finale, absente,
  invalide).
- [ ] **Étape 3** : implémenter.
- [ ] **Étape 4** : `make test-cible T="src/lib/site-pages"` vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 2 : fabriques et résolution des métadonnées effectives

**Fichiers :**
- Créer : `src/test/factories-pages-seo.ts`, `src/lib/site-pages/resolve.ts`
- Test : `src/lib/site-pages/__tests__/resolve.test.ts`

**Interfaces :**
- Consomme : `prisma.sitePage`, `registry.ts`, `env.ts`, `React.cache`.
- Produit :
  - `makeSitePage(key, data?)` (fabrique `SitePage`, graine fixée par fichier de test) ;
  - `resolveSitePage(key)` → `ResolvedSitePage` : `{ key, path, label, title, description, ogImagePath: string | null`
    (`/api/public/site-pages/<clé>/og-image` si une image est enregistrée), `noindex` (effectif : forcé à `true` hors
    production), `storedNoindex` (valeur enregistrée), `titleIsDefault`, `descriptionIsDefault`, `updatedAt: Date | null`,
    `updatedById: string | null }` ;
  - `listSitePages()` → les huit pages résolues dans l'ordre du registre, en **une** requête `findMany` ;
  - en cas d'exception de Prisma : valeurs du registre sans surcharge (sans propager l'erreur).

- [ ] **Étape 1** : écrire les tests (vraie base de test) : ligne absente → défauts ; titre surchargé, description
  surchargée ; titre `""` et `"   "` → défaut ; `noindex` enregistré vrai en `prod` → `noindex` vrai ; `noindex` faux en
  `prod` → faux ; `dev` / `preprod` / absent → `noindex` vrai quel que soit `storedNoindex` ; `ogImageKey` posé →
  `ogImagePath` stable, `null` sinon ; `listSitePages` renvoie huit entrées, mélange surchargées / par défaut ; lecture en
  panne (client Prisma de test dont la requête échoue : `vi.spyOn(prisma.sitePage, "findUnique").mockRejectedValue`
  est toléré ici car c'est la panne qui est simulée, pas des données ; sinon un test d'intégration par déconnexion) →
  défauts. Les voir échouer.
- [ ] **Étape 2** : implémenter (`resolveSitePage` enveloppée de `cache` pour dédoublonner `generateMetadata` et la page
  dans une même requête ; nettoyage `trim()` des champs avant comparaison au vide).
- [ ] **Étape 3** : tests verts ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 3 : helper `generateMetadata`, `metadataBase`, `sitemap.ts`, `robots.ts`

**Fichiers :**
- Créer : `src/lib/site-pages/metadata.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`
- Modifier : `src/app/layout.tsx`
- Test : `src/lib/site-pages/__tests__/metadata.test.ts`, `src/lib/site-pages/__tests__/sitemap-robots.test.ts`

**Interfaces :**
- Consomme : `resolveSitePage`, `listSitePages`, `isIndexingAllowed`, `siteBaseUrl`, `connection` de `next/server`.
- Produit :
  - `buildSitePageMetadata(key): Promise<Metadata>` : `title` (absolu, `{ absolute }` pour ne pas rejouer un modèle),
    `description`, `alternates.canonical` (chemin du registre ; `metadataBase` le rend absolu), `openGraph`
    (`type: "website"`, `locale: "fr_FR"`, titre, description, `url`, `images` si image), `twitter`
    (`summary_large_image` si image, sinon `summary`), `robots` (`{ index: false, follow: false }` si `noindex`
    effectif, sinon `{ index: true, follow: true }`). Appelle `await connection()` en premier ;
  - `src/app/layout.tsx` : remplace `export const metadata` par `generateMetadata` (appelle `connection()`) qui renvoie
    `metadataBase: new URL(siteBaseUrl())`, `title` et `description` actuels (« Badge Bénin ») et, hors production,
    `robots: { index: false, follow: false }` ; la favicon reste celle de la convention de fichier (commentaire existant
    conservé) ;
  - `sitemap.ts` (`export const dynamic = "force-dynamic"`) : hors production `[]` ; sinon les pages du registre dont
    l'indexation est effective, `url` absolue `siteBaseUrl() + path`, `lastModified` = `updatedAt` quand il existe ;
  - `robots.ts` (`dynamic = "force-dynamic"`) : hors production `{ rules: { userAgent: "*", disallow: "/" } }`, sans
    `sitemap` ; en production `{ userAgent: "*", allow: ["/api/public/site-pages/"], disallow: ["/platform", "/org",
    "/event", "/account", "/api"] }` et `sitemap: <base>/sitemap.xml`.

- [ ] **Étape 1** : écrire les tests, les voir échouer : métadonnées par défaut (titre, description, canonical,
  Open Graph, Twitter `summary`, `robots` index) ; surcharge ; image → `og:image` absolu et Twitter
  `summary_large_image` ; `noindex` enregistré → `robots` index faux ; hors production → `noindex` partout malgré
  `noindex` faux ; `sitemap()` : production avec une page `noindex` exclue, `lastModified` ; hors production vide ;
  `robots()` : les deux cas, `Allow` de l'image, `sitemap` absent hors production. L'accès à `connection` (appelable
  seulement dans une requête Next) se neutralise par `vi.mock("next/server", …)` : c'est un service du framework, pas la
  base.
- [ ] **Étape 2** : implémenter.
- [ ] **Étape 3** : tests verts ; vérifier à la main dans le conteneur : `GET /robots.txt` et `GET /sitemap.xml` (`dev` :
  `Disallow: /` et sitemap vide) ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 4 : service d'écriture avec audit

**Fichiers :**
- Créer : `src/lib/site-pages/schema.ts`, `src/lib/site-pages/admin.ts`
- Test : `src/lib/site-pages/__tests__/schema.test.ts`, `src/lib/site-pages/__tests__/admin.test.ts`

**Interfaces :**
- Consomme : `prisma.sitePage`, `logActivity`, `uploadFile` / `deleteFile` / `isAllowedMime` / `MAX_UPLOAD_BYTES` de
  `src/lib/storage.ts`, `registry.ts`, `limits.ts`.
- Produit :
  - `schema.ts` : `sitePagePatchSchema` (zod strict : `title` ≤ `TITLE_MAX`, `description` ≤ `DESCRIPTION_MAX`, chaînes
    rognées, vides acceptées = défaut, `noindex` booléen ; au moins un champ) ;
  - `admin.ts` : `updateSitePage(key, patch, { userId, req? })` (upsert, renseigne `updatedById`), `resetSitePage(key,
    { userId, req? })` (supprime la ligne et l'objet image : retour aux valeurs par défaut),
    `setSitePageImage(key, file: { body: Buffer; mime: string }, { userId, req? })` (valide type et taille ; clé
    `site-pages/<clé>/<uuid>.<ext>` ; upsert ; supprime l'ancien objet en meilleur effort) et
    `removeSitePageImage(key, { userId, req? })`. Erreurs typées : `SitePageError` avec `code` `NOT_FOUND`,
    `BAD_TYPE`, `TOO_LARGE`, `NO_IMAGE`. Chaque action appelle `logActivity({ type: "SITE_PAGE_UPDATED", userId,
    targetId: key, details: { action: "update" | "reset" | "image-set" | "image-removed", changedFields? }, req })` ; les
    valeurs de titre et description figurent dans `details.values` seulement pour `update`, jamais la clé de stockage.

- [ ] **Étape 1** : écrire les tests, les voir échouer (vraie base, RustFS de test) : clé inconnue → `NOT_FOUND` ;
  création de la ligne à la première modification, mise à jour ensuite (une seule ligne par clé) ; titre trop long
  refusé par le schéma ; titre vide enregistré vide (donc défaut à la résolution) ; `noindex` ; image JPEG/PNG/WebP
  acceptée, PDF et GIF → `BAD_TYPE`, plus de 5 Mo → `TOO_LARGE` ; remplacement : ancien objet supprimé (échec de
  suppression simulé : modification quand même réussie) ; retrait sans image → `NO_IMAGE` ; rétablissement : ligne et
  objet supprimés, résolution = défauts ; une ligne `ActivityLog` par action (type, `targetId`, `userId`, `details`).
- [ ] **Étape 2** : implémenter.
- [ ] **Étape 3** : tests verts ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 5 : routes API plateforme, route publique de l'image, matrice de permissions

**Fichiers :**
- Créer : `src/app/api/platform/pages/route.ts`, `src/app/api/platform/pages/[key]/route.ts`,
  `src/app/api/platform/pages/[key]/image/route.ts`, `src/app/api/public/site-pages/[key]/og-image/route.ts`
- Test : `src/app/api/platform/pages/__tests__/route.test.ts`,
  `src/app/api/public/site-pages/__tests__/og-image.test.ts`,
  `src/app/api/platform/__tests__/permission-matrix-pages-seo.test.ts`

**Interfaces :**
- Consomme : `withStaffAuth`, `admin.ts`, `resolve.ts`, `getFile` de `src/lib/storage.ts`, `GROUPS` / `Row` /
  `runMatrix` de `permission-matrix.shared.ts` (contrat `socle`).
- Produit :
  - `GET /api/platform/pages` (`site_pages.read`) : `{ pages: ResolvedSitePage[] }` (sans clé de stockage) ;
  - `GET /api/platform/pages/[key]` (`site_pages.read`), `PATCH` (`site_pages.update`, corps validé par
    `sitePagePatchSchema`), `DELETE` (`site_pages.update`, rétablit les valeurs par défaut) ;
  - `POST /api/platform/pages/[key]/image` (`site_pages.update`, `multipart/form-data`, champ `file`),
    `DELETE` idem ;
  - `GET /api/public/site-pages/[key]/og-image` (publique) : 404 si clé hors registre ou sans image ; sinon l'image
    avec `Content-Type` stocké et `Cache-Control: public, max-age=300` ;
  - erreurs : 404 `NOT_FOUND`, 400 `NO_FILE`, 415 `BAD_TYPE`, 413 `TOO_LARGE`, 422 pour un corps invalide (alignées sur
    les routes plateforme voisines).

- [ ] **Étape 1** : écrire les tests, les voir échouer : chaque route avec session simulée (NextAuth seulement) ; 401 sans
  session, 403 sans permission ; `PATCH` ok / corps invalide / clé inconnue ; `DELETE` ; image : fichier manquant, type
  interdit, trop gros, ok, retrait ; route publique : sans session, 404 (clé inconnue, pas d'image, objet absent du
  stockage), 200 avec en-têtes ; matrice `permission-matrix-pages-seo.test.ts` (une ligne par méthode et route
  plateforme, `permission` `site_pages.read` ou `site_pages.update`, `allowed: GROUPS.SA` puisque seul `SUPER_ADMIN` les
  détient).
- [ ] **Étape 2** : implémenter (les routes n'appellent que `admin.ts` et `resolve.ts` ; aucune logique dupliquée).
- [ ] **Étape 3** : tests verts ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 6 : les huit pages publiques passent par `generateMetadata`

**Fichiers :**
- Modifier : `src/app/(marketing)/page.tsx`, `src/app/(marketing)/fonctionnalites/page.tsx`,
  `src/app/(marketing)/tarifs/page.tsx`, `src/app/(marketing)/a-propos/page.tsx`,
  `src/app/(marketing)/contact/page.tsx`, `src/app/(marketing)/mentions-legales/page.tsx`,
  `src/app/(marketing)/confidentialite/page.tsx`, `src/app/(marketing)/cgu/page.tsx`
- Test : `src/lib/site-pages/__tests__/pages-wiring.test.ts`

**Interfaces :**
- Consomme : `buildSitePageMetadata`, registre.
- Produit : dans chaque page, `export async function generateMetadata(): Promise<Metadata> { return
  buildSitePageMetadata("<clé>"); }` à la place de `export const metadata` ; le reste du fichier est inchangé (la
  redirection de l'accueil a déjà été retirée par `site-public` : relire le fichier à jour avant d'éditer).

- [ ] **Étape 1** : écrire le test, le voir échouer : pour chacune des huit entrées du registre, importer le module de
  la page (`import("@/app/(marketing)/<chemin>/page")`), vérifier qu'il exporte `generateMetadata` et pas `metadata`,
  et que `generateMetadata()` renvoie le titre et la description du registre quand rien n'est surchargé ; avec une
  surcharge (fabrique), le titre surchargé. (Un test de câblage garde le lien page ↔ clé : une page branchée sur la
  mauvaise clé échoue ici.)
- [ ] **Étape 2** : modifier les huit pages ; vérifier avec `git grep "export const metadata" "src/app/(marketing)"`
  (aucune occurrence).
- [ ] **Étape 3** : tests verts ; `make typecheck` ; contrôle dans le navigateur : `<title>` des huit pages identique aux
  anciens titres (le smoke `e2e/public/marketing.spec.ts` vérifie déjà les titres) ; cocher l'Avancement ; commit d'une
  ligne.

---

### Tâche 7 : écran « Pages » (liste, formulaire, compteurs, aperçu, image, rétablissement)

**Fichiers :**
- Créer : `src/app/platform/pages/page.tsx`, `src/app/platform/pages/[key]/page.tsx`,
  `src/components/staff/site-pages/SitePagesTable.tsx`, `src/components/staff/site-pages/SitePageForm.tsx`,
  `src/components/staff/site-pages/SearchPreview.tsx`, `src/components/staff/site-pages/CharCounter.tsx`,
  `src/components/staff/site-pages/OgImageField.tsx`
- Test : `src/components/staff/site-pages/__tests__/SearchPreview.test.tsx`,
  `src/components/staff/site-pages/__tests__/CharCounter.test.tsx`,
  `src/components/staff/site-pages/__tests__/SitePageForm.test.tsx`

**Interfaces :**
- Consomme : `requirePlatformPage("site_pages.read", …)`, `listSitePages` / `resolveSitePage`, routes de la tâche 5,
  limites, composants `Card`, `Alert`, `Icon`, `Button` du projet, `notFound()` pour une clé inconnue.
- Produit :
  - `/platform/pages` (Server Component, `dynamic = "force-dynamic"`) : tableau des huit pages (libellé, chemin, titre
    effectif, indexation « Indexée » / « Non indexée » / « Fermée hors production », dernière modification, lien
    « Modifier ») ; hors production, un `Alert` rappelle que l'indexation est fermée sur cet environnement quels que
    soient les réglages ;
  - `/platform/pages/[key]` : formulaire (titre avec compteur et repère visible à 60, description avec repère à 160,
    maximum 120 / 320 appliqué par `maxLength`, image de partage via `OgImageField` (téléversement, aperçu, retrait),
    case « Ne pas indexer », bouton « Enregistrer », bouton « Rétablir les valeurs par défaut » avec confirmation) ;
    zones vides : le champ montre le défaut en `placeholder` ; l'aperçu `SearchPreview` (titre bleu, URL, description
    tronquée à 160) reflète la saisie en direct et retombe sur le défaut quand le champ est vide ; une personne qui n'a
    que `site_pages.read` voit le formulaire en lecture seule (champs désactivés, sans boutons d'action) ;
  - toasts de succès et d'erreur via le mécanisme existant (`AppToaster`), actualisation après enregistrement.

- [ ] **Étape 1** : écrire les tests, les voir échouer : `CharCounter` (état normal, au-delà du repère, au maximum),
  `SearchPreview` (troncature, retombée sur le défaut), `SitePageForm` (saisie → aperçu, appel de `PATCH` avec les seuls
  champs modifiés, « Rétablir » demande confirmation puis appelle `DELETE`, lecture seule sans `site_pages.update`).
- [ ] **Étape 2** : implémenter les pages et composants (accessibilité : libellés `<label>`, compteurs en `aria-live`
  poli, cibles tactiles suffisantes à 360 px, tableau défilant ou rendu en cartes sous 640 px).
- [ ] **Étape 3** : tests verts ; contrôle visuel dans le navigateur à 360, 1024 et 1280 px (liste et formulaire, aperçu,
  image téléversée, état de lecture seule) ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 8 : docs de page, doc de fonctionnalité, `make generate`

**Fichiers :**
- Créer : `src/content/page-docs/platform/pages.md` (route `/platform/pages`),
  `src/content/page-docs/platform/pages/detail.md` (route `/platform/pages/[key]`),
  `docs/v4/features/pages-publiques.md`
- Modifier (générés, par la commande seulement ; exclusifs au lot, spec 9.5) : `src/content/page-docs/index.generated.ts`,
  `src/content/page-docs/manifest.generated.ts`

**Interfaces :**
- Consomme : l'écran de la tâche 7 (libellés exacts), catalogue des permissions (`site_pages.read`,
  `site_pages.update`).
- Produit : docs de page au format du projet (frontmatter `route`, `title`, `audience: staff`, `access: site_pages.read` ;
  « À quoi sert cet écran », une section par bloc avec chaque option : effet, valeur par défaut, contraintes ; « Questions
  fréquentes » : « Pourquoi ma page n'apparaît pas dans Google ? » (hors production fermée, case « Ne pas indexer »,
  délai des moteurs), « Que se passe-t-il si je vide le titre ? ») ; vouvoiement ; pas de bloc `:::permission` sauf si
  l'écran masque réellement une section (ici les champs sont désactivés, pas masqués : décrire le droit en texte) ;
  `docs/v4/features/pages-publiques.md` : registre, modèle, règle d'environnement, `metadataBase` (`NEXTAUTH_URL`),
  sitemap et robots, image de partage, permissions, audit, ce qui n'est pas couvert (pas de CMS, pas de métadonnées
  pour `/e/[slug]`, `/login`, `/register`).

- [ ] **Étape 1** : `make docs-check` : relever les chemins attendus des docs manquantes et leurs sources.
- [ ] **Étape 2** : rédiger les docs avec les libellés exacts de l'interface.
- [ ] **Étape 3** : `make generate PAGES="platform/pages platform/pages/detail"` (ids exacts donnés par `docs-check`,
  jamais `all`), puis `make check-generated` vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 9 : e2e et contrôle visuel

**Fichiers :**
- Créer : `e2e/helpers/site-pages.ts`, `e2e/platform/site-pages.spec.ts`

**Interfaces :**
- Consomme : `createTestStaff`, `loginAndEnter`, `disconnectDb`, `expectLastActivity` (helpers existants, lecture seule),
  `getDb()` pour la remise à zéro.
- Produit : `e2e/helpers/site-pages.ts` : `resetSitePages()` (supprime les lignes `SitePage` et leurs objets images
  créés par la spec ; `cleanupE2ETestData` de `db.ts` ne les connaît pas), `readSitePage(key)`.

- [ ] **Étape 1** : écrire la spec, la voir échouer : (a) `SUPER_ADMIN` ouvre « Pages » depuis le menu, voit les huit
  pages ; (b) modifie le titre et la description de `/a-propos`, enregistre ; la page publique rend le nouveau
  `<title>` et `<meta name="description">`, et `og:title` ; (c) téléverse une image JPEG : `og:image` pointe vers
  `/api/public/site-pages/about/og-image` et l'URL répond 200 `image/jpeg` sans session ; (d) coche « Ne pas
  indexer » : le test vérifie `robots` ; (e) « Rétablir les valeurs par défaut » : le titre d'origine revient ; (f)
  `GET /robots.txt` et `/sitemap.xml` : l'environnement e2e est `dev`, donc `Disallow: /`, sitemap vide, et
  `<meta name="robots" content="noindex…">` sur `/` (la branche production se couvre en Vitest, tâche 3) ; (g)
  l'audit `SITE_PAGE_UPDATED` existe (`expectLastActivity`) ; (h) un `STAFF_ADMIN` (sans la permission) n'a pas
  l'entrée « Pages » et est renvoyé vers `/platform` en ouvrant `/platform/pages`. Nettoyage dans `afterAll`.
- [ ] **Étape 2** : ajuster les sélecteurs sur le rendu réel (aucun `retry`, aucun `waitForTimeout` arbitraire).
- [ ] **Étape 3** : `make e2e-cible BASE=feature/sauvegardes-site-public` (spec du lot + `e2e/public/marketing.spec.ts`
  qui vérifie les titres des huit pages) vert, avec le jeton e2e du superviseur ; contrôle visuel à 360, 1024 et
  1280 px de `/platform/pages` et `/platform/pages/about` (captures consultées) ; cocher l'Avancement ; commit d'une
  ligne.

---

### Tâche 10 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/site-pages src/app/api/platform/pages src/app/api/public/site-pages src/app/api/platform/__tests__/permission-matrix-pages-seo.test.ts src/components/staff/site-pages"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié.
- [ ] `make check-generated` (docs de page à jour) et `make migrations-check` (sans objet : aucun changement de schéma
  dans ce lot ; un écart signale un besoin de schéma pour `socle`).
- [ ] e2e du lot (`make e2e-fixtures` et/ou `make e2e` selon le profil), avec le jeton e2e du superviseur.
- [ ] Périmètre : `make devteam-perimetre LOT=pages-seo PLAN=docs/v4/plans/sauvegardes-site-public/8-pages-seo.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.
