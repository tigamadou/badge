# Pages publiques légales (lot pages-publiques) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : les cinq pages légales publiques (`/mentions-legales`, `/confidentialite`, `/cookies`, `/cgu`,
`/conditions-de-service`) affichent la **version en vigueur** du document (Markdown rendu, variables résolues) avec
« Version n — en vigueur depuis le JJ/MM/AAAA », l'encart de version à venir, `?version=n` (versions annulées marquées),
la liste « Historique des versions » et un repli « Document momentanément indisponible » quand la base est illisible ou
qu'aucune version n'est en vigueur (jamais de 500 ni de page vide). Le texte codé en dur disparaît. `cookies` et
`service-terms` rejoignent le registre SEO `SITE_PAGES` (donc sitemap, robots, surcharges du panel).

**Architecture** : une page = trois lignes. Chaque `page.tsx` (`dynamic = "force-dynamic"`) garde `generateMetadata`
(`buildSitePageMetadata(<clé SEO>)`) et rend `<LegalDocumentPage documentKey searchParams />`. Ce composant serveur
(`src/components/marketing/legal/`) appelle `loadLegalPage(key, versionParam, now?)`, une fonction pure côté données qui
lit **uniquement** via les contrats du socle (`versions-read`, `loadLegalValues`, `renderLegalHtml`) et renvoie une
union `document | unavailable | not-found` ; toute exception de lecture ou de rendu devient `unavailable`. `LegalLayout`
est remodelé (titre, ligne de version, bandeau, contenu). Le HTML rendu (`html: false`, liens filtrés, issu du module
partagé du socle) est injecté dans le conteneur `legal-prose`. Aucune écriture, aucune route API, aucun schéma.

**Stack** : Next.js 16 (App Router, Server Components, `searchParams` asynchrone), React 19, Tailwind 4, Prisma 6
(lecture seule, via le socle), Vitest 4 (base `_test`, fabriques), Playwright.

**Spec** : `docs/v4/specs/2026-12-06-47-v4-pages-legales-editables-et-acceptation.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `pages-legales`, lot 4 sur 7.

## Exécution

- **Mission** : `pages-legales` · **Issue** : à créer
- **Branche** : `feature/pages-legales-pages-publiques` · **Base** : `feature/pages-legales` · **Profil** : complet
- **Dépendances** : `socle` (doit être fusionné dans la base avant de démarrer ; ni `publication` ni `reglages` ne sont
  requis : les tests créent leurs versions avec les fabriques du socle).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 1

- [ ] **Tâche 1** Chargement d'une page légale (`loadLegalPage`, statuts, dates) · `feature/pages-legales-pages-publiques`
  - [ ] tests d'intégration sur la vraie base `_test`
  - [ ] `format.ts`, `load-legal-page.ts`
- [ ] **Tâche 2** `LegalLayout`, composants d'affichage et réécriture des trois pages existantes
  - [ ] tests de rendu des composants
  - [ ] `LegalLayout`, `LegalDocumentPage` et sous-composants
  - [ ] `/cgu`, `/confidentialite`, `/mentions-legales` réécrites (texte codé en dur supprimé)
- [ ] **Tâche 3** Pages `/cookies` et `/conditions-de-service` + registre SEO
  - [ ] `registry.ts` (dix pages), tests registre, sitemap, câblage
  - [ ] deux nouvelles pages
- [ ] **Tâche 4** Documentation (`pages-publiques.md`, section « Pages publiques » de la doc feature)
- [ ] **Tâche 5** e2e `pages-legales` et contrôle visuel 360 / 1024 / 1280
- [ ] **Tâche 6** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/app/(marketing)/cgu/**`
- `src/app/(marketing)/confidentialite/**`
- `src/app/(marketing)/mentions-legales/**`
- `src/app/(marketing)/cookies/**` [nouveau]
- `src/app/(marketing)/conditions-de-service/**` [nouveau]
- `src/components/marketing/LegalLayout.tsx`
- `src/components/marketing/legal/**` [nouveau : composants, `load-legal-page.ts`, `format.ts`, tests]
- `src/lib/site-pages/registry.ts`
- `src/lib/site-pages/__tests__/**`
- `src/app/api/platform/pages/__tests__/route.test.ts` (8 → 10 pages ; A6, A11)
- `e2e/platform/site-pages.spec.ts` (compteurs : 9 → 11 lignes, 8 → 10 liens ; A17)
- `docs/v4/features/pages-publiques.md`
- `docs/v4/features/pages-legales-et-acceptation.md` (section « Pages publiques » seulement ; squelette créé par le socle)
- `e2e/**/pages-legales*` [nouveau : `e2e/public/pages-legales.spec.ts`, `e2e/helpers/pages-legales.ts` (A11)]
- `docs/v4/plans/pages-legales/4-pages-publiques.md` (ce plan : Avancement)

