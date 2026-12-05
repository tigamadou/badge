# Sauvegardes : liste, création, téléchargement et suppression (bloc 3 de l'écran) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : donner au super-admin le bloc « Sauvegardes » de `/platform/backups` : tableau paginé (date,
déclenchement, taille, durée, statut, erreur), bouton « Nouvelle sauvegarde » (409 si une sauvegarde est en attente ou
en cours, refus sans FTP configuré), « Télécharger » (fichier relayé en flux depuis le FTP) et « Supprimer »
(confirmation ; fichier FTP puis ligne, fichier déjà absent toléré), avec un audit de chaque action et un
rafraîchissement toutes les 5 s tant qu'une ligne est en attente ou en cours et que l'onglet est visible. Preuve par un
e2e de bout en bout contre le serveur `ftp` : sauvegarde manuelle lancée, exécutée par le worker, visible,
téléchargeable, supprimée.

**Architecture** : `src/lib/backups/list.ts` lit une tranche de `Backup` (`parseListPage` + `paginate`) et la met en
forme pour l'API (sans `lockedBy`, `heartbeatAt`, `attempts` ; `sizeBytes` en nombre ; durée calculée). Trois routes
sous `src/app/api/platform/backups/` gardées par `withStaffAuth` : `GET` (liste, `backups.read`), `POST` (création,
`backups.manage`, via `requestBackup`), `[backupId]` `DELETE` (via `deleteBackup`) et `[backupId]/download` `GET`
(`backups.manage`, flux `Readable.toWeb` depuis `connectBackupFtp(...).download`). Côté écran, un composant client
`BackupsSection` (tableau + bouton + confirmation + polling, calqué sur `OrderQueueTable`, lecture seule du modèle)
est ajouté à la page créée par `sauvegardes-reglages`, sous ses blocs 1 et 2 ; la logique pure (formats, décision de
polling, tranche rafraîchie) est extraite dans des fichiers testables sans DOM, comme `merge-rows.ts` /
`transitions.ts`.

**Stack** : Next.js 16 (App Router), React 19, Prisma 6 / MySQL 8, `basic-ftp` (via le contrat `connectBackupFtp`),
Vitest 4 (environnement node : composants testés par `renderToStaticMarkup` et par logique pure), Playwright.

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot 11 sur 11.

## Signalements au coordinateur

