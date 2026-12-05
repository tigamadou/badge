# Sauvegardes : exécution (dump, archive en flux, envoi FTP, worker, restauration) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : le worker produit seul les sauvegardes : il crée une ligne `AUTO` à l'échéance, prend une ligne
`PENDING` (une à la fois), dumpe la base dans un fichier temporaire compressé, envoie en flux vers le FTP une archive
`tar` (dump + tous les objets du bucket + `manifest.json`), ne déclare la réussite que si la taille distante égale les
octets envoyés, applique la rétention, purge les `FAILED` de plus de 30 jours et, à l'échec définitif, notifie dans
l'app et par e-mail les détenteurs de `backups.manage`. `make restore-backup FILE=<archive>` restaure en local, et la
procédure est documentée.

**Architecture** : `src/lib/backups/` reprend le modèle de `src/lib/print-sheets/run-generation.ts` : `claimBackup`
(`FOR UPDATE SKIP LOCKED`), `runBackup` (écritures conditionnées au verrou, battement par minuteur, `RunDeps`
injectables avec `defaultRunDeps`), `releaseBackup`, `recoverStaleBackups`. `dump.ts` lance `mysqldump` (mot de passe
par fichier `--defaults-extra-file` en `0600`, jamais en argument ni en variable d'environnement), `archive.ts`
construit le flux `tar` avec `tar-stream`, `retention.ts` supprime les automatiques en trop et purge les `FAILED`,
`backups.ts` porte le contrat « Exécution » (`requestBackup`, `deleteBackup`) et la création planifiée. `worker-loop.ts`
reçoit un créneau « sauvegarde » (une à la fois, jamais attendue, rendue à l'arrêt) et la planification à la minute.
Les services externes (`mysqldump`, FTP, S3) sont des dépendances injectées : faux dans les tests, vrai MySQL pour le
reste.

**Stack** : TypeScript, Prisma 6, MySQL 8, `tar-stream`, `basic-ftp` (via `connectBackupFtp` du lot réglages), AWS SDK S3
(via `src/lib/storage.ts`), Vitest 4, GNU Make, shell POSIX.

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot 10 sur 11.

## Signalements au coordinateur

- **`notify.ts` et `src/test-setup.ts`** : pris par `socle` (clé `BACKUP_FAILED: true`, vidage des tables `Backup` et
  `BackupSettings` entre les tests) ; rien à y faire ici. Le déclencheur passe tout de même `email: true`.
- **`src/lib/storage.ts` (lecture seule, hors lot)** : le listing existe (`listPrefix("")` liste tout le bucket, avec
  taille), mais il n'y a **pas de lecture en flux** (`getFile` renvoie un `Buffer`). Le plan lit les objets **un par un**
  avec `getFile` (mémoire bornée par la taille d'un objet, jamais le bucket sur disque). Un `getFileStream(key)` serait
  préférable pour les gros exports ; non bloquant, à ajouter plus tard par un lot propriétaire de `storage.ts`.
- **Faux FTP** : réutiliser `makeFakeBackupFtp` (`src/test/factories-backups.ts`) et `overrideBackupFtp` (`src/lib/backups/ftp.ts`),
  lot réglages, lecture seule ; pas de second faux client. `helpers-execution.ts` ne garde que les aides propres au lot
  (lignes `Backup`, objets, faux `deps`).
- **Planification (spec 9.5)** : `periodStart(settings, now): Date | null` = dernière échéance passée ou égale à `now` ;
  `nextRunAt` = première échéance après `now` ; `null` si désactivée. Une `AUTO` est due quand `periodStart` n'est pas
  `null` et qu'aucune `AUTO` n'a `createdAt >= periodStart`. Règle figée.
- **Audit** : `requestBackup` journalise `BACKUP_REQUESTED` ; `deleteBackup(id)` (signature du contrat, sans
  utilisateur) ne journalise pas : la route de `sauvegardes-ecran` journalise `BACKUP_DELETED` avec l'utilisateur. La
  suppression par rétention journalise elle-même `BACKUP_DELETED` (sans utilisateur, `details.reason = "retention"`).
- Pas de scission recommandée : tâches enchaînées, les modules `dump` et `archive` sont petits.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-sauvegardes-execution` · **Base** : `feature/sauvegardes-site-public` ·
  **Profil** : complet
- **Dépendances** : `sauvegardes-reglages` (lot 9, donc `socle` et `sauvegardes-infra`), fusionnés dans la base avant de
  démarrer.
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : 🟡 en cours · Prochaine tâche : 3

- [x] **Tâche 1** Contrat amont, constantes, erreurs, `requestBackup` / `deleteBackup` · `feature/sauvegardes-site-public-sauvegardes-execution`
  - [x] Vérifier les contrats de `socle`, `infra` et `réglages` contre le code fusionné
  - [x] Constantes de `jobs/constants.ts`, aides de test, `backups.ts`
- [x] **Tâche 2** `dump.ts` : `mysqldump` compressé, mot de passe hors processus et journaux
- [ ] **Tâche 3** `archive.ts` : archive `tar` en flux (dump, objets du bucket, `manifest.json`)
- [ ] **Tâche 4** `run-backup.ts` : réservation, exécution, vérification de taille, essais, orphelines, arrêt propre
- [ ] **Tâche 5** `retention.ts` : rétention des automatiques, purge des `FAILED` de plus de 30 jours
- [ ] **Tâche 6** Échec définitif : notification dans l'app et e-mail (`triggers.ts`)
- [ ] **Tâche 7** Planification à la minute et câblage du worker (`worker-loop.ts`, `maintenance.ts`, `src/worker`)
- [ ] **Tâche 8** Restauration : `make restore-backup`, `scripts/backups/**`, doc, spec du 2026-05-31, `CLAUDE.md`
- [ ] **Tâche 9** Vérification du lot

> Reprise : `Backup.sizeBytes` est un `BigInt?` (écrire `BigInt(octets)`). `requestScheduledBackup` déjà écrit avec la tâche 1 (tests de planification inclus) ; reste le câblage worker (tâche 7).

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/lib/backups/backups.ts` [nouveau]
- `src/lib/backups/run-backup.ts` [nouveau]
- `src/lib/backups/dump.ts` [nouveau]
- `src/lib/backups/archive.ts` [nouveau]
- `src/lib/backups/retention.ts` [nouveau]
- `src/lib/backups/__tests__/backups.test.ts` [nouveau]
- `src/lib/backups/__tests__/run-backup.test.ts` [nouveau]
- `src/lib/backups/__tests__/dump.test.ts` [nouveau]
- `src/lib/backups/__tests__/archive.test.ts` [nouveau]
- `src/lib/backups/__tests__/retention.test.ts` [nouveau]
- `src/lib/backups/__tests__/helpers-execution.ts` [nouveau : aides de test du lot (faux FTP, base, objets)]
- `src/lib/backups/__tests__/fake-mysqldump.cjs` [nouveau : faux `mysqldump` des tests]
- `src/lib/jobs/worker-loop.ts`
- `src/lib/jobs/maintenance.ts`
- `src/lib/jobs/constants.ts`
- `src/lib/jobs/__tests__/**`
- `src/worker/**`
- `src/lib/notifications/triggers.ts`
- `src/lib/notifications/recipients.ts` (seulement si un test montre qu'un ajustement est nécessaire)
- `src/lib/notifications/__tests__/triggers*.test.ts`
- `src/lib/notifications/__tests__/recipients*.test.ts`
- `src/lib/mail.ts` (a priori inchangé)
- `src/lib/__tests__/mail*.test.ts`
- `Makefile` (cible `restore-backup` seule ; fichier à risque, exception accordée pour la mission)
- `scripts/backups/**` [nouveau]
- `docs/v4/features/sauvegardes.md` [nouveau ou complété]
- `docs/v4/specs/2026-05-31-v4-stockage-s3-et-backups.md` (mention « remplacée par la spec 46 »)
- `CLAUDE.md` (action à risque `make restore-backup` ; fichier à risque, exception accordée pour la mission)
- `docs/v4/plans/sauvegardes-site-public/10-sauvegardes-execution.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `prisma/schema.prisma`, `prisma/migrations/**`, `src/lib/permissions/**` (socle).
- `src/lib/notifications/types.ts`, `src/lib/notifications/messages.ts`, `src/lib/notifications/notify.ts`,
  `src/test-setup.ts`, `src/lib/activity-labels.ts` (socle).
- `src/lib/backups/settings.ts`, `ftp.ts` (`overrideBackupFtp`), `schedule.ts` et leurs tests (lot réglages) ; `src/test/factories-backups.ts` (`makeFakeBackupFtp`),
  `src/test/factories.ts`, `e2e/helpers/db.ts`.
- `src/lib/storage.ts`, `src/lib/prisma.ts`, `src/lib/activity-log.ts`, `src/lib/jobs/enqueue-email.ts`,
  `src/lib/print-sheets/run-generation.ts` (modèle, jamais modifié).
- `Dockerfile`, `docker-compose*.yml`, `.github/workflows/ci.yml`, `package.json`, `yarn.lock` (infra).
- `src/app/api/platform/backups/**`, `src/app/platform/backups/**`, `src/components/staff/backups/**` (réglages / écran).

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test (`CLAUDE.md`, « Règles de test », et `.claude/devteam.projet.md`) : Vitest sur une base `_test`
(`badge_<lot>_test` pour un agent), **aucun mock de la base ni de Prisma** (vrai MySQL : verrous, `SKIP LOCKED`,
transactions), fabriques / aides qui écrivent dans la vraie base avec `@faker-js/faker` et graine fixée par fichier ;
seuls les services externes se remplacent (`mysqldump` par un faux exécutable, FTP par un faux en mémoire, S3 par des
`deps` injectées, mail par `__mailTesting`). Au minimum : ne jamais modifier le code de production pour faire passer un
test (s'arrêter et le signaler) ; couverture de 100 % du code modifié (`src/lib/**`) ; pas de `retry` ni de
contournement pour masquer une instabilité ; toutes les commandes passent par `make`. Aucune étape de déploiement,
aucune commande serveur.

Contraintes propres au lot :

- Le mot de passe FTP et celui de la base n'apparaissent **dans aucun** journal (`console`, `safeLog`), message
  d'erreur stocké dans `Backup.error`, notification, e-mail, ni liste de processus (`ps`) : le mot de passe de la base
  passe par un fichier `0600` (`--defaults-extra-file`), toute erreur est nettoyée par `scrubSecrets` avant
  stockage ou journalisation.
- Le bucket ne passe jamais par le disque ; seul le dump compressé y passe, dans un dossier temporaire supprimé dans
  tous les cas (réussite, échec, verrou perdu).
- Une seule sauvegarde à la fois (`PENDING` ou `RUNNING`), vérifiée en transaction.
- Valeurs plus longues que celles des planches (`PRINT_SHEETS_STALE_MS` = 180 s) : battement 60 s, orpheline après 15 min.

## Points de revue

1. Réussite **uniquement** si `ftp.size(fileName) === octets renvoyés par ftp.upload` ; sinon `FAILED` ou nouvel essai,
   fichier distant partiel supprimé.
2. Aucun secret (mot de passe FTP, mot de passe de la base) dans `Backup.error`, les notifications, les e-mails, les
   journaux ni les arguments de `mysqldump`.
3. Écritures de `runBackup` toutes conditionnées au verrou (`id`, `status`, `lockedBy`, `attempts`) ; un run dont le
   verrou est perdu n'écrit rien et détruit son flux.
4. Planification sans doublon par période, y compris avec deux workers (verrou de ligne sur `BackupSettings`), et pas de
   rattrapage multiple après un arrêt.
5. Rétention : seules les `AUTO` `DONE` au-delà de `retention` sont supprimées (FTP puis ligne) ; jamais une `MANUAL`.
6. `make restore-backup` est local, demande une confirmation, refuse sans `FILE`, et est listé dans les actions à
   risque de `CLAUDE.md`.

---

### Tâche 1 : contrat amont, constantes, erreurs, `requestBackup` / `deleteBackup`

**Fichiers :**
- Créer : `src/lib/backups/backups.ts`, `src/lib/backups/__tests__/helpers-execution.ts`
- Modifier : `src/lib/jobs/constants.ts`
- Test : `src/lib/backups/__tests__/backups.test.ts`, `src/lib/jobs/__tests__/constants.test.ts` (si présent, y ajouter les
  nouvelles constantes)

**Interfaces :**
- Consomme : `Backup`, `BackupSettings`, enums `BackupTrigger` / `BackupStatus`, `ActivityType.BACKUP_REQUESTED` /
  `BACKUP_DELETED` (socle) ; `getBackupSettings()`, `isFtpConfigured(settings)` (`settings.ts`) ;
  `connectBackupFtp(settings)` (`ftp.ts`) ; `logActivity` (`@/lib/activity-log`).
- Produit (contrat « Exécution », à écrire **à la lettre**) dans `src/lib/backups/backups.ts` :

```ts
export type BackupErrorCode = "BACKUP_IN_PROGRESS" | "FTP_NOT_CONFIGURED" | "BACKUP_NOT_FOUND";
export class BackupError extends Error {
  constructor(public readonly code: BackupErrorCode, message: string);
}
export async function requestBackup(input: {
  trigger: "AUTO" | "MANUAL";
  userId?: string;
}): Promise<Backup>;
export async function deleteBackup(id: string): Promise<void>;
```

  `requestBackup` : en transaction, `SELECT … FROM BackupSettings … FOR UPDATE` (verrou de la ligne singleton), lève
  `FTP_NOT_CONFIGURED` si `getBackupSettings()` est `null` ou `!isFtpConfigured`, `BACKUP_IN_PROGRESS` si une ligne
  `PENDING` ou `RUNNING` existe, sinon crée la ligne (`status: PENDING`, `trigger`, `createdById: userId ?? null`,
  `attempts: 0`), journalise `BACKUP_REQUESTED` (`userId`, `targetId` = id, `details: { trigger }`) et la renvoie.
  `deleteBackup(id)` : `BACKUP_NOT_FOUND` si absente, `BACKUP_IN_PROGRESS` si `PENDING` / `RUNNING` ; si `fileName` est
  renseigné et `status` est `DONE`, ouvre `connectBackupFtp`, ne supprime le fichier distant que si `ftp.size` ne
  renvoie pas `null` (un fichier déjà absent n'empêche pas la suppression de la ligne), ferme la connexion, puis
  supprime la ligne. Une erreur FTP autre qu'absence remonte et **laisse la ligne** (jamais de ligne supprimée avec un
  fichier orphelin silencieux). Sans FTP configuré, une ligne `FAILED` (sans fichier distant) se supprime quand même.
  Fonction interne exportée pour la rétention : `removeBackupRecord(backup, ftp)` (même logique, connexion fournie).
- Produit (constantes, `jobs/constants.ts`) :
  `BACKUP_BEAT_MS = 60_000`, `BACKUP_STALE_MS = 900_000`, `BACKUP_MAX_ATTEMPTS = { AUTO: 2, MANUAL: 1 }`,
  `BACKUP_SCHEDULE_INTERVAL_MS = 60_000`, `BACKUP_FAILED_RETENTION_MS = 30 * 24 * 3_600_000`.

- [ ] **Étape 1** : lire le code réel fusionné : `prisma/schema.prisma` (champs et types de `Backup` : `sizeBytes`
  est un `BigInt` (spec 9.5) : écrire `BigInt(octets)` ; nom exact de la table et de `BackupSettings`), `settings.ts`, `ftp.ts`, `schedule.ts`
  (signatures du contrat 9.3), `ActivityType`, `NotificationType`. Toute différence avec 9.3 : s'arrêter et signaler. Noter
  dans `> Reprise :` les types réels utilisés pour `sizeBytes`.
- [ ] **Étape 2** : écrire `helpers-execution.ts` (`makeBackupRow(data?)`, `makeBackupSettingsRow(data?)` avec FTP
  renseigné, faux `deps` d'archive ; le faux FTP est `makeFakeBackupFtp` branché par `overrideBackupFtp`, à lire d'abord dans leurs sources) puis `backups.test.ts` : refus sans réglages / FTP non configuré, `BACKUP_IN_PROGRESS` avec
  une ligne `PENDING` puis `RUNNING`, création `MANUAL` avec utilisateur et entrée `ActivityLog`, deux appels
  concurrents (`Promise.all`) dont un seul réussit, suppression (fichier présent supprimé, fichier absent toléré, erreur
  FTP conservant la ligne, ligne `FAILED` sans FTP, `PENDING` refusée, inconnue refusée). Les voir échouer
  (`make test-cible T=src/lib/backups/__tests__/backups.test.ts`).
- [ ] **Étape 3** : implémenter `backups.ts` et les constantes ; relancer, vert.
- [ ] **Étape 4** : cocher l'Avancement ; commit d'une ligne.

---

### Tâche 2 : `dump.ts`, `mysqldump` compressé sans fuite du mot de passe

**Fichiers :**
- Créer : `src/lib/backups/dump.ts`, `src/lib/backups/__tests__/fake-mysqldump.cjs`
- Test : `src/lib/backups/__tests__/dump.test.ts`

**Interfaces :**
- Consomme : `DATABASE_URL` (variable d'environnement de l'app/worker), binaire `mysqldump` (infra).
- Produit :
  `parseDatabaseUrl(url: string): { host; port; user; password; database }` (décodage des `%xx`),
  `writeMysqlDefaultsFile(dir: string, creds): Promise<string>` (fichier `[client]` en mode `0600`, réutilisé par le
  script de restauration), `dumpDatabase(opts: { outFile: string; databaseUrl?: string; command?: string; args?: string[]; tmpDir: string }): Promise<{ bytes: number }>`
  (lance `command ?? "mysqldump"` avec `--defaults-extra-file=<fichier> --single-transaction --routines --triggers
  <base>`, redirige stdout dans `gzip` puis dans `outFile`, supprime le fichier d'identifiants dans tous les cas, rejette
  avec un message **nettoyé** si le code de sortie est non nul ou si le binaire est absent), `scrubSecrets(text: string,
  secrets: string[]): string` (remplace chaque secret non vide par `***`, y compris encodé en URL), `DumpError`.

- [ ] **Étape 1** : écrire `dump.test.ts` avec `fake-mysqldump.cjs` (script Node lancé par `command: process.execPath`,
  `args: [fixture]` : écrit du SQL factice sur stdout, ou, selon une variable d'environnement de test, écrit un message
  contenant le mot de passe sur stderr et sort en code 2, ou se bloque) : le fichier produit se décompresse en SQL ;
  les arguments reçus par le faux ne contiennent **ni mot de passe ni `-p`** et le fichier `--defaults-extra-file`
  existe pendant l'appel avec le mode `0600` puis a disparu ; échec du faux (code 2) : l'erreur rejetée ne contient pas le
  mot de passe ; binaire inexistant : erreur nettoyée ; `parseDatabaseUrl` avec mot de passe encodé ; `scrubSecrets`
  (secret vide ignoré, plusieurs occurrences). Voir échouer.
- [ ] **Étape 2** : implémenter `dump.ts` (`child_process.spawn` sans shell, `stream/promises.pipeline`, `zlib.createGzip`,
  collecte bornée de stderr à 4 000 caractères avant nettoyage). Relancer, vert.
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne.

---

### Tâche 3 : `archive.ts`, archive `tar` en flux

**Fichiers :**
- Créer : `src/lib/backups/archive.ts`
- Test : `src/lib/backups/__tests__/archive.test.ts`

**Interfaces :**
- Consomme : `tar-stream` (infra) ; `listPrefix("")` et `getFile(key)` de `src/lib/storage.ts` (lecture seule) par
  défaut.
- Produit :
  ```ts
  export type ArchiveDeps = {
    listObjects(): Promise<Array<{ key: string; size: number }>>;
    readObject(key: string): Promise<Buffer>;
  };
  export const defaultArchiveDeps: ArchiveDeps; // listPrefix("") et getFile(key).body
  export type ArchiveManifest = {
    createdAt: string; appVersion: string; database: { file: string; bytes: number };
    objectCount: number; objectBytes: number; objects: Array<{ key: string; size: number }>;
  };
  export function createBackupArchive(opts: {
    dumpFile: string; now: Date; appVersion: string; deps?: ArchiveDeps; signal?: AbortSignal;
  }): { stream: Readable; result: Promise<{ objectCount: number; objectBytes: number }> };
  ```
  Disposition de l'archive : `database.sql.gz` (taille lue par `stat`, contenu relu en flux depuis le fichier
  temporaire), `objects/<clé>` (un objet à la fois, taille de l'en-tête = longueur lue, jamais le bucket sur disque),
  puis `manifest.json` **en dernier** (comptes réels). Un objet disparu entre le listing et la lecture (erreur
  `NoSuchKey` / `NotFound`) est ignoré et absent du manifeste ; toute autre erreur détruit le flux avec cette erreur
  (l'envoi échoue). `signal` annulé : flux détruit. La contre-pression est respectée (attendre le callback d'écriture
  de `tar-stream` entre deux entrées). Une clé contenant `..` ou commençant par `/` est refusée (erreur), l'extraction
  à la restauration ne devant jamais sortir du dossier cible.

- [ ] **Étape 1** : écrire `archive.test.ts` : avec de faux `deps` (3 objets dont un vide et un binaire de plusieurs
  Mo) et un faux fichier de dump, extraire le flux avec `tar-stream` : présence et contenu octet pour octet de
  `database.sql.gz`, des objets et de `manifest.json` (comptes, version) ; objet disparu ignoré ; autre erreur de lecture
  propage ; `signal` annulé ; clé dangereuse refusée ; bucket vide ; `defaultArchiveDeps` testé avec
  `vi.mock("@/lib/storage")` (service externe) ; flux consommé lentement (contre-pression) sans explosion mémoire.
  Voir échouer.
- [ ] **Étape 2** : implémenter `archive.ts`. Relancer, vert.
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne.

---

### Tâche 4 : `run-backup.ts`, cycle de vie complet

**Fichiers :**
- Créer : `src/lib/backups/run-backup.ts`
- Test : `src/lib/backups/__tests__/run-backup.test.ts`

**Interfaces :**
- Consomme : tâches 1 à 3 ; `getBackupSettings`, `isFtpConfigured`, `connectBackupFtp` ; `BACKUP_*` de `constants.ts`.
- Produit (même forme que `run-generation.ts`) :
  ```ts
  export type RunDeps = {
    connectFtp: typeof connectBackupFtp;
    dump(opts: { outFile: string; tmpDir: string }): Promise<{ bytes: number }>;   // défaut : dumpDatabase
    createArchive: typeof createBackupArchive;
    now(): Date;
    beatIntervalMs?: number;
    appVersion?: string;
    onFinalFailure?(backup: Backup): Promise<void>;   // défaut : notifyBackupFailed (tâche 6)
    afterSuccess?(backup: Backup, ftp: BackupFtp): Promise<void>; // défaut : retention (tâche 5)
  };
  export const defaultRunDeps: RunDeps;
  export async function claimBackup(opts: { workerId: string; now: Date }): Promise<Backup | null>;
  export async function runBackup(id: string, workerId: string, deps?: RunDeps): Promise<"DONE" | "RETRY" | "FAILED" | "LOCK_LOST">;
  export async function releaseBackup(id: string, workerId: string): Promise<boolean>;
  export async function recoverStaleBackups(now: Date): Promise<number>;
  ```
  - `claimBackup` : plus ancienne ligne `PENDING`, `FOR UPDATE SKIP LOCKED` ; passe à `RUNNING`, `lockedBy`,
    `heartbeatAt`, `startedAt`, `attempts +1`, `fileName = badge-AAAAMMJJ-HHMMSS.tar` (UTC, d'après `now`).
  - `runBackup` : contrôle de propriété (`id`, `RUNNING`, `lockedBy`, `attempts`) sur **toute** écriture ; dossier
    temporaire `mkdtemp` supprimé dans un `finally` (`rm -rf`) ; battement par minuteur toutes les `BACKUP_BEAT_MS`
    dès le début (dump et envoi ; erreur transitoire de battement ignorée) ; verrou perdu détecté par le battement →
    flux détruit, aucune écriture, `LOCK_LOST` ; étapes : réglages (absents ou `!isFtpConfigured` → échec), dump, ouverture
    FTP, `createArchive`, `ftp.upload(fileName, stream)` → octets envoyés, `ftp.size(fileName)` ; **réussite seulement si
    `size === envoyés`**, sinon échec « taille distante incohérente » avec suppression du fichier distant ; tout
    échec : `ftp.remove(fileName)` best effort (erreur ignorée), `ftp.close()` dans `finally`. Réussite : `DONE`,
    `sizeBytes` (octets envoyés), `objectCount`, `finishedAt`, `error: null`, puis `afterSuccess` pour les `AUTO` (son
    échec est journalisé, n'altère pas le résultat). Échec : message passé par `scrubSecrets` (mot de passe FTP et
    mot de passe de la base) et tronqué à 2 000 caractères ; si `attempts < BACKUP_MAX_ATTEMPTS[trigger]` → retour à
    `PENDING` (`lockedBy`/`heartbeatAt` à `null`, `error` conservé), résultat `RETRY` ; sinon `FAILED`, `finishedAt`,
    `logActivity BACKUP_FAILED` (`details: { error }`), puis `onFinalFailure` (échec journalisé sans secret) → `FAILED`.
  - `releaseBackup` : arrêt propre, remet `PENDING` en décrémentant `attempts` (comme `releaseGeneration`).
  - `recoverStaleBackups(now)` : `RUNNING` avec battement antérieur à `now - BACKUP_STALE_MS` : `PENDING` si
    `attempts < BACKUP_MAX_ATTEMPTS[trigger]` (deux `updateMany` par déclencheur), sinon `FAILED` avec l'erreur
    « sauvegarde interrompue trop de fois » et notification via `onFinalFailure`. Un fichier distant partiel d'une
    orpheline est supprimé au nouvel essai (`ftp.remove` du même `fileName` avant l'envoi, absence tolérée).

- [ ] **Étape 1** : écrire `run-backup.test.ts` (vrai MySQL, faux FTP et faux dump de `helpers-execution.ts`) :
  `claimBackup` (une seule ligne prise, deux claims concurrents ne prennent pas la même, nom de fichier) ; réussite
  (`DONE`, taille, `objectCount`, archive reçue par le faux FTP lisible par `tar-stream` et contenant le dump) ; taille
  distante incohérente (`FAILED`/`RETRY`, fichier partiel supprimé) ; échec d'envoi ; échec du dump (dossier temporaire
  supprimé, vérifié avec `fs`) ; `AUTO` → un 2e essai (`RETRY` puis `FAILED` définitif) et `MANUAL` → `FAILED` au 1er
  échec ; mot de passe FTP et mot de passe de la base absents de `Backup.error` et des appels de journal ; verrou perdu
  (ligne reprise par un autre worker) → `LOCK_LOST` sans écriture ; battement écrit (`beatIntervalMs` court, faux FTP
  lent) ; `releaseBackup` ; `recoverStaleBackups` (orpheline `PENDING`, orpheline `FAILED`, battement récent ignoré) ;
  `afterSuccess` appelé seulement pour `AUTO` et son échec ignoré ; `onFinalFailure` appelé une fois, son échec ignoré.
  Voir échouer.
- [ ] **Étape 2** : implémenter `run-backup.ts` ; `defaultRunDeps.dump` appelle `dumpDatabase`, `connectFtp` est
  `connectBackupFtp` (la ligne de `defaultRunDeps` est couverte par un test qui vérifie l'identité des fonctions). Relancer, vert.
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne.

---

### Tâche 5 : `retention.ts`, rétention et purge

**Fichiers :**
- Créer : `src/lib/backups/retention.ts`
- Modifier : `src/lib/backups/run-backup.ts` (câbler `afterSuccess` par défaut)
- Test : `src/lib/backups/__tests__/retention.test.ts`

**Interfaces :**
- Consomme : `removeBackupRecord` (tâche 1), `BackupFtp`, `BACKUP_FAILED_RETENTION_MS`.
- Produit :
  `applyRetention(ftp: BackupFtp, retention: number): Promise<{ deleted: number; failed: number }>` : parmi les `AUTO`
  `DONE`, triées par `createdAt` décroissant, supprime au-delà de `retention` (FTP puis ligne, une par une) ; une
  suppression qui échoue est comptée et journalisée sans secret, les suivantes continuent, la ligne reste (nouvel
  essai à la prochaine sauvegarde) ; chaque suppression journalise `BACKUP_DELETED` (`details: { reason: "retention" }`) ;
  `MANUAL` jamais touchée ; `retention < 1` traité comme 1 (garde-fou : on ne supprime jamais la dernière).
  `purgeFailedBackups(now: Date): Promise<number>` : supprime les lignes `FAILED` dont `finishedAt` (à défaut
  `createdAt`) a plus de 30 jours (aucun fichier distant à supprimer).

- [ ] **Étape 1** : écrire `retention.test.ts` : 5 `AUTO` `DONE` + 2 `MANUAL` + 1 `AUTO` `FAILED` avec `retention = 3` :
  seules les 2 `AUTO` `DONE` les plus anciennes disparaissent (fichiers du faux FTP et lignes), ordre FTP puis ligne ;
  échec FTP sur une : ligne conservée, autres supprimées ; `retention = 0` traité comme 1 ; `purgeFailedBackups` : `FAILED`
  de 31 jours supprimée, de 29 jours, `DONE` et `PENDING` conservées. Voir échouer.
- [ ] **Étape 2** : implémenter ; brancher `afterSuccess` par défaut dans `defaultRunDeps`
  (`getBackupSettings().retention`) ; ajouter à `run-backup.test.ts` un cas de bout en bout (sauvegarde `AUTO` réussie
  → rétention appliquée ; `MANUAL` → rien supprimé). Relancer, vert.
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne.

---

### Tâche 6 : échec définitif, notification et e-mail

**Fichiers :**
- Modifier : `src/lib/notifications/triggers.ts`, `src/lib/backups/run-backup.ts` (câbler `onFinalFailure`)
- Modifier si un test le montre nécessaire : `src/lib/notifications/recipients.ts`
- Test : `src/lib/notifications/__tests__/triggers-backup-failed.test.ts` [nouveau]

**Interfaces :**
- Consomme : `NotificationType.BACKUP_FAILED` et son libellé (`socle` ; lire `messages.ts` fusionné : s'il fournit un
  constructeur de contenu l'utiliser, sinon composer le contenu dans `triggers.ts`) ; `notifyAll`,
  `withNotificationGuard` ; clé `backups.manage` du catalogue.
- Produit : `notifyBackupFailed(backup: { id: string; trigger: "AUTO" | "MANUAL"; error: string | null }): Promise<void>` :
  `type: "BACKUP_FAILED"`, `scope: "PLATFORM"`, `recipients: { permission: "backups.manage", target: { kind: "platform" } }`,
  `actorId: null`, **`email: true`** (explicite : l'e-mail part par la file d'e-mails du worker en plus de la
  notification), contenu : titre « Sauvegarde en échec », corps (déclencheur, message d'erreur déjà nettoyé et
  tronqué à 300 caractères), `href: "/platform/backups"`, `primaryLabel: "Voir les sauvegardes"`. Enveloppée dans
  `withNotificationGuard("backup-failed", …)`.

- [ ] **Étape 1** : écrire `triggers-backup-failed.test.ts` sur le modèle de `triggers-email-failed.test.ts` : un
  `SUPER_ADMIN` reçoit la notification `BACKUP_FAILED` **et** un e-mail est enfilé ; un staff sans `backups.manage`
  (`STAFF_ADMIN`) ne reçoit rien ; compte bloqué ou archivé ignoré ; aucun détail secret dans le corps (le message
  passé est déjà nettoyé : test avec un message contenant `***`) ; échec d'enfilement ne lève pas. Cas
  d'intégration dans `run-backup.test.ts` : échec définitif → notification créée. Voir échouer.
- [ ] **Étape 2** : implémenter `notifyBackupFailed`, brancher `defaultRunDeps.onFinalFailure`. Relancer, vert.
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne.

---

### Tâche 7 : planification à la minute et câblage du worker

**Fichiers :**
- Modifier : `src/lib/backups/backups.ts` (`requestScheduledBackup`), `src/lib/jobs/worker-loop.ts`, `src/lib/jobs/maintenance.ts`,
  `src/worker/index.ts`
- Test : `src/lib/backups/__tests__/backups.test.ts`, `src/lib/jobs/__tests__/worker-loop.test.ts`,
  `src/lib/jobs/__tests__/maintenance.test.ts`

**Interfaces :**
- Consomme : `nextRunAt(settings, now)`, `periodStart(settings, now)` (`schedule.ts`), `claimBackup`, `runBackup`,
  `releaseBackup`, `recoverStaleBackups`, `purgeFailedBackups`.
- Produit :
  - `requestScheduledBackup(now: Date): Promise<Backup | null>` (dans `backups.ts`) : `null` sans réglages,
    `frequency = DISABLED` ou FTP non configuré ; en transaction avec le verrou de `BackupSettings` : lit
    `periodStart(settings, now)` (dernière échéance passée ou égale à `now`) ; `null` si `periodStart` est `null` ; `null` s'il existe déjà une sauvegarde
    `AUTO` (**quel que soit son statut**, `FAILED` compris) avec `createdAt >= periodStart`, `null` si une sauvegarde
    est en attente ou en cours (pas de doublon, pas de rattrapage multiple : la période est retentée à la minute
    suivante tant qu'aucune `AUTO` n'existe), sinon crée la ligne `AUTO` et journalise `BACKUP_REQUESTED`.
  - `WorkerDeps.backups: { claim; release; run; recover; schedule; purgeFailed }` (typés par les fonctions de lib) ;
    `BACKUP_SCHEDULE_INTERVAL_MS` : à chaque `runOnce`, au plus une fois par minute, `schedule(now)` ; à chaque tick,
    `recover(now)` puis, si le créneau est libre et pas d'arrêt demandé, `claim` et `run` détaché (créneau `backup`
    indépendant du créneau `generation`, jamais attendu, erreurs journalisées sans secret) ; purge horaire (bloc
    existant) : `purgeFailed(now)` ; `stop()` rend la sauvegarde en cours via `release`.
    `runOnce(now, { printSheets, backups })` : `backups: false` en mode `--once` (`src/worker/index.ts`) pour ne
    rien laisser à moitié fait ; commentaire du pourquoi.
  - `maintenance.ts` : `purgeOldJobs` inchangé ; si la purge des `FAILED` est mieux placée ici, une fonction fine
    `purgeBackups(now)` l'enveloppe (sinon ne rien y changer).

- [ ] **Étape 1** : lire `schedule.ts` fusionné (règle figée par la spec 9.5). Écrire les tests : `requestScheduledBackup` avec un `settings` DAILY 03:00 (heure du Bénin) : avant l'échéance → `null` ;
  après → crée ; deuxième appel → `null` (doublon) ; `AUTO` `FAILED` de la période → `null` ; `AUTO` de la période
  précédente → crée ; sauvegarde `RUNNING` → `null` ; hebdomadaire et mensuelle (jour 28) ; arrêt de 3 jours → **une**
  seule création ; deux appels concurrents → une seule ligne ; `DISABLED` / FTP absent → `null`. `worker-loop.test.ts`
  (sur le modèle des cas des planches, `deps` factices) : planification au plus une fois par minute, reprise des
  orphelines à chaque tick, une sauvegarde à la fois, pas de réservation une fois `stopping`, `release` à l'arrêt,
  `backups: false` ; une erreur de `schedule` ou `claim` ne bloque ni les e-mails ni les planches ; la purge horaire appelle
  `purgeFailed`. Voir échouer.
- [ ] **Étape 2** : implémenter. Dans `src/worker/index.ts`, passer `{ printSheets: false, backups: false }` en `--once`.
  Relancer, vert, y compris les tests existants de `worker-loop`.
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne.

---

### Tâche 8 : restauration manuelle, documentation, spec du 2026-05-31, `CLAUDE.md`

**Fichiers :**
- Créer : `scripts/backups/restore.ts`, `scripts/backups/run-now.ts`, `docs/v4/features/sauvegardes.md`
- Modifier : `Makefile` (cible `restore-backup` et sa mention dans `.PHONY`), `docs/v4/specs/2026-05-31-v4-stockage-s3-et-backups.md`,
  `CLAUDE.md`
- Test : exécution réelle dans l'environnement de l'agent (voir étape 4) ; pas de test unitaire (`scripts/` hors
  couverture), mais la logique réutilisable (`parseDatabaseUrl`, `writeMysqlDefaultsFile`) est déjà couverte (tâche 2).

**Interfaces :**
- Consomme : `parseDatabaseUrl`, `writeMysqlDefaultsFile` (`dump.ts`), `uploadFile` (`storage.ts`), `tar-stream`, client
  `mysql` du conteneur `app` (infra), `DEV_COMPOSE` du Makefile.
- Produit :
  - `make restore-backup FILE=<archive>` : refuse sans `FILE` (« Usage : make restore-backup FILE=<archive.tar> »), refuse
    si le fichier n'existe pas, affiche la base visée et demande de taper `restaurer` (sur le modèle de
    `rollback-prod`) ; puis `$(DEV_COMPOSE) exec app yarn tsx scripts/backups/restore.ts $(FILE)`. **Locale
    uniquement** (aucune variable de serveur, aucun `ssh`) ; destructive (écrase les tables de la base du conteneur et
    les objets de même clé du bucket). `FILE` doit se trouver dans le dépôt (monté dans le conteneur : dossier
    `backups/`, déjà ignoré par git).
  - `scripts/backups/restore.ts` : lit l'archive en flux (`tar-stream`), écrit `database.sql.gz` dans un dossier temporaire,
    envoie chaque `objects/<clé>` avec `uploadFile` (type MIME déduit de l'extension : jpeg, png, webp, pdf, zip, repli
    `application/octet-stream` ; clés dangereuses refusées), lit `manifest.json` en dernier et **compare** : nombre d'objets
    restaurés = `objectCount`, sinon échec explicite ; importe ensuite le dump (`gunzip` puis client `mysql` avec
    `--defaults-extra-file`, mot de passe jamais en argument) ; supprime le dossier temporaire dans tous les cas.
    Ordre : objets d'abord, base ensuite, pour qu'un échec laisse une base intacte.
  - `scripts/backups/run-now.ts` : aide de validation locale : crée une sauvegarde `MANUAL` (`requestBackup`), la
    réserve et l'exécute dans le processus avec les `defaultRunDeps`, puis télécharge l'archive du FTP vers
    `backups/<fileName>` (via `connectBackupFtp(...).download`). Sert à produire une vraie archive pour tester la
    restauration ; documentée comme outil de développement.
  - `docs/v4/features/sauvegardes.md` : fonctionnement (planification, une à la fois, contenu de l'archive et sa
    disposition, vérification de taille, essais, rétention, purge des `FAILED`, notification), valeurs de battement et
    d'orpheline (60 s / 15 min) et leur justification, **limite connue** (lecture des objets un par un, pas de flux
    S3), procédure de restauration pas à pas (récupérer l'archive depuis le FTP ou le panel, la placer dans
    `backups/`, `make restore-backup FILE=backups/<archive>`, ou procédure manuelle : extraire, importer le dump avec
    le client `mysql`, repousser les objets), points de vigilance (destructif, FTPS recommandé, aucune restauration depuis le panel).
  - Spec du 2026-05-31 : en tête, une ligne « Partie backups remplacée par la spec 46
    (`2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md`) » ; rien d'autre n'est modifié.
  - `CLAUDE.md` : ajouter `make restore-backup` à la liste « Actions à risque — toujours demander avant ».

- [ ] **Étape 1** : écrire d'abord la documentation de la procédure (`sauvegardes.md`) puis `scripts/backups/restore.ts` et
  `run-now.ts` ; ajouter la cible au `Makefile` avec `.PHONY`. Vérifier **sans exécuter la restauration** :
  `make -n restore-backup FILE=x` n'est pas utilisé (les lignes `$(MAKE)` posent problème pour le diagnostic devteam :
  la cible n'en contient aucune) ; `make restore-backup` sans `FILE` doit sortir en erreur avec le message d'usage.
- [ ] **Étape 2** : mettre à jour la spec du 2026-05-31 et `CLAUDE.md`.
- [ ] **Étape 3** : `make lint` (inclut `make docs-check`) vert.
- [ ] **Étape 4** : validation réelle **dans l'environnement de l'agent uniquement** (base `badge_<lot>`, jamais la base
  de la stack principale) : `make agent-status` pour confirmer que l'exec cible l'agent ; produire une archive avec
  `$(DEV_COMPOSE) exec app yarn tsx scripts/backups/run-now.ts`, la restaurer avec `make restore-backup FILE=backups/<archive>`
  (confirmation `restaurer`), vérifier l'import (nombre de tables non nul) et le nombre d'objets annoncé. Si le
  contexte n'est pas un agent, **s'arrêter et signaler** (action à risque, aucun reset sur la base de dev partagée).
- [ ] **Étape 5** : cocher l'Avancement ; commit d'une ligne.

---

### Tâche 9 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/backups src/lib/jobs src/lib/notifications"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié.
- [ ] `make check-generated` et `make migrations-check` : sans objet (aucune doc de page, aucun schéma modifié).
- [ ] e2e du lot : sans objet (aucune UI ; l'e2e de bout en bout est celui de `sauvegardes-ecran`). Contrôle manuel : la
  validation réelle de la tâche 8 (étape 4).
- [ ] Recherche de fuite : aucune occurrence du mot de passe FTP de test (`badge`) ni de celui de la base dans les
  sorties de `make logs` du worker après un run, dans `Backup.error` et dans les tables `Notification` / `Job`.
- [ ] Périmètre : `make devteam-perimetre LOT=sauvegardes-execution PLAN=docs/v4/plans/sauvegardes-site-public/10-sauvegardes-execution.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.