## Fichiers en lecture seule

- Contrats du socle (§ 8.2) : `prisma/schema.prisma`, `src/lib/legal/registry.ts`, `src/lib/legal/variables.ts`,
  `src/lib/legal/render.ts`, `src/lib/legal/versions-read.ts`, `src/lib/legal/dates.ts`, `src/lib/markdown/**`, `src/test/factories.ts`.
- `src/lib/site-pages/{resolve,metadata,env,admin,limits,schema,http}.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`,
  `src/test/factories-pages-seo.ts`.
- `src/app/(marketing)/layout.tsx`, `src/app/(marketing)/__tests__/**`, `src/components/marketing/PublicSiteFooter.tsx`
  (lot `reglages`), `src/components/marketing/styles.ts`, `src/app/globals.css` (classe `.legal-prose`).
- `src/app/platform/pages/**`, `src/components/staff/site-pages/**`, `src/content/page-docs/platform/pages*` (lot `panel`).
- `e2e/helpers/db.ts`, `e2e/helpers/auth.ts`, `e2e/public/marketing.spec.ts`, `src/test-setup.ts`, `vitest.config.ts`.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

`src/app/api/platform/pages/__tests__/route.test.ts` (`toHaveLength(8)` → 10) appartient à ce lot (A6, A11) ; le texte
« huit pages » de `src/app/platform/pages/page.tsx` et de `src/content/page-docs/platform/pages.md` appartient à `panel`
(qui dépend de ce lot).

## Contraintes globales

Règles de test lues dans `.claude/devteam.projet.md` et `CLAUDE.md` : base de test dédiée (`badge_<lot>_test`,
jamais une base de dev) ; aucun mock de la base ni de Prisma (vrai MySQL ; seuls les services externes se mockent) ;
fabriques de `src/test/factories.ts` (`@faker-js/faker`, graine fixée par fichier, `seedFactories`) plutôt que des
`prisma.*.create` répétés ; ne jamais modifier le code de production pour faire passer un test (s'arrêter et le
signaler) ; couverture de 100 % du code modifié (gate 100 % sur `src/lib/**` et `src/app/api/**`) ; e2e Playwright
contre l'app en cours, fixtures préfixées et nettoyées, **aucun `page.request.*`** (contrat `e2e/README.md`) ; pas de
`retry` ni de contournement pour masquer une instabilité ; toutes les commandes passent par `make`.

Règles propres au lot : français avec accents dans l'UI ; code et identifiants en anglais ; commentaires en français ;
**Server Components** (pas de `"use client"`) ; aucun HTML du Markdown n'est construit à la main : seul
`renderLegalHtml` du socle produit le HTML injecté ; aucune page ne lit Prisma directement (contrats du socle
seulement) ; `src/lib/site-pages/registry.ts` reste la seule source des clés SEO.

## Points de revue

1. Aucune des cinq pages ne contient plus de texte juridique codé en dur ; une base illisible, ou l'absence de version
   en vigueur, rend le repli « Document momentanément indisponible » avec statut 200, jamais un 500 ni une page vide.
2. `?version=n` : entier strict positif ; inexistant ou mal formé → 404 ; annulée → affichée, marquée ; à venir →
   affichée avec sa date. La version en vigueur est celle de `getCurrentVersion` (annulées exclues par le socle, jamais
   recalculée dans ce lot).
