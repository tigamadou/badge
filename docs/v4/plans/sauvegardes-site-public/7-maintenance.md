# Mode maintenance — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : un interrupteur (onglet « Maintenance » des paramètres plateforme) ferme le site aux non-staff : pages en
503 avec `Retry-After` et page de maintenance non indexée, API en 503 `{ "error": "MAINTENANCE" }` ; le staff passe
partout, les exceptions (connexion, `/api/auth/**`, `/api/health`, statiques, webhook FedaPay, pages de retour de
paiement) restent ouvertes ; un bandeau « Mode maintenance activé » s'affiche dans les quatre espaces connectés ; effet
en 10 s au plus ; si l'état est illisible, le site reste **ouvert**.

**Architecture** : `src/middleware.ts` est étendu à toutes les routes. Le middleware garde le runtime **edge** (voir
« Signalements ») : il ne lit donc pas Prisma. L'état vient d'une route interne `GET /api/internal/maintenance`
(runtime Node, `no-store`), appelée par `fetch` sur l'adresse locale du serveur et mise en cache **10 s** dans la mémoire
du processus. Toute la logique de décision (exceptions, cache, lecture tolérante aux pannes) vit dans
`src/lib/maintenance-mode.ts`, **sans importer Prisma** (la lecture de la base y reçoit le client en paramètre), pour
rester utilisable depuis le runtime edge. Le middleware ne lit le jeton que lorsque la maintenance est active.

**Stack** : Next.js 16.2.4 (App Router, `src/middleware.ts` + `next-auth/jwt`), Prisma 6 / MySQL 8, Vitest 4, Playwright.

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot 7 sur 11.

## Signalements au coordinateur

- **Runtime du middleware (vérifié dans `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md`
  du conteneur `app`, Next 16.2.4)** : la convention `middleware` est dépréciée et renommée `proxy` ; **`proxy.ts` tourne
  en runtime Node.js** (donc Prisma serait lisible directement), alors que **`middleware.ts` garde l'Edge Runtime par
  défaut**. Le projet a `src/middleware.ts`, et `src/proxy.ts` n'est dans aucun glob du lot. Le plan retient donc le
  repli prévu par la spec 4.2 : route interne non cacheable + cache mémoire de 10 s. Une migration vers `proxy.ts`
  (codemod `middleware-to-proxy`) permettrait de supprimer la route interne ; à décider hors mission.
- **Arbitrage 9.5** : les tests voisins des quatre shells (dont `space-shells.test.tsx`) et les deux
  `*.generated.ts` sont désormais exclusifs à ce lot. Le bandeau est asynchrone et `AppShell` y est simulé : ajouter
  aux tests de shells une assertion que le bandeau est transmis à l'emplacement `banner` (ou placé au-dessus de
  l'en-tête pour le compte participant), sans rendre le composant. `ViewSiteLink` (socle) reste intact.
- **Fichiers générés** : `make generate PAGES="platform/settings"` réécrit les deux `*.generated.ts` (dans les globs).
- **Webhooks de paiement** : un seul existe, `/api/webhooks/fedapay` ; l'exception couvre le préfixe `/api/webhooks/`
  pour les futurs.
