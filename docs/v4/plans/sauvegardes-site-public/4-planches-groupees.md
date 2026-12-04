# Planches groupées — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : permettre au staff d'impression de générer plusieurs planches de commande en une action, depuis les
onglets « À traiter » et « Générées » de `/platform/print/sheets` : cases à cocher, « Générer la sélection »,
« Tout générer » (onglet « À traiter » seulement), une fenêtre unique (gabarit, nombre de commandes, annonce des
planches remplacées, confirmation), un bilan par commande et une route de lot qui appelle `createGeneration` telle
quelle.

**Architecture** : une route `POST /api/platform/print/sheets/batch` (`print.sheets.generate`) reçoit `layoutId` et
une sélection (`IDS` : 1 à 500 commandes, ou `ALL_PENDING` : toute la file « À traiter », résolue côté serveur, sans
plafond). `src/lib/print-sheets/batch.ts` traite les commandes **une par une** (séquentiellement) en appelant
`createGeneration({ selection: { mode: "REQUEST" }, printRequestId, … })` : mêmes validations, même audit
(`PRINT_SHEETS_GENERATED`), même fil de commande ; une commande refusée est consignée dans le bilan et n'arrête pas
les autres. La file « À traiter » est lue par `order-queue.ts` (nouvelle lecture légère : id, référence, évènement).
Côté écran, `OrderQueueTable` gère la sélection (par identifiant de commande, conservée d'une page à l'autre tant
que la table reste montée) et ouvre `GenerateBatchDialog`, qui a deux phases : saisie (gabarit, annonce, confirmation
si des planches existantes sont remplacées) puis bilan. La génération reste traitée par le worker, une planche à la
fois ; le suivi, le polling et les notifications sont inchangés. Aucun changement de schéma, de permission ni de
`generations.ts` / `run-generation.ts`.

**Stack** : Next.js 16 (App Router), React 19, Prisma 6 / MySQL 8, zod, Vitest 4 (tests de composants en rendu
statique, comme `OrderQueueTable.test.tsx`), Playwright.

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot 4 sur 11.

## Signalements au coordinateur

- **Pas de dépendance à `socle`.** Le moteur `permission-matrix.shared.ts` (contrat 9.3) peut ne pas exister au
  démarrage de ce lot : le fichier `permission-matrix-planches-groupees.test.ts` est écrit **autonome** (sa propre
  boucle de contrôle, qui n'utilise que `systemRolePermissions`, `isPermission`, `makeStaff`, `makeUser` et
  `withStaffAuth`, tous existants) et il n'importe ni `permission-matrix.test.ts` (importer un fichier de test
  exécuterait sa suite) ni `permission-matrix.shared.ts`. `permission-matrix.test.ts` reste en lecture seule : la
  ligne de la nouvelle route n'y est pas ajoutée (la spec veut un fichier par lot). Aucune dépendance à `socle`.
- `generations.ts` et `run-generation.ts` sont tenables en lecture seule : la route de lot appelle `createGeneration`
  sans la modifier (le recto-verso est imposé par le gabarit de la commande, la valeur `duplex` passée est ignorée).
- Arbitrage 9.5 de la spec : les deux fichiers générés `src/content/page-docs/index.generated.ts` et
  `manifest.generated.ts` (régénérés par `make generate`, jamais édités à la main) et la fabrique
  `src/test/factories-planches-groupees.ts` font partie des fichiers exclusifs du lot.
- Risque à surveiller : « Tout générer » traite la file entière dans **une seule requête**, séquentiellement ; sur une
  file de plusieurs centaines de commandes la requête peut être longue. Le plan ne change pas l'approche (la spec
  impose une route qui appelle `createGeneration` pour chaque commande) ; les tâches mesurent le temps à 50 commandes
  et le signalent.