- **Arbitrages 9.5 intégrés** : `src/app/api/platform/backups/__tests__/**` et les deux `*.generated.ts` sont dans les
  fichiers du lot ; `Backup.createdAt` existe, `sizeBytes` est un `BigInt` (converti en nombre pour l'API) ;
  `requestBackup` écrit déjà `BACKUP_REQUESTED` (la route de création ne journalise **pas**) ; `deleteBackup`
  n'écrit rien et lève `BACKUP_IN_PROGRESS` / `BACKUP_NOT_FOUND` (traduits en 409 / 404), la route écrit
  `BACKUP_DELETED` ; le téléchargement écrit `BACKUP_DOWNLOADED` ; faux FTP = `makeFakeBackupFtp` /
  `overrideBackupFtp` du lot réglages ; `src/test-setup.ts` (vidage de `Backup`) est géré par `socle` ; e2e en FTP
  simple (`ftpSecure` désactivé).
- Codes d'erreur choisis par ce lot : `BACKUP_IN_PROGRESS` → 409, `FTP_NOT_CONFIGURED` → 422,
  `BACKUP_NOT_READY` → 409, `FILE_MISSING` → 410, `FTP_UNREACHABLE` → 502, `NOT_FOUND` → 404. Chaque erreur porte
  aussi `message` en français (lu par `toastApiError`).
- Aucun sous-ensemble indépendant : lot non scindable (l'UI consomme les routes, l'e2e consomme tout).

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-sauvegardes-ecran` · **Base** : `feature/sauvegardes-site-public` ·
  **Profil** : complet
- **Dépendances** : `sauvegardes-execution` (lots qui doivent être fusionnés dans la base avant de démarrer ;
  `sauvegardes-reglages`, `sauvegardes-infra` et `socle` le sont par transitivité).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : 🟡 en cours · Prochaine tâche : 7 (scénario de bout en bout bloqué par l'environnement)

- [x] **Tâche 1** Lecture des contrats, `listBackups` et route de liste · `feature/sauvegardes-site-public-sauvegardes-ecran`
  - [x] Vérifier les contrats amont (schéma, `requestBackup`, `deleteBackup`, `connectBackupFtp`, page existante)
  - [x] `src/lib/backups/list.ts` + test, route `GET /api/platform/backups` + test, ligne de matrice
- [x] **Tâche 2** Création manuelle (`POST /api/platform/backups`)
  - [x] Tests (201, 409, 422, audit) puis route
- [x] **Tâche 3** Téléchargement en flux (`GET /api/platform/backups/[backupId]/download`)
  - [x] Tests (flux non chargé en mémoire, en-têtes, 404/409/410/502, fermeture FTP, audit) puis route
- [x] **Tâche 4** Suppression (`DELETE /api/platform/backups/[backupId]`)
  - [x] Tests (fichier présent, fichier absent, actif refusé, FTP en panne, audit) puis route
- [x] **Tâche 5** Logique pure et présentation du tableau (formats, pastille d'état, décision de polling)
  - [x] Tests puis `backup-format.ts`, `backups-poll.ts`, `BackupStatusPill.tsx`
- [x] **Tâche 6** Composant `BackupsSection` et intégration à la page
  - [x] Test de rendu (colonnes, boutons masqués sans `backups.manage`) puis composant, page, confirmation, polling
- [~] **Tâche 7** Fabrique, aides e2e et e2e de bout en bout
  - [x] `makeBackup`, `e2e/helpers/backups.ts`, scénarios de `e2e/platform/backups.spec.ts`, contrôle visuel
- [x] **Tâche 8** Doc de page et génération
- [~] **Tâche 9** Vérification du lot

> Reprise : le scénario e2e de bout en bout échoue car le worker de l'agent n'arrive pas à faire `mysqldump` (erreur TLS : certificat auto-signé du MySQL, `DATABASE_URL` sans `sslaccept=accept_invalid_certs`). Les 20 autres scénarios passent. Prochaine étape : correction d'environnement ou de `dump.ts` par le lead dev, puis relancer `make e2e FILE=e2e/platform/backups.spec.ts`.

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/app/api/platform/backups/route.ts` [nouveau]
- `src/app/api/platform/backups/[backupId]/**` [nouveau : `route.ts` (DELETE), `download/route.ts` et leurs tests]
- `src/app/api/platform/backups/__tests__/**` [nouveau : tests de `route.ts` (liste, création)]
- `src/content/page-docs/index.generated.ts` (régénéré par `make generate`, jamais à la main)
- `src/content/page-docs/manifest.generated.ts` (régénéré par `make generate`, jamais à la main)
- `src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts` [nouveau]
- `src/lib/backups/list.ts` [nouveau]
- `src/lib/backups/__tests__/list.test.ts` [nouveau]
- `src/app/platform/backups/**` (page créée par `sauvegardes-reglages` : le bloc 3 s'y ajoute, et ses tests)
- `src/components/staff/backups/**` (composants de `sauvegardes-reglages` conservés ; ce lot ajoute les siens et leurs tests)
- `src/content/page-docs/platform/backups.md` (doc de `sauvegardes-reglages` complétée)
- `e2e/platform/backups.spec.ts` (scénarios de `sauvegardes-reglages` conservés ; ce lot ajoute les siens)
- `e2e/helpers/backups.ts` (aides de `sauvegardes-reglages` conservées ; ce lot ajoute les siennes)
- `src/test/factories-backups.ts` (fabriques de `sauvegardes-reglages` conservées ; ce lot ajoute `makeBackup`)
- `docs/v4/plans/sauvegardes-site-public/11-sauvegardes-ecran.md` (ce plan : Avancement)

## Fichiers en lecture seule

`prisma/schema.prisma` et `prisma/migrations/**`, `src/lib/permissions/**`, `src/lib/activity-labels.ts`,
`src/lib/backups/settings.ts`, `ftp.ts`, `src/lib/backups/__tests__/helpers*` et `makeFakeBackupFtp` / `overrideBackupFtp`, `schedule.ts`, `backups.ts`, `run-backup.ts`, `dump.ts`, `archive.ts`,
`retention.ts` (producteurs : on les **consomme**), `src/lib/jobs/**`, `src/worker/**`, `src/lib/with-staff-auth.ts`,
`src/lib/activity-log.ts`, `src/lib/list-query.ts`, `src/lib/paginate.ts`, `src/hooks/useAsyncAction.ts`,
`src/components/ui/**`, `src/components/staff/print/sheets/**` (modèle du polling, lecture seule),
`src/components/staff/StaffShell.tsx`, `src/app/platform/page-guard.ts`, `src/app/api/platform/__tests__/permission-matrix.shared.ts`
et `permission-matrix.test.ts` (moteur `runMatrix`, `GROUPS`, `Row` du lot `socle`), `src/test/factories.ts`,
`e2e/helpers/db.ts`, `e2e/helpers/auth.ts`, `e2e/helpers/nav.ts`, `e2e/helpers/feedback.ts`,
`src/test-setup.ts` (géré par `socle`), `Dockerfile`, `docker-compose*.yml`,
`Makefile`, `CLAUDE.md`, la spec, les plans des autres lots.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base de test dédiée `_test` (`badge_<lot>_test` pour
l'agent), **aucun mock de la base ni de Prisma** (vrai MySQL, fabriques `src/test/factories*.ts` en `@faker-js/faker`,
graine fixée par fichier) ; seuls se mockent les services externes : la session NextAuth (`getServerSession`) et le
serveur FTP (faux `makeFakeBackupFtp` / `overrideBackupFtp` du lot réglages) ; ne jamais modifier le code de
production d'un autre lot pour faire passer un test (s'arrêter et le signaler) ; couverture de 100 % du code modifié
(`src/lib/**`, `src/app/api/**`) ; pas de `retry` ni de contournement pour masquer une instabilité ; toutes les
commandes passent par `make`. Spécifique au lot :

- Permission sur chaque route par `withStaffAuth` : liste = `backups.read` ; création, téléchargement, suppression =
  `backups.manage`. Aucune des deux n'est accordée à un rôle système autre que `SUPER_ADMIN`.
- Audit de chaque action, une seule ligne : `BACKUP_REQUESTED` est écrit par `requestBackup` (la route de création ne
  journalise **pas**) ; la route de téléchargement écrit `BACKUP_DOWNLOADED` et celle de suppression `BACKUP_DELETED`
  (`logActivity` avec `userId` de la session, `targetId` = id, `req`). Le **mot de passe FTP n'apparaît jamais** : ni dans une réponse, ni dans
  l'audit, ni dans un message d'erreur (les erreurs FTP sont remplacées par un message fixe en français).
- Le téléchargement ne charge jamais le fichier en mémoire : flux `Readable` → `ReadableStream`, connexion FTP
  fermée à la fin, à l'erreur et à l'annulation du client.
- Boutons « Nouvelle sauvegarde », « Télécharger », « Supprimer » rendus **seulement avec `backups.manage`**.
- Texte d'interface en français avec accents ; commentaires de code en français, seulement pour un pourquoi non
  évident ; identifiants en anglais.
- Doc de page à jour dans le même changement (`make docs-check` vert).

## Points de revue

1. Les trois routes à effet refusent sans `backups.manage` (matrice : seul `SUPER_ADMIN`), la liste sans
   `backups.read` ; chaque action écrit **exactement une** ligne d'audit du bon `ActivityType`, sans donnée secrète.
2. Le téléchargement est un vrai flux : un test lit le premier fragment du corps **avant** que la source ne soit
   terminée ; en-têtes `Content-Disposition: attachment`, nom ASCII `badge-AAAAMMJJ-HHMMSS.tar`, `Content-Type`,
   `Content-Length` (taille distante), `Cache-Control: no-store` ; la connexion FTP est fermée dans tous les cas.
3. Suppression : fichier FTP d'abord, ligne ensuite ; un fichier absent n'empêche pas la suppression de la ligne ;
   une sauvegarde en attente ou en cours ne se supprime pas ; une panne FTP conserve la ligne.
4. Création : 409 `BACKUP_IN_PROGRESS` si une sauvegarde est `PENDING` ou `RUNNING`, 422 `FTP_NOT_CONFIGURED` sans
   FTP ; l'interface désactive le bouton dans ces deux cas et affiche le message de l'API sinon.
5. Rafraîchissement : toutes les 5 s **seulement** tant qu'une ligne est `PENDING` ou `RUNNING` et que
   `document.visibilityState === "visible"` ; arrêt dès que plus aucune ligne n'est active ; pas de requêtes
   concurrentes (`inFlight`).
6. L'e2e prouve le chemin complet (clic → worker → ligne « Réussie » sans rechargement → fichier téléchargé de la
   taille affichée → suppression → fichier absent du FTP), sans délai fixe ni retry.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px (tableau dans son cadre défilant, pas de
débordement horizontal de la page, bouton et colonnes lisibles).