- Le lot ne contient pas deux sous-ensembles indépendants (la lib précède la route interne, le middleware, la page,
  l'onglet et le bandeau) : pas de scission.
- Aucun fichier hors lot n'est nécessaire.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-maintenance` · **Base** : `feature/sauvegardes-site-public` · **Profil** : complet
- **Dépendances** : `socle` (lot 1, fusionné dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 6

- [x] **Tâche 1** Contrats du socle et bibliothèque `maintenance-mode` (décision, exceptions, cache, lecture tolérante) · `feature/sauvegardes-site-public-maintenance`
  - [x] Vérifier les contrats du socle contre le code fusionné
  - [x] Tests puis `src/lib/maintenance-mode.ts`
- [x] **Tâche 2** Routes : lecture interne et `PATCH /api/platform/settings/maintenance`, matrice de permissions
  - [x] Route interne `GET /api/internal/maintenance`
  - [x] Route de réglage et `permission-matrix-maintenance.test.ts`
- [x] **Tâche 3** Middleware étendu à toutes les routes
  - [x] Tests `src/__tests__/middleware*.test.ts`
  - [x] `src/middleware.ts`
- [x] **Tâche 4** Page de maintenance (503, `Retry-After`, non indexée)
- [x] **Tâche 5** Onglet « Maintenance » des paramètres et formulaire
- [ ] **Tâche 6** Bandeau dans les quatre shells
- [ ] **Tâche 7** e2e, doc de page, doc de fonctionnalité, contrôle visuel
- [ ] **Tâche 8** Vérification du lot

> Reprise : statut 503 par réécriture à vérifier en e2e (tâche 7) ; repli route si 200.

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

Reprise des globs de la section 9.2 de la spec.

- `src/middleware.ts`
- `src/__tests__/middleware*.test.ts` [nouveau]
- `src/lib/maintenance-mode.ts` [nouveau]
- `src/lib/__tests__/maintenance-mode*.test.ts` [nouveau]
- `src/app/maintenance/**` [nouveau]
- `src/app/api/internal/maintenance/**` [nouveau]
- `src/app/api/platform/settings/maintenance/**` [nouveau]
- `src/app/api/platform/__tests__/permission-matrix-maintenance.test.ts` [nouveau]
- `src/lib/platform-settings-tabs.ts`
- `src/lib/__tests__/platform-settings-tabs*.test.ts` (le test existant `platform-settings-tabs.test.ts` est adapté)
- `src/app/platform/settings/page.tsx`
- `src/components/staff/MaintenanceSettingsForm.tsx` [nouveau]
- `src/components/maintenance/**` [nouveau]
- `src/components/staff/StaffShell.tsx` (bandeau seulement)
- `src/components/admin/OrgShell.tsx` (bandeau seulement)
- `src/components/event/EventShell.tsx` (bandeau seulement)
- `src/app/account/layout.tsx` (bandeau seulement)
- `src/content/page-docs/platform/settings.md`
- `e2e/platform/maintenance.spec.ts` [nouveau]
- `docs/v4/features/maintenance.md` [nouveau]
- `src/components/layout/__tests__/space-shells.test.tsx` (après `socle`, section 9.5)
- `src/components/staff/__tests__/StaffShell.test.tsx`
- `src/components/admin/__tests__/OrgShell.test.tsx`
- `src/components/event/__tests__/EventShell.test.tsx`
- `src/content/page-docs/index.generated.ts` (régénéré par `make generate`, jamais édité à la main)
- `src/content/page-docs/manifest.generated.ts` (idem)
- `docs/v4/plans/sauvegardes-site-public/7-maintenance.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `prisma/schema.prisma`, `prisma/migrations/**`, `src/lib/permissions/**` (lot `socle` : champs
  `PlatformSettings.maintenanceEnabled` / `maintenanceMessage`, permission `settings.maintenance.update`,
  `ActivityType.MAINTENANCE_UPDATED`).
- `src/lib/activity-labels.ts`, `src/lib/notifications/**` (lot `socle`).
- `src/app/api/platform/__tests__/permission-matrix.shared.ts` (moteur `GROUPS`, type `Row`, `runMatrix(rows)` ; lot
  `socle`) et `permission-matrix.test.ts`.
- `src/components/layout/ViewSiteLink.tsx` (lot `socle`, posé dans les shells : à conserver intact), `src/components/layout/AppShell.tsx`, `sidebar-classes.ts`.
- `src/test/factories.ts`, `e2e/helpers/db.ts`, `e2e/helpers/auth.ts`, `e2e/helpers/audit.ts` (en lecture seule pour tous ;
  pas de fabrique ni d'aide e2e propre à ce lot : les besoins tiennent dans `e2e/platform/maintenance.spec.ts`).
- `src/app/(marketing)/**`, `src/app/layout.tsx` (lots `site-public`, `pages-seo`), `src/app/not-found.tsx`, `src/app/error.tsx`
  (lot `pages-erreur`), `src/app/api/webhooks/**`, `src/lib/payments.ts`, `src/lib/payment-return.ts`,
  `src/app/api/health/**`.
- `e2e/platform/settings.spec.ts` (il sauvegarde et restaure `platformSettings` en entier : il couvre déjà les nouveaux
  champs).

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `_test` dédiée (`badge_<lot>_test`), aucun mock de la
base ni de Prisma (seuls services externes et session NextAuth se mockent), fabriques `src/test/factories.ts` pour les
données (+ aides locales au test pour les données propres au lot), ne jamais modifier le code de production pour faire
passer un test (s'arrêter et le signaler), couverture 100 % sur `src/lib/**` et `src/app/api/**`. Au minimum : aucun
mock de la base ni de l'ORM ; fabriques pour les données ; pas de `retry` ni de contournement pour masquer une
instabilité ; toutes les commandes passent par `make`.

Contraintes propres au lot :
- `src/lib/maintenance-mode.ts` **n'importe ni `@/lib/prisma` ni aucun module Node** (il est chargé par le middleware,
  runtime edge). La lecture de la base reçoit le client en paramètre (type structurel minimal).
- Le site reste **ouvert** quand l'état est illisible (réponse non 2xx, JSON invalide, délai dépassé, exception).
- Le cache est de **10 s au plus** (le maximum de la spec). Aucun cache côté navigateur : `Cache-Control: no-store`.
- Aucun comportement existant de `src/middleware.ts` ne change (redirection `/login`, 401/403 des API, 403 → `/` des
  pages staff, en-tête `x-pathname`) : les tests actuels de ce comportement sont écrits **avant** l'extension.
- Le staff (`token.isStaff`) passe partout ; aucune écriture de la base par le middleware.
- La suite e2e ne doit **jamais** rester en maintenance : restauration en `afterAll` **et** en `beforeAll`, puis attente
  de la réouverture (cache de 10 s) avant de rendre la main.
- Doc de page à jour dans le même changement (`CLAUDE.md`) : `src/content/page-docs/platform/settings.md`, puis
  `make generate PAGES="platform/settings"` et `make check-generated`. Jamais d'édition à la main de `sources`,
  `sourceHash`, `updatedAt`, ni des `*.generated.ts`.
- Textes de l'interface en français avec accents ; messages de commit en ASCII.
- Aucune étape de déploiement, aucune commande sur un serveur.

## Points de revue

1. `src/lib/maintenance-mode.ts` ne contient aucun import de Prisma ni de module Node ; `src/middleware.ts` n'importe que
   `next/server`, `next-auth/jwt` et cette bibliothèque.
2. Liste des exceptions exacte (voir tâche 1) : `/login`, `/maintenance`, `/api/auth/**`, `/api/health`,
   `/api/internal/maintenance`, `/api/webhooks/**`, `/org/<id>/subscription/return`,
   `/event/<id>/print/<id>/return`, `/_next/**`, fichiers statiques par extension. `/verify/[badgeId]` et
   `/api/public/verify/**` ne sont **pas** exemptés.
3. Lecture d'état en panne ⇒ site ouvert (test dédié pour chaque mode de panne) ; aucune panne n'est mise en cache plus
   de quelques secondes.
4. Le staff passe sur les pages **et** les API ; un non-staff connecté est fermé comme un anonyme.
5. Pas de récursion : la route interne est exemptée et le `fetch` du middleware n'y passe pas par un autre chemin.
6. Statut 503 effectivement reçu par le client sur une page (vérifié en e2e), avec `Retry-After` et un `<meta
   name="robots" content="noindex">` dans la page.
7. Le bandeau ne fuit rien aux non-staff (il n'est rendu que dans les espaces connectés, il ne montre le lien de
   réglage qu'avec `settings.maintenance.update`).
8. Audit `MAINTENANCE_UPDATED` à chaque PATCH, sans rien de sensible dans `details`.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : contrats du socle et bibliothèque `maintenance-mode`

**Fichiers :**
- Créer : `src/lib/maintenance-mode.ts`
- Test : `src/lib/__tests__/maintenance-mode.test.ts`

**Interfaces :**
- Consomme (lot `socle`, **à vérifier contre le code fusionné ; corriger ce plan si un point diffère**) :
  `PlatformSettings.maintenanceEnabled Boolean @default(false)` et `maintenanceMessage String?` dans
  `prisma/schema.prisma` ; permission PLATFORM `settings.maintenance.update` dans `src/lib/permissions/catalog.ts`
  (accordée à aucun rôle système, donc `SUPER_ADMIN` seul) ; `ActivityType.MAINTENANCE_UPDATED` (et son libellé dans
  `src/lib/activity-labels.ts`) ; `permission-matrix.shared.ts` qui exporte `GROUPS`, le type `Row` et `runMatrix(rows)`.
- Produit (`src/lib/maintenance-mode.ts`, edge-safe) :
  - `type MaintenanceState = { enabled: boolean; message: string | null }` ; `OPEN_STATE` (`enabled: false`) ;
    `DEFAULT_MAINTENANCE_MESSAGE` (texte français par défaut) ; `MAINTENANCE_MESSAGE_MAX = 500` ;
    `MAINTENANCE_CACHE_TTL_MS = 10_000` ; `MAINTENANCE_RETRY_AFTER_SECONDS = 120`.
  - `isMaintenanceExempt(pathname: string): boolean`.
  - `isApiPath(pathname: string): boolean` (`/api` ou `/api/…`).
  - `readMaintenanceState(db: { platformSettings: { findUnique(args): Promise<{ maintenanceEnabled: boolean; maintenanceMessage: string | null } | null> } }): Promise<MaintenanceState>` :
    ligne absente ⇒ `OPEN_STATE` ; message vide ou blanc ⇒ `null`. Utilisée par la route interne, la page de
    maintenance et le bandeau (un seul code de lecture).
  - `createMaintenanceStateReader({ fetchState, now?, ttlMs?, failureTtlMs? }): () => Promise<MaintenanceState>` :
    cache en mémoire de `ttlMs` (10 s par défaut), requêtes simultanées regroupées sur une seule lecture en cours,
    toute exception ou valeur invalide ⇒ `OPEN_STATE` mis en cache `failureTtlMs` (5 s par défaut) seulement.
  - `fetchMaintenanceStateOverHttp(baseUrl: string, fetchImpl = fetch, timeoutMs = 2000): Promise<MaintenanceState>` :
    `GET <baseUrl>/api/internal/maintenance` avec `cache: "no-store"` et signal d'annulation ; non 2xx, JSON
    invalide ou forme inattendue ⇒ lève (le lecteur ci-dessus convertit en site ouvert).
  - `internalBaseUrl(env: { INTERNAL_APP_URL?: string; PORT?: string }): string` : `INTERNAL_APP_URL` si défini, sinon
    `http://127.0.0.1:<PORT ou 3000>` (le serveur de l'app est joignable ainsi depuis son propre conteneur ; une adresse
    publique derrière Caddy ne l'est pas toujours).
- Liste des exceptions de `isMaintenanceExempt` (chemins réels relevés dans le code : webhook
  `src/app/api/webhooks/fedapay/route.ts`, retours de paiement `callbackPath` de `src/lib/payments.ts` :
  `/org/${orgId}/subscription/return` et `/event/${eventId}/print/${requestId}/return`) :
  - égalité : `/login`, `/maintenance`, `/api/health`, `/api/internal/maintenance`, `/api/auth` ;
  - préfixes : `/api/auth/`, `/api/webhooks/`, `/_next/` ;
  - expressions : `^/org/[^/]+/subscription/return/?$`, `^/event/[^/]+/print/[^/]+/return/?$` ;
  - fichiers statiques : dernier segment avec une extension de la liste `png jpe?g gif svg webp ico avif woff2? ttf otf css js map txt xml webmanifest` (couvre `/logo.png`, `/icon.jpeg`, `/robots.txt`, `/sitemap.xml`).
  - **Pas** exemptés : `/`, `/verify/*`, `/api/public/*`, `/select`, `/register`, `/e/*`, tout le reste.

- [ ] **Étape 1** : vérifier le contrat du socle : `grep` des deux champs dans `prisma/schema.prisma`, de
  `settings.maintenance.update` dans `src/lib/permissions/catalog.ts` et de `MAINTENANCE_UPDATED` dans le schéma et
  `activity-labels.ts` ; lire `permission-matrix.shared.ts`. Noter tout écart dans `> Reprise :` et corriger ce plan.
- [ ] **Étape 2** : écrire `src/lib/__tests__/maintenance-mode.test.ts`, le voir échouer :
  - `isMaintenanceExempt` : une table de chemins exemptés (chaque ligne de la liste ci-dessus, avec et sans barre
    finale pour les retours de paiement, `/api/auth/signin`, `/api/webhooks/fedapay`, `/_next/static/x.js`,
    `/logo.png`) et de chemins **non** exemptés (`/`, `/verify/BADGE`, `/api/public/verify/BADGE`, `/api/platform/x`,
    `/org/o1/subscription` , `/org/o1/subscription/return/extra`, `/loginx`, `/api/authx`, `/event/e1/print/r1`) ;
  - `isApiPath` : `/api`, `/api/x` vrais ; `/apix`, `/` faux ;
  - `readMaintenanceState` **avec le vrai Prisma** (base `_test`) : ligne absente ⇒ ouvert ; `maintenanceEnabled=true`
    avec message ⇒ renvoyé ; message blanc ⇒ `null` ;
  - `createMaintenanceStateReader` avec horloge injectée : une seule lecture dans la fenêtre de 10 s (compteur de
    `fetchState`), relecture après 10 s, lectures simultanées regroupées, exception ⇒ ouvert et relecture après
    `failureTtlMs` (pas avant) ;
  - `fetchMaintenanceStateOverHttp` avec un `fetchImpl` de test (service externe) : succès, 500, JSON invalide, forme
    inattendue (`enabled` non booléen), délai dépassé (l'`AbortSignal` est transmis), `cache: "no-store"` transmis ;
  - `internalBaseUrl` : `INTERNAL_APP_URL`, `PORT`, défaut 3000.
- [ ] **Étape 3** : implémenter `src/lib/maintenance-mode.ts` (aucun import de Prisma ; types seulement). Constantes en
  tête de fichier, commentaire sur le **pourquoi** (edge, site ouvert en cas de panne).
- [ ] **Étape 4** : `make test-cible T=src/lib/__tests__/maintenance-mode.test.ts` vert, couverture 100 % du fichier ;
  cocher l'Avancement ; commit d'une ligne (`feat: bibliotheque du mode maintenance`).

---

### Tâche 2 : routes (lecture interne, réglage) et matrice de permissions

**Fichiers :**
- Créer : `src/app/api/internal/maintenance/route.ts`, `src/app/api/internal/maintenance/__tests__/route.test.ts`,
  `src/app/api/platform/settings/maintenance/route.ts`,
  `src/app/api/platform/settings/maintenance/__tests__/route.test.ts`,
  `src/app/api/platform/__tests__/permission-matrix-maintenance.test.ts`

**Interfaces :**
- Consomme : tâche 1 (`readMaintenanceState`, `MAINTENANCE_MESSAGE_MAX`) ; `withStaffAuth`
  (`src/lib/with-staff-auth.ts`) ; `logActivity` ; modèle d'une route de réglage :
  `src/app/api/platform/settings/onsite-print/route.ts` ; `runMatrix`, `GROUPS` du socle.
- Produit :
  - `GET /api/internal/maintenance` : sans authentification (il ne renvoie que ce que la page de maintenance affiche
    déjà), `export const dynamic = "force-dynamic"`, `Cache-Control: no-store`, corps `{ enabled, message }` ;
    exception de lecture ⇒ 500 `{ error: "UNAVAILABLE" }` (le middleware la traduit en site ouvert). Aucune autre
    donnée de `PlatformSettings` n'est lue ni renvoyée (`select` restreint).
  - `PATCH /api/platform/settings/maintenance` (`withStaffAuth`, permission `settings.maintenance.update`) : corps
    `{ enabled: boolean, message: string | null }` (zod ; message ≤ 500, vide/blanc ⇒ `null` ; corps invalide ⇒ 400
    `INVALID_BODY`) ; `upsert` du singleton ; `logActivity({ type: "MAINTENANCE_UPDATED", userId, details: { enabled, hasMessage }, req })` à **chaque** PATCH ; réponse 200 `{ maintenance: { enabled, message } }`.

- [ ] **Étape 1** : écrire les tests, les voir échouer :
  - route interne : ligne absente ⇒ `{ enabled: false, message: null }` ; état actif avec message ; en-tête
    `Cache-Control: no-store` ; accessible sans session ; ne renvoie aucun autre champ (ni SMTP ni secret) ;
    l'exception de lecture (conditions de panne obtenues en simulant l'échec du chargement de la route par un
    `vi.spyOn` du **module** `@/lib/maintenance-mode`, jamais de Prisma) ⇒ 500 `UNAVAILABLE` ;
  - route PATCH (session simulée comme les autres routes plateforme) : activation avec message, désactivation, message
    vide ⇒ `null`, message de 501 caractères ⇒ 400, corps absent/invalide ⇒ 400, upsert quand la ligne n'existe pas,
    audit `MAINTENANCE_UPDATED` écrit (sans le texte du message), 401 sans session, 403 sans la permission ;
  - `permission-matrix-maintenance.test.ts` : une ligne `PATCH /api/platform/settings/maintenance`, permission
    `settings.maintenance.update`, autorisés `GROUPS.SA` seulement, via `runMatrix(rows)`.
- [ ] **Étape 2** : implémenter les deux routes.
- [ ] **Étape 3** : `make test-cible T="src/app/api/internal/maintenance src/app/api/platform/settings/maintenance src/app/api/platform/__tests__/permission-matrix-maintenance.test.ts"` vert, 100 % des deux routes ;
  cocher l'Avancement ; commit d'une ligne (`feat: routes de lecture et de reglage du mode maintenance`).

---

### Tâche 3 : middleware étendu à toutes les routes

**Fichiers :**
- Modifier : `src/middleware.ts`
- Test : `src/__tests__/middleware.test.ts` (comportement existant, écrit et vérifié **avant** l'extension),
  `src/__tests__/middleware-maintenance.test.ts`

**Interfaces :**
- Consomme : tâche 1 (`isMaintenanceExempt`, `isApiPath`, `createMaintenanceStateReader`,
  `fetchMaintenanceStateOverHttp`, `internalBaseUrl`, `MAINTENANCE_RETRY_AFTER_SECONDS`) ; `getToken` de
  `next-auth/jwt` ; contrat existant du middleware (401/403/redirections, `x-pathname`).
- Produit :
  - ordre de décision : (1) chemin exempté ⇒ `NextResponse.next()` ; (2) état de maintenance via le lecteur à cache
    (créé au niveau du module, avec `fetchState` = `fetchMaintenanceStateOverHttp(internalBaseUrl(process.env))`) ;
    (3) si **actif** : lire le jeton une seule fois (`getToken`) ; `token.isStaff` ⇒ continuer, sinon **fermer** :
    API (`isApiPath`) ⇒ 503 JSON `{ "error": "MAINTENANCE" }` avec `Retry-After` et `Cache-Control: no-store` ; page ⇒
    réponse 503 de la page de maintenance (voir tâche 4 : réécriture vers `/maintenance` avec `status: 503` et
    `Retry-After`, `Cache-Control: no-store`) ; (4) sinon le comportement **actuel** inchangé (pages et API protégées,
    en-tête `x-pathname`), le jeton lu en (3) étant réutilisé pour ne pas le déchiffrer deux fois ;
  - `config.matcher` : un seul motif négatif qui exclut `_next/static`, `_next/image` et `favicon.ico`
    (`"/((?!_next/static|_next/image|favicon.ico).*)"`). Les exceptions fines vivent dans `isMaintenanceExempt`
    (testable), pas dans le matcher.

- [ ] **Étape 1** : écrire `src/__tests__/middleware.test.ts` : le comportement **actuel**, sans maintenance (lecteur
  d'état simulé ouvert par un faux `fetch` global, service externe) : page protégée sans jeton ⇒ redirection `/login`
  avec `callbackUrl` ; API protégée sans jeton ⇒ 401 `Unauthorized` ; `/platform` et `/api/platform` avec un jeton non
  staff ⇒ redirection `/` / 403 `Forbidden` ; jeton staff ⇒ passe avec l'en-tête `x-pathname` ; page publique ⇒
  passe, **sans** `x-pathname` (comportement actuel). Les jetons sont de **vrais JWT** produits avec `encode` de
  `next-auth/jwt` et `NEXTAUTH_SECRET` (aucun mock de `getToken`). Lancer : doit passer **avant** de toucher
  `src/middleware.ts` (preuve de non-régression).
- [ ] **Étape 2** : écrire `src/__tests__/middleware-maintenance.test.ts`, le voir échouer (`vi.resetModules()` entre
  tests pour réinitialiser le cache du module ; `vi.stubGlobal("fetch", …)` = service interne simulé ; horloge
  `vi.useFakeTimers`) :
  - maintenance **inactive** : une page publique passe, une API publique passe ;
  - **active** : anonyme sur `/` ⇒ 503 + `Retry-After` (page de maintenance) ; anonyme sur `/verify/BADGE` ⇒ 503 ;
    anonyme sur `/api/public/verify/BADGE` ⇒ 503 JSON `{ error: "MAINTENANCE" }` + `Retry-After` ; utilisateur connecté
    non staff sur `/org/o1` ⇒ 503 ; sur `/api/org/o1/x` ⇒ 503 JSON ; **staff** sur `/`, `/platform`, `/api/platform/x`
    ⇒ passe (et le comportement existant s'applique : `x-pathname` sur `/platform`) ;
  - **exceptions actives** : `/login`, `/api/auth/session`, `/api/health`, `/api/webhooks/fedapay`,
    `/org/o1/subscription/return`, `/event/e1/print/r1/return`, `/logo.png`, `/maintenance` ⇒ passent sans
    consulter l'état (le `fetch` simulé n'est pas appelé) ;
  - **panne de lecture** ⇒ site ouvert : `fetch` qui lève, réponse 500, JSON invalide, délai dépassé ⇒ la page publique
    passe ;
  - **cache** : deux requêtes à moins de 10 s ⇒ un seul appel du faux `fetch` ; après 10 s ⇒ un second appel (prise
    d'effet en 10 s au plus) ;
  - le faux `fetch` est appelé avec l'URL locale `http://127.0.0.1:<PORT>/api/internal/maintenance` (pas l'hôte de la
    requête entrante).
- [ ] **Étape 3** : implémenter `src/middleware.ts` (commentaires français sur le *pourquoi* : edge, pas de Prisma, site
  ouvert en cas de panne, matcher large). Relancer les deux fichiers : tout vert, **y compris** `middleware.test.ts`
  inchangé.
- [ ] **Étape 4** : `make test-cible T="src/__tests__/middleware.test.ts src/__tests__/middleware-maintenance.test.ts"`
  vert ; cocher l'Avancement ; commit d'une ligne (`feat: middleware du mode maintenance sur toutes les routes`).

---

### Tâche 4 : page de maintenance

**Fichiers :**
- Créer : `src/app/maintenance/page.tsx`, `src/components/maintenance/MaintenanceNotice.tsx`,
  `src/components/maintenance/__tests__/MaintenanceNotice.test.tsx`

**Interfaces :**
- Consomme : tâche 1 (`readMaintenanceState`, `DEFAULT_MAINTENANCE_MESSAGE`, `OPEN_STATE`) ; `prisma` ;
  composants UI existants (`Card`, logo `/logo.png`) ; classes de la marque (voir `src/app/select/page.tsx`).
- Produit : page `/maintenance` (composant serveur, `export const dynamic = "force-dynamic"`) : logo, titre
  « Site en maintenance », message de l'état (ou `DEFAULT_MAINTENANCE_MESSAGE`), mention « Nous revenons très
  rapidement. » ; `metadata.robots = { index: false, follow: false }` ; en cas d'exception de lecture, texte par
  défaut (la page ne plante jamais) ; lisible à 360 px. Le composant de présentation `MaintenanceNotice({ message })`
  est pur (testable sans base).

- [ ] **Étape 1** : écrire le test de `MaintenanceNotice` (rendu statique `renderToStaticMarkup`, comme
  `StaffShell.test.tsx`) : message personnalisé affiché, message `null` ⇒ texte par défaut, le titre est présent, le
  message est échappé (pas d'HTML injecté).
- [ ] **Étape 2** : implémenter `MaintenanceNotice` et `page.tsx` (`generateMetadata` ou `export const metadata` avec
  `robots` noindex, titre « Site en maintenance »).
- [ ] **Étape 3 — statut 503 réel** : le middleware réécrit vers cette page avec `status: 503`. Démarrer l'app du lot
  (`make agent-up` déjà fait par le superviseur), activer la maintenance directement dans la base d'agent par une
  cible `make` existante ou, à défaut, par le formulaire de la tâche 5 (reprendre cette vérification à la fin de la
  tâche 5), puis vérifier avec `curl -s -o /dev/null -w "%{http_code} %header{retry-after}\n"` (hors conteneur : `make`
  seulement ; sinon la vérification est faite par l'e2e de la tâche 7) que `/` répond **503** avec `Retry-After` et que
  `<meta name="robots" content="noindex">` figure dans le corps. **Si le statut 503 n'est pas honoré par la
  réécriture** (réponse 200), repli décidé ici, sans rien changer d'autre : remplacer `page.tsx` par
  `src/app/maintenance/route.ts` qui renvoie le HTML de `MaintenanceNotice` (rendu par `renderToStaticMarkup`) avec
  `status: 503`, `Retry-After`, `Cache-Control: no-store` et les mêmes balises `noindex` ; noter le choix dans
  `> Reprise :` et dans `docs/v4/features/maintenance.md`.
- [ ] **Étape 4** : `make test-cible T=src/components/maintenance` vert ; cocher l'Avancement ; commit d'une ligne
  (`feat: page de maintenance non indexee`).

---

### Tâche 5 : onglet « Maintenance » des paramètres

**Fichiers :**
- Modifier : `src/lib/platform-settings-tabs.ts`, `src/lib/__tests__/platform-settings-tabs.test.ts`,
  `src/app/platform/settings/page.tsx`
- Créer : `src/components/staff/MaintenanceSettingsForm.tsx`,
  `src/components/maintenance/__tests__/MaintenanceSettingsForm.test.tsx`

**Interfaces :**
- Consomme : tâche 2 (`PATCH /api/platform/settings/maintenance`) ; tâche 1 (`readMaintenanceState`,
  `MAINTENANCE_MESSAGE_MAX`) ; `PLATFORM_SETTINGS_TABS`, `TabLinks`, `Card`, `Switch`, `Dialog`, `Button`,
  `useAsyncAction` (modèle : `OnsitePrintSettingsForm.tsx`) ; permission `settings.maintenance.update`.
- Produit : onglet `{ value: "maintenance", label: "Maintenance", permission: "settings.maintenance.update" }` placé
  **en dernier** (après « Impression sur place ») ; bloc « Mode maintenance » : interrupteur « Fermer le site aux
  non-staff », champ **Message affiché** (500 caractères au plus, compteur, facultatif), état actuel, bouton
  **Enregistrer** ; **l'activation demande confirmation** (fenêtre : « Le site sera fermé à tous les utilisateurs
  non-staff (pages et API). Le staff plateforme garde l'accès. ») ; la désactivation et la simple modification du
  message n'en demandent pas ; effet annoncé « pris en compte en 10 secondes au plus ». Le composant client ne reçoit
  que `{ enabled, message }`.

- [ ] **Étape 1** : écrire/adapter les tests, les voir échouer : `platform-settings-tabs.test.ts` : le dernier onglet
  de `STAFF_ADMIN` reste `onsite-print`, celui de `SUPER_ADMIN` devient `maintenance` ; `STAFF_ADMIN`,
  `STAFF_SUPPORT`, `STAFF_OBSERVER` ne voient pas `maintenance` ; `resolveSettingsTab("maintenance", AD)` retombe sur
  `email`, `resolveSettingsTab("maintenance", SA)` renvoie `maintenance`. Test du formulaire (rendu statique, logique
  pure extraite si besoin dans le même fichier : fonction de décision « confirmation requise » = passage de désactivé
  à activé) : confirmation requise à l'activation seulement ; texte de message trop long refusé.
- [ ] **Étape 2** : implémenter l'onglet, le formulaire (client, `useAsyncAction`, toasts « Réglage enregistré. » /
  « Échec de l'enregistrement du réglage. », rafraîchissement du routeur) et le rendu dans `page.tsx`
  (`tab === "maintenance"`, `canEdit` = permission détenue ; l'état est lu par `readMaintenanceState(prisma)` — le
  singleton est déjà chargé par la page, ne pas faire une seconde requête : dériver l'état de `s`).
- [ ] **Étape 3** : `make test-cible T="src/lib/__tests__/platform-settings-tabs.test.ts src/components/maintenance"` vert ;
  reprendre la vérification du statut 503 de la tâche 4 avec le formulaire ; cocher l'Avancement ; commit d'une ligne
  (`feat: onglet Maintenance des parametres plateforme`).

---

### Tâche 6 : bandeau dans les quatre shells

**Fichiers :**
- Créer : `src/components/maintenance/MaintenanceBanner.tsx`,
  `src/components/maintenance/__tests__/MaintenanceBanner.test.tsx`
- Modifier : `src/components/staff/StaffShell.tsx`, `src/components/admin/OrgShell.tsx`,
  `src/components/event/EventShell.tsx`, `src/app/account/layout.tsx` (ajout du bandeau seulement ; les menus et le
  lien « Voir le site » posés par `socle` restent intacts)

**Interfaces :**
- Consomme : tâche 1 (`readMaintenanceState`) ; `prisma` ; `getServerSession`/`authOptions` ;
  `loadUserContext` et `hasPermission` (`@/lib/permissions`, cible `{ kind: "platform" }`) ; `SHELL_BANNER`
  (`sidebar-classes.ts`) ; l'emplacement `banner` de `AppShell` ; `next/link`.
- Produit : composant serveur asynchrone `<MaintenanceBanner />` : rien si la maintenance est inactive **ou si la
  lecture échoue** ; sinon un bandeau (`role="status"`) « Mode maintenance activé » + « — le site est fermé aux
  non-staff », avec un lien « Régler » vers `/platform/settings?tab=maintenance` **uniquement** pour qui détient
  `settings.maintenance.update` (session et permission évaluées côté serveur). Intégration :
  - `StaffShell` : `banner={<MaintenanceBanner />}` ;
  - `OrgShell` : idem (il n'avait pas de bandeau) ;
  - `EventShell` : le bandeau « Mode staff » existant est conservé ; les deux sont empilés dans un fragment
    (maintenance au-dessus) ;
  - `src/app/account/layout.tsx` : bandeau inséré au-dessus de l'en-tête (`<header>`).

- [ ] **Étape 1** : écrire le test du bandeau (appel direct de la fonction asynchrone puis `renderToStaticMarkup` du
  résultat ; **vrai Prisma**, session simulée) : inactif ⇒ rien ; actif sans session / avec utilisateur sans droit ⇒
  bandeau **sans** lien ; actif avec `SUPER_ADMIN` ⇒ bandeau avec le lien `/platform/settings?tab=maintenance` ;
  lecture en panne (module `@/lib/maintenance-mode` espionné) ⇒ rien.
- [ ] **Étape 2** : implémenter le bandeau puis l'ajouter aux quatre emplacements.
- [ ] **Étape 3** : `make test-cible T="src/components/maintenance src/components/staff/__tests__/StaffShell.test.tsx src/components/layout/__tests__/space-shells.test.tsx"` :
  le bandeau est vert ; compléter les tests de shells (désormais dans le lot) pour vérifier la présence du bandeau
  et que `ViewSiteLink` du socle est toujours rendu ; `make typecheck` ; cocher l'Avancement ; commit d'une ligne
  (`feat: bandeau Mode maintenance dans les quatre espaces`).
- Limite connue, à reprendre dans `docs/v4/features/maintenance.md` : les layouts ne sont pas re-rendus en navigation
  douce ; le bandeau apparaît ou disparaît au prochain chargement complet d'une page (le blocage, lui, est immédiat
  côté middleware).

---

### Tâche 7 : e2e, doc de page, doc de fonctionnalité, contrôle visuel

**Fichiers :**
- Créer : `e2e/platform/maintenance.spec.ts`, `docs/v4/features/maintenance.md`
- Modifier : `src/content/page-docs/platform/settings.md`

**Interfaces :**
- Consomme : tâches 1 à 6 ; `getDb`, `disconnectDb`, `cleanupE2ETestData` (`e2e/helpers/db.ts`) ; `loginAsStaff`,
  `loginAsOrgMember` (`e2e/helpers/auth.ts`) ; `expectLastActivity` (`e2e/helpers/audit.ts`) ; fixture `request` de
  Playwright (contexte sans cookie = anonyme).
- Produit : spec e2e et documentation.

- [ ] **Étape 1** : écrire `e2e/platform/maintenance.spec.ts` (suite sérielle, `test.describe.configure({ mode: "serial" })`) :
  - **Sécurité d'abord** : aide locale `setMaintenance(enabled, message?)` qui écrit `platformSettings` dans la base de
    test par `getDb()` ; aide `waitForOpen(request)` qui interroge `/` en anonyme (`expect.poll`, jusqu'à 20 s) jusqu'à
    obtenir autre chose que 503 (cache de 10 s). `beforeAll` : instantané de `maintenanceEnabled`/`maintenanceMessage`
    puis **forcer l'état ouvert** et `waitForOpen`. `afterAll` (et `finally` de chaque test qui active) : restaurer
    l'instantané, `waitForOpen`, `cleanupE2ETestData`, `disconnectDb`. Aucune autre spec ne doit voir 503.
  - Activation par l'**interface** : `loginAsStaff` (`SUPER_ADMIN`) ouvre `/platform/settings?tab=maintenance`,
    saisit un message, active l'interrupteur, la fenêtre de confirmation apparaît, confirmer, toast « Réglage
    enregistré. » ; `expectLastActivity({ type: "MAINTENANCE_UPDATED", userId })` ; le bandeau « Mode maintenance
    activé » est visible (rechargement) avec le lien « Régler ».
  - Après l'activation, `expect.poll` (≤ 20 s) : anonyme `GET /` ⇒ **503**, en-tête `retry-after` présent, corps avec le
    message saisi et `<meta name="robots" content="noindex">` ; anonyme `GET /verify/<badge>` ⇒ 503 ; anonyme
    `GET /api/public/events/<slug>` ⇒ 503 JSON `{ error: "MAINTENANCE" }` ; **exceptions** : `GET /login` ⇒ 200,
    `GET /api/health` ⇒ 200, `GET /api/auth/session` ⇒ 200, `GET /logo.png` ⇒ 200, `POST /api/webhooks/fedapay`
    sans signature ⇒ **pas** 503 (la route répond sa propre erreur de signature : preuve qu'il n'est pas bloqué) ;
    utilisateur non staff (`loginAsOrgMember`) : sa page d'org ⇒ 503 (page de maintenance) et la page de retour
    `/org/<id>/subscription/return` ⇒ pas 503 ; **le staff passe** : la même session staff charge `/`, `/platform` et
    `/api/platform/...` sans 503, le bandeau est présent dans l'espace plateforme et dans l'espace d'une organisation.
  - Désactivation par l'interface (sans confirmation), `waitForOpen`, `/` répond 200 pour l'anonyme, bandeau absent,
    deuxième audit `MAINTENANCE_UPDATED`.
  - Droit : un `STAFF_ADMIN` ne voit pas l'onglet « Maintenance » (lien absent) et un PATCH direct répond 403.
  - Aucun `retry` ni attente fixe : uniquement `expect.poll` avec échéance.
- [ ] **Étape 2** : doc de page `src/content/page-docs/platform/settings.md` : ajouter la section
  `## Onglet Maintenance` entre `:::permission settings.maintenance.update` et `:::` (justifié : l'onglet n'est affiché
  qu'avec ce droit, voir `visibleSettingsTabs`), en français avec accents et vouvoiement, libellés exacts de
  l'interface : interrupteur « Fermer le site aux non-staff », champ **Message affiché** (500 caractères, facultatif,
  texte par défaut si vide), confirmation à l'activation, effet en 10 secondes au plus, ce qui reste ouvert (connexion,
  paiements et leur page de retour, `/api/health`), `/verify` fermé aussi, le staff plateforme passe partout, bandeau
  « Mode maintenance activé » dans les espaces connectés, site laissé ouvert si l'état est illisible. Compléter
  « À quoi sert cet écran » si besoin. Puis `make generate PAGES="platform/settings"` (jamais `all`), puis
  `make check-generated`. Jamais d'édition manuelle de `sources`, `sourceHash`, `updatedAt` ni des `*.generated.ts`.
- [ ] **Étape 3** : `docs/v4/features/maintenance.md` : décision (route interne plutôt que `proxy.ts` Node : constat dans
  la doc Next 16, voir « Signalements »), schéma de décision (exceptions, staff, API/pages, 503, `Retry-After`),
  cache de 10 s et site ouvert en panne, adresse interne (`INTERNAL_APP_URL`, `PORT`), `/verify` fermé (choix de la
  spec), webhooks et retours de paiement exemptés (chemins), limite du bandeau en navigation douce, comment rouvrir le
  site à la main si l'interface est inaccessible (staff d'abord ; sinon via la base de dev par une cible `make`
  existante, jamais un reset), effet sur les e2e (aucun test ne doit laisser le site fermé).
- [ ] **Étape 4** : lancer l'e2e ciblé : `make e2e-cible BASE=feature/sauvegardes-site-public` (ou
  `make test-e2e FILE=e2e/platform/maintenance.spec.ts`), avec le jeton e2e du superviseur ; vert. Contrôler après
  coup que le site est ouvert (`/` anonyme répond 200 après 10 s).
- [ ] **Étape 5 — contrôle visuel** à 360, 1024 et 1280 px, avec captures : page de maintenance (message par défaut et
  message long), onglet « Maintenance » (désactivé, activé, fenêtre de confirmation), bandeau dans l'espace plateforme,
  l'espace organisation, l'espace évènement (avec le bandeau « Mode staff ») et l'espace participant (360 px : le
  bandeau ne casse pas l'en-tête). Remettre le site ouvert à la fin.
- [ ] **Étape 6** : cocher l'Avancement ; commit d'une ligne (`feat: e2e, documentation et doc de page du mode maintenance`).

---

### Tâche 8 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts (`make docs-check` est inclus dans `make lint`).
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/__tests__/maintenance-mode.test.ts src/__tests__/middleware.test.ts src/__tests__/middleware-maintenance.test.ts src/app/api/internal/maintenance src/app/api/platform/settings/maintenance src/app/api/platform/__tests__/permission-matrix-maintenance.test.ts src/lib/__tests__/platform-settings-tabs.test.ts src/components/maintenance"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié de `src/lib/**` et
  `src/app/api/**`.
- [ ] `make check-generated` vert (doc de page tamponnée) ; `make migrations-check` : sans objet (aucun changement de
  schéma dans ce lot : `git diff --exit-code prisma/` vide).
- [ ] e2e du lot : `make e2e-cible BASE=feature/sauvegardes-site-public` (le diff touche `src/middleware.ts`, donc la
  sélection peut être complète : demander le jeton e2e du superviseur) ; **et** vérifier que la suite a laissé le site
  ouvert (aucun 503 en fin de run).
- [ ] Vérifier le point de revue 1 : `grep -n "prisma\|node:" src/lib/maintenance-mode.ts src/middleware.ts` ne renvoie
  aucun import de Prisma ni de module Node.
- [ ] Périmètre : `make devteam-perimetre LOT=maintenance PLAN=docs/v4/plans/sauvegardes-site-public/7-maintenance.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître ;
  les `*.generated.ts` sont dans les globs).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler
  (écarts avec les contrats du socle, choix route interne / `proxy.ts`, statut 503 par réécriture ou repli en route,
  fichiers générés).