3. Le HTML injecté vient uniquement de `renderLegalHtml` ; test de bout en bout avec un corps contenant `<script>` et
   `[x](javascript:alert(1))` : aucun des deux n'apparaît dans la page.
4. Une version rendue n'affiche jamais de variable `{{…}}` ni de ligne vide (A10) : une variable **vide** est rendue
   `[non renseigné]` (jamais d'erreur, jamais « Éditeur : » vide) ; une variable **inconnue** bascule sur le repli.
5. Registre SEO : `cookies` et `service-terms` ajoutés dans l'ordre de lecture (`legal-notice`, `privacy`, `cookies`,
   `terms`, `service-terms`) ; les tests sitemap, registre et câblage couvrent les dix pages ; titres et descriptions des
   huit pages existantes inchangés, sauf la description de `privacy` (voir arbitrage dans l'issue).
6. Dates affichées par `formatLegalDate` du socle (`JJ/MM/AAAA`, `Africa/Porto-Novo`, A8), sans constante de fuseau ni
   formatage local ; calcul « en vigueur » via `now` injectable, jamais `Date.now()` dispersé.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : chargement d'une page légale

**Fichiers :**
- Créer : `src/components/marketing/legal/format.ts` (`CHANGE_LABELS`, `STATUS_LABELS` seulement : la date se formate avec `formatLegalDate` de `@/lib/legal/dates`, A8), `src/components/marketing/legal/load-legal-page.ts`.
- Test : `src/components/marketing/legal/__tests__/load-legal-page.test.ts`, `format.test.ts`.

**Interfaces :**
- Consomme (socle, § 8.2) : `LEGAL_DOCUMENTS` / `isLegalDocumentKey` (`@/lib/legal/registry`), `getCurrentVersion(key, now?)`,
  `getUpcomingVersion(key, now?)`, `getVersion(key, n)`, `listVersions(key)` (`@/lib/legal/versions-read`),
  `loadLegalValues()` (`@/lib/legal/variables`, valeurs indexées par `key`, A1), `renderLegalHtml(body, values)` (`@/lib/legal/render`),
  `formatLegalDate` (`@/lib/legal/dates`, A8),
  fabriques des modèles légaux de `src/test/factories.ts`.
- Produit :
  - `parseVersionParam(raw: string | string[] | undefined): number | null | "invalid"` (absent → `null`, hors `^[1-9]\d{0,5}$` ou tableau → `"invalid"`).
  - `type LegalVersionStatus = "current" | "upcoming" | "superseded" | "cancelled"` et
    `versionStatus(v, currentNumber, now)`.
  - `loadLegalPage(key, rawVersion, now = new Date())` → `{ kind: "document", documentKey, number, change, effectiveAt, status, html, currentNumber, upcoming: { number, effectiveAt } | null, history: { number, change, publishedAt, effectiveAt, status }[] } | { kind: "unavailable" } | { kind: "not-found" }`.
  - Règles : version demandée absente/`invalid` → `not-found` ; pas de `?version` → `getCurrentVersion` (aucune → `unavailable`) ; `upcoming` renvoyée seulement si le numéro affiché est inférieur à celui de la version à venir ; toute exception (lecture, `loadLegalValues`, rendu) ou variable **inconnue** signalée par le rendu → `unavailable` avec `console.error` du contexte (clé, jamais le corps). Une variable **vide** (A10, base neuve dont la version `INITIAL` cite des champs encore vides) est remplacée par `[non renseigné]` avant le rendu : les valeurs vides ou blanches de `loadLegalValues()` sont substituées, jamais d'erreur.

- [ ] **Étape 1** : écrire les tests (`seedFactories`, vraie base `_test`, valeurs de `PlatformSettings` posées par les fabriques) : version en vigueur affichée, variables remplacées dans le HTML ; version à venir ajoutée → `upcoming` renseigné, absente une fois passée (`now` injecté) ; `?version` ancienne → `superseded`, annulée → `cancelled` (et jamais choisie par défaut), à venir → `upcoming` ; `0`, `abc`, `1.5`, tableau, numéro inexistant → `not-found` ; aucune version → `unavailable` ; historique complet trié par numéro décroissant avec statuts ; corps avec `<script>` et lien `javascript:` neutralisés ; variable vide → `[non renseigné]` dans le HTML (et document affiché, pas `unavailable`) ; variable inconnue → `unavailable`. Panne de lecture : `vi.mock("@/lib/legal/versions-read", …)` avec `importOriginal` qui fait lever `getCurrentVersion` (la panne se simule sur le module du socle, jamais sur Prisma) → `unavailable`, sans exception. Voir échouer.
- [ ] **Étape 2** : implémenter `format.ts` et `load-legal-page.ts`.
- [ ] **Étape 3** : `make test-cible T="src/components/marketing/legal"` vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 2 : `LegalLayout`, composants d'affichage, réécriture des trois pages existantes

**Fichiers :**
- Modifier : `src/components/marketing/LegalLayout.tsx` (props `title`, `versionLine?`, `banner?`, `children` ; plus de `updated` ; le conteneur `legal-prose` gagne des variantes Tailwind pour `h3`, `ol`, `strong`, `blockquote`, `code`, tableaux, absentes de `globals.css` (lecture seule) ; lien de retour inchangé).
- Créer : `src/components/marketing/legal/LegalDocumentPage.tsx` (async : `documentKey`, `searchParams: Promise<{ version?: string | string[] }>` ; `notFound()` si `not-found`), `VersionLine.tsx`, `UpcomingVersionNotice.tsx` (« Une nouvelle version entre en vigueur le JJ/MM/AAAA », lien `?version=n`), `VersionBanner.tsx` (bandeaux : version annulée « n'est jamais entrée en vigueur », ancienne version « n'est plus en vigueur » avec lien vers la version en vigueur, version à venir), `VersionHistory.tsx` (« Historique des versions » : numéro, type, publiée le, en vigueur le, statut ; chaque numéro est un lien `?version=n`, la version affichée est repérée), `LegalUnavailable.tsx` (« Document momentanément indisponible » + adresse de secours `LEGAL_FALLBACK_CONTACT_EMAIL` du registre du socle, A9, en `mailto:` ; aucune constante locale).
- Modifier : `src/app/(marketing)/cgu/page.tsx`, `src/app/(marketing)/confidentialite/page.tsx`, `src/app/(marketing)/mentions-legales/page.tsx` (texte codé en dur supprimé ; `generateMetadata` conservé ; `export const dynamic = "force-dynamic"`).
- Test : `src/components/marketing/legal/__tests__/LegalDocumentPage.test.tsx`, `src/components/marketing/legal/__tests__/legal-pages.test.tsx` (importe les pages réécrites).

**Interfaces :**
- Consomme : `loadLegalPage`, `formatLegalDate` (tâche 1) ; `displayFont` (`styles.ts`) ; `Icon`.
- Produit : `LegalDocumentPage`, `LegalLayout` (nouveau contrat) ; titres h1 portés par un tableau local `TITLES` (clé légale → « Mentions légales », « Politique de confidentialité », « Politique relative aux cookies », « Conditions générales d'utilisation », « Conditions de service »), utilisé aussi dans le repli, pour que les h1 et `marketing.spec.ts` (titre de page, métadonnées) restent valides sans version en base.

- [ ] **Étape 1** : écrire les tests de rendu (`renderToReadableStream`, même méthode que `src/app/(marketing)/__tests__/page.test.tsx`, `next/navigation` mocké pour `notFound` seulement) : « Version 2 — en vigueur depuis le 03/12/2026 » ; variable vide : `[non renseigné]` ; encart de version à venir avec lien ; version annulée marquée ; historique listé avec liens ; repli (« Document momentanément indisponible », adresse de secours, h1 présent, aucun `{{`) ; `notFound` appelé pour `?version=abc` ; chaque page réécrite rend son h1 et lit sa clé (`terms`, `privacy`, `legal-notice`). Voir échouer.
- [ ] **Étape 2** : implémenter les composants et réécrire les trois pages ; supprimer tout le texte juridique codé en dur (vérifier par `grep` que ni « Badge SAS » ni `privacy@badge.app` ni « Union européenne » ne subsistent sous `src/app/(marketing)/{cgu,confidentialite,mentions-legales}`).
- [ ] **Étape 3** : `make test-cible T="src/components/marketing src/app/(marketing)"` vert (les tests existants du route group restent verts) ; `make typecheck` ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 3 : pages `/cookies` et `/conditions-de-service`, registre SEO

**Fichiers :**
- Modifier : `src/lib/site-pages/registry.ts` — ajouter, dans cet ordre, `cookies` (`/cookies`, label « Cookies », titre « Badge — Politique relative aux cookies », description « Les cookies et traceurs utilisés par la plateforme Badge. ») après `privacy`, et `service-terms` (`/conditions-de-service`, label « Conditions de service », titre « Badge — Conditions de service », description « Conditions de service applicables aux organisations clientes de la plateforme Badge. ») après `terms`. Description de `privacy` : voir arbitrage (le « conformément au RGPD » devient faux).
- Créer : `src/app/(marketing)/cookies/page.tsx`, `src/app/(marketing)/conditions-de-service/page.tsx` (même forme que les autres : `generateMetadata` → `buildSitePageMetadata`, `dynamic`, `<LegalDocumentPage …/>`).
- Modifier (tests) : `src/lib/site-pages/__tests__/registry.test.ts` (dix pages, `EXPECTED` complété), `sitemap-robots.test.ts` (liste attendue : `/cookies` après `/confidentialite`, `/conditions-de-service` en dernier ; `terms` reste exclu par `noindex`), `pages-wiring.test.ts` (`MODULES` à dix entrées, « couvre les dix pages »).
- Modifier (test) : `src/app/api/platform/pages/__tests__/route.test.ts` (8 → 10 ; A6).

**Interfaces :**
- Consomme : `LegalDocumentPage` (tâche 2) ; `SITE_PAGES`, `resolveSitePage`, `listSitePages` inchangés (le sitemap, `/api/platform/pages` et le panel lisent le registre sans modification).
- Produit : registre à dix entrées ; `SitePageKey` étendu aux clés `cookies` et `service-terms` (un `PATCH /api/platform/pages/cookies` devient valide, sans code à écrire).

- [ ] **Étape 1** : adapter les trois tests du dossier `site-pages/__tests__` et `route.test.ts` (8 → 10) et ajouter les deux pages à `legal-pages.test.tsx` ; voir échouer.
- [ ] **Étape 2** : ajouter les entrées du registre et créer les deux pages.
- [ ] **Étape 3** : `make test-cible T="src/lib/site-pages src/components/marketing"` vert ; vérifier que `src/app/sitemap.ts` et `src/app/robots.ts` n'ont besoin d'aucun changement (listes dérivées du registre) ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 4 : documentation

**Fichiers :**
- Modifier : `docs/v4/features/pages-publiques.md` — « huit pages » → « dix pages » (objectif, registre, métadonnées, tableau), ajout de `cookies` (`/cookies`) et `service-terms` (`/conditions-de-service`) à la liste du registre ; section « Hors périmètre » : retirer « Pas de CMS » pour les pages légales (le contenu des **cinq pages légales** est désormais édité et versionné, voir `pages-legales-et-acceptation.md`), le maintenir pour les cinq autres pages ; renvoi vers la nouvelle doc ; mention que `/e/[slug]`, `/login`, `/register` restent sans métadonnées éditables.
- Modifier : `docs/v4/features/pages-legales-et-acceptation.md`, section `## Pages publiques` (créée vide par le socle) : les cinq URL et leur clé légale, règles d'affichage (version en vigueur, ligne « Version n — en vigueur depuis le … », encart de version à venir, `?version=n`, versions annulées, historique), repli et ses cas (base illisible, aucune version, rendu en erreur), dates formatées par `formatLegalDate` du socle (fuseau `Africa/Porto-Novo`), `[non renseigné]` pour une variable vide (A10), chaîne de rendu (variables puis Markdown sûr, aucune lecture directe de Prisma), `force-dynamic`, lien avec le registre SEO. Aucune autre section du fichier n'est touchée.

- [ ] **Étape 1** : rédiger les deux changements en reprenant les noms réels du code (relire `load-legal-page.ts` et les composants).
- [ ] **Étape 2** : `make check-generated` (aucune doc de page `src/content/page-docs/` n'est touchée : aucun `make generate` à lancer) ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 5 : e2e `pages-legales` et contrôle visuel

**Fichiers :**
- Créer : `e2e/helpers/pages-legales.ts` (`setLegalValues()` pose les valeurs de variables nécessaires dans `PlatformSettings` et mémorise les anciennes ; `createLegalVersion(key, { body, change, effectiveAt, cancelled? })` crée une version au numéro suivant et mémorise son id ; `cleanupLegalVersions()` supprime uniquement les lignes créées par la spec et restaure les valeurs ; connexion via `getDb()` de `e2e/helpers/db.ts`, lu en lecture seule).
- Créer : `e2e/public/pages-legales.spec.ts` (un seul `describe` « Public — Pages légales », mode `serial`, `afterAll` appelle `cleanupLegalVersions`, aucun `page.request`).

**Interfaces :**
- Consomme : pages des tâches 2 et 3 ; modèles légaux (écriture de fixtures via `getDb()`).
- Produit : spec e2e et helper nommés `pages-legales*` (couverts par le glob du lot).

- [ ] **Étape 1** : écrire la spec, sections dans l'ordre du `e2e/README.md` : **Accès & rendu** (les cinq URL répondent < 400, h1 attendu, `Version n — en vigueur depuis le …`, variables résolues sans `{{`, header et footer publics visibles) ; **Actions UI** (clic sur « Historique des versions » puis sur un numéro → URL `?version=n` assertée, contenu de la version ; clic sur le lien de l'encart de version à venir) ; **États** (version annulée marquée ; encart absent sans version à venir ; 404 pour `?version=abc` et `?version=9999` ; Markdown hostile : pas de `<script>` ni de lien `javascript:` dans le DOM) ; **Contrôle visuel** : pour 360, 1024 et 1280 px de large, chaque page est affichée, le test vérifie l'absence de défilement horizontal (`scrollWidth <= clientWidth`) et écrit une capture `testInfo.outputPath` ; relire les captures (lisibilité de la ligne de version, de l'encart, du tableau d'historique à 360 px). Le cas « base illisible » ne se simule pas en e2e : il reste couvert en tâche 1 et 2.
- [ ] **Étape 2** : `make e2e-fixtures`, puis `make e2e-cible BASE=feature/pages-legales` (jeton e2e du superviseur) ; corriger la spec ou signaler, jamais de `retry`.
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne.

---

### Tâche 6 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/components/marketing src/lib/site-pages src/app/(marketing)"`.
- [ ] `make coverage-diff BASE=feature/pages-legales` : 100 % du code modifié.
- [ ] `make check-generated` (docs de page non touchées) ; `make migrations-check` : sans objet (aucun changement de schéma).
- [ ] e2e du lot (`make e2e-fixtures` et `make e2e-cible BASE=feature/pages-legales`), avec le jeton e2e du superviseur ; `e2e/public/marketing.spec.ts` (lecture seule) reste vert.
- [ ] Périmètre : `make devteam-perimetre LOT=pages-publiques PLAN=docs/v4/plans/pages-legales/4-pages-publiques.md BASE=origin/feature/pages-legales` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.

---

## Points à arbitrer / signalements

- ~~`route.test.ts` (8 → 10) sans propriétaire~~ : **résolu : A6, A11** (à ce lot, y compris `e2e/platform/site-pages.spec.ts` : A17).
- ~~Variable vide dans un document en vigueur~~ : **résolu : A10** (`[non renseigné]`, `reglages` signale côté formulaire).
- ~~Constante locale du fuseau et de l'adresse de secours~~ : **résolu : A8, A9** (helpers et constante du socle).
- ~~Description SEO de `privacy`~~ : arbitrage à poser dans l'issue (hors A1 à A14).