- Aucun sous-ensemble indépendant : lot non scindable.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-planches-groupees` · **Base** : `feature/sauvegardes-site-public` ·
  **Profil** : complet
- **Dépendances** : aucune (lots qui doivent être fusionnés dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 7

- [x] **Tâche 1** Lecture légère de la file « À traiter » · `feature/sauvegardes-site-public-planches-groupees`
  - [x] Test `order-queue-refs.test.ts` écrit et vu en échec
  - [x] `listOrderRefsToGenerate()` dans `order-queue.ts`, test vert
- [x] **Tâche 2** Génération par lot : `batch.ts`
  - [x] Tests `batch.test.ts` écrits et vus en échec
  - [x] `createBatchGenerations`, types et constante `BATCH_MAX_REQUESTS`, tests verts
- [x] **Tâche 3** Route de lot et matrice de permissions
  - [x] Tests de route et `permission-matrix-planches-groupees.test.ts` écrits et vus en échec
  - [x] Route `POST /api/platform/print/sheets/batch`, tests verts
- [x] **Tâche 4** Aides d'écran sans DOM (`batch-summary.ts`)
  - [x] Tests écrits et vus en échec
  - [x] Fonctions implémentées, tests verts
- [x] **Tâche 5** Sélection dans `OrderQueueTable` et `GenerateBatchDialog`
  - [x] Tests de rendu écrits et vus en échec
  - [x] Composants et pages « À traiter » / « Générées » adaptés, tests verts
- [x] **Tâche 6** Documentation (docs de page, doc fonctionnelle, `make generate`)
- [ ] **Tâche 7** e2e `print-sheets-batch.spec.ts`, adaptation de `print-sheets.spec.ts`, contrôle visuel
- [ ] **Tâche 8** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/components/staff/print/sheets/**` (dont `GenerateBatchDialog.tsx` et `batch-summary.ts` [nouveaux], et `__tests__/`)
- `src/app/platform/print/sheets/**`
- `src/app/api/platform/print/sheets/batch/**` [nouveau : `route.ts` et `__tests__/route.test.ts`]
- `src/lib/print-sheets/batch.ts` [nouveau]
- `src/test/factories-planches-groupees.ts` [nouveau]
- `src/lib/print-sheets/order-queue.ts`
- `src/lib/print-sheets/__tests__/batch*.test.ts` [nouveau : `batch.test.ts`]
- `src/lib/print-sheets/__tests__/order-queue*.test.ts` (dont `order-queue-refs.test.ts` [nouveau])
- `src/app/api/platform/__tests__/permission-matrix-planches-groupees.test.ts` [nouveau]
- `src/content/page-docs/platform/print/sheets/**`
- `e2e/platform/print-sheets.spec.ts`
- `e2e/platform/print-sheets-batch.spec.ts` [nouveau]
- `src/content/page-docs/index.generated.ts` (régénéré par `make generate`, jamais édité à la main)
- `src/content/page-docs/manifest.generated.ts` (régénéré par `make generate`, jamais édité à la main)
- `docs/v4/features/impression-planches.md`
- `docs/v4/plans/sauvegardes-site-public/4-planches-groupees.md` (ce plan : Avancement)

## Fichiers en lecture seule