---

### Tâche 1 : lecture des contrats, `listBackups` et route de liste

**Fichiers :**
- Créer : `src/lib/backups/list.ts`, `src/lib/backups/__tests__/list.test.ts`,
  `src/app/api/platform/backups/route.ts`,
  `src/app/api/platform/backups/__tests__/backups-list.test.ts`,
  `src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts`.
- Modifier : `src/test/factories-backups.ts` (ajout de `makeBackup`, voir étape 2).
- Test : les fichiers ci-dessus.

**Interfaces :**
- Consomme : modèle `Backup` et enums `BackupStatus` / `BackupTrigger` (`socle`) ; permission `backups.read` ;
  `parseListPage` (`src/lib/list-query.ts`), `paginate` (`src/lib/paginate.ts`) ; `withStaffAuth`.
- Produit : `listBackups(params: { page: number; pageSize: number }): Promise<BackupListResult>` avec
  `BackupListResult = { backups: BackupRow[]; total: number; page: number; pageSize: number; totalPages: number }` et
  `BackupRow = { id: string; trigger: "AUTO" | "MANUAL"; status: "PENDING" | "RUNNING" | "DONE" | "FAILED"; createdAt: string; startedAt: string | null; finishedAt: string | null; durationMs: number | null; sizeBytes: number | null; fileName: string | null; error: string | null }`
  (dates ISO, jamais de `lockedBy`, `heartbeatAt`, `attempts`, `createdById`). `GET /api/platform/backups?page&pageSize`
  → `200 { backups, total, page, pageSize, totalPages }`. Type `BackupRow` exporté, importé par l'UI.

