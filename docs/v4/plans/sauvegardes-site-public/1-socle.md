# Socle — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : poser, en un seul lot et avant tous les autres, ce que plusieurs sujets de la mission se partagent : le
schéma Prisma et la migration de **tous** les modèles (sauvegardes, pages publiques, maintenance), les cinq permissions
nouvelles, les libellés (journal d'audit, notification d'échec de sauvegarde), le moteur partagé de la matrice de
permissions de l'espace plateforme, et les quatre menus (retrait du lien « Documentation », entrées « Sauvegardes » et
« Pages », lien « Voir le site »).

**Architecture** : changements additifs uniquement (aucun champ existant ne change). Une seule migration versionnée
`prisma/migrations/<horodatage>_sauvegardes_site_public/`. Permissions ajoutées au catalogue et attribuées à **aucun**
rôle système (`SUPER_ADMIN` seul, calculé). Le moteur de la matrice sort de `permission-matrix.test.ts` vers
`permission-matrix.shared.ts` ; le test existant devient son premier consommateur. Un petit composant `ViewSiteLink`
(Server Component) sert les quatre en-têtes.

**Stack** : Prisma 6 / MySQL 8, TypeScript 5, Next.js 16 / React 19, Vitest 4 (vrai MySQL de test), Playwright.

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot 1 sur 11.

## Signalements au coordinateur

Fichiers que ce lot doit toucher et qui ne figurent pas dans les globs de la section 9.2 de la spec (repris ci-dessous
dans « Fichiers du lot », marqués *extension*). Aucun n'appartient à un autre lot, sauf le dernier point.

- `src/lib/notifications/notify.ts` : `EMAIL_BY_TYPE` est un `Record<NotificationType, boolean>` ; ajouter
  `BACKUP_FAILED` à l'enum sans cette entrée casse `make typecheck`. Une seule ligne (`BACKUP_FAILED: true`).
- `src/lib/__tests__/schema-sauvegardes-site-public.test.ts` (nouveau) : test d'intégration du schéma ; aucun glob de
  9.2 ne couvre un test de schéma.
- `src/components/layout/ViewSiteLink.tsx` et `src/components/layout/__tests__/ViewSiteLink.test.tsx` (nouveaux) :
  composant commun du lien « Voir le site », pour ne pas recopier le même balisage dans quatre shells. Repli si refusé :
  balisage en ligne dans chaque shell.
- `src/components/layout/__tests__/space-shells.test.tsx` : ses tests « ancrage de la documentation » assertent le lien
  « Documentation » des trois shells et passent au rouge dès le retrait. Le lot `maintenance` (bandeau dans les shells)
  devra lui aussi le modifier : **à ajouter aux fichiers de `maintenance`**.
- `src/content/page-docs/account/index.md`, `src/content/page-docs/event/index.md`, `src/content/page-docs/index.generated.ts`,
  `src/content/page-docs/manifest.generated.ts` : la doc de l'accueil du compte cite l'entrée « Documentation » du bandeau,
  et celle de l'accueil évènement a `event-nav.ts` dans ses sources (obsolète après changement). Si `make docs-check`
  liste d'**autres** docs obsolètes, s'arrêter et le signaler (ne pas élargir le périmètre).
- `src/lib/notifications/__tests__/messages-backups.test.ts` (nouveau) : test de `backupFailedMessage`. Ce chemin est
  sous `src/lib/notifications/__tests__/**`, exclusif du lot `sauvegardes-execution` (qui dépend de ce lot : jamais actifs
  ensemble, pas de conflit réel, mais le glob de ce plan recouvre celui de 9.2).
- Extensions **acceptées** par le coordinateur (spec 9.5), dont `src/test-setup.ts` : le socle y ajoute le vidage de
  `Backup`, `BackupSettings` et `SitePage` entre les tests (tâche 1) ; les autres lots n'ont pas à le refaire.
- Le journal `.superpowers/sdd/…/agents/` n'est pas tenu par le planificateur (une seule écriture permise : ce plan).
- **Scission** : non nécessaire. Sous-ensembles techniquement indépendants du reste (extraction de la matrice, tâche 4 ;
  retrait du lien « Documentation » et « Voir le site », tâches 5 et 6 pour la partie sans clé nouvelle) mais trop
  petits pour justifier un lot de plus.
- Dette connue : trois permissions (`backups.manage`, `site_pages.update`, `settings.maintenance.update`) ne sont citées
  par aucune route avant les lots suivants ; elles sont déclarées dans `DYNAMIC_KEYS` de `catalog-usage.test.ts`
  (fichier de `src/lib/permissions/**`, en lecture seule pour les autres lots). Leur retrait est une **issue de
  correctif de fin de mission**, pas une tâche de ce lot.

## Contrats produits par ce lot

**Schéma Prisma** (consommé par `maintenance`, `pages-seo`, `sauvegardes-reglages`, `sauvegardes-execution`,
`sauvegardes-ecran`) :

- Enums : `BackupFrequency { DISABLED DAILY WEEKLY MONTHLY }`, `BackupTrigger { AUTO MANUAL }`,
  `BackupStatus { PENDING RUNNING DONE FAILED }`.
- `BackupSettings` (singleton, `id String @id @default("singleton")`) : `ftpHost String @default("")`,
  `ftpPort Int @default(21)`, `ftpSecure Boolean @default(true)`, `ftpUser String @default("")`,
  `ftpPassword String @default("")` (stocké en clair comme `smtpPassword`), `ftpDirectory String @default("")`,
  `frequency BackupFrequency @default(DISABLED)`, `hour Int @default(2)`, `weekday Int @default(1)` (**1 = lundi … 7 =
  dimanche**, convention ISO ; choix de ce plan, la spec ne la fixe pas), `dayOfMonth Int @default(1)` (1-28),
  `retention Int @default(7)`, `lastCheckAt DateTime?`, `lastCheckOk Boolean?`, `lastCheckError String? @db.Text`.
  Les bornes (heure 0-23, rétention ≥ 1…) sont validées par les routes du lot `sauvegardes-reglages`, pas par la base.
