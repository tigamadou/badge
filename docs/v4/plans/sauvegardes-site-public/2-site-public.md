# Site public pour un utilisateur connecté — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : un utilisateur connecté voit l'accueil et les pages publiques sans être renvoyé vers son espace, et
trouve « Mon espace » dans l'en-tête public ; le footer perd ses deux liens inutiles (`/verify`, `/styleguide`) ;
`/styleguide` répond 404 dès que `NODE_ENV=production`.

**Architecture** : la session est lue **une fois**, côté serveur, dans `src/app/(marketing)/layout.tsx` (il n'y a
aucun `SessionProvider` dans l'app, donc pas de `useSession`) et passée au client `PublicSiteHeader` par une prop
`signedIn`. L'accueil `page.tsx` n'appelle plus ni session ni `redirect`. `/styleguide` (page cliente) reçoit un
`layout.tsx` serveur qui appelle `notFound()` en production. `src/lib/org-redirect.ts` n'est plus utilisé par
l'accueil mais l'est encore par `src/app/select/page.tsx` : il reste inchangé.

**Stack** : Next.js 16 (App Router, Server Components), React 19, Vitest 4 (environnement `node`, rendu par
`renderToStaticMarkup` / `renderToReadableStream`, pas de bibliothèque de test de composants), Playwright.

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot 2 sur 11. Couvre 5.4 (sauf le lien
« Voir le site », qui est dans `socle`) et 5.5.

## Signalements au coordinateur

- **Fichier hors globs de la spec** : `src/app/(marketing)/__tests__/page.test.tsx` (test de l'accueil) n'est dans
  aucun glob de 9.2 (`pages-seo` ne prend que `src/app/(marketing)/**/page.tsx`). Il mocke `next-auth` et `redirect`
  et doit être adapté : ce plan ajoute `src/app/(marketing)/__tests__/**` aux fichiers exclusifs du lot, sans recouvrir
  `pages-seo`. À confirmer au lancement.
- `src/app/(marketing)/page.tsx` est aussi dans les globs de `pages-seo` (ajout de `generateMetadata`) : résolu par
  la dépendance `site-public` → `pages-seo` (table 9.4). Ce lot ne touche pas à `export const metadata` de l'accueil.
- Lire la session dans le layout rend dynamiques toutes les pages `(marketing)` (l'accueil l'était déjà par sa lecture
  de session ; `/tarifs` aussi par les plans). Coût accepté, imposé par l'absence de `SessionProvider`.
- Le bouton « Se connecter » de la bande d'appel final de l'accueil (`CtaBand`) et le lien « Se connecter » de la
  colonne « Produit » du footer restent affichés à un connecté : la spec ne demande que l'en-tête. Non modifié.
- Contrainte e2e : la CI sert l'app en build de **production** (`yarn build` + `yarn start`), alors que
  `make test-e2e` tourne en développement. Le test e2e de `/styleguide` doit donc attendre 404 en CI et la page en
  développement (tâche 4).
- Un seul sous-ensemble de tâches (pas de scission à proposer) : le lot est petit et ses tâches se suivent.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-site-public` · **Base** : `feature/sauvegardes-site-public` ·
  **Profil** : complet
- **Dépendances** : aucune (lots qui doivent être fusionnés dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ✅ terminé · Prochaine tâche : aucune

- [x] **Tâche 1** En-tête public : « Mon espace » si connecté, layout qui lit la session · `feature/sauvegardes-site-public-site-public`
  - [x] Tests de `PublicSiteHeader` (anonyme / connecté) et du layout
  - [x] Implémenter la prop `signedIn` et la lecture de session du layout
- [x] **Tâche 2** Accueil sans redirection
  - [x] Adapter `__tests__/page.test.tsx` (plus de mock de session ni de `redirect`)
  - [x] Retirer session, contexte et `redirect` de `page.tsx`
- [x] **Tâche 3** Footer : retrait de « Vérifier un badge » et « Galerie des écrans »
  - [x] Test `PublicSiteFooter`
  - [x] Retirer les deux entrées
- [x] **Tâche 4** `/styleguide` en 404 en production
  - [x] Test du layout (production / développement)
  - [x] `src/app/styleguide/layout.tsx`
- [x] **Tâche 5** e2e : accueil connecté, « Mon espace », footer, styleguide
- [x] **Tâche 6** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/app/(marketing)/page.tsx` (accueil : retrait de la redirection)
- `src/app/(marketing)/layout.tsx` (lecture de la session)
- `src/app/(marketing)/__tests__/**` (ajout par rapport à 9.2 : test existant de l'accueil, nouveau test du layout)
- `src/components/marketing/PublicSiteHeader.tsx`
- `src/components/marketing/PublicSiteFooter.tsx`
- `src/components/marketing/__tests__/**` [nouveau : tests de l'en-tête et du footer]
- `src/app/styleguide/**` [nouveau : `layout.tsx` et `__tests__/layout.test.tsx`]
- `src/lib/org-redirect.ts` (aucune modification prévue : encore utilisé par `/select`)
- `src/lib/__tests__/org-redirect.test.ts` (idem)
- `e2e/public/marketing.spec.ts`
- `e2e/public/misc.spec.ts`
- `e2e/public/select.spec.ts`
- `e2e/public/login.spec.ts` (aucune modification prévue : le flux `/login` → `/select` est inchangé)
- `docs/v4/plans/sauvegardes-site-public/2-site-public.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `prisma/schema.prisma`, `prisma/migrations/**`, `src/lib/permissions/**` (lot `socle`).
- `src/components/staff/StaffShell.tsx`, `src/components/admin/OrgShell.tsx`, `src/components/event/EventShell.tsx`,
  `src/app/account/layout.tsx` (lien « Voir le site » : lot `socle`).
- `src/app/not-found.tsx`, `src/app/error.tsx` (lot `pages-erreur`) ; `src/app/layout.tsx` et les autres
  `src/app/(marketing)/**/page.tsx` (lot `pages-seo`).
- `src/app/select/page.tsx`, `src/app/login/page.tsx`, `src/lib/user-context.ts`, `src/lib/auth.ts`.
- `src/middleware.ts` (lot `maintenance`).
- `src/test/factories.ts`, `e2e/helpers/db.ts`, `e2e/helpers/auth.ts`.
- `src/content/page-docs/*.generated.ts` (jamais édités).

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `badge_site_public_test` (jamais une base de dev) ;
aucun mock de la base ni de Prisma (seule la session NextAuth se mocke) ; fabriques de `src/test/factories.ts` ; ne
jamais modifier le code de production pour faire passer un test (s'arrêter et le signaler) ; couverture de 100 % du
code modifié (`src/lib/**` et `src/app/api/**` ne sont pas touchés : `src/lib/org-redirect.ts` reste couvert tel
quel) ; e2e avec fixtures préfixées et nettoyées (`cleanupE2ETestData`) ; pas de `retry`, de `waitForTimeout` ni de
contournement pour masquer une instabilité ; toutes les commandes passent par `make`. Rien ne se déploie. UI en
français avec accents ; code en anglais ; commentaires en français, style du fichier. Aucune page des espaces connectés
n'est modifiée : pas de doc de page (`src/content/page-docs/`) à tenir à jour ; `make docs-check` reste vert.

## Points de revue

1. L'accueil ne contient plus aucun appel à la session, à `loadUserContext`, à `resolveHomeRedirect` ni à `redirect` ;
   un connecté y reste.
2. La session n'est lue qu'au layout `(marketing)` ; `PublicSiteHeader` reste un composant client sans accès base,
   piloté par une prop booléenne ; la version mobile porte aussi « Mon espace ».
3. « Mon espace » pointe vers `/select` (qui résout l'espace) ; « Se connecter » disparaît de l'en-tête (bureau et
   mobile) pour un connecté et revient pour un anonyme ; « Demander une démo » reste.
4. Le footer ne contient plus `/verify` ni `/styleguide` ; la route `/verify/[badgeId]` (QR codes) n'est pas touchée.
5. `/styleguide` : 404 si `NODE_ENV === "production"` (production et préproduction), page rendue sinon ; le test
   e2e s'adapte à la CI (build de production) sans `skip` qui masque l'attente.
6. Aucune modification de `export const metadata` de l'accueil (propriété de `pages-seo`).

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px (en-tête connecté : bureau à 1024 et
1280, menu mobile à 360).

---

### Tâche 1 : en-tête public « Mon espace » et layout qui lit la session

**Fichiers :**
- Créer : `src/components/marketing/__tests__/PublicSiteHeader.test.tsx`,
  `src/app/(marketing)/__tests__/layout.test.tsx`
- Modifier : `src/components/marketing/PublicSiteHeader.tsx`, `src/app/(marketing)/layout.tsx`
- Test : les deux fichiers ci-dessus

**Interfaces :**
- Consomme : `getServerSession(authOptions)` (`next-auth`, `@/lib/auth`) ; `usePathname` de `next/navigation`.
- Produit : `PublicSiteHeader({ signedIn }: { signedIn?: boolean })` (défaut `false`) ; `MarketingLayout` devient
  `async` et passe `signedIn={Boolean(session?.user?.id)}`. Contrat pour `pages-seo` : le layout `(marketing)`
  enveloppe toujours les pages publiques ; ne pas en changer la signature de `children`.

- [ ] **Étape 1** : écrire les tests, les voir échouer.
  - `PublicSiteHeader.test.tsx` : `vi.mock("next/navigation", () => ({ usePathname: () => "/" }))` ; rendre avec
    `renderToStaticMarkup`. Anonyme : le HTML contient « Se connecter » avec `href="/login"` et ne contient pas
    « Mon espace ». Connecté (`signedIn`) : contient « Mon espace » avec `href="/select"`, ne contient pas « Se
    connecter » ni `href="/login"`, contient encore « Demander une démo ». (Le menu mobile, fermé par défaut, est
    couvert en e2e à la tâche 5.)
  - `layout.test.tsx` : `vi.mock("next-auth", …)` renvoyant tantôt `null`, tantôt `{ user: { id: "u1" } }` ;
    `vi.mock("next/navigation", …)` pour `usePathname`. Rendre `await MarketingLayout({ children: <p>contenu</p> })`
    avec `renderToStaticMarkup` : le contenu est présent, « Mon espace » seulement avec session.
- [ ] **Étape 2** : implémenter. `PublicSiteHeader` : prop `signedIn`, bloc bureau et bloc mobile affichent
  `<Link href="/select">Mon espace</Link>` à la place de `<Link href="/login">Se connecter</Link>` (mêmes classes ;
  le mobile ferme le menu au clic comme aujourd'hui). `layout.tsx` : `async`, `getServerSession(authOptions)`,
  prop passée à l'en-tête ; adapter le commentaire de tête (« v4 Bloc site-public »).
- [ ] **Étape 3** : `make test-cible T="src/components/marketing/__tests__ src/app/(marketing)/__tests__"` vert ;
  cocher l'Avancement ; commit d'une ligne.

---

### Tâche 2 : accueil sans redirection

**Fichiers :**
- Modifier : `src/app/(marketing)/page.tsx`, `src/app/(marketing)/__tests__/page.test.tsx`
- Test : `src/app/(marketing)/__tests__/page.test.tsx`

**Interfaces :**
- Consomme : le layout de la tâche 1 (porte « Mon espace »).
- Produit : `HomePage` sans lecture de session (fonction simple, plus `async`). Les tests peuvent toujours
  l'appeler et `await` son résultat.

- [ ] **Étape 1** : adapter le test d'abord. Retirer `vi.mock("next-auth", …)` et `vi.mock("next/navigation", …)`
  de `page.test.tsx` ; ajouter un test qui vérifie, via `vi.mock("@/lib/org-redirect")` **absent** et un spy
  `vi.mock("next/navigation", () => ({ redirect: vi.fn() }))` conservé uniquement pour ce test, que `redirect` n'est
  jamais appelé au rendu. Le voir échouer (la page actuelle importe la session et appelle `getServerSession` sans
  mock : échec ou redirection).
- [ ] **Étape 2** : implémenter. Dans `page.tsx`, retirer les imports `redirect`, `getServerSession`, `authOptions`,
  `loadUserContext`, `resolveHomeRedirect`, le bloc `const session = …` / `redirect(…)` et le `async` de
  `HomePage`. Ne pas toucher à `metadata` ni au reste du contenu.
- [ ] **Étape 3** : `make test-cible T="src/app/(marketing)/__tests__"` vert ; `make lint` et `make typecheck` sur
  les fichiers touchés ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 3 : footer, retrait de deux liens

**Fichiers :**
- Créer : `src/components/marketing/__tests__/PublicSiteFooter.test.tsx`
- Modifier : `src/components/marketing/PublicSiteFooter.tsx`
- Test : `src/components/marketing/__tests__/PublicSiteFooter.test.tsx`

**Interfaces :**
- Consomme : rien.
- Produit : `PublicSiteFooter` sans « Vérifier un badge » (`/verify`) ni « Galerie des écrans » (`/styleguide`).
  `pages-seo` et les autres lots n'en dépendent pas.

- [ ] **Étape 1** : écrire le test, le voir échouer. `renderToStaticMarkup(<PublicSiteFooter />)` : ne contient pas
  `href="/verify"`, `href="/styleguide"`, « Vérifier un badge », « Galerie des écrans » ; contient encore les liens
  `/fonctionnalites`, `/tarifs`, `/login`, `/a-propos`, `/contact`, `/mentions-legales`, `/confidentialite`, `/cgu`.
- [ ] **Étape 2** : implémenter. Retirer les deux entrées de `COLUMNS`.
- [ ] **Étape 3** : `make test-cible T="src/components/marketing/__tests__"` vert ; cocher l'Avancement ; commit
  d'une ligne.

---

### Tâche 4 : `/styleguide` en 404 hors développement

**Fichiers :**
- Créer : `src/app/styleguide/layout.tsx`, `src/app/styleguide/__tests__/layout.test.tsx`
- Modifier : aucun (la page cliente `src/app/styleguide/page.tsx` ne change pas)
- Test : `src/app/styleguide/__tests__/layout.test.tsx`

**Interfaces :**
- Consomme : `notFound` de `next/navigation` ; `process.env.NODE_ENV`.
- Produit : `StyleguideLayout({ children })` serveur, qui appelle `notFound()` quand `NODE_ENV === "production"`
  (production et préproduction : les deux se construisent avec `NODE_ENV=production`) et rend `children` sinon. Le
  rendu 404 réel est celui de `not-found.tsx` (lot `pages-erreur`) ou, à défaut, celui de Next.

- [ ] **Étape 1** : écrire le test, le voir échouer. `vi.mock("next/navigation", () => ({ notFound: vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND"); }) }))` ; `vi.stubEnv("NODE_ENV", "production")` : appeler le layout lève
  `NEXT_NOT_FOUND` ; avec `"development"` et avec `"test"` : renvoie les enfants et `notFound` n'est pas appelé
  (`vi.unstubAllEnvs()` en `afterEach`).
- [ ] **Étape 2** : implémenter `layout.tsx` (commentaire en français : le pourquoi, page de développement non
  publique).
- [ ] **Étape 3** : `make test-cible T="src/app/styleguide/__tests__"` vert ; cocher l'Avancement ; commit d'une
  ligne.

---

### Tâche 5 : e2e adaptés et complétés

**Fichiers :**
- Modifier : `e2e/public/marketing.spec.ts`, `e2e/public/misc.spec.ts`, `e2e/public/select.spec.ts`
- Test : ces trois specs. `e2e/public/login.spec.ts` : relue, modifiée seulement si une assertion dépend de la
  redirection de l'accueil (a priori non : aucune spec du dossier ne visite `/` connectée).

**Interfaces :**
- Consomme : `createTestOrgWithOwner`, `cleanupE2ETestData`, `disconnectDb` (`e2e/helpers/db.ts`) ; `loginAs`
  (`e2e/helpers/auth.ts`) ; les livrables des tâches 1 à 4.
- Produit : couverture e2e du lot.

- [ ] **Étape 1** : écrire/adapter les tests, les voir échouer sur le code d'avant le lot.
  - `marketing.spec.ts` : nouveau `describe` « Site public — utilisateur connecté » avec
    `test.afterAll(cleanupE2ETestData + disconnectDb)` (le fichier ne les appelle pas encore pour ce bloc : en
    ajouter un propre, sans toucher à celui de `/tarifs`). Cas : (a) connecté (`loginAs` d'un propriétaire
    d'organisation), `goto("/")` : l'URL reste `/` (attendre l'état affiché, `expect(page).toHaveURL(…)`), le
    `banner` contient le lien « Mon espace » et pas « Se connecter » ; (b) un clic sur « Mon espace » atterrit sur
    `/org/<id>` (une seule cible, `/select` redirige) ; (c) les pages `/tarifs` et `/a-propos` restent atteignables
    connecté ; (d) à 360 px, ouvrir le bouton « Menu » : « Mon espace » visible dans « Navigation mobile » ;
    (e) anonyme : le `banner` contient « Se connecter » et pas « Mon espace » ; (f) le footer (`contentinfo`) n'a ni
    « Vérifier un badge » ni « Galerie des écrans ». Le test existant par page (« lien Se connecter visible ») reste
    vrai pour un anonyme : ne pas l'élargir.
  - `select.spec.ts` : ajouter « Depuis l'accueil, Mon espace ouvre le sélecteur » : membre de deux
    organisations (même technique que le premier test du fichier), `goto("/")`, clic « Mon espace », `/select` avec
    le titre « choisissez un espace ».
  - `misc.spec.ts` : le test « Le styleguide se rend » devient « /styleguide : 404 en production, page en
    développement ». La CI sert un build de production : `const enProduction = Boolean(process.env.CI)` ; si vrai,
    `expect(res?.status()).toBe(404)` et le titre « styleguide » absent ; sinon l'attente actuelle. À signaler au
    lead : `CI` est le seul indicateur côté Playwright du mode de l'app ; si un autre signal fiable existe, le
    prendre.
- [ ] **Étape 2** : aucun code d'application à écrire ici ; corriger les écarts de sélecteurs trouvés (jamais de
  `waitForTimeout`, jamais de `retry`).
- [ ] **Étape 3** : `make e2e-fixtures` puis `make test-e2e FILE="e2e/public/marketing.spec.ts e2e/public/misc.spec.ts e2e/public/select.spec.ts e2e/public/login.spec.ts"`
  vert, avec le jeton e2e du superviseur ; cocher l'Avancement ; commit d'une ligne. Contrôle visuel de l'en-tête
  connecté à 360, 1024 et 1280 px.

---

### Tâche 6 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/components/marketing/__tests__ src/app/(marketing)/__tests__ src/app/styleguide/__tests__ src/lib/__tests__/org-redirect.test.ts"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié (aucun fichier de
  `src/lib/**` ni `src/app/api/**` modifié : sortie attendue sans couverture à vérifier).
- [ ] `make check-generated` (sans objet pour les docs de page : aucune touchée) ; `make migrations-check` : sans
  objet (aucun schéma).
- [ ] e2e du lot : `make e2e-fixtures` puis les quatre specs de la tâche 5 (`make e2e-cible BASE=feature/sauvegardes-site-public`
  si la sélection le demande), avec le jeton e2e du superviseur.
- [ ] Périmètre : `make devteam-perimetre LOT=site-public PLAN=docs/v4/plans/sauvegardes-site-public/2-site-public.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la
  faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.