- [ ] **Étape 0** : lire, avant d'écrire, le code réel livré par les lots amont dans la base : `prisma/schema.prisma`
  (`Backup.createdAt`, `sizeBytes` en `BigInt`), `src/lib/backups/backups.ts` (signatures et erreurs de
  `requestBackup` / `deleteBackup`, `requestBackup` journalise `BACKUP_REQUESTED`, `deleteBackup` lève `BACKUP_IN_PROGRESS` / `BACKUP_NOT_FOUND` et n'écrit rien), `src/lib/backups/ftp.ts`
  (`connectBackupFtp`, comportement de `download` / `size` sur fichier absent), `src/lib/backups/settings.ts`
  (`getBackupSettings`, `isFtpConfigured`), `src/app/platform/backups/page.tsx` et `src/components/staff/backups/**`,
  `src/test/factories-backups.ts`, `e2e/helpers/backups.ts`, `e2e/platform/backups.spec.ts`,
  `src/content/page-docs/platform/backups.md`, `permission-matrix.shared.ts`. Noter dans l'issue tout écart avec les
  hypothèses de « Signalements » ; un écart bloquant (`createdAt` absent, `deleteBackup` qui journalise) se signale,
  il ne se corrige pas ici.
- [ ] **Étape 1** : ajouter `makeBackup(data?: Partial<Prisma.BackupUncheckedCreateInput>)` à
  `src/test/factories-backups.ts` (valeurs par défaut : `trigger: "MANUAL"`, `status: "DONE"`,
  `fileName: "badge-<AAAAMMJJ>-<HHMMSS>.tar"` d'après faker, `sizeBytes` en `BigInt`, `startedAt` / `finishedAt` cohérents ;
  écrit dans la vraie base de test) ; ne pas dupliquer une fabrique déjà livrée par `sauvegardes-reglages`.
- [ ] **Étape 2** : écrire `list.test.ts` (vrai MySQL) : tri du plus récent au plus ancien (puis `id`), pagination
  (`page`, `pageSize` hostiles ramenés aux défauts, page au-delà de la fin ramenée à la dernière), `total`, durée =
  `finishedAt - startedAt` et `null` si l'un manque, `sizeBytes` (`BigInt`) converti en nombre et `null` conservé, champs
  internes absents de la ligne, base vide → `backups: []`, `total: 0`, `page: 1`. Le voir échouer.
- [ ] **Étape 3** : implémenter `list.ts` (`prisma.backup.count` / `findMany` avec `select` explicite, via `paginate`).
- [ ] **Étape 4** : écrire `backups-list.test.ts` (session mockée, vrai MySQL, modèle `jobs-api.test.ts`) : 401 sans
  session, 403 non staff, 200 pour `SUPER_ADMIN` avec la forme exacte de la réponse (aucun champ interne, aucune
  valeur de réglage FTP), `pageSize=10` / `page=2` respectés. Le voir échouer, puis implémenter
  `route.ts` (`export const GET = withStaffAuth(..., { permission: "backups.read" })` ; `dynamic = "force-dynamic"`).
- [ ] **Étape 5** : créer `permission-matrix-sauvegardes-ecran.test.ts` d'après le moteur du lot `socle`
  (`import { GROUPS, runMatrix, type Row } from "./permission-matrix.shared"`) avec la ligne `GET /api/platform/backups`
  (`permission: "backups.read"`, `allowed: GROUPS.SA`) ; les lignes des tâches 2 à 4 s'ajoutent au fil des tâches.
- [ ] **Étape 6** : `make test-cible T="src/lib/backups/__tests__/list.test.ts src/app/api/platform/backups src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts"`
  vert ; cocher l'Avancement ; commit d'une ligne (`feat(sauvegardes): liste paginee des sauvegardes`).

---

### Tâche 2 : création manuelle

**Fichiers :**
- Modifier : `src/app/api/platform/backups/route.ts` (ajout de `POST`),
  `src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts` (ligne `POST`).
- Créer : `src/app/api/platform/backups/__tests__/backups-create.test.ts`.

**Interfaces :**
- Consomme : `requestBackup({ trigger, userId? })` de `src/lib/backups/backups.ts` (erreurs `BACKUP_IN_PROGRESS`,
  `FTP_NOT_CONFIGURED` — lire leur forme réelle à l'étape 0 de la tâche 1) ; permission
  `backups.manage` ; fabriques `makeBackupSettings` (livrée par `sauvegardes-reglages`, sinon l'ajouter) et
  `makeBackup`.
- Produit : `POST /api/platform/backups` (sans corps) → `201 { backup: BackupRow }` ; `409 { error: "BACKUP_IN_PROGRESS", message }`
  ; `422 { error: "FTP_NOT_CONFIGURED", message }`. Audit : une seule ligne `BACKUP_REQUESTED`, écrite par `requestBackup` (la route n'appelle pas `logActivity`).

- [ ] **Étape 1** : écrire `backups-create.test.ts` : 401 / 403 (non staff, `STAFF_ADMIN` sans la permission) ;
  réglages FTP complets + aucune sauvegarde → 201, une ligne `Backup` `PENDING` / `MANUAL` avec `createdById` = session,
  corps conforme à `BackupRow`, **une seule** ligne d'`ActivityLog` `BACKUP_REQUESTED` (écrite par `requestBackup`, `targetId` = id : si deux lignes apparaissent, la route journalise à tort) ; une sauvegarde
  `PENDING` puis une `RUNNING` existantes → 409 `BACKUP_IN_PROGRESS`, aucune nouvelle ligne, aucun audit ; une
  `DONE` / `FAILED` seules → 201 ; sans réglages FTP (`getBackupSettings` renvoie `null`, ou hôte vide) → 422
  `FTP_NOT_CONFIGURED`, aucune ligne, aucun audit ; deux POST simultanés (`Promise.all`) → un 201 et un 409 (la
  garde de `requestBackup` tient ; sinon signaler à l'issue du lot 10) ; erreur inattendue de `requestBackup` laissée
  remonter (pas de `try` qui avale). Le voir échouer.
- [ ] **Étape 2** : implémenter `POST` : `requestBackup({ trigger: "MANUAL", userId: session.user.id })`, conversion
  des deux erreurs métier en 409 / 422 avec `message` français (« Une sauvegarde est déjà en attente ou en cours. »,
  « Le serveur FTP n'est pas configuré. »), puis `201` ; **aucun** `logActivity` dans la route (déjà fait par `requestBackup`). Ajouter la ligne `POST /api/platform/backups` (`permission: "backups.manage"`, `allowed: GROUPS.SA`) à
  la matrice (sans réglages FTP en base de test, le `SUPER_ADMIN` reçoit 422 : ni 401 ni 403, la garde est passée).
- [ ] **Étape 3** : `make test-cible T="src/app/api/platform/backups src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts"`
  vert ; cocher l'Avancement ; commit d'une ligne (`feat(sauvegardes): creation manuelle d'une sauvegarde`).

---

### Tâche 3 : téléchargement en flux

**Fichiers :**
- Créer : `src/app/api/platform/backups/[backupId]/download/route.ts`,
  `src/app/api/platform/backups/[backupId]/__tests__/backups-download.test.ts`.
- Modifier : `src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts` (ligne `GET .../download`).

**Interfaces :**
- Consomme : `getBackupSettings()`, `isFtpConfigured(settings)` (`settings.ts`) ; `connectBackupFtp(settings)` →
  `{ size(name), download(name), close(), … }` (`ftp.ts`) ; faux FTP `makeFakeBackupFtp` / `overrideBackupFtp` (lot réglages) ; `logActivity` ; permission `backups.manage`.
- Produit : `GET /api/platform/backups/[backupId]/download` → `200` flux `application/x-tar` avec
  `Content-Disposition: attachment; filename="<fileName>"`, `Content-Length` = taille distante,
  `Cache-Control: no-store` ; `404 NOT_FOUND` (id inconnu) ; `409 BACKUP_NOT_READY` (statut ≠ `DONE` ou `fileName`
  nul) ; `422 FTP_NOT_CONFIGURED` ; `410 FILE_MISSING` (`size()` renvoie `null`) ; `502 FTP_UNREACHABLE` (connexion,
  authentification ou lecture refusée, message fixe sans détail du serveur). Audit `BACKUP_DOWNLOADED`
  (`details: { fileName }`) écrit une fois le flux obtenu, avant l'envoi du corps.

- [ ] **Étape 1** : écrire `backups-download.test.ts` avec le faux FTP du lot réglages (`makeFakeBackupFtp` / `overrideBackupFtp`, pas de second faux client ni de `vi.mock` maison ; adapter l'accès au `Readable` piloté par le test selon ses options)
  dont `download` renvoie un `Readable` piloté par le test et dont `close` est un espion :
  - 401 / 403 (non staff, `STAFF_ADMIN`) ;
  - 404 id inconnu ; 409 pour `PENDING`, `RUNNING`, `FAILED`, et pour `DONE` sans `fileName` ; 422 sans FTP configuré ;
    410 quand `size` renvoie `null` (aucun audit, `close` appelé) ; 502 quand `connectBackupFtp` rejette avec un message
    contenant le mot de passe FTP : la réponse ne le contient pas (ni `message`, ni corps) et `close` est appelé si
    la connexion avait été ouverte ;
  - succès : statut 200, en-têtes exacts (`Content-Type`, `Content-Disposition` attachment avec le nom ASCII,
    `Content-Length`, `Cache-Control: no-store`), une ligne d'audit `BACKUP_DOWNLOADED`, `details` sans secret ;
  - **flux** : le corps est un `ReadableStream` ; après avoir poussé un premier fragment dans la source **sans la
    terminer**, `reader.read()` rend ce fragment (preuve de non-chargement en mémoire) ; puis fin de la source →
    `done` et `close` appelé une fois ; erreur de la source en cours de route → le flux du corps échoue et `close`
    est appelé ; `reader.cancel()` (client parti) détruit la source et appelle `close`.
  Le voir échouer.
- [ ] **Étape 2** : implémenter la route : charger la ligne (`findUnique`), contrôles 404 / 409, `getBackupSettings`
  / `isFtpConfigured` (422), `connectBackupFtp` en `try` (502 message fixe), `size` (410), `download`, puis
  `Readable.toWeb(stream)` enveloppé pour fermer la connexion à `end` / `error` / `close` du flux (une seule fois) ;
  `logActivity` avant de répondre ; en-têtes ci-dessus. `runtime = "nodejs"`, `dynamic = "force-dynamic"`. Aucun
  `Buffer.concat`, `arrayBuffer()` ni lecture complète.
- [ ] **Étape 3** : ligne de matrice `GET /api/platform/backups/[backupId]/download`
  (`params: { backupId: "inexistant" }`, `permission: "backups.manage"`, `allowed: GROUPS.SA` : le `SUPER_ADMIN` reçoit
  404, garde franchie).
- [ ] **Étape 4** : `make test-cible T="src/app/api/platform/backups src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts"`
  vert ; cocher l'Avancement ; commit d'une ligne (`feat(sauvegardes): telechargement en flux depuis le FTP`).

---

### Tâche 4 : suppression

**Fichiers :**
- Créer : `src/app/api/platform/backups/[backupId]/route.ts`,
  `src/app/api/platform/backups/[backupId]/__tests__/backups-delete.test.ts`.
- Modifier : `src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts` (ligne `DELETE`).

**Interfaces :**
- Consomme : `deleteBackup(id)` de `backups.ts` (fichier FTP puis ligne, fichier absent toléré ; lève `BACKUP_IN_PROGRESS` et
  `BACKUP_NOT_FOUND`, n'écrit aucun audit) ; faux FTP du lot réglages dans les tests ; `logActivity` ; permission `backups.manage`.
- Produit : `DELETE /api/platform/backups/[backupId]` → `200 { ok: true }` ; `404 NOT_FOUND` (traduit de `BACKUP_NOT_FOUND`) ; `409 BACKUP_IN_PROGRESS`
  (sauvegarde en attente ou en cours : erreur levée par `deleteBackup`) ; `502 FTP_UNREACHABLE` (la ligne est conservée). Audit `BACKUP_DELETED`
  (`details: { fileName, trigger }`) écrit après la suppression réussie.

- [ ] **Étape 1** : écrire `backups-delete.test.ts` (vraie `deleteBackup`, faux FTP) : 401 / 403 ; 404 id inconnu ;
  `DONE` avec fichier présent → 200, `remove` appelé **avant** la disparition de la ligne (l'espion vérifie en base
  que la ligne existe encore au moment de `remove`), ligne supprimée, une ligne d'audit `BACKUP_DELETED` (la route seule écrit) ; fichier
  déjà absent (le faux `remove` se comporte comme le vrai : voir son contrat à l'étape 0 de la tâche 1) → 200 et ligne
  supprimée ; `FAILED` sans `fileName` → 200, aucun appel FTP, ligne supprimée ; `PENDING` et `RUNNING` → 409 `BACKUP_IN_PROGRESS`,
  ligne et audit inchangés ; FTP injoignable (le faux FTP rejette avec un message contenant un secret) → 502, ligne
  conservée, pas d'audit, message sans secret ; une sauvegarde autre que la cible n'est pas touchée. Le voir
  échouer.
- [ ] **Étape 2** : implémenter `DELETE` : `deleteBackup(id)` en `try` : `BACKUP_NOT_FOUND` → 404, `BACKUP_IN_PROGRESS` → 409, autre échec → 502 message fixe
  (ligne conservée) ; lecture préalable de `fileName` / `trigger` pour l'audit, puis `logActivity`, puis 200. Ligne de matrice
  `DELETE /api/platform/backups/[backupId]` (`backups.manage`, `GROUPS.SA`, `params: { backupId: "inexistant" }`).
- [ ] **Étape 3** : `make test-cible T="src/app/api/platform/backups src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts"`
  vert ; `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % sur `list.ts` et les quatre routes ; cocher
  l'Avancement ; commit d'une ligne (`feat(sauvegardes): suppression d'une sauvegarde`).

---

### Tâche 5 : logique pure et présentation du tableau

**Fichiers :**
- Créer : `src/components/staff/backups/backup-format.ts`, `src/components/staff/backups/backups-poll.ts`,
  `src/components/staff/backups/BackupStatusPill.tsx` et, dans `src/components/staff/backups/__tests__/`,
  `backup-format.test.ts`, `backups-poll.test.ts`, `BackupStatusPill.test.tsx`.

**Interfaces :**
- Consomme : `BackupRow` / `BackupListResult` (`src/lib/backups/list.ts`, tâche 1) ; `Spinner`
  (`src/components/ui/Feedback`).
- Produit : `formatSize(bytes: number | null): string` (« — », « 812 o », « 4,2 Ko », « 1,4 Go », virgule française,
  unités binaires affichées Ko / Mo / Go) ; `formatDuration(ms: number | null): string` (« — », « 42 s »,
  « 3 min 05 s », « 1 h 02 min ») ; `TRIGGER_LABELS` (« Automatique », « Manuelle ») ;
  `isBackupActive(row)` / `hasActiveBackup(rows)` (`PENDING` ou `RUNNING`) ; `fetchBackupsPage(page, pageSize, fetchImpl = fetch): Promise<BackupListResult | null>`
  (GET `/api/platform/backups?page=&pageSize=`, `null` si `!res.ok` ou erreur réseau) ;
  `BACKUP_REFRESH_INTERVAL_MS = 5000` ; composant `BackupStatusPill({ status, error })` : « En attente… » et
  « En cours… » avec spinner, « Réussie », « Échec » (même palette que `GenerationStatePill`), `error` affiché sous
  « Échec » (« Erreur inconnue. » si nul).

- [ ] **Étape 1** : écrire les trois tests : bornes des formats (0, 1023, 1024, Mo, Go, `null`, durée de 0 ms, 59 999,
  60 000, 3 600 000), `hasActiveBackup` (vide, `DONE` seuls, un `RUNNING`), `fetchBackupsPage` avec un `fetch`
  injecté (succès, 500, rejet réseau, URL exacte), `renderToStaticMarkup` de la pastille pour les quatre statuts
  (spinner présent seulement pour les deux actifs, message d'erreur seulement pour `FAILED`). Les voir échouer.
- [ ] **Étape 2** : implémenter les trois fichiers.
- [ ] **Étape 3** : `make test-cible T=src/components/staff/backups/__tests__` vert ; cocher l'Avancement ; commit
  d'une ligne (`feat(sauvegardes): formats et pastille d'etat du tableau`).

---

### Tâche 6 : composant `BackupsSection` et intégration à la page

**Fichiers :**
- Créer : `src/components/staff/backups/BackupsSection.tsx`, `src/components/staff/backups/__tests__/BackupsSection.test.tsx`.
- Modifier : `src/app/platform/backups/page.tsx` (bloc 3 sous les blocs 1 et 2 de `sauvegardes-reglages`), son test
  éventuel sous `src/app/platform/backups/**`.

**Interfaces :**
- Consomme : `listBackups`, `BackupRow` (tâche 1) ; `fetchBackupsPage`, `hasActiveBackup`, `BACKUP_REFRESH_INTERVAL_MS`,
  `formatSize`, `formatDuration`, `TRIGGER_LABELS`, `BackupStatusPill` (tâche 5) ; `POST /api/platform/backups`,
  `DELETE /api/platform/backups/[id]`, `GET .../[id]/download` (tâches 2 à 4) ; `useAsyncAction`, `Modal`, `Button`,
  `Table`, `UrlPagination`, `Card` ; `parseListPage` ; `isFtpConfigured(await getBackupSettings())`.
- Produit : `<BackupsSection initial={BackupListResult} canManage={boolean} ftpConfigured={boolean} />` (client).
  Colonnes : Date (`fr-FR`, court), Déclenchement, Taille, Durée, Statut (+ erreur), Actions. Bouton
  « Nouvelle sauvegarde » (créé via `useAsyncAction`, succès « Sauvegarde lancée. » puis `router.refresh()`,
  échec : message de l'API), désactivé si une ligne est active ou si `!ftpConfigured` (aide visible : « Configurez
  d'abord le serveur FTP. »). « Télécharger » (`<a href=".../download" download>`) sur les lignes `DONE` ;
  « Supprimer » (variante `link`, rouge) sur les lignes `DONE` et `FAILED`, avec `Modal` « Supprimer la sauvegarde ? »
  (« Le fichier <nom> sera supprimé du serveur FTP. Cette action est irréversible. », bouton `danger`). Vide :
  « Aucune sauvegarde pour le moment. ». Polling : calque de `OrderQueueTable` (`inFlight`, `setInterval` seulement si
  `hasActiveBackup(rows)`, `document.visibilityState === "visible"`, `polled` rattaché à `initial` pour que les
  données serveur rafraîchies reprennent la main), la tranche rafraîchie est celle de la page et de la taille
  courantes (`initial.page`, `initial.pageSize`), qui **remplace** les lignes (l'API est paginée, pas de `mergeRows`).

- [ ] **Étape 1** : écrire `BackupsSection.test.tsx` (`renderToStaticMarkup`, `next/navigation` mocké comme
  `OrderQueueTable.test.tsx`) : colonnes et valeurs formatées ; lignes `DONE` avec « Télécharger » et « Supprimer » ;
  `PENDING` / `RUNNING` sans action et avec spinner ; `FAILED` avec message d'erreur et « Supprimer » sans
  « Télécharger » ; `canManage=false` : ni « Nouvelle sauvegarde », ni « Télécharger », ni « Supprimer », tableau
  visible ; `canManage=true` + ligne active : bouton désactivé ; `ftpConfigured=false` : bouton désactivé et aide
  affichée ; liste vide : message. Le voir échouer.
- [ ] **Étape 2** : implémenter `BackupsSection.tsx` ; l'intégrer à `page.tsx` : `await searchParams`, `parseListPage`,
  `listBackups`, `permissions.has("backups.manage")` (garde de la page déjà `requirePlatformPage("backups.read", …)`
  par `sauvegardes-reglages` : ne pas la changer), `UrlPagination` sous le tableau (comme
  `src/app/platform/print/sheets/pending/page.tsx`). Si la page des réglages charge déjà `getBackupSettings`, réutiliser
  cette lecture pour `ftpConfigured` ; ne **jamais** passer un champ de réglage (surtout le mot de passe) au composant.
  Conserver les blocs 1 et 2 intacts.
- [ ] **Étape 3** : `make test-cible T="src/components/staff/backups src/app/platform/backups"` vert ; contrôle visuel
  rapide dans le navigateur (`make dev`, port de l'agent) avec une sauvegarde de chaque statut insérée par la fabrique
  ou l'e2e ; cocher l'Avancement ; commit d'une ligne (`feat(sauvegardes): bloc liste, creation et suppression de l'ecran`).

---

### Tâche 7 : fabrique, aides e2e et e2e de bout en bout

**Fichiers :**
- Modifier : `e2e/helpers/backups.ts`, `e2e/platform/backups.spec.ts` (ajout d'un `test.describe` « Sauvegardes — liste,
  téléchargement et suppression » **après** les scénarios de `sauvegardes-reglages`, sans toucher aux leurs).
- Test : `e2e/platform/backups.spec.ts`.

**Interfaces :**
- Consomme : serveur FTP `ftp` en **FTP simple** (`ftpSecure` désactivé ; aucune option « ignorer le certificat » n'est ajoutée au produit ; hôte `ftp`, port 21, identifiant et mot de passe `badge`, dossier distant propre à
  l'agent : `e2e-<lot>`), joignable depuis le conteneur `app` où tourne Playwright ; worker de l'environnement ;
  aides existantes de `e2e/helpers/backups.ts` (réglages de test) ; `createTestStaff`, `loginAndEnter`, `toast`,
  `getDb`, `cleanupE2ETestData`.
- Produit : dans `e2e/helpers/backups.ts` : `seedFtpSettings()` (enregistre les réglages FTP du serveur `ftp` en
  **mémorisant** ceux d'avant et en renvoyant une fonction de restauration ; réutiliser l'aide de
  `sauvegardes-reglages` si elle existe, sans doublon), `remoteBackupExists(fileName)` (via `basic-ftp`, dossier de
  l'agent, `false` si absent), `deleteTestBackups()` (lignes `Backup` créées par la spec).

- [ ] **Étape 1** : écrire les scénarios (ils échouent tant que le bloc 3 n'est pas en place ; ils ne sont écrits
  qu'après la tâche 6, la fonctionnalité existant déjà : vérifier qu'ils **échouent pour la bonne raison** en
  cassant temporairement une assertion, puis annuler) :
  1. **Bout en bout** (`test.setTimeout(240_000)`, `afterAll` : restauration des réglages + `deleteTestBackups` +
     `cleanupE2ETestData`) : `seedFtpSettings()`, `SUPER_ADMIN` via `loginAndEnter` (plateforme), ouvrir
     « Sauvegardes » ; clic « Nouvelle sauvegarde » → toast « Sauvegarde lancée. » ; une ligne « Manuelle » apparaît
     (« En attente… » ou « En cours… ») et le bouton est désactivé ; **sans recharger**, la ligne passe à « Réussie »
     (timeout 180 s, l'attente est l'assertion `toContainText`, jamais un délai fixe) avec une taille ≠ « — » et une
     durée ≠ « — » ; « Télécharger » : `page.waitForEvent("download")`, `suggestedFilename()` conforme à
     `/^badge-\d{8}-\d{6}\.tar$/`, taille du fichier enregistré = `sizeBytes` lu en base, contenu contenant
     `manifest.json` ; `remoteBackupExists(fileName)` vrai ; « Supprimer » → dialogue → annulation (la ligne reste)
     → de nouveau « Supprimer » → « Supprimer » du dialogue → ligne disparue, `remoteBackupExists` faux, ligne
     absente de la base, une ligne d'audit par action (`BACKUP_REQUESTED` écrit par `requestBackup`, `BACKUP_DOWNLOADED`, `BACKUP_DELETED`).
  2. **409** : une ligne `PENDING` insérée en base (fabrique de l'e2e) → bouton « Nouvelle sauvegarde » désactivé ;
     `page.request.post("/api/platform/backups")` → statut 409 `BACKUP_IN_PROGRESS` (le worker du lot l'ayant prise,
     la ligne est insérée avec un `lockedBy` factice et un `heartbeatAt` récent ; voir étape 0 de la tâche 1 pour
     l'usage réel, sinon un statut `RUNNING` récent) ; nettoyage de la ligne.
  3. **Sans FTP configuré** : réglages FTP vidés → bouton désactivé avec « Configurez d'abord le serveur FTP. » ;
     `POST` → 422.
  4. **Ligne en échec** : fabrique `FAILED` avec `error: "Connexion FTP refusée."` → message affiché, « Supprimer »
     sans « Télécharger », suppression sans fichier distant réussie.
  5. **Pagination** : 12 lignes insérées → page 1 de 10 lignes, « Page suivante » affiche les 2 restantes.
  6. **Accès** : `STAFF_ADMIN` redirigé vers `/platform` en URL directe (la page n'est ouverte qu'à `backups.read`).
- [ ] **Étape 2** : lancer un seul e2e à la fois, avec le jeton e2e du superviseur :
  `make e2e FILE="e2e/platform/backups.spec.ts --retries 0"` ; la stack doit avoir le serveur `ftp` et le worker
  (`make agent-status`). Si le scénario 1 est instable, établir la cause (trace) avant toute attente : aucun `retry`,
  aucun `waitForTimeout`, aucun timeout allongé hors de la borne ci-dessus.
- [ ] **Étape 3** : contrôle visuel du bloc 3 (cas : vide, 12 lignes avec pagination, `FAILED` avec message long, ligne
  active) à 360, 1024 et 1280 px (`page.setViewportSize`, captures lues) ; corriger les débordements dans les composants
  du lot ; cocher l'Avancement ; commit d'une ligne (`test(e2e): sauvegarde manuelle de bout en bout`).

---

### Tâche 8 : doc de page et génération

**Fichiers :**
- Modifier : `src/content/page-docs/platform/backups.md`.
- Généré (jamais à la main) : `src/content/page-docs/index.generated.ts`, `src/content/page-docs/manifest.generated.ts`.

**Interfaces :**
- Consomme : la page et ses composants (`make docs-check` donne les sources attendues) ; texte des blocs 1 et 2 de
  `sauvegardes-reglages`, à conserver.
- Produit : section « Les sauvegardes » (après les sections des blocs 1 et 2), frontmatter inchangé (`route`,
  `title`, `audience: organisateur`/`staff` comme existant, `access: backups.read`).

- [ ] **Étape 1** : relire la page livrée et rédiger la section, français avec accents, vouvoiement, libellés exacts
  de l'écran : tableau et ses colonnes (Date, Déclenchement « Automatique » / « Manuelle », Taille, Durée, Statut
  « En attente… » / « En cours… » / « Réussie » / « Échec » avec le message d'erreur, Actions) ; liste paginée ;
  rafraîchissement automatique toutes les 5 secondes tant qu'une sauvegarde est en attente ou en cours et que
  l'onglet est visible ; « Nouvelle sauvegarde » (une seule à la fois ; désactivé sans serveur FTP configuré) ;
  « Télécharger » (le fichier `badge-AAAAMMJJ-HHMMSS.tar` est relayé depuis le serveur FTP ; message si le fichier a
  disparu du serveur) ; « Supprimer » (confirmation, fichier supprimé du serveur FTP puis ligne ; impossible tant que
  la sauvegarde est en attente ou en cours) ; rétention : les manuelles ne sont jamais supprimées automatiquement.
  Les trois boutons étant masqués sans `backups.manage`, les décrire entre `:::permission backups.manage` et `:::`
  **seulement si** le reste de la page n'est pas déjà dans un bloc de cette permission (pas de blocs imbriqués) ; le
  tableau lui-même reste hors bloc (visible avec `backups.read`). Aucun secret, aucun nom réel.
- [ ] **Étape 2** : `make generate PAGES="platform/backups"` (jamais `all`), puis `make check-generated`. Ne jamais
  éditer à la main `sources`, `sourceHash`, `updatedAt`, ni les `*.generated.ts` (conflit éventuel réglé par
  régénération).
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne (`docs(sauvegardes): doc de page du bloc sauvegardes`).

---

### Tâche 9 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/backups/__tests__/list.test.ts src/app/api/platform/backups src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts src/components/staff/backups src/app/platform/backups"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié (`list.ts` et les quatre routes).
- [ ] `make check-generated` et `make migrations-check` (ce dernier : « sans objet », aucun changement de schéma).
- [ ] e2e du lot (`make e2e-fixtures` puis `make e2e FILE=e2e/platform/backups.spec.ts`, sans `--retries`, avec le jeton
  e2e du superviseur) ; le scénario de bout en bout ni « failed » ni « flaky » sur 2 passages ; contrôle visuel à
  360, 1024 et 1280 px fait (tâche 7).
- [ ] Périmètre : `make devteam-perimetre LOT=sauvegardes-ecran PLAN=docs/v4/plans/sauvegardes-site-public/11-sauvegardes-ecran.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.
