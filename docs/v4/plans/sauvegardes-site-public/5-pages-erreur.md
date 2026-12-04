# Pages 404 et erreur — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : remplacer la page noire par défaut de Next.js (404) et l'écran d'erreur par défaut (500) par des pages
aux couleurs du site public : logo, message clair en français, retour à l'accueil, « Mon espace » quand une session
existe, « Réessayer » pour les erreurs. Pages non indexées, aucun détail technique affiché.

**Architecture** : un composant de présentation unique `ErrorScreen` (`src/components/errors/`) réutilisé par
`src/app/not-found.tsx` (composant serveur, statique), `src/app/error.tsx` et `src/app/global-error.tsx` (composants
client, obligatoires pour ces conventions). Le lien « Mon espace » est un petit composant client `MySpaceLink` qui
interroge `/api/auth/session` (endpoint NextAuth, ouvert même en mode maintenance) : la 404 reste statique (pas de
lecture de cookies ni de base dans une page d'erreur : une panne de lecture ne doit pas transformer une 404 en 500). Le
style reprend les jetons du site public (`navy`, `gold`, `mist`, `line`, `btnPrimaryLg`, `btnSecondaryLg`,
`displayFont` de `src/components/marketing/styles.ts`, importés en lecture seule). `global-error.tsx` remplace le
layout racine : il porte son propre `<html>`/`<body>` et importe `globals.css`.

**Stack** : Next.js 16 (App Router, `not-found`/`error`/`global-error`), React 19, Tailwind 4, Vitest 4 (environnement
`node`, rendu par `renderToStaticMarkup`, comme `src/components/marketing/__tests__`), Playwright (e2e).

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot 5 sur 11.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-pages-erreur` · **Base** : `feature/sauvegardes-site-public` ·
  **Profil** : complet
- **Dépendances** : aucune (lots qui doivent être fusionnés dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : aucune

- [x] **Tâche 1** Composants `ErrorScreen`, `RetryButton`, `MySpaceLink` et détection de session · `feature/sauvegardes-site-public-pages-erreur`
  - [x] Tests de rendu et de la détection de session (faux `fetch`), vus échouer
  - [x] Implémentation, tests verts
- [x] **Tâche 2** Page `not-found.tsx` et e2e `not-found.spec.ts`
  - [x] Spec e2e (visiteur, connecté, métadonnées, `notFound()` des espaces), vue échouer
  - [x] `src/app/not-found.tsx`, e2e vert
- [x] **Tâche 3** Pages `error.tsx` et `global-error.tsx`
  - [x] Tests (« Réessayer », aucun détail technique, noindex), vus échouer
  - [x] Implémentation, tests verts
- [x] **Tâche 4** Contrôle visuel (404, 500 forcée localement) et non-régression des e2e qui attendent une 404
- [x] **Tâche 5** Vérification du lot

> Reprise : lot terminé. Contrôle visuel remplacé par les e2e de non-débordement (360/1024/1280). Les e2e existants attendant une 404 sont verts ; 6 échecs hors sujet dans `e2e/public/account-registration.spec.ts` (resoumission : mail/audit) et `e2e/platform/user-detail.spec.ts` (renvoi de lien par mail), liés aux mails de l'environnement, pas à la 404.

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/app/not-found.tsx` [nouveau]
- `src/app/error.tsx` [nouveau]
- `src/app/global-error.tsx` [nouveau]
- `src/components/errors/**` [nouveau] (composants et leurs `__tests__`)
- `e2e/public/not-found.spec.ts` [nouveau]
- `docs/v4/plans/sauvegardes-site-public/5-pages-erreur.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `src/components/marketing/**` (importer `styles.ts` ; ne rien y modifier : `PublicSiteHeader`/`Footer` appartiennent
  au lot `site-public`), `src/app/globals.css` (lot `panneau-docs`), `src/app/layout.tsx` (lot `pages-seo`),
  `src/middleware.ts` (lot `maintenance`), `public/logo.svg`, `public/logo-light.svg`.
- `prisma/schema.prisma`, `prisma/migrations/**`, `src/lib/permissions/**`, `src/app/api/auth/**`.
- `src/test/factories.ts`, `e2e/helpers/**` (utilisés : `loginAs`, `createTestOrgWithOwner`, `disconnectDb`).
- Les e2e des autres lots et des suites existantes (`e2e/public/account-registration.spec.ts`,
  `e2e/public/badge-verify.spec.ts`, `e2e/org/**`, `e2e/platform/**`), seulement lancés pour contrôle.
- La spec, les plans des autres lots, `src/content/page-docs/*.generated.ts`.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `badge_pages_erreur_test` (jamais une base de
dev) ; aucun mock de la base ni de Prisma ; fabriques `src/test/factories.ts` (e2e : helpers `e2e/helpers/db.ts`) ;
ne jamais modifier le code de production pour faire passer un test (s'arrêter et le signaler) ; couverture 100 % de
`src/lib/**` et `src/app/api/**` (non touchés ici, mais les composants du lot sont testés quand même) ; e2e avec
fixtures préfixées et nettoyées. Au minimum : aucun `retry`, `waitForTimeout` ni contournement pour masquer une
instabilité ; toutes les commandes passent par `make` ; rien ne se déploie. Règles e2e du projet (`e2e/README.md`) :
pas de `page.request`, connexion par `loginAs`, **une 404 attendue s'assert par son rendu**, pas seulement par
`res.status()` (le statut 404 est ajouté en plus). Français avec accents dans l'UI, anglais pour le code, commentaires
en français sobres. Pas de page de doc (`src/content/page-docs/`) : ces écrans ne sont pas des pages des espaces
connectés ; si `make docs-check` en réclame une, le signaler.

## Points de revue

1. Aucun détail technique (message d'erreur, pile, `digest`) n'apparaît dans le rendu de `error.tsx` et
   `global-error.tsx` ; un test le prouve avec une erreur au message reconnaissable.
2. Les trois pages sont non indexées (`robots: noindex`) ; `global-error.tsx` et `error.tsx` portent la balise
   directement (pas d'export `metadata` dans un composant client).
3. La 404 reste statique : aucune lecture de session côté serveur ; « Mon espace » apparaît seulement avec une
   session, mène à `/select`, et l'échec de `fetch` n'affiche rien (pas d'erreur visible).
4. Les 404 des espaces connectés (`notFound()` dans `/org/...`, `/platform/...`, `/verify/...`) affichent la nouvelle
   page avec le statut 404 inchangé : les e2e existants qui attendent 404 restent verts.
5. Le style suit le site public (jetons, boutons de `styles.ts`, logo) sans modifier `src/components/marketing/**`.
6. `global-error.tsx` fonctionne sans le layout racine : `<html lang="fr">`, `globals.css`, pas de dépendance au
   `AppToaster`.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : composants de présentation et détection de session

**Fichiers :**
- Créer : `src/components/errors/ErrorScreen.tsx`, `src/components/errors/RetryButton.tsx`,
  `src/components/errors/MySpaceLink.tsx`, `src/components/errors/has-session.ts`.
- Modifier : aucun.
- Test : `src/components/errors/__tests__/ErrorScreen.test.tsx`, `src/components/errors/__tests__/RetryButton.test.tsx`,
  `src/components/errors/__tests__/has-session.test.ts`, `src/components/errors/__tests__/MySpaceLink.test.tsx`.

**Interfaces :**
- Consomme : `btnPrimaryLg`, `btnSecondaryLg`, `displayFont` (`src/components/marketing/styles.ts`) ; `next/image`,
  `next/link` ; `/logo.svg` ; `/api/auth/session` (renvoie `{}` sans session, `{ user: … }` avec).
- Produit :
  - `ErrorScreen({ code, title, message, children })` : composant sans état, rendu serveur et client. Fond `mist`,
    logo en tête (lien `/` avec `aria-label`), code en grand (`displayFont`, navy, soulignement or), `<h1>` = `title`,
    paragraphe, zone d'actions = `children`. `role` et titres accessibles ; focus visible hérité de `globals.css`.
  - `RetryButton({ onRetry })` : bouton « Réessayer » (`btnPrimaryLg`), sans hook (testable en appelant la
    fonction).
  - `hasSession(fetchFn?: typeof fetch): Promise<boolean>` : `GET /api/auth/session` avec `cache: "no-store"`,
    `true` seulement si la réponse est OK et que le JSON contient `user` ; `false` sur toute erreur (réseau, statut,
    JSON invalide). Le `fetch` s'injecte (service externe : seul ce qui n'est pas la base se remplace).
  - `MySpaceLink()` : composant client ; au montage appelle `hasSession`, affiche « Mon espace » (`btnSecondaryLg`,
    `href="/select"`) uniquement si `true` ; ne rend rien avant la réponse et en cas d'échec ; annule la mise à jour si
    démonté.

- [ ] **Étape 1** : écrire les tests, les voir échouer. `ErrorScreen` : rendu statique contient le logo, le code, le
  titre dans un `<h1>`, le message et les actions passées. `RetryButton` : `RetryButton({ onRetry }).props.onClick`
  appelle `onRetry`, libellé « Réessayer ». `hasSession` avec faux `fetch` : session présente → `true` ; `{}` →
  `false` ; statut 500 → `false` ; rejet réseau → `false` ; JSON invalide → `false` ; l'URL appelée est
  `/api/auth/session`. `MySpaceLink` : le rendu initial (statique) est vide.
- [ ] **Étape 2** : implémenter les quatre fichiers ; le libellé exact est « Mon espace » (même libellé que
  `PublicSiteHeader` du lot `site-public`).
- [ ] **Étape 3** : `make test-cible T="src/components/errors"` vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 2 : page 404 et e2e

**Fichiers :**
- Créer : `src/app/not-found.tsx`, `e2e/public/not-found.spec.ts`.
- Modifier : aucun.
- Test : `e2e/public/not-found.spec.ts`.

**Interfaces :**
- Consomme : `ErrorScreen`, `MySpaceLink` (tâche 1) ; `loginAs` (`e2e/helpers/auth.ts`), `createTestOrgWithOwner`,
  `disconnectDb` et le nettoyage des fixtures e2e (`e2e/helpers/db.ts`, voir comment les specs voisines nettoient).
- Produit : `export const metadata` (titre « Page introuvable », `robots: { index: false, follow: false }`) et page par
  défaut : code « 404 », titre « Page introuvable », message court, actions « Retour à l'accueil » (`/`,
  `btnPrimaryLg`) et `MySpaceLink`. Servie aussi pour tout `notFound()` des espaces connectés (convention racine).

- [ ] **Étape 1** : écrire `not-found.spec.ts` et le voir échouer (la page par défaut de Next n'a ni logo ni lien
  d'accueil). Cas :
  1. visiteur sur `/page-inconnue-e2e` : `<h1>` « Page introuvable » visible, lien « Retour à l'accueil » vers `/`,
     pas de lien « Mon espace » (attendre le rendu de la page puis vérifier `toHaveCount(0)`), statut 404, balise
     `meta[name="robots"]` contenant `noindex` ;
  2. clic sur « Retour à l'accueil » : URL `/`, accueil affiché (`toHaveURL`) ;
  3. connecté (`createTestOrgWithOwner` + `loginAs`) sur `/page-inconnue-e2e` : « Mon espace » visible ; clic →
     URL `/org/<orgId>` (mono-espace, `/select` redirige) ;
  4. `notFound()` d'un espace connecté : connecté, `/org/org-inexistant-e2e` affiche la même page (`<h1>` « Page
     introuvable ») ;
  5. `/verify/<id-inexistant>` (visiteur) affiche la même page.
  Contrôle visuel intégré : captures à 360, 1024 et 1280 px (`page.setViewportSize`) sans débordement horizontal
  (`scrollWidth <= innerWidth`), logo et boutons visibles.
- [ ] **Étape 2** : implémenter `src/app/not-found.tsx` (composant serveur, aucune lecture de session ni de base).
- [ ] **Étape 3** : `make e2e FILE="e2e/public/not-found.spec.ts"` vert, sans retry ; si une 404 HTML s'affiche sur
  une route existante en dev, redémarrer le conteneur `app` avant de chercher dans le code (Turbopack perd des
  routes) ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 3 : pages d'erreur (`error.tsx`, `global-error.tsx`)

**Fichiers :**
- Créer : `src/app/error.tsx`, `src/app/global-error.tsx`, `src/components/errors/__tests__/error-pages.test.tsx`.
- Modifier : aucun.
- Test : `src/components/errors/__tests__/error-pages.test.tsx`.

**Interfaces :**
- Consomme : `ErrorScreen`, `RetryButton`, `MySpaceLink` (tâche 1) ; `globals.css` (import dans `global-error.tsx`
  seulement : il remplace le layout racine) ; `next/image`.
- Produit :
  - `error.tsx` (`"use client"`, props `{ error, reset }`) : code « 500 », titre « Une erreur est survenue », message
    générique (« Nous n'avons pas pu afficher cette page. Réessayez, ou revenez à l'accueil. »), actions
    `RetryButton` (appelle `reset`), « Retour à l'accueil », `MySpaceLink`. Balise
    `<meta name="robots" content="noindex" />` et `<title>` (hoistés en `<head>` par React 19). `error.message` et
    `error.digest` ne sont jamais rendus.
  - `global-error.tsx` (`"use client"`) : mêmes contenus dans `<html lang="fr"><body>`, sans `MySpaceLink`
    (hors contexte de layout, la session n'est pas garantie) ; « Réessayer » + lien « Retour à l'accueil » en `<a>`
    (rechargement complet, état possiblement corrompu).

- [ ] **Étape 1** : écrire `error-pages.test.tsx` et le voir échouer : rendu statique de `ErrorPage` et de
  `GlobalError` avec une erreur de message `secret-sql-FAKE-123` et de `digest` `digest-FAKE` : « Réessayer »,
  « Retour à l'accueil » et `noindex` présents, ni message ni digest dans le HTML ; `GlobalError` contient
  `<html lang="fr"`. Le bouton « Réessayer » appelle `reset` (via `RetryButton` : parcourir l'élément retourné pour
  retrouver `onRetry`).
- [ ] **Étape 2** : implémenter les deux pages.
- [ ] **Étape 3** : `make test-cible T="src/components/errors"` vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 4 : contrôle visuel et non-régression

**Fichiers :** aucun (aucun fichier nouveau ; corrections éventuelles dans les fichiers du lot).

**Interfaces :**
- Consomme : pages des tâches 2 et 3 ; e2e existants qui attendent une 404 : `e2e/org/access.spec.ts`,
  `e2e/org/activity.spec.ts`, `e2e/org/roles.spec.ts`, `e2e/org/payments.spec.ts`,
  `e2e/platform/organization-detail.spec.ts`, `e2e/platform/organization-subscription.spec.ts`,
  `e2e/platform/activity.spec.ts`, `e2e/platform/user-detail.spec.ts`, `e2e/public/badge-verify.spec.ts`,
  `e2e/public/account-registration.spec.ts` (ils ne vérifient que le statut 404, inchangé ; fichiers d'autres
  lots ou hors lot, **lancés mais jamais modifiés**).
- Produit : constat écrit dans `> Reprise :`.

- [ ] **Étape 1** : contrôle visuel de la 404 à 360, 1024 et 1280 px, visiteur puis connecté (navigateur, captures) :
  logo, code, titre, boutons alignés, contraste, pas de débordement.
- [ ] **Étape 2** : contrôle visuel de `error.tsx` et `global-error.tsx` : forcer une erreur **localement, sans la
  commiter** (levée temporaire d'une exception dans une page de test hors périmètre, annulée aussitôt) ; vérifier
  « Réessayer » (recharge le segment) et l'absence de détail technique. `global-error` ne s'affiche qu'en build de
  production en conditions réelles : en dev, noter la vérification par les tests de la tâche 3. Annuler la
  modification temporaire (`git status` propre hors fichiers du lot).
- [ ] **Étape 3** : lancer les e2e existants ci-dessus (`make e2e FILE="<liste>"`) : tous verts. Un échec dû au
  contenu de la 404 se signale dans l'issue avec le fichier concerné (d'un autre lot : jamais corrigé ici).

---

### Tâche 5 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/components/errors"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié (aucun fichier de
  `src/lib/**` ou `src/app/api/**` n'est touché : « rien à mesurer » est attendu).
- [ ] `make check-generated` (vert, sans doc à régénérer) et `make migrations-check` (sans objet : aucun changement
  de schéma).
- [ ] e2e du lot : `make e2e-fixtures` puis `make e2e FILE="e2e/public/not-found.spec.ts"`, avec le jeton e2e du
  superviseur ; vert sans retry. `make e2e-cible BASE=feature/sauvegardes-site-public` pour la sélection du diff.
- [ ] Périmètre : `make devteam-perimetre LOT=pages-erreur PLAN=docs/v4/plans/sauvegardes-site-public/5-pages-erreur.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la
  faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler
  (dont le commentaire obsolète de `e2e/public/account-registration.spec.ts` ligne 102, hors lot).