- `Backup` : `id String @id @default(cuid())`, `trigger BackupTrigger`, `status BackupStatus @default(PENDING)`,
  `fileName String?`, `sizeBytes BigInt?` (**BigInt** : une archive dépasse 2 Go ; les routes qui la renvoient la
  convertissent en `number` ou en chaîne, jamais de `BigInt` dans un `NextResponse.json`), `objectCount Int?`,
  `startedAt DateTime?`, `finishedAt DateTime?`, `error String? @db.Text`, `createdById String?` (relation `User`,
  `onDelete: SetNull`, champ inverse `User.backups`), `attempts Int @default(0)`, `lockedBy String?`,
  `heartbeatAt DateTime?`, `createdAt DateTime @default(now())` (ajout par rapport à 5.1 : tri de la liste, échéance par
  période) ; index `@@index([status, createdAt])` et `@@index([trigger, createdAt])`.
- `SitePage` : `id String @id @default(cuid())`, `key String @unique`, `title String? @db.VarChar(255)`,
  `description String? @db.Text`, `ogImageKey String?`, `noindex Boolean @default(false)`,
  `updatedAt DateTime @updatedAt`, `updatedById String?` (relation `User`, `onDelete: SetNull`, champ inverse
  `User.sitePagesUpdated`). `null` = valeur par défaut du registre.
- `PlatformSettings` : `maintenanceEnabled Boolean @default(false)`, `maintenanceMessage String? @db.Text`.
- `ActivityType` : `BACKUP_SETTINGS_UPDATED`, `BACKUP_FTP_TESTED`, `BACKUP_REQUESTED`, `BACKUP_DOWNLOADED`,
  `BACKUP_DELETED`, `BACKUP_FAILED`, `SITE_PAGE_UPDATED`, `MAINTENANCE_UPDATED`. `NotificationType` : `BACKUP_FAILED`.

**Permissions** (catalogue, niveau PLATFORM, aucune accordée à un rôle système) :

| Clé | Domaine | Libellé |
| --- | --- | --- |
| `backups.read` | `backups` | Consulter les sauvegardes |
| `backups.manage` | `backups` | Gérer les sauvegardes |
| `site_pages.read` | `site_pages` | Consulter les pages publiques |
| `site_pages.update` | `site_pages` | Modifier les pages publiques |
| `settings.maintenance.update` | `settings` | Activer le mode maintenance |

Domaines nouveaux : `backups` (« Sauvegardes »), `site_pages` (« Pages publiques »). Catalogue : 61 plateforme + 18 + 20 +
4 = **103** clés.

**Libellés** (`describeActivity`) : `BACKUP_SETTINGS_UPDATED` « Réglages de sauvegarde modifiés » ; `BACKUP_FTP_TESTED`
« Connexion au serveur de sauvegarde testée » ; `BACKUP_REQUESTED` « Sauvegarde lancée » ; `BACKUP_DOWNLOADED`
« Sauvegarde téléchargée » ; `BACKUP_DELETED` « Sauvegarde supprimée » ; `BACKUP_FAILED` « Sauvegarde en échec » ;
`SITE_PAGE_UPDATED` « Page publique modifiée » ; `MAINTENANCE_UPDATED` « Mode maintenance modifié ». `logKind` :
`BACKUP_REQUESTED` → `creation`, `BACKUP_DOWNLOADED` → `acces` ; `BACKUP_DELETED` → `suppression`,
`BACKUP_SETTINGS_UPDATED`, `SITE_PAGE_UPDATED`, `MAINTENANCE_UPDATED` → `modification` (suffixes existants) ;
`BACKUP_FTP_TESTED` et `BACKUP_FAILED` → `systeme` (repli).

**Notification** : `EMAIL_BY_TYPE.BACKUP_FAILED = true` (e-mail par défaut, surchargeable par `email` à l'appel) ;
`backupFailedMessage(a: { trigger: BackupTrigger; attempts: number }): NotificationContent` dans `messages.ts` : titre
« Sauvegarde en échec », corps « La sauvegarde automatique|manuelle a échoué après N tentative(s). », `href`
`/platform/backups`, `primaryLabel` « Voir les sauvegardes », `anchor` « La sauvegarde automatique|manuelle », `links`
vide. **Aucun texte d'erreur brut** dans le message (un message d'erreur FTP peut citer des identifiants : anti-objectif
de la spec).