`src/lib/print-sheets/generations.ts` et `run-generation.ts` (la route de lot appelle `createGeneration` telle
quelle), `src/lib/print-sheets/order-sheet.ts`, `src/lib/event-image-compliance.ts`, `src/lib/with-staff-auth.ts`,
`src/components/staff/print/GenerationForm.tsx`, `SheetPreview.tsx`, `src/components/ui/**` (`Table.tsx`,
`Dialog.tsx`, `FormControls.tsx` pour `Checkbox`, `Button.tsx`, `Select.tsx`, `Pagination.tsx`),
`src/app/api/platform/print/sheets/route.ts`, `orders/route.ts`, `options/route.ts`, `[generationId]/route.ts`,
`src/app/api/platform/__tests__/permission-matrix.test.ts` et `permission-matrix.shared.ts` (propriété de `socle`),
`src/test/factories.ts` (la fabrique du lot va dans `factories-planches-groupees.ts`), `src/lib/__tests__/helpers/**`, `e2e/helpers/**`, `prisma/schema.prisma`,
`prisma/migrations/**`, `src/lib/permissions/**`, `src/content/page-docs/platform/print/sheets.md` (page
`/platform/print/sheets`, non concernée), la spec, les plans des autres lots.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base de test dédiée `_test` (`badge_<lot>_test` pour
l'agent), aucun mock de la base ni de Prisma, fabriques `src/test/factories.ts` (`makeOrg`, `makeEvent`,
`makeCategory`, `makeRegistration`, `makePrintOrder`, `makePrintLayout`, `makePrintGeneration`, `makeStaff`,
`makeUser`) avec `seedFactories(<graine>)` en tête de chaque fichier, ne jamais modifier le code de production pour
faire passer un test (s'arrêter et le signaler), couverture de 100 % du code modifié (`src/lib/**`,
`src/app/api/**`), pas de `retry` ni de contournement pour masquer une instabilité, toutes les commandes passent par
`make`. Seuls les services externes se mockent (session NextAuth, `resolveEventTemplate`, contrôle d'images de
l'évènement) ; jamais Prisma.

Autres contraintes :

- Toute route vérifie la permission par `withStaffAuth` (`print.sheets.generate`) ; le bilan ne renvoie ni
  `registrationIds`, ni `layoutSnapshot`, ni donnée personnelle (identifiants, référence, code d'erreur, message).
- Pas de nouvel `ActivityType` : l'audit est celui de `createGeneration` (une entrée par planche mise en file).
- Doc de page à jour dans le même changement (`make generate PAGES=…`, jamais `all`, jamais d'édition de `sources`,
  `sourceHash`, `updatedAt` ni des `*.generated.ts`).
- Textes d'interface en français avec accents ; code et identifiants en anglais ; commentaires en français ; commits
  en français ASCII.
- Aucune étape de déploiement ni migration.

## Points de revue

1. La route appelle `createGeneration` pour chaque commande, sans la modifier, et une commande refusée (déjà en
   cours, non éligible, introuvable, images non conformes, erreur inattendue) n'annule jamais les autres ; l'erreur
   inattendue ne divulgue aucun détail technique.
2. « Tout générer » est résolu côté serveur (aucun identifiant envoyé par le client, aucun plafond) ; la sélection par
   identifiants est plafonnée à 500 par zod **et** bloquée côté écran.
3. Une planche existante (`DONE` ou `FAILED`) est remplacée seulement après confirmation explicite dans la fenêtre ;
   une planche `PENDING`/`RUNNING` n'est ni cochable ni remplacée (bilan : ignorée, « déjà en cours »).
4. La sélection et les boutons n'existent qu'avec `print.sheets.generate` ; « Tout générer » n'existe que dans
   « À traiter ».
5. Le polling de 5 s, les toasts « Planche de … prête » et `router.refresh()` d'`OrderQueueTable` continuent de
   fonctionner avec la sélection (une ligne rafraîchie garde son état coché ; une ligne qui quitte la file est
   décochée).
6. La matrice de permissions du lot est autonome (aucun import de `permission-matrix.test.ts` ni de
   `permission-matrix.shared.ts`).
7. Aucun fichier en lecture seule n'est modifié ; les e2e existants (`print-sheets.spec.ts`) passent toujours.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : lecture légère de la file « À traiter »

**Fichiers :**
- Créer : `src/lib/print-sheets/__tests__/order-queue-refs.test.ts`
- Modifier : `src/lib/print-sheets/order-queue.ts`

**Interfaces :**
- Consomme : `toGenerateWhere` (existant, non exporté), `prisma.printRequest`.
- Produit : `listOrderRefsToGenerate(): Promise<{ id: string; reference: string; eventId: string }[]>`, mêmes
  commandes et même ordre (`paidAt` croissant, puis `id`) que `listOrdersToGenerate()`, sans calcul de ligne
  (ni `getOrderSheet`, ni gabarit).

- [ ] **Étape 1** : écrire `order-queue-refs.test.ts` (graine fixée, `makeOrg`, `makeEvent`, `makePrintOrder`,
  `makePrintGeneration`), le voir échouer (`make test-cible T=src/lib/print-sheets/__tests__/order-queue-refs.test.ts`).
  Cas : (a) une commande payée sans planche, une avec génération `FAILED`, une `PENDING`, une `RUNNING` sont
  renvoyées ; une avec génération `DONE`, une commande `ONSITE` et une commande `SUBMITTED` ne le sont pas ;
  (b) l'ordre est celui de `listOrdersToGenerate()` (`paidAt` croissant) et les identifiants sont identiques à ceux de
  `listOrdersToGenerate()` ; (c) file vide : `[]`. Le test ne mocke pas `resolveEventTemplate` (la fonction n'en a
  pas besoin) : c'est ce qui prouve qu'elle est « légère ».
- [ ] **Étape 2** : ajouter `listOrderRefsToGenerate()` à `order-queue.ts` (`findMany` avec `toGenerateWhere`, même
  `orderBy`, `select: { id, reference, eventId }`). Ne pas toucher aux exports existants.
- [ ] **Étape 3** : relancer ce test et `order-queue-active.test.ts`, tout vert ; cocher l'Avancement ; commit d'une
  ligne (`feat(planches): lecture legere de la file a traiter`).

---

### Tâche 2 : génération par lot (`batch.ts`)

**Fichiers :**
- Créer : `src/lib/print-sheets/batch.ts`, `src/lib/print-sheets/__tests__/batch.test.ts`
- Modifier : aucun

**Interfaces :**
- Consomme : `createGeneration`, `GenerationError`, `GenerationErrorCode` (`generations.ts`, lecture seule) ;
  `EventImagesNoncompliantError` (`event-image-compliance.ts`) ; `listOrderRefsToGenerate` (tâche 1) ; `prisma`.
- Produit :
  ```ts
  export const BATCH_MAX_REQUESTS = 500;
  export type BatchSelection =
    | { mode: "IDS"; requestIds: string[] }
    | { mode: "ALL_PENDING" };
  export type BatchSkipReason = GenerationErrorCode | "EVENT_IMAGES_NONCOMPLIANT" | "INTERNAL_ERROR";
  export type BatchItemResult =
    | { requestId: string; reference: string | null; status: "QUEUED"; generationId: string }
    | { requestId: string; reference: string | null; status: "SKIPPED"; reason: BatchSkipReason; message: string };
  export type BatchReport = { queued: number; skipped: number; results: BatchItemResult[] };
  export async function createBatchGenerations(input: {
    layoutId: string; selection: BatchSelection; userId: string;
  }): Promise<BatchReport>;
  ```
  Comportement : gabarit inexistant ou archivé → `throw new GenerationError("LAYOUT_NOT_FOUND", …)` avant tout
  traitement ; `IDS` : doublons retirés, ordre de la demande conservé, identifiant inconnu → `SKIPPED` /
  `PRINT_REQUEST_NOT_FOUND` / `reference: null` ; `ALL_PENDING` : références lues par `listOrderRefsToGenerate()` ;
  par commande, `createGeneration({ eventId, layoutId, selection: { mode: "REQUEST" }, duplex: false, userId,
  printRequestId })` ; `GenerationError` → `SKIPPED` avec `reason = err.code` et `message = err.message` ;
  `EventImagesNoncompliantError` → `SKIPPED` / `EVENT_IMAGES_NONCOMPLIANT` (message français fixe, ex. « Les images
  de l'évènement ne respectent pas le format du template. ») ; toute autre erreur → `SKIPPED` / `INTERNAL_ERROR` /
  « Erreur inattendue. » (aucun détail), l'erreur étant journalisée côté serveur comme le font les routes voisines
  (`console.error`). Traitement strictement séquentiel.

- [ ] **Étape 1** : écrire `batch.test.ts` (base `_test` réelle ; `vi.mock("@/lib/badge-templates/render-badge")` comme
  `print-sheets-generations.test.ts` ; `vi.mock("@/lib/event-image-compliance")` en conservant l'original
  (`importOriginal`) et en faisant échouer `assertEventImagesCompliant` pour un évènement choisi : par
  `EventImagesNoncompliantError` pour l'un, par une `Error` simple pour un autre). Fabrique
  `makeOrderWithItems(eventId, orgId, status, itemCount?)` de `src/test/factories-planches-groupees.ts` [nouveau,
  à créer dans cette tâche, réutilisée par les tâches 3 et 7 si besoin] : `makePrintOrder` +
  `makeCategory`/`makeRegistration` + `prisma.printRequestItem.createMany`. Le voir échouer. Cas :
  1. `IDS` avec trois commandes payées : trois `QUEUED`, trois `PrintSheetGeneration` `PENDING` liées, trois entrées
     `PRINT_SHEETS_GENERATED` dans le journal d'activité, trois évènements de fil `SHEETS_GENERATED`, `queued: 3`,
     `skipped: 0`, résultats dans l'ordre demandé et doublons retirés ;
  2. bilan **mixte** : une planche `RUNNING` (`GENERATION_IN_PROGRESS`), une commande `ONSITE`
     (`PRINT_REQUEST_NOT_ADVANCE`), une commande `SUBMITTED` (`PRINT_REQUEST_NOT_PAID`), un identifiant inconnu
     (`PRINT_REQUEST_NOT_FOUND`, `reference: null`), une commande sans item (`EMPTY_SELECTION`), une commande dont
     les images sont non conformes, une commande qui lève une erreur inattendue, et une commande valide : la valide
     est `QUEUED` malgré les refus qui précèdent et qui suivent, `queued: 1`, `skipped: 7`, aucun message
     d'`INTERNAL_ERROR` ne contient le texte de l'erreur d'origine ;
  3. une commande dont la planche est `DONE` ou `FAILED` est remplacée (même ligne remise à `PENDING`, une seule
     `PrintSheetGeneration` pour la commande) et reste `QUEUED` ;
  4. `ALL_PENDING` : lit la file « À traiter » (inclut la planche `FAILED`, ignore la `DONE`, la commande `ONSITE` et
     la `SUBMITTED`), sans plafond (créer 501 commandes est trop lourd : vérifier à la place que `batch.ts` ne
     transmet aucun `take` ni limite, en traitant 30 commandes), résultats dans l'ordre `paidAt` ;
  5. `ALL_PENDING` avec file vide : `{ queued: 0, skipped: 0, results: [] }` ;
  6. gabarit inexistant puis gabarit archivé : `GenerationError` `LAYOUT_NOT_FOUND`, aucune génération créée.
- [ ] **Étape 2** : implémenter `batch.ts`.
- [ ] **Étape 3** : relancer `make test-cible T=src/lib/print-sheets/__tests__/batch.test.ts`, tout vert, couverture
  de `batch.ts` à 100 % ; cocher l'Avancement ; commit d'une ligne (`feat(planches): generation par lot des planches
  de commande`).

---

### Tâche 3 : route de lot et matrice de permissions

**Fichiers :**
- Créer : `src/app/api/platform/print/sheets/batch/route.ts`,
  `src/app/api/platform/print/sheets/batch/__tests__/route.test.ts`,
  `src/app/api/platform/__tests__/permission-matrix-planches-groupees.test.ts`
- Modifier : aucun

**Interfaces :**
- Consomme : `createBatchGenerations`, `BATCH_MAX_REQUESTS`, `BatchReport` (tâche 2) ; `withStaffAuth` ;
  `GenerationError`.
- Produit : `POST /api/platform/print/sheets/batch` (`print.sheets.generate`).
  Corps : `{ layoutId: string, selection: { mode: "IDS", requestIds: string[] (1 à 500) } | { mode: "ALL_PENDING" } }`
  (zod ; `requestIds` : chaînes non vides). Réponses : `200` `BatchReport` (y compris quand toutes les commandes sont
  ignorées : le bilan fait foi) ; `400` `{ error: "VALIDATION", issues }` ; `404` `{ error: "LAYOUT_NOT_FOUND",
  message }` ; `401`/`403` de `withStaffAuth`. Toute autre erreur est relancée (500 par défaut de Next).

- [ ] **Étape 1** : écrire les tests, les voir échouer.
  - `batch/__tests__/route.test.ts` (session NextAuth mockée, comme `api-platform-print-sheets.test.ts`, vraie base) :
    corps non JSON → 400 ; `requestIds` vide → 400 ; 501 identifiants → 400 ; `mode` inconnu → 400 ; gabarit
    inconnu → 404 `LAYOUT_NOT_FOUND` ; `IDS` avec deux commandes payées → 200, `queued: 2`, deux générations
    `PENDING` en base, `createdById` = l'utilisateur de la session ; bilan mixte (une commande valide, une `ONSITE`,
    un identifiant inconnu) → 200 `queued: 1`, `skipped: 2`, raisons exactes ; `ALL_PENDING` → 200 avec la file ;
    `ALL_PENDING` sur file vide → 200 zéros ; la réponse ne contient ni `registrationIds` ni `layoutSnapshot`
    (`JSON.stringify` ne les contient pas) ; `STAFF_OBSERVER` et `STAFF_SUPPORT` → 403 sans aucune génération créée.
  - `permission-matrix-planches-groupees.test.ts` : **fichier autonome**, même esprit que
    `permission-matrix.test.ts` sans en importer quoi que ce soit : `vi.mock("next-auth")`, constantes locales des
    cinq rôles système (`SUPER_ADMIN`, `STAFF_ADMIN`, `STAFF_SUPPORT`, `STAFF_PRINTER`, `STAFF_OBSERVER`) et
    `PRINT_WORK = ["SUPER_ADMIN","STAFF_ADMIN","STAFF_PRINTER"]`, un tableau local `ROWS` d'une ligne
    (`POST /api/platform/print/sheets/batch`, permission `print.sheets.generate`, autorisés `PRINT_WORK`, corps
    `{}`), (a) un test qui vérifie `isPermission(row.permission)` et, pour chaque rôle,
    `systemRolePermissions(role).has(permission) === allowed.includes(role)` ; (b) un test par ligne : sans session
    → 401, utilisateur non staff (`makeUser`) → 403, chaque rôle (`makeStaff`) → 403 s'il n'est pas autorisé, sinon
    statut ni 401 ni 403 (le corps `{}` donne alors 400). Un commentaire en tête explique pourquoi le fichier est
    autonome (le moteur partagé de `socle` peut ne pas être disponible) et qu'il pourra être ramené à
    `runMatrix(rows)` plus tard, sans que ce soit nécessaire au lot.
- [ ] **Étape 2** : implémenter `route.ts` (calqué sur `src/app/api/platform/print/sheets/route.ts`) ; relancer les
  deux fichiers, tout vert, couverture de `route.ts` à 100 %.
- [ ] **Étape 3** : `make test-cible T="src/app/api/platform/print/sheets/batch src/app/api/platform/__tests__/permission-matrix-planches-groupees.test.ts src/app/api/__tests__/api-platform-print-sheets.test.ts"` vert ;
  cocher l'Avancement ; commit d'une ligne (`feat(planches): route de lot de generation des planches`).

---

### Tâche 4 : aides d'écran sans DOM

**Fichiers :**
- Créer : `src/components/staff/print/sheets/batch-summary.ts`,
  `src/components/staff/print/sheets/__tests__/batch-summary.test.ts`
- Modifier : aucun

**Interfaces :**
- Consomme : types `OrderQueueRow` (`order-queue.ts`), `BatchReport` et `BatchItemResult` (`batch.ts`) par
  `import type` **uniquement** (le code serveur de `batch.ts` ne doit jamais entrer dans le bundle client).
- Produit :
  - `isActiveRow(row)` (planche `PENDING` ou `RUNNING`) ;
  - `selectableIds(rows)` : identifiants des lignes cochables (lignes non actives) ;
  - `countReplaced(rows)` : nombre de lignes déjà dotées d'une planche (`sheet !== null`) ;
  - `queueBatchScope(rows)` : `{ total, existing }` pour « Tout générer », calculé sur **toute** la file « À traiter »
    (lignes non actives ; `existing` = parmi elles, celles qui ont déjà une planche, en pratique `FAILED`) ;
  - `replacedLabel(n)` : « 1 planche existante sera remplacée » / « N planches existantes seront remplacées » ;
  - `concernedLabel(n)` : « 1 commande concernée » / « N commandes concernées » ;
  - `reportSummary(report)` : « 12 mises en file, 2 ignorées » ; « 1 mise en file » au singulier ; le segment
    « , Y ignorée(s) » n'apparaît que si Y > 0 (accords fixés par le test) ;
  - `skippedDetails(report)` : liste `{ requestId, label, message }` des commandes ignorées (référence ou
    « Commande inconnue » si `reference` est nul).

- [ ] **Étape 1** : écrire `batch-summary.test.ts` (singulier, pluriel, zéro, lignes actives exclues, file vide,
  `reference: null`), le voir échouer.
- [ ] **Étape 2** : implémenter.
- [ ] **Étape 3** : `make test-cible T=src/components/staff/print/sheets/__tests__/batch-summary.test.ts` vert ; cocher
  l'Avancement ; commit d'une ligne (`feat(planches): aides d'ecran de la selection groupee`).

---

### Tâche 5 : sélection dans `OrderQueueTable` et fenêtre `GenerateBatchDialog`

**Fichiers :**
- Créer : `src/components/staff/print/sheets/GenerateBatchDialog.tsx`,
  `src/components/staff/print/sheets/__tests__/GenerateBatchDialog.test.tsx`
- Modifier : `src/components/staff/print/sheets/OrderQueueTable.tsx`, `src/components/staff/print/sheets/__tests__/OrderQueueTable.test.tsx`,
  `src/app/platform/print/sheets/pending/page.tsx`, `src/app/platform/print/sheets/generated/page.tsx`
- Test : les deux fichiers de test ci-dessus.

**Interfaces :**
- Consomme : `batch-summary.ts` (tâche 4), route de lot (tâche 3), `Checkbox` (`ui/FormControls`), `Dialog`,
  `Select`, `Button`, `useAsyncAction`, `toastSuccess`, `LayoutOption`, `BATCH_MAX_REQUESTS` (lu par les **pages
  serveur** et passé en prop : le client n'importe jamais `batch.ts` autrement qu'en type).
- Produit :
  - `OrderQueueTable` : nouvelles props facultatives `maxBatch: number` et, pour « À traiter » seulement,
    `allScope?: { total: number; existing: number }` (calculé par `queueBatchScope` dans la page sur la file
    entière, avant la découpe en tranche). Avec `canGenerate` : une colonne de cases à cocher (en-tête vide, libellé
    d'accessibilité « Sélectionner la commande {référence} » sur chaque case ; aucune case sur une ligne active), au-dessus du
    tableau une barre avec la case « Tout cocher » (page affichée ; ne coche que les lignes cochables), le compteur
    « N sélectionnée(s) », le bouton « Générer la sélection » (inactif à 0 ; message d'avertissement et bouton
    inactif au-delà de `maxBatch`), et, en « À traiter » seulement, le bouton « Tout générer ». Sans
    `canGenerate` : ni colonne, ni barre, ni bouton. La sélection est un ensemble d'identifiants de commande en
    état local : conservée d'une page à l'autre (l'instance reste montée), purgée à chaque rafraîchissement des
    lignes qui retire une commande de la file affichée, vidée après un bilan.
  - `GenerateBatchDialog({ scope, layouts, onClose, onDone })` avec
    `scope = { kind: "ids"; rows: OrderQueueRow[] } | { kind: "all"; total: number; existing: number }`.
    Phase 1 : titre « Générer les planches », annonce `concernedLabel`, `Select` « Gabarit » (premier gabarit par
    défaut ; message « Aucun gabarit : créez-en un dans « Gabarits » avant de générer. » si aucun), rappel
    « Recto-verso imposé par le template de chaque commande », et, si `existing > 0`, un avertissement
    `replacedLabel` avec une case à cocher « Je confirme le remplacement » : le bouton « Générer » reste inactif
    tant qu'elle n'est pas cochée. L'envoi poste `{ layoutId, selection }` (`IDS` avec les identifiants, ou
    `ALL_PENDING`). Phase 2 (après réponse 200) : `reportSummary`, détail des commandes ignorées (référence et
    message), bouton « Fermer » ; `onDone` (qui vide la sélection et appelle `router.refresh()`) est appelé à la
    fermeture. Échec HTTP : toast de l'erreur (comportement de `useAsyncAction`), la fenêtre reste en phase 1.
  - Pages : `pending/page.tsx` calcule `allScope` à partir de `orders` complet puis découpe ; `generated/page.tsx`
    passe seulement `maxBatch`. Aucune autre logique de page ne change (la pagination, `requireSheetsStaff` et le
    gabarit restent tels quels).

- [ ] **Étape 1** : écrire les tests, les voir échouer (`renderToStaticMarkup`, comme `OrderQueueTable.test.tsx` ;
  le test existant reste vert sans modification de ses assertions).
  - `OrderQueueTable.test.tsx` (ajouts) : avec `canGenerate`, « À traiter » affiche « Tout cocher », « Générer la
    sélection » (inactif) et « Tout générer » ; « Générées » affiche « Tout cocher » et « Générer la sélection »
    mais **pas** « Tout générer » ; sans `canGenerate`, aucun de ces éléments ni case à cocher ; une ligne `RUNNING`
    ou `PENDING` n'a pas de case ; une ligne sans planche, `FAILED` ou `DONE` en a une ; les assertions existantes
    (`disabled=""` des lignes actives, boutons Générer/Regénérer) restent valables.
  - `GenerateBatchDialog.test.tsx` : `scope ids` de 3 lignes sans planche → « 3 commandes concernées », pas
    d'avertissement ni de case de confirmation ; avec 2 lignes `DONE` → « 2 planches existantes seront remplacées »,
    case « Je confirme le remplacement » présente et bouton « Générer » inactif ; `scope all` `{ total: 40,
    existing: 1 }` → « 40 commandes concernées » et « 1 planche existante sera remplacée » ; aucun gabarit →
    message et bouton inactif. (Les transitions de phase, la confirmation cochée et le bilan sont couverts par
    l'e2e de la tâche 7, la couverture des composants n'étant pas exigée à 100 % hors `src/lib/**` et
    `src/app/api/**` ; la logique pure est dans `batch-summary.ts`.)
- [ ] **Étape 2** : implémenter `GenerateBatchDialog`, la sélection de `OrderQueueTable` et les deux pages.
  Contrôle à la main dans le conteneur dev : à 360 px la barre se replie sur plusieurs lignes sans débordement
  horizontal (le tableau garde son défilement propre).
- [ ] **Étape 3** : `make test-cible T="src/components/staff/print/sheets"` vert (anciens et nouveaux tests) ;
  `make typecheck` vert ; cocher l'Avancement ; commit d'une ligne (`feat(planches): selection multiple et fenetre de
  generation groupee`).

---

### Tâche 6 : documentation

**Fichiers :**
- Modifier : `src/content/page-docs/platform/print/sheets/pending.md`,
  `src/content/page-docs/platform/print/sheets/generated.md`, `docs/v4/features/impression-planches.md`
- Régénérés par `make generate` (jamais à la main) : `src/content/page-docs/index.generated.ts`,
  `src/content/page-docs/manifest.generated.ts`

**Interfaces :**
- Consomme : libellés exacts de l'interface (tâche 5).
- Produit : docs de page à jour et tamponnées.

- [ ] **Étape 1** : lancer `make docs-check` pour lire l'état (docs obsolètes attendues : `pending` et `generated`).
- [ ] **Étape 2** : rédiger. Dans `pending.md` et `generated.md`, à l'intérieur du bloc
  `:::permission print.sheets.generate` (la barre de sélection est masquée sans ce droit : vérifié dans le code, tâche
  5) : section « Générer plusieurs planches » (cases à cocher, « Tout cocher » = page affichée, compteur, « Générer
  la sélection » plafonné à 500 commandes, « Tout générer » **uniquement dans « À traiter »** et incluant les
  commandes dont la planche a échoué, fenêtre unique : gabarit, nombre de commandes concernées, planches remplacées
  et case « Je confirme le remplacement », bilan « N mises en file, M ignorées » avec les raisons, sélection vidée,
  suivi inchangé, une planche à la fois). Ne rien inventer ; libellés exacts ; vouvoiement. Dans
  `docs/v4/features/impression-planches.md`, section « Planches par commande » : sélection multiple, route
  `POST /api/platform/print/sheets/batch` (corps, plafond 500, `ALL_PENDING`, bilan par commande et raisons
  possibles, appel de `createGeneration` pour chaque commande, traitement séquentiel, audit inchangé), permission
  `print.sheets.generate`, tableau des permissions mis à jour.
- [ ] **Étape 3** : `make generate PAGES="platform/print/sheets/pending platform/print/sheets/generated"`, puis
  `make check-generated` vert (`make docs-check`). Cocher l'Avancement ; commit d'une ligne (`docs: planches
  groupees`).

---

### Tâche 7 : e2e et contrôle visuel

**Fichiers :**
- Créer : `e2e/platform/print-sheets-batch.spec.ts`
- Modifier : `e2e/platform/print-sheets.spec.ts` (seulement si une de ses assertions devient ambiguë avec les
  nouveaux boutons ; par exemple un `getByRole("button", { name: "Générer" })` hors d'une ligne : le filtre
  `name` de Playwright est une sous-chaîne insensible à la casse, qui reconnaît aussi « Générer la sélection » et
  « Tout générer »)

**Interfaces :**
- Consomme : `e2e/helpers/db.ts` (`createTestEvent`, `createTestPrintLayout`, `createTestPrintRequest`,
  `createTestRegistration`, `createTestStaff`, `createTestUser`, `getDb`, `cleanupE2ETestData`, `disconnectDb`),
  `e2e/helpers/nav.ts` (`loginAndEnter`), `e2e/helpers/feedback.ts` (`toast`) : tous en lecture seule ; l'app, le
  worker et le moteur de rendu réels.
- Produit : e2e du lot.

Contexte à respecter : Playwright tourne avec `workers: 1` et `retries: 1` (inchangés) ; la file « À traiter » de la
base e2e peut contenir des commandes qui n'appartiennent pas au test.

- [ ] **Étape 1** : écrire `print-sheets-batch.spec.ts` (staff `STAFF_PRINTER`, fixtures préfixées par
  `createTest*`, nettoyage `afterAll` comme `print-sheets.spec.ts`), le lancer, vérifier qu'il échoue sur l'état
  précédent de l'app (pas de cases à cocher). Scénarios :
  1. **Sélection** (réel de bout en bout) : trois commandes payées (items inclus) ; dans « À traiter », cocher deux
     lignes, le compteur affiche « 2 sélectionnée(s) » ; « Tout cocher » coche toutes les lignes cochables de la page
     (aucune case sur une ligne dont la planche est en cours) ; « Générer la sélection » ouvre la fenêtre (« 2
     commandes concernées ») ; choisir le gabarit, « Générer » ; le bilan affiche « 2 mises en file » ; en base,
     exactement deux générations liées aux deux commandes cochées (la troisième n'en a pas) ; « Fermer » vide la
     sélection (compteur absent) ; les deux planches passent à `DONE` (toast « Planche de … prête », timeout aligné sur
     `print-sheets.spec.ts`) et les deux commandes apparaissent dans « Générées ».
  2. **Bilan mixte** : une commande valide et une commande devenue non éligible (la ligne est cochée, puis la commande est passée `SUBMITTED` en base avant l'envoi) ; le bilan affiche « 1 mise
     en file, 1 ignorée » et la référence de l'ignorée avec son message ; la valide est bien en base.
  3. **Remplacement avec confirmation** : dans « Générées », une commande dont la planche est `DONE` posée en base ;
     la cocher, « Générer la sélection » : « 1 planche existante sera remplacée » ; « Générer » inactif tant que « Je
     confirme le remplacement » n'est pas coché ; une fois coché et envoyé, la génération est remise à `PENDING`
     (même identifiant, une seule ligne pour la commande).
  4. **« Tout générer »** : visible dans « À traiter » et **absent** de « Générées » ; la requête est interceptée
     (`page.route` sur `**/api/platform/print/sheets/batch`) : le test vérifie que le corps est exactement
     `{ layoutId, selection: { mode: "ALL_PENDING" } }` (aucun identifiant de commande), puis répond par un bilan
     simulé contenant une commande ignorée, pour contrôler l'affichage du bilan. **Pas d'envoi réel** : la file de la
     base e2e peut contenir des commandes étrangères au test que le worker régénérerait, et fausserait les specs
     suivantes ; le comportement réel de `ALL_PENDING` est prouvé par les tests d'intégration de la tâche 2 et 3. Le
     nombre annoncé par la fenêtre est contrôlé par motif (`/\d+ commandes? concernées?/`).
  5. **Droits** : `STAFF_PRINTER` voit les cases ; un compte sans `print.sheets.generate` mais avec
     `print.sheets.read` n'en voit aucune (si aucun rôle système ne le permet, couvrir ce cas par le test de
     composant de la tâche 5 et le dire dans le rapport) ; 403 de l'API de lot pour un non-staff.
  6. **Contrôle visuel** : aux largeurs 360, 1024 et 1280 px (`page.setViewportSize`), sur « À traiter » avec
     sélection, sur la fenêtre (phase 1 avec avertissement, puis bilan) : aucun défilement horizontal de la page
     (`document.documentElement.scrollWidth <= clientWidth`), boutons de la barre atteignables ; captures jointes au
     rapport de test (`testInfo.attach`) et regardées par l'agent.
- [ ] **Étape 2** : lancer `make e2e-fixtures` si la base du lot n'est pas amorcée, puis un seul e2e à la fois
  (jeton e2e du superviseur) : `make e2e FILE=e2e/platform/print-sheets-batch.spec.ts`, puis
  `make e2e FILE=e2e/platform/print-sheets.spec.ts` (non-régression des planches). Corriger l'app ou le test selon
  la cause (jamais de `retry`, de délai fixe, ni de timeout allongé pour masquer une instabilité ; un flux de rendu
  lent s'attend sur un état observable : toast, état de la ligne).
- [ ] **Étape 3** : relever le temps de la route de lot sur 50 commandes (essai manuel de la route, hors e2e, base du
  lot) et le noter dans le rapport (risque « Tout générer » synchrone, voir Signalements). Cocher l'Avancement ;
  commit d'une ligne (`test(planches): e2e de la generation groupee`).

---

### Tâche 8 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/print-sheets src/components/staff/print/sheets src/app/api/platform/print/sheets/batch src/app/api/platform/__tests__/permission-matrix-planches-groupees.test.ts src/app/api/__tests__/api-platform-print-sheets.test.ts"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié (`batch.ts`, `order-queue.ts`,
  `batch/route.ts`).
- [ ] `make check-generated` (docs des pages à jour) ; `make migrations-check` : sans objet (aucun changement de
  `prisma/schema.prisma`).
- [ ] e2e du lot (`make e2e-fixtures` puis `make e2e FILE=e2e/platform/print-sheets-batch.spec.ts` et
  `make e2e FILE=e2e/platform/print-sheets.spec.ts`), avec le jeton e2e du superviseur, un seul e2e à la fois.
- [ ] Périmètre : `make devteam-perimetre LOT=planches-groupees PLAN=docs/v4/plans/sauvegardes-site-public/4-planches-groupees.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler
  (temps de « Tout générer » à 50 commandes, cas « sans `print.sheets.generate` » couvert en e2e ou en composant).
