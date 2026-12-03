# Migrations socle — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : fournir la migration de base Prisma (`prisma/migrations/20261203120000_base/`), `migration_lock.toml`,
et l'unique point d'entrée d'application du schéma à une base à données (`scripts/db/migrer.sh`), avec son garde-fou
de divergence et ses tests sur le vrai MySQL de test. Ce lot produit le **contrat** consommé par `migrations-dev`,
`migrations-deploiement` et `migrations-ci`.

**Architecture** : un script POSIX `sh` (`migrer.sh`) qui appelle la CLI Prisma (`migrate diff`, `migrate resolve`,
`migrate deploy`) et un petit utilitaire Node (`etat-base.mjs`, via `@prisma/client`) qui classe la base en `vide`,
`sans-historique` ou `migree` (aucun client `mysql` n'existe dans les images Alpine ; Prisma est présent partout). Le
script ne réinitialise jamais une base.

**Stack** : sh (busybox/Alpine), Prisma 6, `@prisma/client`, Node 22, Vitest 4, MySQL 8 (base de test `_test`).

**Spec** : `docs/v4/specs/2026-12-03-45-v4-migrations-prisma-et-e2e-stables.md` (section « Organisation du travail » ;
elle fait autorité). Plan de la mission `migrations-e2e`, lot migrations-socle (n° 2) sur 7.

## Signalements au coordinateur

- Aucun fichier manquant ni appartenant à un autre lot. **Pas de scission** : toutes les tâches sont dépendantes.
- `Dockerfile` : **aucun changement nécessaire** pour `migrations-deploiement`. L'image `tools` est le stage `builder`
  (`COPY . .`), `.dockerignore` n'exclut pas `scripts/` : `scripts/db/` y est donc présent, avec `prisma/migrations/`.
  L'image `app` (stage `runner`) ne contient pas `scripts/` : le point d'entrée ne s'y appelle pas.
- Aucune commande générique de type `exec` n'existe dans le Makefile (hors périmètre) : les étapes qui génèrent la
  migration de base passent par `docker compose … exec app` (commande `docker`, permise), avec `DEV_COMPOSE` du
  Makefile (stack d'agent : `-p badge-ag-migrations-socle -f docker-compose.dev.yml -f docker-compose.agent.yml`).
  Le dépôt est monté dans `/app` du conteneur, donc les fichiers écrits apparaissent dans le worktree.
- `src/test-setup.ts` (lecture seule) fait un `deleteMany` sur la base `DATABASE_URL` avant chaque test, y compris pour
  les tests de `scripts/__tests__/` : les tests de ce lot s'y plient (leur base de test existe déjà, via `make test`).

## Contrat (consommé par migrations-dev, migrations-deploiement, migrations-ci)

**Point d'entrée** : `scripts/db/migrer.sh` (POSIX sh, lancé par `sh scripts/db/migrer.sh`, bit exécutable posé en plus).
Il se place lui-même à la racine du projet (`cd` sur `$(dirname "$0")/../..`) : le répertoire courant de l'appelant
n'importe pas, mais la racine doit contenir `node_modules` (CLI Prisma et `@prisma/client`) et `prisma/`.
Utilitaire associé : `scripts/db/etat-base.mjs` (appelé par le script ; ne pas l'appeler directement).

**Migration de base** : dossier `prisma/migrations/20261203120000_base/` (fichier `migration.sql`), plus
`prisma/migrations/migration_lock.toml` (`provider = "mysql"`). Le nom du dossier est une constante du script
(`BASE=20261203120000_base`).

**Appels**

| Où | Commande |
| --- | --- |
| Conteneur `app` de dev / d'agent (`$(DEV_COMPOSE) exec app …`) | `sh scripts/db/migrer.sh` (la variable `DATABASE_URL` du conteneur vise la base ; pour une autre base : `exec -e DATABASE_URL=<url> app sh scripts/db/migrer.sh`) |
| Image outils du déploiement (service `init`, `command`) | `["sh", "-c", "sh scripts/db/migrer.sh && SEED_MODE=reference npx tsx prisma/seed.ts"]` (WORKDIR `/app`, `DATABASE_URL` fournie par `env_file`) |
| CI (job avec MySQL de service) | `DATABASE_URL=<url> sh scripts/db/migrer.sh` (ou simplement `npx prisma migrate deploy` : base neuve) |

**Entrées**

- `DATABASE_URL` (obligatoire) : URL MySQL de la base cible.
- Option `--etat` (seule) : n'écrit rien, affiche sur la sortie standard **un seul mot** — `vide`, `sans-historique` ou
  `migree` — et sort en code 0 (`migrations-dev` s'en sert pour `test-db` : base de test `sans-historique` →
  `prisma migrate reset --force --skip-seed`, `_test` uniquement).
- Variables **réservées aux tests** : `MIGRER_SCHEMA` (chemin du `schema.prisma`, défaut `prisma/schema.prisma` ; le
  dossier `migrations/` est lu à côté de lui) ; `MIGRER_PRISMA` (commande Prisma, défaut `npx prisma`). Les
  consommateurs ne les définissent pas.

**Classement de la base** (`etat-base.mjs`, `information_schema.tables` du schéma courant) :
`migree` si la table `_prisma_migrations` existe ; sinon `sans-historique` si au moins une table existe ; sinon `vide`.

**Comportement**

| État | Actions | Sortie 0 si |
| --- | --- | --- |
| `vide` | `prisma migrate deploy` | déploiement réussi |
| `migree` | `prisma migrate deploy` (aucune migration en attente : ne fait rien) | déploiement réussi |
| `sans-historique` | 1. refus si `prisma/migrations/` contient autre chose que `<BASE>` et `migration_lock.toml` ; 2. garde-fou de divergence ; 3. `prisma migrate resolve --applied <BASE>` ; 4. `prisma migrate deploy` | tout réussi |

Garde-fou de divergence (état `sans-historique` seulement) : `prisma migrate diff --from-url "$DATABASE_URL"
--to-schema-datamodel <schema> --exit-code` (sans base fantôme). Code Prisma 0 = identiques, 2 = écart, autre = erreur.
Rien n'est marqué ni appliqué tant qu'il n'est pas passé. Idempotent : un second appel trouve `migree` et ne fait rien.
Aucune réinitialisation, aucun `--accept-data-loss`, aucun `--force-reset` dans le script.

**Codes de sortie**

| Code | Sens |
| --- | --- |
| 0 | succès (ou `--etat`) |
| 1 | échec de Prisma (`migrate deploy`, `resolve`, `diff` en erreur) ou base inaccessible |
| 2 | configuration invalide : `DATABASE_URL` absente, schéma ou dossier de migration de base introuvable, option inconnue |
| 3 | divergence : le schéma réel de la base diffère de `schema.prisma` ; rien n'est marqué |
| 4 | bascule refusée : `prisma/migrations/` contient d'autres migrations que la base ; rien n'est marqué |

**Messages** (stderr pour les erreurs, stdout pour le reste ; préfixe `migrer : `), exacts :

- `migrer : base vide, application des migrations.`
- `migrer : base déjà suivie par Prisma, application des migrations en attente.`
- `migrer : base existante sans historique de migrations, vérification du schéma avant bascule.`
- `migrer : schéma conforme, migration de base <BASE> marquée appliquée.`
- `migrer : migrations appliquées.`
- Erreurs : `migrer : DATABASE_URL est absente.` (2) · `migrer : option inconnue : <option>.` (2) · `migrer : schéma introuvable : <chemin>.` (2) ·
  `migrer : migration de base introuvable : <chemin>.` (2) · `migrer : impossible de lire l'état de la base.` (1) ·
  `migrer : bascule refusée, prisma/migrations contient d'autres migrations que la base (<liste>). Aucune modification n'a été faite.` (4) ·
  `migrer : le schéma de la base diffère de prisma/schema.prisma. Aucune modification n'a été faite ; le développeur doit trancher.` (3) ·
  `migrer : impossible de comparer le schéma de la base.` (1) · `migrer : échec du marquage de la migration de base.` (1) ·
  `migrer : échec de l'application des migrations.` (1).

## Exécution

- **Mission** : `migrations-e2e` · **Issue** : (renseignée par le superviseur)
- **Branche** : `feature/migrations-e2e-migrations-socle` · **Base** : `feature/migrations-e2e` · **Profil** : complet
- **Dépendances** : aucune (lots qui doivent être fusionnés dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 4

- [x] **Tâche 1** Migration de base et `migration_lock.toml` · `feature/migrations-e2e-migrations-socle`
  - [x] Générer `migration.sql` depuis `schema.prisma`
  - [x] Écrire `migration_lock.toml`
  - [x] Vérifier base vide → schéma identique
- [x] **Tâche 2** Utilitaire `etat-base.mjs` et tests de l'état
  - [x] Tests `vide` / `sans-historique` / `migree`
  - [x] Implémentation
- [x] **Tâche 3** Script `migrer.sh` et tests de comportement
  - [x] Tests (base vide, sans historique avec données, migrée, divergence, migrations en trop, erreurs de configuration)
  - [x] Implémentation
- [ ] **Tâche 4** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `prisma/migrations/**` [nouveau]
- `scripts/db/**` [nouveau]
- `scripts/__tests__/migrer*.test.ts` [nouveau]
- `docs/v4/plans/migrations-e2e/2-migrations-socle.md` (ce plan : Avancement)

## Fichiers en lecture seule

`prisma/schema.prisma` (aucun changement de schéma pendant la mission), `Makefile`, `make/**`, `docker-compose*.yml`,
`Dockerfile*`, `.github/workflows/**`, `scripts/deploy/**`, `scripts/ci/**`, `scripts/devteam-adaptateurs/**`,
`src/test-setup.ts`, `src/test-guard.ts`, `.claude/devteam.projet.md`, `docs/**` (hors ce plan), la spec, les plans des
autres lots.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de `CLAUDE.md` et `.claude/devteam.projet.md` : base `_test` seulement (jamais la base de dev) ; aucun mock de
la base ni de Prisma (vrai MySQL de test, vraie CLI Prisma) ; données de test créées en base réelle (bases jetables
dont le nom finit par `_test`) ; ne jamais modifier le code de production pour faire passer un test (s'arrêter et le
signaler) ; pas de `retry` ni de délai fixe ; toutes les commandes passent par `make` ou `docker`. Spécifiques au lot :

- Aucun changement de `prisma/schema.prisma`.
- Aucune occurrence de la commande `db push`, de `--accept-data-loss` ni de `--force-reset` dans `scripts/db/**` ni
  dans les tests (spec section 8 : plus aucun `db push` dans `scripts/`). Les tests fabriquent la base « à l'ancienne »
  avec `prisma migrate diff --from-empty --to-schema-datamodel … --script` puis `prisma db execute --stdin`.
- Rien ne se déploie, aucune commande sur un serveur.
- Couverture : `scripts/**` n'est pas dans le périmètre 100 % (`src/lib/**`, `src/app/api/**`), mais chaque branche
  du script (chaque code de sortie du contrat) a un test.
- Messages du script en français avec accents, exactement ceux du contrat.

## Points de revue

1. La migration de base est générée depuis `prisma/schema.prisma` tel qu'il est (identique à `v3.4.0` / `pre-v3.4.0`
   au 2026-12-03) et la base obtenue par `migrate deploy` n'a **aucun écart** avec `schema.prisma`.
2. Le script ne contient aucune réinitialisation ; l'ordre est : classer → refuser → comparer → marquer → déployer ;
   en cas de refus (3 ou 4) la table `_prisma_migrations` n'existe toujours pas.
3. Le comportement sur base à données est prouvé : aucune ligne perdue après bascule, second appel sans effet.
4. Les codes de sortie et messages du code sont exactement ceux du contrat de ce plan (les autres lots s'y réfèrent).
5. Les bases jetables des tests ont un nom en `_test` et sont supprimées en fin de test.

---

### Tâche 1 : migration de base et `migration_lock.toml`

**Fichiers :**
- Créer : `prisma/migrations/20261203120000_base/migration.sql`, `prisma/migrations/migration_lock.toml`
- Test : couvert à la tâche 3 (cas « base vide ») ; vérification manuelle ci-dessous.

**Interfaces :**
- Consomme : `prisma/schema.prisma` (lecture seule).
- Produit : dossier de base `20261203120000_base` (nom du contrat), fichier de verrou `provider = "mysql"`.

- [ ] **Étape 1** : vérifier que `schema.prisma` n'a pas bougé depuis `v3.4.0` :
  `git diff --stat v3.4.0 -- prisma/schema.prisma` (via `git`, après `git fetch --tags` si besoin) doit être vide ; sinon
  **s'arrêter et signaler** (anti-objectif de la spec : migration de base différente de la production).
- [ ] **Étape 2** : générer le SQL dans le conteneur du lot (stack démarrée par `make agent-up`) :
  `docker compose -p badge-ag-migrations-socle -f docker-compose.dev.yml -f docker-compose.agent.yml exec app sh -c
  'mkdir -p prisma/migrations/20261203120000_base && npx prisma migrate diff --from-empty --to-schema-datamodel
  prisma/schema.prisma --script > prisma/migrations/20261203120000_base/migration.sql'`
  (pas d'`exec` de redirection côté hôte). Vérifier que le fichier n'est pas vide et commence par `-- CreateTable`.
- [ ] **Étape 3** : écrire `prisma/migrations/migration_lock.toml` avec exactement :
  ```
  # Please do not edit this file manually
  # It should be committed to your version control system (e.g. Git)
  provider = "mysql"
  ```
- [ ] **Étape 4** : sur une base jetable du lot (nom en `_test`, par exemple `badge_migrations_socle_migrer_t1_test`,
  créée et supprimée via `docker compose … exec app` avec `prisma db execute --stdin`), appliquer
  `prisma migrate deploy` puis `prisma migrate diff --from-url <base> --to-schema-datamodel prisma/schema.prisma
  --exit-code` : code 0 attendu. Supprimer la base.
- [ ] **Étape 5** : cocher l'Avancement ; commit d'une ligne (`feat(db): migration de base prisma`).

---

### Tâche 2 : utilitaire `etat-base.mjs` et tests de l'état

**Fichiers :**
- Créer : `scripts/db/etat-base.mjs`, `scripts/__tests__/migrer-etat.test.ts`
- Test : `scripts/__tests__/migrer-etat.test.ts`

**Interfaces :**
- Consomme : `DATABASE_URL` ; `@prisma/client` ; la migration de base de la tâche 1.
- Produit : commande `node scripts/db/etat-base.mjs` qui écrit `vide`, `sans-historique` ou `migree` (une ligne) et sort
  en 0 ; en cas d'échec de connexion, écrit `migrer : impossible de lire l'état de la base.` sur stderr et sort en 1.

- [ ] **Étape 1** : écrire le test `migrer-etat.test.ts`, en s'inspirant de l'organisation de
  `scripts/__tests__/remote-deploy.test.ts` (constante `SCRIPT = path.resolve(__dirname, "../db/...")`, `spawnSync`,
  nettoyage en `afterEach`). Aides de test **dans ce fichier** (réutilisées à l'identique dans `migrer.test.ts`, qui peut
  les dupliquer : pas de fichier d'aide partagé, les deux fichiers sont exclusifs du lot et indépendants) :
  - `scratchUrl(suffix)` : prend `process.env.DATABASE_URL` (déjà en `_test`, garanti par `src/test-setup.ts`), remplace le
    nom de base par `<nom sans _test>_migrer_<suffix>_<pid>_test` (toujours un nom en `_test`) ;
  - `createDb(url)` / `dropDb(url)` : `CREATE DATABASE` / `DROP DATABASE IF EXISTS` via `PrismaClient` connecté à la base
    de test principale (`$executeRawUnsafe`, utilisateur root du MySQL de test) ; refuser (`throw`) tout nom qui ne finit
    pas par `_test` avant `DROP` ;
  - `legacyBase(url)` : fabrique une base « créée à l'ancienne » sans `_prisma_migrations` :
    `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script` capturé, puis
    `prisma db execute --url <url> --stdin` avec ce SQL (CLI Prisma via `spawnSync("npx", ["prisma", …])`, cwd racine du
    projet) ;
  - `run(args, env)` : `spawnSync("node", [SCRIPT], { env: { ...process.env, ...env } })` renvoyant `status`, `stdout`,
    `stderr`.
  Cas : base créée et vide → `vide` ; après `legacyBase` → `sans-historique` ; après `legacyBase` puis ajout d'une table
  `_prisma_migrations` (`CREATE TABLE _prisma_migrations (id INT)` via `prisma db execute`) → `migree` ; base `_prisma_migrations`
  seule → `migree` ; URL vers un hôte injoignable (`mysql://root:x@127.0.0.1:1/x`) → code 1 + message.
  Exécution : `make test-cible T=scripts/__tests__/migrer-etat.test.ts` → **échoue** (script absent).
- [ ] **Étape 2** : implémenter `etat-base.mjs` (`import prismaPkg from "@prisma/client"; const { PrismaClient } = prismaPkg;`,
  `SELECT table_name AS nom FROM information_schema.tables WHERE table_schema = DATABASE()`, classer comme dans le
  contrat, `$disconnect()` en `finally`, ligne unique sur stdout).
- [ ] **Étape 3** : relancer, tout vert ; cocher l'Avancement ; commit (`feat(db): classement de l'etat d'une base`).

---

### Tâche 3 : script `migrer.sh` et tests de comportement

**Fichiers :**
- Créer : `scripts/db/migrer.sh`, `scripts/__tests__/migrer.test.ts`
- Test : `scripts/__tests__/migrer.test.ts`

**Interfaces :**
- Consomme : `etat-base.mjs` (tâche 2), migration de base (tâche 1), CLI Prisma.
- Produit : le point d'entrée décrit dans « Contrat » (codes, messages, `--etat`, variables de test).

- [ ] **Étape 1** : écrire `migrer.test.ts` (aides de la tâche 2 dupliquées ; `SCRIPT = ../db/migrer.sh`, lancé par
  `spawnSync("sh", [SCRIPT, …])` avec `DATABASE_URL` = base jetable ; `vi.setConfig({ testTimeout: 120_000 })` car la
  CLI Prisma est lente ; aucun `retry`). Cas, chacun avec sa base jetable :
  1. **base vide** : code 0, message `base vide`, table `_prisma_migrations` créée avec 1 migration `<BASE>` appliquée,
     `prisma migrate diff --from-url … --to-schema-datamodel … --exit-code` = 0.
  2. **bascule sans perte** : `legacyBase` + une ligne réelle (`INSERT INTO BlockedEmail (id, email, createdAt)
     VALUES ('t1', 'a@example.test', NOW(3))` via `prisma db execute`) ; code 0, messages `sans historique` puis
     `marquée appliquée` ; la ligne est toujours là (`SELECT COUNT(*)` via `PrismaClient` sur la base jetable) ;
     `_prisma_migrations` contient `<BASE>` avec `finished_at` non nul.
  3. **idempotence** : relancer après le cas 2 : code 0, message `base déjà suivie`, aucune nouvelle ligne dans
     `_prisma_migrations`, ligne de données intacte.
  4. **divergence (code 3)** : `legacyBase` puis `ALTER TABLE BlockedEmail ADD COLUMN extra INT NULL` ; code 3,
     message de divergence sur stderr, `_prisma_migrations` **absente** (`--etat` = `sans-historique`), colonne `extra`
     toujours présente.
  5. **migrations en trop (code 4)** : copier `prisma/` dans un dossier temporaire (`mkdtemp`), y ajouter un dossier
     `20261204000000_autre/migration.sql` (SQL vide ou `SELECT 1;`), lancer avec `MIGRER_SCHEMA=<tmp>/prisma/schema.prisma`
     sur une base `legacyBase` ; code 4, message avec `20261204000000_autre`, `_prisma_migrations` absente.
  6. **base migrée + migration supplémentaire** : base vide migrée (cas 1), puis lancement avec le dossier temporaire du
     cas 5 : la migration en trop est appliquée (code 0), preuve que le refus 4 ne vaut qu'à la bascule.
  7. **échec de `migrate deploy` (code 1)** : dossier temporaire avec une migration `20261204000001_casse` au SQL
     invalide, sur base vide : code 1, message `échec de l'application des migrations`, aucune réinitialisation (la
     base de la migration de base reste en place).
  8. **configuration (code 2)** : `DATABASE_URL` absente ; option inconnue `--zzz` ; `MIGRER_SCHEMA` vers un fichier
     inexistant ; dossier temporaire sans `<BASE>` (migration de base introuvable).
  9. **`--etat`** : trois états, sans aucune écriture (base `sans-historique` reste `sans-historique`).
  10. **base inaccessible (code 1)** : URL injoignable → message `impossible de lire l'état de la base`.
  11. **statique** : le texte de `scripts/db/migrer.sh` ne contient ni `db push`, ni `--accept-data-loss`, ni
      `--force-reset`, ni `migrate reset`.
  Exécution : `make test-cible T=scripts/__tests__/migrer.test.ts` → **échoue** (script absent).
- [ ] **Étape 2** : implémenter `scripts/db/migrer.sh` (`#!/bin/sh`, `set -u`, `cd "$(dirname "$0")/../.."`) :
  constantes `BASE=20261203120000_base`, `SCHEMA="${MIGRER_SCHEMA:-prisma/schema.prisma}"`,
  `PRISMA="${MIGRER_PRISMA:-npx prisma}"`, `MIGRATIONS="$(dirname "$SCHEMA")/migrations"` ; fonctions `erreur code message`
  et `info message` ; ordre : option (`--etat` seul, ou inconnue → 2) → `DATABASE_URL` (2) → schéma (2) →
  `$MIGRATIONS/$BASE/migration.sql` (2) → état via `node scripts/db/etat-base.mjs` (échec → 1) → `--etat` : afficher et
  sortir 0 → selon l'état, séquence du contrat. Pour 4 : `ls -1 "$MIGRATIONS"` privé de `$BASE` et
  `migration_lock.toml`. Pour le diff : `$PRISMA migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel "$SCHEMA"
  --exit-code` ; `case $?` : 0 continuer, 2 → code 3, autre → code 1. Marquage :
  `$PRISMA migrate resolve --applied "$BASE" --schema "$SCHEMA"` (échec → 1). Déploiement :
  `$PRISMA migrate deploy --schema "$SCHEMA"` (échec → 1). `chmod +x`. Messages **exactement** ceux du contrat. Ne jamais
  afficher `DATABASE_URL` (mot de passe).
- [ ] **Étape 3** : relancer `make test-cible T=scripts/__tests__/migrer-etat.test.ts scripts/__tests__/migrer.test.ts` ;
  tout vert ; cocher l'Avancement ; commit (`feat(db): point d'entree de migration migrer.sh`).

---

### Tâche 4 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="scripts/__tests__/migrer-etat.test.ts scripts/__tests__/migrer.test.ts"`.
- [ ] `grep -rn "db push\|accept-data-loss\|force-reset" scripts/db prisma/migrations` (via `git grep`) : aucune occurrence.
- [ ] `make coverage-diff BASE=feature/migrations-e2e` : sans objet pour le code (aucun fichier de `src/lib/**` ni de
  `src/app/api/**` modifié) ; la commande doit rendre la main sans échec.
- [ ] `make check-generated` : sans objet (aucune doc de page touchée) ; `make migrations-check` : sans objet à ce stade
  (cible encore sur `prisma validate` ; la version stricte est dans `migrations-dev`).
- [ ] e2e : sans objet (aucune UI).
- [ ] Périmètre : `make devteam-perimetre LOT=migrations-socle PLAN=docs/v4/plans/migrations-e2e/2-migrations-socle.md
  BASE=origin/feature/migrations-e2e` ; attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou
  signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler ;
  rappeler dans le rapport le contrat final (nom du script, codes de sortie, dossier `20261203120000_base`) si un
  détail a changé par rapport à la section « Contrat » de ce plan.