**Matrice** (`src/app/api/platform/__tests__/permission-matrix.shared.ts`) : exporte `GROUPS` (mêmes groupes que
l'actuel : `ALL`, `SA`, `SA_AD`, `READ`, `VALIDATE`, `PRINT_READ`, `PRINT_WORK`), les types `StaffKey`, `Method`,
`Handler` et `Row` (mêmes champs que l'actuel : `route`, `method`, `load`, `params?`, `body?`, `query?`, `permission`,
`allowed`) et `runMatrix(rows: Row[]): void`, qui enregistre le `describe` de la matrice (test « chaque ligne désigne une
clé du catalogue… » et un test par ligne : 401 sans session, 403 non-staff, puis chaque rôle système autorisé ou refusé).
Le module porte lui-même `vi.setConfig` (délais de 60 s) et `vi.mock("next-auth")`. Usage par un lot :
`import { GROUPS, runMatrix, type Row } from "./permission-matrix.shared"; const ROWS: Row[] = [...]; runMatrix(ROWS);` dans
`permission-matrix-<lot>.test.ts`. Pour `SA` seul (cas des cinq permissions nouvelles) : `GROUPS.SA`.

**Menus** : groupe « Plateforme » de `buildStaffNav`, dans cet ordre : Emails, Paramètres, **Sauvegardes**
(`/platform/backups`, `backups.read`, icône `hard-drive`), **Pages** (`/platform/pages`, `site_pages.read`, icône
`file`), Journal, Rôles. Entrée « Documentation » retirée des quatre menus (les pages `/…/docs` restent). Composant
`ViewSiteLink` (lien « Voir le site » vers `/`, placé juste avant l'avatar dans l'en-tête de `StaffShell`, `OrgShell`,
`EventShell` et du layout du compte). Les lots `maintenance` (bandeau) et `panneau-docs` partent de ces fichiers.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-socle` · **Base** : `feature/sauvegardes-site-public` · **Profil** : complet
- **Dépendances** : aucune (lots qui doivent être fusionnés dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 4

- [x] **Tâche 1** Schéma Prisma, migration et entrée `EMAIL_BY_TYPE` · `feature/sauvegardes-site-public-socle`
  - [x] Test d'intégration du schéma (rouge)
  - [x] Modèles, enums, champs ; `make migration` ; relecture ; `make db-migrate`
  - [x] `notify.ts` : `BACKUP_FAILED` ; `test-setup.ts` : vidage des trois tables ; vert, `make migrations-check`
- [x] **Tâche 2** Permissions : catalogue, domaines, rôles système
  - [x] Tests (comptes 61/103, cinq clés `SUPER_ADMIN` seul, libellés de domaine) rouges
  - [x] Catalogue, `labels.ts`, `system-roles.ts`, `catalog-usage.test.ts`
- [x] **Tâche 3** Libellés du journal et message de notification
  - [x] Tests `activity-labels` et `messages-backups` rouges
  - [x] `activity-labels.ts`, `messages.ts`
- [ ] **Tâche 4** Extraction du moteur de la matrice de permissions
  - [ ] `permission-matrix.shared.ts` ; `permission-matrix.test.ts` devient consommateur ; tout vert à l'identique
- [ ] **Tâche 5** Menus : retrait de « Documentation », entrées « Sauvegardes » et « Pages »
  - [ ] Tests des menus mis à jour (rouges)
  - [ ] `StaffShell.tsx`, `org-nav.ts`, `event-nav.ts`, `AccountNav.tsx`
- [ ] **Tâche 6** Lien « Voir le site » dans les quatre espaces
  - [ ] Test de `ViewSiteLink` et des shells (rouges)
  - [ ] `ViewSiteLink.tsx`, quatre en-têtes
- [ ] **Tâche 7** Documentation : architecture, rôles et permissions, docs de page
- [ ] **Tâche 8** e2e : menus et « Voir le site »
- [ ] **Tâche 9** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

Globs de la section 9.2 de la spec, précisés ; les lignes *extension* sont à faire valider (voir « Signalements »).

- `prisma/schema.prisma`
- `prisma/migrations/**` [nouveau : une migration]
- `src/lib/permissions/**`
- `src/lib/activity-labels.ts`
- `src/lib/__tests__/activity-labels.test.ts`
- `src/lib/__tests__/schema-sauvegardes-site-public.test.ts` [nouveau, extension]
- `src/test-setup.ts` (extension acceptée : vidage des trois nouvelles tables)
- `src/lib/notifications/types.ts` (aucun changement prévu : `NotificationContent` suffit)
- `src/lib/notifications/messages.ts`
- `src/lib/notifications/notify.ts` (extension : une ligne)
- `src/lib/notifications/__tests__/messages-backups.test.ts` [nouveau, extension]
- `src/app/api/platform/__tests__/permission-matrix.test.ts`
- `src/app/api/platform/__tests__/permission-matrix.shared.ts` [nouveau]
- `src/components/staff/StaffShell.tsx`
- `src/components/staff/__tests__/StaffShell.test.tsx`
- `src/components/admin/OrgShell.tsx`
- `src/components/admin/org-nav.ts`
- `src/components/admin/__tests__/OrgShell.test.tsx`
- `src/components/admin/__tests__/org-nav.test.ts`
- `src/components/event/EventShell.tsx`
- `src/components/event/event-nav.ts`
- `src/components/event/__tests__/EventShell.test.tsx`
- `src/components/event/__tests__/event-nav.test.ts`
- `src/components/public/AccountNav.tsx`
- `src/components/public/__tests__/AccountNav.test.tsx`
- `src/app/account/layout.tsx`
- `src/components/layout/ViewSiteLink.tsx` [nouveau, extension]
- `src/components/layout/__tests__/ViewSiteLink.test.tsx` [nouveau, extension]
- `src/components/layout/__tests__/space-shells.test.tsx` (extension)
- `src/content/page-docs/account/index.md` (extension)
- `src/content/page-docs/event/index.md` (extension)
- `src/content/page-docs/index.generated.ts` (extension, régénéré par `make generate`)
- `src/content/page-docs/manifest.generated.ts` (extension, régénéré par `make generate`)
- `e2e/transverse/page-docs.spec.ts`
- `e2e/transverse/roles-socle.spec.ts`
- `e2e/*/permissions-nav.spec.ts`
- `docs/v4/architecture.md`
- `docs/v4/features/roles-permissions.md`
- `docs/v4/plans/sauvegardes-site-public/1-socle.md` (ce plan : Avancement)

## Fichiers en lecture seule

`src/test-guard.ts`, `src/test/factories.ts`, `e2e/helpers/db.ts`, `Makefile`, `make/**`,
`Dockerfile*`, `docker-compose*.yml`, `.github/workflows/**`, `CLAUDE.md`, `.claude/**`, `package.json`, `yarn.lock`,
`src/ui/**` et `src/components/ui/Icon.tsx` (les icônes `hard-drive`, `file` et `external-link` existent déjà),
`src/lib/platform-settings-tabs.ts` (lot `maintenance`), `src/middleware.ts`, les pages publiques `src/app/(marketing)/**`,
`src/components/marketing/**`, `src/components/page-docs/**`, `src/lib/notifications/triggers.ts`,
`src/lib/notifications/recipients.ts`, les autres fichiers de `src/content/page-docs/**`, la spec et les plans des
autres lots.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de `CLAUDE.md` et `.claude/devteam.projet.md` : base `_test` dédiée (`badge_socle_test` pour ce lot), jamais la
base de dev ; **aucun mock de la base ni de Prisma** ; données de test par `src/test/factories.ts`
(`@faker-js/faker`, graine fixée par fichier, `seedFactories`) ; ne jamais modifier le code de production pour faire
passer un test (s'arrêter et le signaler) ; couverture de 100 % du code modifié de `src/lib/**` et `src/app/api/**` ;
pas de `retry` ni de contournement pour masquer une instabilité ; toutes les commandes passent par `make`. Spécifiques
au lot :

- Migration **additive** seulement : aucun `DROP`, aucun `--accept-data-loss`, aucun `db push` ni `--force-reset`.
- Aucune permission nouvelle n'est accordée à un rôle système : `[]` dans `GRANTS`.
- Texte de l'interface en français avec accents ; commentaires de code en français ; identifiants en anglais ; messages
  de commit en français ASCII.
- Rien ne se déploie, aucune commande sur un serveur.
- Pour la doc de page : `make generate PAGES="<docs touchées>"` (jamais `all`), puis `make check-generated`.

## Points de revue

1. La migration est purement additive (3 `CREATE TABLE`, 2 `ADD COLUMN` sur `PlatformSettings`, extension de deux
   enums) et `make migrations-check` est vert : aucun écart entre `schema.prisma` et `prisma/migrations`.
2. `sizeBytes` est un `BigInt` ; `Backup.createdById` et `SitePage.updatedById` sont en `SetNull` (le vidage global de
   `src/test-setup.ts` ne doit pas échouer sur `user.deleteMany()`).
3. Les cinq permissions sont dans le catalogue, avec des domaines libellés, et **aucun** rôle système (hors
   `SUPER_ADMIN`) ne les porte : test explicite.
4. `permission-matrix.test.ts` produit exactement les mêmes cas qu'avant l'extraction (même nombre de tests) ; le contrat
   de `permission-matrix.shared.ts` est celui de la section « Contrats produits ».
5. `backupFailedMessage` n'inclut aucun texte d'erreur brut.
6. Les quatre menus n'ont plus d'entrée « Documentation » ; « Sauvegardes » et « Pages » n'apparaissent qu'avec leur
   permission de lecture ; « Voir le site » est présent dans les quatre espaces.
7. La doc de page de l'accueil du compte ne cite plus « Documentation » dans le bandeau et mentionne « Voir le site » ;
   `make docs-check` vert.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px (ici : en-têtes des quatre espaces, menu
plateforme du Super administrateur).

---

### Tâche 1 : schéma Prisma, migration et entrée `EMAIL_BY_TYPE`

**Fichiers :**
- Créer : `src/lib/__tests__/schema-sauvegardes-site-public.test.ts`,
  `prisma/migrations/<horodatage>_sauvegardes_site_public/migration.sql` (écrit par `make migration`)
- Modifier : `prisma/schema.prisma`, `src/lib/notifications/notify.ts`, `src/test-setup.ts`
- Test : `src/lib/__tests__/schema-sauvegardes-site-public.test.ts`

**Interfaces :**
- Consomme : `src/lib/prisma.ts`, `src/test/factories.ts` (`makeUser`, `seedFactories`).
- Produit : le schéma décrit dans « Contrats produits » (modèles, enums, `ActivityType`, `NotificationType`,
  `PlatformSettings.maintenance*`), la migration, `EMAIL_BY_TYPE.BACKUP_FAILED`.

- [ ] **Étape 1** : écrire `schema-sauvegardes-site-public.test.ts` (vrai MySQL ; `seedFactories(4601)` ; un
  vidage assuré par `test-setup.ts` (étape 3 bis), un `afterEach` qui remet `PlatformSettings` à
  `maintenanceEnabled: false, maintenanceMessage: null` s'il existe) :
  - `PlatformSettings` : `upsert` du singleton → `maintenanceEnabled === false`, `maintenanceMessage === null` ; mise à
    jour à `true` et à un message, relecture.
  - `BackupSettings` : `create({ data: { id: "singleton" } })` → valeurs par défaut (`ftpPort` 21, `ftpSecure` true,
    `frequency` `DISABLED`, `hour` 2, `weekday` 1, `dayOfMonth` 1, `retention` 7, `ftpHost`/`ftpUser`/`ftpPassword`/
    `ftpDirectory` vides, `lastCheck*` nuls).
  - `Backup` : `create({ data: { trigger: "MANUAL" } })` → `status` `PENDING`, `attempts` 0 ; `sizeBytes: 5_000_000_000n`
    relu à l'identique (> 2^31) ; supprimer l'utilisateur `createdBy` met `createdById` à `null` (la ligne reste).
  - `SitePage` : défauts (`noindex` false, champs facultatifs nuls) ; un second `create` avec la même `key` est refusé
    (`P2002`) ; supprimer l'utilisateur `updatedBy` met `updatedById` à `null`.
  - `ActivityLog` : création d'une ligne pour chacun des huit nouveaux types ; `Notification` de type `BACKUP_FAILED`.
  Lancer `make test-cible T=src/lib/__tests__/schema-sauvegardes-site-public.test.ts` → **échoue** (modèles absents).
- [ ] **Étape 2** : dans `prisma/schema.prisma` : ajouter les enums et les trois modèles tels que décrits dans
  « Contrats produits » (commentaires en français, style du fichier : le « pourquoi » de `weekday` ISO, de `BigInt`, du
  mot de passe en clair comme le SMTP) ; `maintenanceEnabled` et `maintenanceMessage` dans `PlatformSettings` ; relations
  inverses `backups Backup[]` et `sitePagesUpdated SitePage[]` dans `User` ; huit valeurs à la fin de `ActivityType` (bloc
  commenté « v4 : sauvegardes, pages publiques, maintenance ») ; `BACKUP_FAILED` à la fin de `NotificationType`. Dans
  `src/lib/notifications/notify.ts`, ajouter `BACKUP_FAILED: true` à `EMAIL_BY_TYPE`.
- [ ] **Étape 3** : `make migration NOM=sauvegardes_site_public` ; **relire** `migration.sql` : uniquement des
  `CREATE TABLE` (`BackupSettings`, `Backup`, `SitePage`), des `ALTER TABLE \`PlatformSettings\` ADD COLUMN` et des
  `MODIFY` d'enums (`ActivityLog.type`, `Notification.type`) qui **ajoutent** des valeurs ; aucun `DROP`, aucune
  perte. Puis `make db-migrate` (applique à la base du lot et régénère le client Prisma) et
  `make migrations-check`.
- [ ] **Étape 3 bis** : `src/test-setup.ts` : dans le `beforeEach` global, ajouter `await prisma.backup.deleteMany();`,
  `await prisma.backupSettings.deleteMany();` et `await prisma.sitePage.deleteMany();` (avant `prisma.user.deleteMany()` ;
  aucune FK entrante, les deux relations vers `User` sont en `SetNull`). Le `beforeEach` de nettoyage du test de schéma
  devient inutile : le retirer. Relancer un test existant quelconque pour vérifier que le vidage global passe.
- [ ] **Étape 4** : `make test-cible T=src/lib/__tests__/schema-sauvegardes-site-public.test.ts` vert ; `make typecheck`
  vert ; cocher l'Avancement ; commit d'une ligne (`feat(db): schema et migration des sauvegardes, pages publiques et maintenance`).

---

### Tâche 2 : permissions, domaines et rôles système

**Fichiers :**
- Modifier : `src/lib/permissions/catalog.ts`, `src/lib/permissions/labels.ts`, `src/lib/permissions/system-roles.ts`,
  `src/lib/permissions/__tests__/catalog.test.ts`, `src/lib/permissions/__tests__/labels.test.ts`,
  `src/lib/permissions/__tests__/system-roles.test.ts`, `src/lib/permissions/__tests__/catalog-usage.test.ts`
- Test : les quatre fichiers ci-dessus.

**Interfaces :**
- Consomme : schéma de la tâche 1 (aucune dépendance directe, mais ordre du lot).
- Produit : cinq clés de catalogue, domaines `backups` et `site_pages` (type `PermissionDomain`, `DOMAIN_LABELS`),
  attributions `[]` dans `GRANTS`.

- [ ] **Étape 1** : mettre les tests à jour (rouges) :
  - `catalog.test.ts` : ajouter les cinq clés à la liste `PLATFORM` ; `61 + 18 + 20 + 4` et `toHaveLength(103)`.
  - `labels.test.ts` : un test que `DOMAIN_LABELS.backups` vaut « Sauvegardes » et `DOMAIN_LABELS.site_pages`
    « Pages publiques », et que `domainOf("settings.maintenance.update")` vaut `settings`.
  - `system-roles.test.ts` : un test « les cinq permissions de la mission n'ont pour seul titulaire que `SUPER_ADMIN` »
    (pour chaque clé, `KEYS.filter(k => perms(k).has(clé))` égale `["SUPER_ADMIN"]`).
  - `catalog-usage.test.ts` : `DYNAMIC_KEYS` reçoit **temporairement** les cinq clés, avec un commentaire (« citées par les
    routes des lots suivants de la mission sauvegardes-site-public ; `backups.read` et `site_pages.read` sortent de la
    liste à la tâche 5 »).
  Lancer `make test-cible T="src/lib/permissions/__tests__"` → échecs attendus (catalogue, domaines).
- [ ] **Étape 2** : `catalog.ts` : ajouter `"backups"` et `"site_pages"` à `PermissionDomain` ; ajouter les cinq entrées
  PLATFORM après `activity.read` (libellés et descriptions de « Contrats produits », en français avec accents ;
  descriptions : « Voir les réglages du serveur de sauvegarde (sans secret) et la liste des sauvegardes. »,
  « Régler, tester, lancer, télécharger et supprimer les sauvegardes. », « Voir les pages publiques et leurs
  métadonnées. », « Modifier titre, description, image de partage et indexation des pages publiques. », « Activer ou
  désactiver le mode maintenance et son message. »). `labels.ts` : deux libellés de domaine. `system-roles.ts` : cinq
  lignes `"…": []` dans `GRANTS`, sous un commentaire « SUPER_ADMIN seul ».
- [ ] **Étape 3** : `make test-cible T="src/lib/permissions/__tests__"` vert ; `make typecheck` vert ; cocher
  l'Avancement ; commit (`feat(permissions): cles sauvegardes, pages publiques et maintenance`).

---

### Tâche 3 : libellés du journal et message de notification

**Fichiers :**
- Modifier : `src/lib/activity-labels.ts`, `src/lib/__tests__/activity-labels.test.ts`, `src/lib/notifications/messages.ts`
- Créer : `src/lib/notifications/__tests__/messages-backups.test.ts`
- Test : `src/lib/__tests__/activity-labels.test.ts`, `src/lib/notifications/__tests__/messages-backups.test.ts`

**Interfaces :**
- Consomme : enums de la tâche 1 (`ActivityType`, `BackupTrigger` de `@prisma/client`), `NotificationContent`.
- Produit : `describeActivity` et `logKind` pour les huit types ; `backupFailedMessage` (contrat ci-dessus).

- [ ] **Étape 1** : tests (rouges) :
  - `activity-labels.test.ts` : ajouter les huit valeurs à la liste exhaustive de l'enum (début du fichier) ; un test des
    libellés exacts de « Contrats produits » et un test de `logKind` (`BACKUP_REQUESTED` → `creation`,
    `BACKUP_DOWNLOADED` → `acces`, `BACKUP_DELETED` → `suppression`, `BACKUP_SETTINGS_UPDATED`/`SITE_PAGE_UPDATED`/
    `MAINTENANCE_UPDATED` → `modification`, `BACKUP_FTP_TESTED`/`BACKUP_FAILED` → `systeme`).
  - `messages-backups.test.ts` : `backupFailedMessage({ trigger: "AUTO", attempts: 2 })` et `MANUAL` / `attempts: 1` :
    titre, corps (mots « automatique » / « manuelle », nombre de tentatives), `href` `/platform/backups`,
    `primaryLabel`, `anchor` présent dans le corps, `links` vide ; le corps ne contient pas « null ».
  Lancer les deux fichiers → échecs attendus.
- [ ] **Étape 2** : `activity-labels.ts` : huit entrées de `DESCRIPTIONS` ; dans `logKind`, `BACKUP_REQUESTED` dans la liste
  « creation » et `BACKUP_DOWNLOADED` dans celle « acces » (les autres suivent les suffixes existants ou le repli).
  `messages.ts` : `backupFailedMessage` à côté de `emailFailedMessage`, mêmes conventions (`NotificationContent`,
  `anchor` sous-chaîne exacte du corps).
- [ ] **Étape 3** : `make test-cible T="src/lib/__tests__/activity-labels.test.ts src/lib/notifications/__tests__/messages-backups.test.ts src/lib/notifications/__tests__/messages.test.ts src/lib/notifications/__tests__/notify.test.ts"`
  vert ; cocher l'Avancement ; commit (`feat(notifications): libelles et message d'echec de sauvegarde`).

---

### Tâche 4 : extraction du moteur de la matrice de permissions

**Fichiers :**
- Créer : `src/app/api/platform/__tests__/permission-matrix.shared.ts`
- Modifier : `src/app/api/platform/__tests__/permission-matrix.test.ts`
- Test : `src/app/api/platform/__tests__/permission-matrix.test.ts` (premier consommateur du module partagé)

**Interfaces :**
- Consomme : `@/test/factories` (`makeStaff`, `makeUser`), `@/lib/with-staff-auth`, `@/lib/permissions`.
- Produit : `GROUPS`, `StaffKey`, `Method`, `Handler`, `Row`, `runMatrix(rows)` (contrat « Matrice »).

- [ ] **Étape 1** : avant tout déplacement, lancer `make test-cible T=src/app/api/platform/__tests__/permission-matrix.test.ts`
  (**vert**) et noter le nombre de tests : c'est la référence. Réfactoration pure : ce test existant est la preuve ;
  aucun nouveau test n'est nécessaire (les consommateurs des lots suivants ajoutent leurs lignes).
- [ ] **Étape 2** : créer `permission-matrix.shared.ts` en déplaçant, sans changer leur logique : `vi.setConfig`, le
  `vi.mock("next-auth", …)` (et l'import de `getServerSession`), les types `StaffKey`, `Method`, `Handler`, `Row`, la
  constante `GROUPS` (et ses tableaux), les fonctions `request` et `session`, et le `describe` entier sous
  `export function runMatrix(rows: Row[]): void`. Un commentaire d'en-tête en français documente l'usage (une ligne =
  un handler ; un fichier de matrice par lot ; appeler `runMatrix`). Dans `permission-matrix.test.ts` : ne garder que
  `ROWS` (y compris la ligne d'auto-contrôle avec `withStaffAuth`) et l'appel `runMatrix(ROWS)`, importer `GROUPS`,
  `runMatrix`, `type Handler`, `type Row` du module partagé. Supprimer l'`export const GROUPS` du fichier de test (plus
  aucun lot ne l'importe : le contrat est désormais le module partagé).
- [ ] **Étape 3** : relancer le test : **même nombre de tests**, tout vert. Si le `vi.mock("next-auth")` placé dans le
  module partagé n'est pas appliqué (réponses 500 ou session réelle au lieu de 401/403), **ne pas contourner** : le
  déclarer en tête de `permission-matrix.test.ts` **et** dire, dans le commentaire d'en-tête du module partagé et dans
  l'issue, que chaque `permission-matrix-<lot>.test.ts` doit répéter
  `vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));` (les lots suivants lisent ce contrat). `make typecheck`
  vert ; cocher l'Avancement ; commit (`refactor(tests): moteur partage de la matrice de permissions`).

---

### Tâche 5 : menus, retrait de « Documentation » et entrées « Sauvegardes » et « Pages »

**Fichiers :**
- Modifier : `src/components/staff/StaffShell.tsx`, `src/components/admin/org-nav.ts`, `src/components/event/event-nav.ts`,
  `src/components/public/AccountNav.tsx`, `src/lib/permissions/__tests__/catalog-usage.test.ts` (retrait de deux clés de
  `DYNAMIC_KEYS`)
- Test : `src/components/staff/__tests__/StaffShell.test.tsx`, `src/components/admin/__tests__/org-nav.test.ts`,
  `src/components/admin/__tests__/OrgShell.test.tsx`, `src/components/event/__tests__/event-nav.test.ts`,
  `src/components/event/__tests__/EventShell.test.tsx`, `src/components/public/__tests__/AccountNav.test.tsx`,
  `src/components/layout/__tests__/space-shells.test.tsx`

**Interfaces :**
- Consomme : permissions `backups.read` et `site_pages.read` (tâche 2) ; icônes existantes `hard-drive` et `file`.
- Produit : menus du contrat « Menus ».

- [ ] **Étape 1** : mettre les tests à jour (rouges) :
  - `StaffShell.test.tsx` : l'Imprimeur voit tableau de bord, notifications, puis Impression (plus de
    `/platform/docs`) ; un test que `SUPER_ADMIN` voit `/platform/backups` et `/platform/pages`, placés entre
    `/platform/settings` et `/platform/activity` ; qu'aucun autre rôle système (`STAFF_ADMIN`, `STAFF_SUPPORT`,
    `STAFF_PRINTER`, `STAFF_OBSERVER`) ne les voit ; qu'aucune entrée `/platform/docs` n'existe ; un menu construit avec
    `new Set(["platform.access", "backups.read"])` contient « Sauvegardes » sous le groupe « Plateforme » (le groupe
    apparaît alors que « Paramètres » est absent).
  - `org-nav.test.ts` et `OrgShell.test.tsx` : retirer « Documentation » des listes attendues (OWNER, AUDITOR, AGENT) ;
    ajouter l'assertion `not.toContain("Documentation")`.
  - `event-nav.test.ts` et `EventShell.test.tsx` : idem pour PRINTER, VIEWER, ADMIN, OPERATOR.
  - `AccountNav.test.tsx` : remplacer le test « ajoute l'entrée Documentation » par un test que ni `/account/docs` ni le
    mot « Documentation » n'apparaissent.
  - `space-shells.test.tsx` : dans « ancrage de la documentation », ne plus attendre `href="/platform/docs"`,
    `/org/o1/docs`, `/event/e1/docs` (assertion inverse : absents) ; garder les assertions « bouton d'aide avant la
    cloche ».
  Lancer `make test-cible T="src/components src/lib/permissions/__tests__/catalog-usage.test.ts"` → échecs attendus.
- [ ] **Étape 2** : `StaffShell.tsx` : supprimer la ligne `/platform/docs` ; ajouter dans le groupe « Plateforme », entre
  « Paramètres » et « Journal » : `link("backups.read", { href: "/platform/backups", label: "Sauvegardes", icon: "hard-drive" })`
  puis `link("site_pages.read", { href: "/platform/pages", label: "Pages", icon: "file" })`. `org-nav.ts` : supprimer
  l'entrée `/docs`. `event-nav.ts` : idem (conserver `anyOf: []` pour Notifications). `AccountNav.tsx` : supprimer
  l'élément `/account/docs`. `catalog-usage.test.ts` : retirer `backups.read` et `site_pages.read` de `DYNAMIC_KEYS` (elles
  sont désormais citées par `StaffShell.tsx`), mettre le commentaire à jour.
- [ ] **Étape 3** : mêmes tests, **verts** ; `make typecheck` vert ; cocher l'Avancement ; commit
  (`feat(menus): sauvegardes et pages, retrait du lien documentation`).

---

### Tâche 6 : lien « Voir le site » dans les quatre espaces

**Fichiers :**
- Créer : `src/components/layout/ViewSiteLink.tsx`, `src/components/layout/__tests__/ViewSiteLink.test.tsx`
- Modifier : `src/components/staff/StaffShell.tsx`, `src/components/admin/OrgShell.tsx`, `src/components/event/EventShell.tsx`,
  `src/app/account/layout.tsx`, `src/components/layout/__tests__/space-shells.test.tsx`
- Test : `src/components/layout/__tests__/ViewSiteLink.test.tsx`, `src/components/layout/__tests__/space-shells.test.tsx`

**Interfaces :**
- Consomme : `next/link`, `Icon` de `@/components/ui/Icon` (icône `external-link`).
- Produit : `ViewSiteLink` (sans props obligatoires) rendant `<a href="/">` avec nom accessible « Voir le site » ;
  libellé visible à partir de `sm`, icône seule en dessous (le nom accessible reste porté par `aria-label` et `title`).

- [ ] **Étape 1** : tests (rouges) : `ViewSiteLink.test.tsx` (`renderToStaticMarkup`) : `href="/"`, `aria-label="Voir le
  site"`, texte « Voir le site » dans un `span` `hidden sm:inline`, aucune cible `_blank` (même onglet : « Mon espace »
  ramène à l'espace). `space-shells.test.tsx` : un test par shell (`StaffShell`, `OrgShell`, `EventShell`) que le HTML
  contient `aria-label="Voir le site"` et que ce lien précède l'avatar dans l'en-tête et suit la cloche.
  Lancer → échecs attendus (composant absent).
- [ ] **Étape 2** : créer `ViewSiteLink.tsx` (Server Component, `Link` vers `/`, classes cohérentes avec les liens
  d'en-tête : `inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-slate-600 transition-colors
  hover:text-navy`). Le placer juste avant `UserAvatar` (et, pour `StaffShell`, avant le nom de l'utilisateur) dans
  l'en-tête de `StaffShell`, `OrgShell`, `EventShell` et de `src/app/account/layout.tsx` (entre la cloche et l'avatar).
  Ne rien changer d'autre dans ces fichiers.
- [ ] **Étape 3** : tests verts ; `make typecheck` verts ; contrôle visuel des quatre en-têtes à 360, 1024 et 1280 px
  (rien ne déborde sous `sm` : seule l'icône apparaît) ; cocher l'Avancement ; commit
  (`feat(menus): lien voir le site dans les espaces connectes`).

---

### Tâche 7 : documentation (architecture, rôles et permissions, docs de page)

**Fichiers :**
- Modifier : `docs/v4/architecture.md`, `docs/v4/features/roles-permissions.md`, `src/content/page-docs/account/index.md`,
  `src/content/page-docs/event/index.md`, `src/content/page-docs/index.generated.ts`,
  `src/content/page-docs/manifest.generated.ts` (régénérés)
- Test : `make docs-check`

**Interfaces :**
- Consomme : les tâches 2, 5 et 6 (comptes, menus).
- Produit : docs à jour.

- [ ] **Étape 1** : `make docs-check` : relever les docs listées obsolètes ou manquantes. Attendu : `account/index` et
  `event/index` (sources modifiées). Une autre doc listée → s'arrêter et signaler.
- [ ] **Étape 2** : `docs/v4/features/roles-permissions.md` : catalogue de **103** permissions (61 plateforme, 18
  organisation, 20 évènement, 4 participant) ; une courte liste des cinq clés nouvelles (`backups.read`,
  `backups.manage`, `site_pages.read`, `site_pages.update`, `settings.maintenance.update`), « `SUPER_ADMIN` seul »,
  renvoi vers la spec 46. `docs/v4/architecture.md` : mention des cinq permissions dans la section RBAC ; mention du
  moteur de matrice partagé (`permission-matrix.shared.ts`, un fichier `permission-matrix-<lot>.test.ts` par lot) ;
  menu plateforme (« Sauvegardes », « Pages », plus de lien « Documentation ») ; lien « Voir le site ». Rien sur le
  worker ni la maintenance (autres lots).
- [ ] **Étape 3** : `src/content/page-docs/account/index.md` : section « Navigation de l'espace » corrigée (le bandeau donne
  accès à **Mes inscriptions**, **Profil**, **Notifications**, puis à **Voir le site**, la cloche, le « ? » et **Se
  déconnecter** ; plus de « Documentation » dans le bandeau ; la doc complète reste atteinte par « Toute la
  documentation » en pied du panneau). `src/content/page-docs/event/index.md` : relire ; mentionner « Voir le site » seulement
  si le texte décrit l'en-tête ou le menu, sinon laisser le corps tel quel (re-tampon seul). Libellés exacts de
  l'interface, vouvoiement, accents.
- [ ] **Étape 4** : `make generate PAGES="account/index event/index"` puis `make check-generated` (= `make docs-check`) :
  vert. Cocher l'Avancement ; commit (`docs: permissions, menus et docs de page du socle`).

---

### Tâche 8 : e2e, menus et « Voir le site »

**Fichiers :**
- Modifier : `e2e/transverse/roles-socle.spec.ts`, `e2e/org/permissions-nav.spec.ts`, `e2e/event/permissions-nav.spec.ts`,
  `e2e/transverse/page-docs.spec.ts` (seulement si une assertion est rouge)
- Test : ces specs (aides `e2e/helpers/auth.ts`, `e2e/helpers/db.ts` en lecture seule : `createTestStaff`,
  `createTestOrgWithOwner`, `createTestEvent`, `createTestEventMember`, `createTestUser`, `loginAs`, `loginAsStaff`).

**Interfaces :**
- Consomme : menus et `ViewSiteLink` des tâches 5 et 6. Les pages `/platform/backups` et `/platform/pages` n'existent
  pas encore : les specs ne font que constater la **présence du lien** (jamais de clic dessus). « Voir le site » : tester
  l'attribut `href="/"`, pas la navigation (l'accueil redirige encore un connecté tant que le lot `site-public` n'est pas
  fusionné).
- Produit : couverture e2e du lot.

- [ ] **Étape 1** : `roles-socle.spec.ts` : (a) remplacer le test de l'OWNER « la Documentation mène à la liste des docs »
  par : aucune entrée « Documentation » dans le menu latéral, puis `page.goto(/org/{id}/docs)` affiche le titre
  « Documentation » ; (b) nouveau test : un `SUPER_ADMIN` voit les liens « Sauvegardes » (`/platform/backups`) et
  « Pages » (`/platform/pages`) dans le menu et pas « Documentation » ; un `STAFF_ADMIN` ne les voit pas ; (c) nouveau
  test : le lien « Voir le site » (`href="/"`) est présent dans l'en-tête plateforme, organisation, évènement et compte.
  `org/permissions-nav.spec.ts` et `event/permissions-nav.spec.ts` : une assertion `nav(page, "Documentation")` à zéro
  occurrence dans un test existant de chaque fichier (MANAGER ; PRINTER).
- [ ] **Étape 2** : lancer les specs touchées : `make e2e-fixtures` puis
  `make test-e2e FILE="e2e/transverse/roles-socle.spec.ts e2e/org/permissions-nav.spec.ts e2e/event/permissions-nav.spec.ts e2e/transverse/page-docs.spec.ts"`
  (avec le jeton e2e du superviseur) ; tout vert. `page-docs.spec.ts` doit rester vert **sans** modification (son lien
  « Documentation » est celui du fil d'Ariane des articles) ; sinon l'adapter. Un échec e2e instable : diagnostiquer la
  cause (jamais de `retry`) ; signaler si extérieur au lot. Cocher l'Avancement ; commit
  (`test(e2e): menus sans documentation, sauvegardes et pages, voir le site`).

---

### Tâche 9 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/permissions/__tests__ src/lib/__tests__/schema-sauvegardes-site-public.test.ts src/lib/__tests__/activity-labels.test.ts src/lib/notifications/__tests__ src/app/api/platform/__tests__/permission-matrix.test.ts src/components"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié (fichier transversal modifié :
  la suite complète tourne ; elle doit être verte).
- [ ] `make check-generated` et `make migrations-check` verts.
- [ ] e2e du lot (`make e2e-fixtures`, puis `make e2e-cible BASE=feature/sauvegardes-site-public`), avec le jeton e2e du
  superviseur.
- [ ] Périmètre : `make devteam-perimetre LOT=socle PLAN=docs/v4/plans/sauvegardes-site-public/1-socle.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler (dont :
  si le `vi.mock("next-auth")` du module partagé de matrice n'a pas pu rester dans `permission-matrix.shared.ts`, le dire
  noir sur blanc : les lots suivants en dépendent).
