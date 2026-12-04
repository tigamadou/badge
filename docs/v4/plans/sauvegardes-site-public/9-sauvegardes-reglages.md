# Sauvegardes : réglages FTP, planification et test de connexion — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : le super-admin ouvre `/platform/backups`, y règle le serveur FTP (bloc 1) et la planification (bloc 2),
teste la connexion sur les réglages enregistrés, et voit la date de la prochaine exécution en heure du Bénin. Le lot
produit aussi le contrat « Réglages » (lecture des réglages, client FTP, calcul d'échéance) consommé par
`sauvegardes-execution` et `sauvegardes-ecran`.

**Architecture** : trois modules de `src/lib/backups/` sans état global autre que l'injection de test : `settings.ts`
(lecture, vue publique sans secret, écriture, mémorisation du test), `schedule.ts` (calcul pur, fuseau fixe), `ftp.ts`
(client `basic-ftp` derrière l'interface `BackupFtp`, fabrique remplaçable par un faux comme `overrideExporter` de
`src/lib/renderer.ts`). Deux routes `withStaffAuth` calquées sur celles du SMTP (`src/app/api/platform/settings/route.ts`,
`test-smtp/route.ts`). Une page serveur `/platform/backups` qui assemble des cartes indépendantes (une par bloc) pour
que le lot `sauvegardes-ecran` n'ait qu'à en ajouter une.

**Stack** : Next.js 16 (App Router), React 19, Prisma 6 / MySQL 8, `basic-ftp` (installé par `sauvegardes-infra`),
zod, Vitest 4, Playwright.

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot 9 sur 11.

## Signalements au coordinateur

- **Contrat « Réglages » : types de retour précisés** (la spec 9.3 ne les donne pas pour `nextRunAt` et `periodStart`).
  Ce plan fixe, à écrire à la lettre (consommateurs : `sauvegardes-execution`, `sauvegardes-ecran`) :
  ```ts
  // src/lib/backups/settings.ts
  export type BackupSettingsRow = BackupSettings; // type Prisma du modèle du socle
  export function getBackupSettings(): Promise<BackupSettingsRow | null>; // avec ftpPassword ; null si la ligne n'existe pas
  export function isFtpConfigured(settings: BackupSettingsRow | null): boolean; // hôte, utilisateur et mot de passe non vides

  // src/lib/backups/ftp.ts
  export interface BackupFtp {
    upload(name: string, readable: Readable): Promise<number>; // octets réellement envoyés
    size(name: string): Promise<number | null>; // null si le fichier n'existe pas
    download(name: string): Promise<Readable>;
    remove(name: string): Promise<void>; // fichier absent : ne lève pas
    check(): Promise<void>; // fichier témoin écrit, relu en taille, supprimé ; lève BackupFtpError
    close(): Promise<void>;
  }
  export function connectBackupFtp(settings: BackupSettingsRow): Promise<BackupFtp>; // connecte, authentifie, se place dans ftpDirectory (créé si absent) ; lève BackupFtpError

  // src/lib/backups/schedule.ts  (heure du Bénin, UTC+1 fixe, sans heure d'été)
  export type ScheduleInput = Pick<BackupSettingsRow, "frequency" | "hour" | "weekday" | "dayOfMonth">;
  export function nextRunAt(settings: ScheduleInput, now: Date): Date | null; // première échéance strictement après `now` ; null si DISABLED
  export function periodStart(settings: ScheduleInput, now: Date): Date | null; // dernière échéance <= `now` ; null si DISABLED
  ```
  Règle d'usage pour `sauvegardes-execution` : une sauvegarde `AUTO` est due quand `periodStart` n'est pas `null` et
  qu'aucune sauvegarde `AUTO` n'a `createdAt >= periodStart`. `nextRunAt` et `periodStart` sont consécutives :
  `periodStart(now) <= now < nextRunAt(now)`.
- **Faux FTP officiel des trois lots de sauvegarde** (spec 9.5 : pas de second faux client), signatures à la lettre :
  ```ts
  // src/lib/backups/ftp.ts
  export function overrideBackupFtp(factory: ((settings: BackupSettingsRow) => Promise<BackupFtp>) | null): void; // tests uniquement ; null rétablit le vrai client
  // src/test/factories-backups.ts
  export type FakeBackupFtp = BackupFtp & {
    files: Map<string, Buffer>; // contenu distant en mémoire
    calls: { upload: string[]; size: string[]; download: string[]; remove: string[]; check: number; close: number };
  };
  export type FakeBackupFtpOptions = {
    files?: Record<string, Buffer | string>;
    failOn?: Partial<Record<"connect" | "upload" | "size" | "download" | "remove" | "check", Error>>; // erreur levée par l'opération
    sizeOverride?: number | null; // taille renvoyée par size() (simule une archive tronquée)
  };
  export function makeFakeBackupFtp(opts?: FakeBackupFtpOptions): FakeBackupFtp;
  ```
  Usage : `overrideBackupFtp(async () => fake)` ; `failOn.connect` fait lever la fabrique elle-même.
- **Hypothèses sur le schéma du socle, à confirmer à la tâche 1** (le plan du socle n'existe pas encore) : `weekday` est
  un entier **ISO 1 (lundi) à 7 (dimanche)** (confirmé en 9.5) ; la ligne unique `BackupSettings` a l'id `"singleton"` ; les champs ont les
  défauts de la spec (`ftpPort` 21, `ftpSecure` true, `retention` 7, `frequency` `DISABLED`). Si le schéma fusionné
  diffère (weekday 0-6, champs nullables), ce plan est corrigé avant de coder, jamais le schéma (lecture seule).
- **`src/test-setup.ts`** : le vidage de `Backup`, `BackupSettings` et `SitePage` est géré par `socle` (spec 9.5) ; ce lot
  n'ajoute aucune remise à zéro locale (les `beforeEach` `prisma.backupSettings.deleteMany()` cités plus bas sont
  facultatifs et seulement conservés s'ils ne gênent pas).
- Aucun fichier d'un autre lot n'est modifié. Le lot ne contient pas deux sous-ensembles indépendants à scinder :
  `schedule.ts` et `ftp.ts` sont deux modules sans lien, mais ils se rejoignent dans les routes et la page ; la taille
  (9 tâches) reste raisonnable.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-sauvegardes-reglages` · **Base** : `feature/sauvegardes-site-public` ·
  **Profil** : complet
- **Dépendances** : `socle` et `sauvegardes-infra` (lots qui doivent être fusionnés dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : 🟡 en cours · Prochaine tâche : 8

- [x] **Tâche 1** Contrat amont, fabriques et calcul d'échéance (`schedule.ts`) · `feature/sauvegardes-site-public-sauvegardes-reglages`
  - [x] Vérifier le schéma, les permissions, la matrice et l'infra fusionnés contre les hypothèses du plan
  - [x] `src/test/factories-backups.ts` (`makeBackupSettings`)
  - [x] `schedule.ts` : `nextRunAt`, `periodStart`, `formatBeninDateTime`, tests
- [x] **Tâche 2** Lecture, vue publique et écriture des réglages (`settings.ts`)
- [x] **Tâche 3** Client FTP (`ftp.ts`) et faux client
- [x] **Tâche 4** Route `GET` / `PATCH /api/platform/backups/settings`
- [x] **Tâche 5** Route `POST /api/platform/backups/test-ftp` et matrice de permissions
- [x] **Tâche 6** Page `/platform/backups` : blocs 1 et 2
- [x] **Tâche 7** Doc de page et `make generate`
- [ ] **Tâche 8** e2e et contrôle visuel
- [ ] **Tâche 9** Vérification du lot

> Reprise : (vide) Ajout au faux FTP : helper `fakeBackupFtpFactory(fake)` (fait lever `failOn.connect`) et champ `failOn` exposé sur le faux. Schéma vérifié : weekday et dayOfMonth non nullables (défaut 1), hour défaut 2, id singleton ; permissions et libellés d'audit présents ; basic-ftp installé ; FTP de test = FTP simple (pas de FTPS), dossier distant /badge-<lot>.

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/lib/backups/settings.ts` [nouveau]
- `src/lib/backups/ftp.ts` [nouveau]
- `src/lib/backups/schedule.ts` [nouveau]
- `src/lib/backups/__tests__/settings*.test.ts` [nouveau] (tests de `settings.ts`)
- `src/lib/backups/__tests__/ftp*.test.ts` [nouveau] (tests de `ftp.ts`)
- `src/lib/backups/__tests__/schedule*.test.ts` [nouveau] (tests de `schedule.ts`)
- `src/app/api/platform/backups/settings/**` [nouveau] (route et ses tests `__tests__`)
- `src/app/api/platform/backups/test-ftp/**` [nouveau] (route et ses tests `__tests__`)
- `src/app/api/platform/__tests__/permission-matrix-sauvegardes-reglages.test.ts` [nouveau]
- `src/app/platform/backups/**` [nouveau] (repris ensuite par `sauvegardes-ecran`)
- `src/components/staff/backups/**` [nouveau] (repris ensuite par `sauvegardes-ecran`)
- `src/content/page-docs/platform/backups.md` [nouveau] (repris ensuite par `sauvegardes-ecran`)
- `src/test/factories-backups.ts` [nouveau] (repris ensuite par `sauvegardes-ecran`)
- `e2e/platform/backups.spec.ts` [nouveau] (repris ensuite par `sauvegardes-ecran`)
- `e2e/helpers/backups.ts` [nouveau] (repris ensuite par `sauvegardes-ecran`)
- `src/content/page-docs/index.generated.ts` (régénéré par `make generate`, jamais édité à la main)
- `src/content/page-docs/manifest.generated.ts` (idem)
- `docs/v4/plans/sauvegardes-site-public/9-sauvegardes-reglages.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `prisma/schema.prisma`, `prisma/migrations/**`, `src/lib/permissions/**` (lot `socle`).
- `src/lib/activity-labels.ts`, `src/lib/notifications/**`, `src/components/staff/StaffShell.tsx` (menus : lot `socle`).
- `src/app/api/platform/__tests__/permission-matrix.test.ts` et `permission-matrix.shared.ts` (moteur de la matrice :
  lot `socle`).
- `Dockerfile`, `docker-compose.dev.yml`, `docker-compose.agent.yml`, `.github/workflows/ci.yml`, `package.json`,
  `yarn.lock`, `docs/v4/installation.md` (lot `sauvegardes-infra`).
- `src/test/factories.ts`, `e2e/helpers/db.ts`, `src/test-setup.ts` (lecture seule pour tous).
- `src/app/api/platform/settings/**`, `src/components/staff/PlatformSettingsForm.tsx`,
  `src/components/staff/TestSmtpForm.tsx`, `src/lib/settings.ts` (modèle à imiter, jamais modifié).
- Fichiers des lots `sauvegardes-execution` et `sauvegardes-ecran` : `src/lib/backups/backups.ts`, `run-backup.ts`,
  `dump.ts`, `archive.ts`, `retention.ts`, `list.ts`, `src/app/api/platform/backups/route.ts`,
  `src/app/api/platform/backups/[backupId]/**`, `src/lib/jobs/**`, `src/worker/**`.
- La spec et les plans des autres lots.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `badge_<lot>_test` dédiée (jamais la base de dev),
**aucun mock de la base ni de Prisma**, données par fabriques (`src/test/factories.ts` pour les utilisateurs,
`src/test/factories-backups.ts` pour les réglages ; `@faker-js/faker`), ne jamais modifier le code de production pour
faire passer un test (s'arrêter et le signaler), couverture 100 % sur `src/lib/**` et `src/app/api/**`. Au minimum :
aucun mock de la base ni de l'ORM ; couverture de 100 % du code modifié ; pas de `retry` ni de contournement pour
masquer une instabilité ; toutes les commandes passent par `make`.

Contraintes propres au lot :
- **Le serveur FTP est un service externe** : les tests unitaires et d'intégration de routes injectent un faux client
  (jamais de connexion réseau, jamais de mock de Prisma) ; seul l'e2e parle au vrai serveur `ftp` de la stack
  (hôte `ftp`, port 21, `badge` / `badge`, dossier distant propre à l'environnement).
- **Aucun secret dans une sortie** : le mot de passe FTP n'est ni renvoyé par une API (`ftpPasswordSet: boolean`
  seulement), ni écrit dans le journal d'audit, ni contenu dans un message d'erreur (stocké, renvoyé ou journalisé).
- **Aucun code mort** : le seuil de 100 % interdit les branches inatteignables ; selon la nullabilité réelle de
  `weekday` et `dayOfMonth` dans le schéma du socle, n'écrire que les branches possibles.
- Heure du Bénin : `Africa/Porto-Novo` est UTC+1 toute l'année, sans heure d'été : le calcul utilise un décalage fixe
  de 1 h (aucune dépendance de fuseau), les tests couvrent le passage de minuit, de semaine, de mois et d'année.
- Libellés d'interface en français avec accents ; code et identifiants en anglais ; commentaires en français.
- Rien ne se déploie ; aucune commande serveur ; aucun fichier d'infrastructure modifié.

## Points de revue

1. Aucune réponse d'API, aucun audit, aucun `lastCheckError`, aucun message d'erreur ne contient le mot de passe FTP
   (tests qui cherchent la valeur dans le JSON de chaque réponse, dans `ActivityLog.details` et dans la ligne
   `BackupSettings.lastCheckError`).
2. `PATCH` : chaîne vide pour `ftpPassword` = valeur conservée ; tout changement de champ de connexion (hôte, port,
   FTPS, utilisateur, mot de passe, dossier) efface le résultat du dernier test (le test porte sur les réglages
   **enregistrés**) ; aucune écriture partielle en cas de validation invalide.
3. Le test de connexion couvre dans l'ordre : connexion, authentification, dossier, fichier témoin écrit, relu en
   taille puis supprimé ; le témoin est supprimé même si une étape intermédiaire échoue.
4. `ftpSecure` vaut `true` par défaut ; l'avertissement « données en clair » apparaît tant qu'il est désactivé (page et
   formulaire, avant même l'enregistrement).
5. `nextRunAt` et `periodStart` : cohérence `periodStart <= now < nextRunAt`, bornes à l'instant exact de l'échéance,
   `DISABLED` = `null` ; l'écran nomme le fuseau (« heure du Bénin »).
6. Les routes protègent : lecture `backups.read`, écriture et test `backups.manage` ; matrice : `SUPER_ADMIN` seul.
7. La page est structurée en cartes indépendantes (`FtpSettingsCard`, `ScheduleCard`) ; le lot `sauvegardes-ecran`
   ajoute une carte sans toucher aux deux premières.
8. La doc de page est à jour et `make docs-check` est vert ; fichiers `*.generated.ts` produits par `make generate`,
   jamais à la main.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : contrat amont, fabriques et calcul d'échéance

**Fichiers :**
- Créer : `src/lib/backups/schedule.ts`, `src/test/factories-backups.ts`
- Test : `src/lib/backups/__tests__/schedule.test.ts`

**Interfaces :**
- Consomme : modèle `BackupSettings` et enum `BackupFrequency` du socle (client Prisma généré) ; permissions
  `backups.read` / `backups.manage` ; `runMatrix`, `GROUPS`, `Row` de `permission-matrix.shared.ts` ; service `ftp`,
  dépendance `basic-ftp` de l'infra.
- Produit : `nextRunAt`, `periodStart`, `ScheduleInput` (voir « Signalements ») ; `formatBeninDateTime(date: Date): string`
  (ex. `5 décembre 2026 à 02:00`, `Intl` avec `timeZone: "Africa/Porto-Novo"`, `fr-FR`) ; `BENIN_UTC_OFFSET_MS`
  (3 600 000) ; fabrique `makeBackupSettings(data?: Partial<Prisma.BackupSettingsUncheckedCreateInput>)` qui écrit la
  ligne `id: "singleton"` (remplace la ligne existante) dans la vraie base de test, avec un hôte, un utilisateur, un mot
  de passe et un dossier valeurs faker préfixés, `ftpSecure: true`.

- [ ] **Étape 1** : vérifier contre le code fusionné (lecture seule) et corriger ce plan si un point diffère :
  `prisma/schema.prisma` (modèle `BackupSettings`, id `"singleton"`, types et nullabilité de `weekday`, `dayOfMonth`,
  `hour`, défauts), `src/lib/permissions/catalog.ts` (`backups.read`, `backups.manage`), `permission-matrix.shared.ts`
  (signature de `runMatrix`, forme d'une `Row`), `package.json` (`basic-ftp`), `docker-compose.dev.yml` et
  `docker-compose.agent.yml` (service `ftp`, dossier distant de l'agent, FTPS actif ou non sur le serveur de
  développement), `src/lib/activity-labels.ts` (`BACKUP_SETTINGS_UPDATED`, `BACKUP_FTP_TESTED`). Noter les écarts
  dans `> Reprise :`.
- [ ] **Étape 2** : écrire `src/lib/backups/__tests__/schedule.test.ts`, le voir échouer. Cas (instants en UTC,
  échéances en heure du Bénin = UTC + 1 h) :
  - `DISABLED` → `nextRunAt` et `periodStart` valent `null` ;
  - `DAILY` à 2 h : à 00:30 UTC (= 01:30 Bénin) la prochaine échéance est le jour même 02:00 Bénin (01:00 UTC) ; à
    l'instant exact de l'échéance, `periodStart` = l'échéance et `nextRunAt` = le lendemain ; à 23:30 UTC la prochaine
    est le lendemain ; heure 0 (= 23:00 UTC la veille) ;
  - `WEEKLY` (jour ISO 1-7) : même jour avant l'heure, même jour après l'heure (+7 jours), dimanche (7), passage de
    semaine ; `periodStart` remonte à la semaine précédente quand le jour n'est pas encore atteint ;
  - `MONTHLY` (jour 1-28) : jour 28, jour 1, passage de mois et d'année (décembre → janvier), `periodStart` du mois
    précédent avant l'échéance du mois courant, février ;
  - propriété : pour une grille d'instants et chaque périodicité, `periodStart(now) <= now < nextRunAt(now)` et
    `nextRunAt(periodStart(now)) > periodStart(now)` ;
  - `formatBeninDateTime(new Date("2026-12-04T23:30:00Z"))` → date du 5 décembre à 00:30 (fuseau du Bénin).
- [ ] **Étape 3** : implémenter `schedule.ts` : on travaille sur « l'heure murale du Bénin » en décalant `now` de
  `BENIN_UTC_OFFSET_MS`, on calcule l'échéance avec `Date.UTC` sur ces champs, puis on retire le décalage. Pas de
  bibliothèque de fuseau, pas d'état. Écrire aussi `makeBackupSettings` dans `src/test/factories-backups.ts` (en-tête
  de fichier : fabriques du lot sauvegardes, écrivent dans la vraie base de test ; fichier repris par
  `sauvegardes-ecran`).
- [ ] **Étape 4** : `make test-cible T=src/lib/backups/__tests__/schedule.test.ts`, tout vert, 100 % de `schedule.ts` ;
  cocher l'Avancement ; commit d'une ligne (`feat: calcul d'echeance des sauvegardes en heure du Benin`).

---

### Tâche 2 : lecture, vue publique et écriture des réglages

**Fichiers :**
- Créer : `src/lib/backups/settings.ts`
- Test : `src/lib/backups/__tests__/settings.test.ts`

**Interfaces :**
- Consomme : `prisma`, fabrique `makeBackupSettings`, `nextRunAt` (tâche 1).
- Produit (contrat, signatures de « Signalements ») :
  - `getBackupSettings()` et `isFtpConfigured(settings)` ;
  - `ensureBackupSettings(): Promise<BackupSettingsRow>` (upsert de la ligne `singleton` aux défauts du schéma) ;
  - `type PublicBackupSettings = { ftpHost: string; ftpPort: number; ftpSecure: boolean; ftpUser: string; ftpPasswordSet: boolean; ftpDirectory: string; ftpConfigured: boolean; frequency: BackupFrequency; hour: number; weekday: number | null; dayOfMonth: number | null; retention: number; lastCheckAt: string | null; lastCheckOk: boolean | null; lastCheckError: string | null; nextRunAt: string | null }`
    et `toPublicBackupSettings(row: BackupSettingsRow, now?: Date): PublicBackupSettings` : **jamais** `ftpPassword`
    (ni aucune clé qui le contienne) ; `nextRunAt` en ISO (UTC) ou `null` ; ajuster `weekday` / `dayOfMonth` à la
    nullabilité réelle du schéma ;
  - `updateBackupSettings(patch: BackupSettingsPatch): Promise<{ row: BackupSettingsRow; changedFields: string[]; ftpPasswordChanged: boolean }>` :
    `ftpPassword` vide ou absent = valeur conservée ; si un champ de connexion (`ftpHost`, `ftpPort`, `ftpSecure`,
    `ftpUser`, `ftpPassword`, `ftpDirectory`) change **effectivement**, remise à `null` de `lastCheckAt`, `lastCheckOk`
    et `lastCheckError` ; `BackupSettingsPatch` = les champs de réglage optionnels (hors `lastCheck*`) ;
  - `recordFtpCheck(result: { ok: boolean; error: string | null }, now?: Date): Promise<BackupSettingsRow>` : écrit
    `lastCheckAt`, `lastCheckOk`, `lastCheckError`.

- [ ] **Étape 1** : écrire les tests, les voir échouer (vraie base de test ; `beforeEach` : `prisma.backupSettings.deleteMany()`) :
  - `getBackupSettings` : `null` sans ligne ; avec ligne, contient le mot de passe ;
  - `isFtpConfigured` : `null`, hôte vide, utilisateur vide, mot de passe vide → `false` ; les trois remplis → `true`
    (le dossier vide est admis : racine) ;
  - `toPublicBackupSettings` : `ftpPasswordSet` vrai / faux, `JSON.stringify(vue)` ne contient pas le mot de passe,
    `nextRunAt` calculé pour une périodicité active et `null` pour `DISABLED`, `lastCheckAt` en ISO ;
  - `ensureBackupSettings` : crée avec `ftpPort` 21, `ftpSecure` true, `retention` 7, `DISABLED` ; idempotent ;
  - `updateBackupSettings` : met à jour les champs fournis ; mot de passe `""` conserve l'ancien ; mot de passe
    non vide le remplace et `ftpPasswordChanged` vaut `true` ; changer l'hôte efface le résultat du test ; changer
    la `retention` ou l'heure le conserve ; renvoyer la même valeur d'hôte ne l'efface pas ; `changedFields` liste
    les clés du patch ; crée la ligne si absente ;
  - `recordFtpCheck` : succès (`ok` true, erreur `null`), échec (message mémorisé, tronqué à 500 caractères si plus long).
- [ ] **Étape 2** : implémenter `settings.ts`. Le mot de passe est stocké comme celui du SMTP (colonne texte de
  `BackupSettings`, même traitement que `PlatformSettings.smtpPassword`). Constante `LAST_CHECK_ERROR_MAX = 500`.
- [ ] **Étape 3** : `make test-cible T=src/lib/backups/__tests__/settings.test.ts`, vert, 100 % de `settings.ts` ;
  cocher l'Avancement ; commit d'une ligne (`feat: lecture et ecriture des reglages de sauvegarde`).

---

### Tâche 3 : client FTP, faux client et test de connexion

**Fichiers :**
- Créer : `src/lib/backups/ftp.ts`
- Modifier : `src/test/factories-backups.ts` (ajout de `makeFakeBackupFtp`)
- Test : `src/lib/backups/__tests__/ftp.test.ts`

**Interfaces :**
- Consomme : `basic-ftp` (`Client`, `FTPError`) ; `BackupSettingsRow` ; `isFtpConfigured`.
- Produit (signatures du contrat dans « Signalements ») :
  - `interface BackupFtp`, `connectBackupFtp(settings)` ;
  - `class BackupFtpError extends Error { readonly stage: "connect" | "auth" | "directory" | "write" }` : le message est
    **français, assaini** (voir ci-dessous) ;
  - `redactSecret(message: string, secret: string): string` : remplace chaque occurrence du secret par `***` (secret
    vide : message inchangé) ;
  - `overrideBackupFtp(factory: ((settings: BackupSettingsRow) => Promise<BackupFtp>) | null): void` : tests
    uniquement, `null` rétablit le vrai client (même rôle que `overrideExporter` de `src/lib/renderer.ts`) ;
    `connectBackupFtp` passe par la fabrique remplaçable ;
  - `checkBackupFtp(settings): Promise<{ ok: true } | { ok: false; error: string }>` : `connectBackupFtp` → `check()` →
    `close()` toujours appelé ; renvoie le message d'erreur déjà assaini, ne lève jamais ;
  - `makeFakeBackupFtp(opts?: FakeBackupFtpOptions): FakeBackupFtp` dans `factories-backups.ts` (types de « Signalements »),
    faux officiel que les lots `execution` et `ecran` réutilisent.
- Détails d'implémentation :
  - `Client` de `basic-ftp` avec délai `FTP_TIMEOUT_MS = 30_000` ; `access({ host, port, user, password, secure: ftpSecure })`
    (FTPS explicite quand `ftpSecure` ; **la vérification du certificat n'est jamais désactivée**) ; puis
    `ensureDir(ftpDirectory)` (vide = racine, le dossier est créé s'il est absent : un agent a « son » dossier) ;
  - `upload` compte les octets qui traversent un `PassThrough` compteur placé avant `uploadFrom` et renvoie le total ;
    `size` renvoie `null` quand le serveur répond « fichier absent » (code 550), relance toute autre erreur ;
    `download` renvoie un `Readable` alimenté par `downloadTo` (une seule opération à la fois sur la connexion de
    contrôle ; une erreur de transfert détruit le flux avec l'erreur) ; `remove` ignore un fichier absent ;
  - `check()` : écrit `badge-test-<horodatage>.tmp` (quelques octets), contrôle sa taille, le supprime ; le témoin est
    supprimé (au mieux) même si l'écriture ou le contrôle échoue ;
  - correspondance des erreurs : échec de connexion réseau, délai ou nom d'hôte inconnu → étape `connect`
    (« Connexion au serveur FTP impossible »), code 530 → `auth` (« Identifiant ou mot de passe refusé »), dossier
    inaccessible → `directory` (« Dossier distant inaccessible »), écriture ou suppression refusée → `write`
    (« Écriture impossible dans le dossier »), chacun suivi du détail brut **après** `redactSecret` ; échec TLS
    reconnaissable (certificat) : message qui suggère de vérifier le certificat ou de désactiver FTPS ;
  - la fabrique est appelée à chaque `connectBackupFtp` ; `close()` est idempotent.

- [ ] **Étape 1** : écrire `ftp.test.ts` avec un **faux `Client` basic-ftp** injecté (module `basic-ftp` simulé dans le
  test : c'est un service externe), les tests échouent :
  - connexion réussie : `access` reçoit l'hôte, le port, l'utilisateur, le mot de passe et `secure` du réglage ;
    `ensureDir` reçoit le dossier ; dossier vide : pas d'`ensureDir` ;
  - `upload` renvoie le nombre d'octets lus (flux de plusieurs segments) et ne dépend pas de la taille déclarée ;
  - `size` : valeur, `null` sur 550, relance sur une autre erreur ;
  - `download` : contenu relayé ; erreur du client → le flux émet l'erreur ;
  - `remove` : appelle `remove`, ignore le 550, relance les autres erreurs ;
  - `check` : écrit, relit la taille, supprime ; taille incohérente → `BackupFtpError("write")` et témoin supprimé ;
    échec de suppression du témoin → erreur `write` ;
  - erreurs de `connectBackupFtp` : réseau (`ECONNREFUSED`, délai) → `connect` ; 530 → `auth` ; échec de `ensureDir` →
    `directory` ; **le mot de passe (valeur de test unique) n'apparaît dans aucun message** même si l'erreur brute le
    contient ;
  - `redactSecret` : plusieurs occurrences, secret vide ;
  - `checkBackupFtp` : succès, échec à chaque étape (connexion, dossier, écriture), `close()` appelé dans tous les cas,
    ne lève jamais ;
  - `overrideBackupFtp` : la fabrique remplace le vrai client ; `null` le rétablit.
- [ ] **Étape 2** : implémenter `ftp.ts` et `makeFakeBackupFtp`.
- [ ] **Étape 3** : `make test-cible T=src/lib/backups/__tests__/ftp.test.ts`, vert, 100 % de `ftp.ts` ; cocher
  l'Avancement ; commit d'une ligne (`feat: client FTP des sauvegardes et test de connexion`).

---

### Tâche 4 : route `GET` / `PATCH /api/platform/backups/settings`

**Fichiers :**
- Créer : `src/app/api/platform/backups/settings/route.ts`
- Test : `src/app/api/platform/backups/settings/__tests__/route.test.ts`

**Interfaces :**
- Consomme : `withStaffAuth`, `logActivity` (`BACKUP_SETTINGS_UPDATED`), `ensureBackupSettings`,
  `updateBackupSettings`, `toPublicBackupSettings` (tâche 2).
- Produit :
  - `GET` (permission `backups.read`) → `200 { settings: PublicBackupSettings }` (crée la ligne aux défauts si absente,
    comme `GET /api/platform/settings`) ;
  - `PATCH` (permission `backups.manage`) → `200 { settings: PublicBackupSettings }` ; corps JSON **strict** (champ
    inconnu refusé) : `ftpHost` ≤ 255, `ftpPort` 1-65535, `ftpSecure` booléen, `ftpUser` ≤ 255, `ftpPassword` ≤ 255,
    `ftpDirectory` ≤ 255, `frequency` ∈ `DISABLED | DAILY | WEEKLY | MONTHLY`, `hour` entier 0-23, `weekday` entier
    1-7, `dayOfMonth` entier 1-28, `retention` entier 1-365 ; `400 VALIDATION` (avec `issues`) ; `400 NOTHING_TO_UPDATE`
    pour un corps vide ; aucune écriture si invalide ;
  - audit `BACKUP_SETTINGS_UPDATED` : `details: { changedFields, values (hors mot de passe), ftpPasswordChanged }`,
    **jamais** la valeur du mot de passe ; l'audit n'est écrit que si la requête est valide.

- [ ] **Étape 1** : écrire les tests (modèle : `src/lib/__tests__/api-platform-settings-onsite-print.test.ts`, session
  NextAuth simulée, `makeStaff`), les voir échouer :
  - sans session 401 ; `STAFF_ADMIN` 403 sur `GET` et sur `PATCH` ; `SUPER_ADMIN` 200 ;
  - `GET` : vue publique, `ftpPasswordSet` vrai, la réponse (`JSON.stringify`) ne contient pas le mot de passe, ni
    aucune clé `ftpPassword` ; ligne absente → créée aux défauts (`ftpPort` 21, `ftpSecure` true) ;
  - `PATCH` : enregistre les champs, mot de passe `""` conserve l'ancien, mot de passe fourni remplace (`ftpPasswordSet`
    reste vrai, valeur absente de la réponse), `nextRunAt` présent dans la réponse après passage à `DAILY`, `null`
    après `DISABLED` ;
  - validation : champ inconnu, port 0 et 65536, heure 24, jour de mois 29, jour de semaine 0 et 8, rétention 0,
    fréquence inconnue → 400 sans écriture ni audit ; corps vide → `NOTHING_TO_UPDATE` ; corps non JSON → 400 ;
  - audit : une ligne `BACKUP_SETTINGS_UPDATED` avec `changedFields`, `ftpPasswordChanged` ; la valeur du mot de passe
    est absente de `details` (cherchée dans le JSON de la ligne) ;
  - changer l'hôte efface `lastCheck*` ; changer la rétention le conserve.
- [ ] **Étape 2** : implémenter la route (zod `.strict()`, calquée sur `src/app/api/platform/settings/route.ts` :
  même enchaînement validation → écriture → audit → vue publique).
- [ ] **Étape 3** : `make test-cible T=src/app/api/platform/backups/settings`, vert, 100 % de la route ; cocher
  l'Avancement ; commit d'une ligne (`feat: route des reglages de sauvegarde`).

---

### Tâche 5 : route `POST /api/platform/backups/test-ftp` et matrice de permissions

**Fichiers :**
- Créer : `src/app/api/platform/backups/test-ftp/route.ts`
- Test : `src/app/api/platform/backups/test-ftp/__tests__/route.test.ts`,
  `src/app/api/platform/__tests__/permission-matrix-sauvegardes-reglages.test.ts`

**Interfaces :**
- Consomme : `getBackupSettings`, `isFtpConfigured`, `recordFtpCheck` (tâche 2) ; `checkBackupFtp`,
  `overrideBackupFtp` (tâche 3) ; `logActivity` (`BACKUP_FTP_TESTED`) ; `runMatrix`, `GROUPS`, `Row` du socle.
- Produit : `POST` (permission `backups.manage`), corps vide (ou `{}` ; tout champ → 400) :
  - réglages absents ou FTP non configuré → `409 { error: "FTP_NOT_CONFIGURED" }`, sans audit ni connexion ;
  - sinon teste les réglages **enregistrés** (jamais un corps de requête) : `200 { ok: true, checkedAt }` ou
    `200 { ok: false, error, checkedAt }` (le test a eu lieu, l'échec est un résultat, pas une erreur serveur) ;
    résultat mémorisé par `recordFtpCheck` ; audit `BACKUP_FTP_TESTED` avec `details: { ok, error? }` (message déjà
    assaini, jamais le mot de passe).

- [ ] **Étape 1** : écrire les tests, les voir échouer. Route (faux client injecté par `overrideBackupFtp`, remis à
  `null` en `afterEach`) :
  - 401 sans session, 403 pour `STAFF_ADMIN`, `SUPER_ADMIN` autorisé ;
  - 409 sans ligne et avec hôte, utilisateur ou mot de passe vide : le faux n'est jamais appelé, aucun audit ;
  - succès : `ok` true, `lastCheckAt` posée, `lastCheckOk` true, `lastCheckError` `null`, audit `ok: true` ;
  - échec à chaque étape (faux programmé : connexion, authentification, dossier, écriture) : `ok` false, message en
    français, `lastCheckOk` false, `lastCheckError` égal au message, audit `ok: false` ;
  - **secret** : un faux qui lève une erreur contenant le mot de passe : ni la réponse, ni `lastCheckError`, ni
    `ActivityLog.details` ne le contiennent (recherche de la valeur dans chacun) ;
  - corps non vide → 400 ; le faux reçoit bien les réglages enregistrés (hôte, dossier) et est fermé dans tous les cas.
  Matrice (`runMatrix`) : lignes `GET /api/platform/backups/settings` (`backups.read`, `GROUPS.SA`),
  `PATCH /api/platform/backups/settings` (`backups.manage`, `GROUPS.SA`, corps `{ "retention": 7 }`),
  `POST /api/platform/backups/test-ftp` (`backups.manage`, `GROUPS.SA` ; sans réglages FTP la route répond 409 avant
  toute connexion, ce qui prouve que la permission est passée). La matrice épingle aussi que ces deux permissions ne
  sont accordées qu'à `SUPER_ADMIN`.
- [ ] **Étape 2** : implémenter la route.
- [ ] **Étape 3** : `make test-cible T="src/app/api/platform/backups/test-ftp src/app/api/platform/__tests__/permission-matrix-sauvegardes-reglages.test.ts"`,
  vert, 100 % de la route ; cocher l'Avancement ; commit d'une ligne (`feat: route de test de connexion FTP`).

---

### Tâche 6 : page `/platform/backups`, blocs 1 et 2

**Fichiers :**
- Créer : `src/app/platform/backups/page.tsx`, `src/components/staff/backups/FtpSettingsCard.tsx`,
  `src/components/staff/backups/ScheduleCard.tsx`, `src/components/staff/backups/backups-view.ts`

**Interfaces :**
- Consomme : `requirePlatformPage("backups.read", "/platform/backups")` (`src/app/platform/page-guard.ts`),
  `ensureBackupSettings`, `toPublicBackupSettings`, `formatBeninDateTime` ; routes des tâches 4 et 5 ; composants
  `Card`/`CardHead`/`CardBody`, `Input`, `Select`, `Switch`, `Button`, `Alert`, `useAsyncAction`
  (modèle : `PlatformSettingsForm.tsx`, `TestSmtpForm.tsx`) ; entrée de menu et libellés posés par le `socle`.
- Produit : une page serveur `force-dynamic` qui calcule les droits (`canManage = permissions.has("backups.manage")`)
  et rend `<div className="space-y-6">` contenant, dans l'ordre, `FtpSettingsCard` (bloc 1), `ScheduleCard` (bloc 2),
  puis un commentaire repère `{/* Bloc 3 : sauvegardes (lot sauvegardes-ecran) */}`. `backups-view.ts` exporte la vue
  passée aux cartes : `BackupsPageData = { settings: PublicBackupSettings; nextRunLabel: string | null; lastCheckLabel: string | null; canManage: boolean }`
  (libellés de dates formatés **côté serveur** en heure du Bénin ; la vue ne contient jamais le mot de passe). Chaque
  carte reçoit ses seules données et ne dépend pas de l'autre ; `sauvegardes-ecran` ajoute `BackupsCard` sous le
  commentaire repère sans modifier les deux autres.
- Comportement :
  - **Bloc 1 « Serveur FTP »** : champs Hôte, Port, FTPS (`Switch`, activé par défaut), Utilisateur, Mot de passe
    (« rempli — saisir pour remplacer » quand `ftpPasswordSet`, jamais pré-rempli, champ vide non envoyé), Dossier
    distant ; bouton « Enregistrer » (PATCH des seuls champs du bloc) ; bouton « Tester la connexion » (POST, sans
    corps) désactivé si le bloc a des modifications non enregistrées ou si FTP n'est pas configuré, avec la mention « Le
    test porte sur les réglages enregistrés » ; statut du dernier test (« Dernier test : <date> — réussi » ou
    « — échec : <message> », « Jamais testé » sinon, effacé quand la connexion change) ; avertissement
    `Alert tone="warn"` « FTPS désactivé : les données, dont le mot de passe, transitent en clair sur le réseau. » tant
    que le commutateur est éteint (affiché dès le changement, avant l'enregistrement) ; sans `backups.manage` :
    `fieldset disabled` + `Alert` info « affichés en lecture seule », ni « Enregistrer » ni « Tester » ;
  - **Bloc 2 « Planification »** : Périodicité (Désactivée, Quotidienne, Hebdomadaire, Mensuelle), Heure (0-23,
    libellée « heure du Bénin (Africa/Porto-Novo) »), Jour de la semaine (visible si hebdomadaire), Jour du mois
    (1-28, visible si mensuelle), Rétention (« nombre de sauvegardes automatiques conservées », min 1), ligne
    « Prochaine exécution : <date> (heure du Bénin) » ou « Aucune : sauvegardes automatiques désactivées » ;
    bouton « Enregistrer » ; même lecture seule sans `backups.manage` ; la date de prochaine exécution se met à jour
    après enregistrement (`router.refresh()`) ; une périodicité active sans FTP configuré affiche une `Alert` warn
    « Aucune sauvegarde ne partira tant que le serveur FTP n'est pas configuré » ;
  - messages d'erreur des appels : `useAsyncAction` (`Response` levée, message de l'API en français) ;
  - responsive : cartes en colonne unique, grilles `sm:grid-cols-2`, aucun débordement à 360 px.
- Tests : la logique d'interface est dans les routes déjà testées et dans le e2e (tâche 8) ; ces fichiers `src/app` et
  `src/components` ne sont pas soumis au seuil de couverture.

- [ ] **Étape 1** : écrire d'abord le scénario e2e minimal de la tâche 8 (ouverture de la page, rendu des deux blocs,
  lecture seule refusée à un non-`SUPER_ADMIN`) pour qu'il échoue (page absente) ; l'étendre à la tâche 8.
- [ ] **Étape 2** : implémenter la page et les cartes ; vérifier que l'entrée de menu « Sauvegardes » du `socle` pointe
  sur `/platform/backups`.
- [ ] **Étape 3** : `make lint` et `make typecheck` verts ; la page s'ouvre dans la stack du lot ; cocher l'Avancement ;
  commit d'une ligne (`feat: page des reglages de sauvegarde`).

---

### Tâche 7 : doc de page

**Fichiers :**
- Créer : `src/content/page-docs/platform/backups.md`
- Régénérés (jamais à la main) : `src/content/page-docs/index.generated.ts`, `src/content/page-docs/manifest.generated.ts`

**Interfaces :**
- Consomme : `make docs-check` (chemin attendu et sources de la doc), page et composants de la tâche 6.
- Produit : doc de page de `/platform/backups` (blocs 1 et 2 ; le bloc 3 est ajouté par `sauvegardes-ecran`).

- [ ] **Étape 1** : constater que `make docs-check` signale la doc manquante de `platform/backups` (chemin attendu).
- [ ] **Étape 2** : rédiger le corps (français avec accents, vouvoiement, libellés exacts de l'interface, exemples
  fictifs, aucun secret) : frontmatter `route: /platform/backups`, `title: Sauvegardes`, `audience: staff` (comme
  `settings.md`), `access: backups.read` ; sections
  « À quoi sert cet écran », « Serveur FTP » (chaque champ : effet, défaut, contraintes ; mot de passe jamais
  réaffiché, champ vide = conservé ; FTPS et avertissement ; bouton « Tester la connexion » : ce qu'il vérifie, sur les
  réglages enregistrés, fichier témoin, résultat mémorisé), « Planification » (périodicité, heure du Bénin, jour,
  rétention, prochaine exécution, rien ne part sans FTP configuré), « Questions fréquentes » (pourquoi le bouton de test
  est grisé, que se passe-t-il si je change l'hôte). Les boutons d'écriture se placent entre `:::permission backups.manage`
  et `:::` seulement si l'écran les masque réellement sans cette permission (c'est le cas : vérifié dans le code de la
  tâche 6) ; pas de blocs imbriqués.
- [ ] **Étape 3** : `make generate PAGES="platform/backups"` puis `make check-generated` verts ; cocher l'Avancement ;
  commit d'une ligne (`docs: page des sauvegardes (reglages)`).

---

### Tâche 8 : e2e et contrôle visuel

**Fichiers :**
- Créer : `e2e/platform/backups.spec.ts`, `e2e/helpers/backups.ts`

**Interfaces :**
- Consomme : `createTestStaff`, `cleanupE2ETestData`, `disconnectDb` (`e2e/helpers/db.ts`), `loginAndEnter`
  (`e2e/helpers/nav.ts`) ; service `ftp` réel de la stack (hôte `ftp`, port 21, `badge` / `badge`).
- Produit : `e2e/helpers/backups.ts` : `e2eFtpSettings()` (hôte `ftp`, port 21, utilisateur et mot de passe `badge`,
  `ftpSecure: false` (FTP simple, arbitrage 9.5 ; aucune option « ignorer le certificat » n'est ajoutée au produit), dossier distant propre à l'environnement — nom dérivé
  de `AGENT_LOT` avec repli sur un nom fixe de développement, à confirmer à l'étape 1 de la tâche 1 contre les compose
  de l'infra), `resetBackupSettings()` (supprime la ligne `BackupSettings` via `getDb()`), `seedBackupSettings(data)`
  (écrit la ligne via `getDb()`) ; réutilisés par `sauvegardes-ecran`.

- [ ] **Étape 1** : écrire les scénarios, les voir échouer là où la page ou la route manque (préfixe de fixtures
  `e2e-backups-`, `afterAll` : `resetBackupSettings()`, `cleanupE2ETestData()`, `disconnectDb()`) :
  1. **accès** : `SUPER_ADMIN` voit « Sauvegardes » dans le menu « Plateforme » et ouvre `/platform/backups` (titre,
     blocs « Serveur FTP » et « Planification ») ; `STAFF_ADMIN` n'a pas l'entrée et `/platform/backups` le renvoie vers
     `/platform` ;
  2. **réglages et test réussi** : saisir les valeurs du serveur `ftp` (FTPS désactivé : l'avertissement s'affiche), « Enregistrer » → toast, la page indique le mot
     de passe « rempli » sans l'afficher (`input` vide, valeur absente du HTML de la page) ; « Tester la connexion » →
     « réussi » et date du jour ; recharger : le statut persiste ;
  3. **test en échec** : mot de passe erroné enregistré → « Tester la connexion » affiche un échec en français, **sans**
     la valeur du mot de passe saisi (texte de la page) ; changer ensuite l'hôte efface le statut (« Jamais testé ») ;
  4. **FTPS** : l'interrupteur est activé par défaut sur une base vierge ; l'éteindre fait apparaître
     l'avertissement « transitent en clair » avant l'enregistrement ; le rallumer le retire ;
  5. **planification** : choisir « Quotidienne » à 2 h, enregistrer → « Prochaine exécution » indique 02:00 et « heure
     du Bénin » ; passer à « Hebdomadaire » fait apparaître le jour de la semaine et masque le jour du mois ;
     « Désactivée » affiche « Aucune » ; une périodicité active sans FTP configuré affiche l'avertissement ;
  6. **lecture seule** : un rôle qui a `backups.read` sans `backups.manage` (ajustement de permission créé par fixture,
     ou à défaut vérification de l'API : 403 sur `PATCH`) voit les champs désactivés et aucun bouton d'écriture.
- [ ] **Étape 2** : compléter les aides et corriger la page pour que les scénarios passent (la logique reste dans le
  code de production existant ; un test qui échoue pour une raison de production se signale, il ne se contourne pas).
- [ ] **Étape 3** : lancer `make e2e-cible BASE=feature/sauvegardes-site-public FILE="e2e/platform/backups.spec.ts"`
  avec le jeton e2e du superviseur ; tout vert. **Contrôle visuel** de `/platform/backups` à 360, 1024 et
  1280 px (pas de défilement horizontal, cartes lisibles, avertissement FTPS visible, boutons accessibles) :
  captures décrites dans le rapport.
- [ ] **Étape 4** : cocher l'Avancement ; commit d'une ligne (`test: e2e des reglages de sauvegarde`).

---

### Tâche 9 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/backups src/app/api/platform/backups src/app/api/platform/__tests__/permission-matrix-sauvegardes-reglages.test.ts"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié.
- [ ] `make check-generated` (docs de page) ; `make migrations-check` : sans objet (aucun changement de schéma, lot en
  lecture seule sur `prisma/**`).
- [ ] e2e du lot (`make e2e-cible BASE=feature/sauvegardes-site-public`), avec le jeton e2e du superviseur ; si le
  Makefile ou un fichier transversal déclenche la suite complète, demander le jeton avant.
- [ ] Recherche des fuites : aucune occurrence du mot de passe de test dans les sorties des tests de routes (déjà
  assertée) ; `grep -rn "ftpPassword" src/app/api/platform/backups src/components/staff/backups src/app/platform/backups`
  ne montre que des lectures de formulaire côté saisie, jamais de valeur renvoyée ni journalisée.
- [ ] Périmètre : `make devteam-perimetre LOT=sauvegardes-reglages PLAN=docs/v4/plans/sauvegardes-site-public/9-sauvegardes-reglages.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Vérifier une dernière fois que les signatures de « Signalements » sont celles du code livré (les lots
  `sauvegardes-execution` et `sauvegardes-ecran` les consomment).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler (écarts
  avec le schéma du socle, état de `src/test-setup.ts`, valeur FTPS du serveur de développement).
