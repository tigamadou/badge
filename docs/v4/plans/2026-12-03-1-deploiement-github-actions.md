# Plan — Déploiement entièrement piloté par GitHub Actions

> **Spec** : [`../specs/2026-12-03-41-v4-deploiement-github-actions.md`](../specs/2026-12-03-41-v4-deploiement-github-actions.md)
> **Branche** : `feat/deploiement-github-actions` (partie de `development`)

## Exécution

- Plan unique, séquentiel, exécuté dans le **dossier principal** (pas d'`agent-stack.sh`).
- Toutes les commandes `make` dans le conteneur de dev (`make dev` démarré).
- **Aucun commit sans demande** de l'utilisateur (exécution manuelle, pas d'orchestration).
- La validation de ce plan vaut accord pour modifier `docker-compose*.yml`, `Caddyfile` et
  `.env.production.example`, fichiers de la liste « Actions à risque » de `CLAUDE.md`. Elle ne
  vaut **pas** accord pour publier une release ou une pré-release, ni pour se connecter au
  serveur : demander à chaque fois (tâches 9 et 10).

## Progression

| Task | Intitulé | Statut | Date | Notes |
|---|---|---|---|---|
| 1 | Manifeste des variables et `build-env.mjs` | [x] | 2026-12-03 | 13 tests verts (Vitest hors conteneur). Écarts : présence `required:prod` (SMTP), reCAPTCHA et `SEED_SUPER_ADMIN_*` facultatives ; valeurs écrites entre apostrophes (pas d'interpolation Compose), apostrophe refusée |
| 2 | `remote-deploy.sh` (remplace `deploy.sh`) | [x] | 2026-12-03 | 16 tests verts ; `pull` sur une copie temporaire des `.new` (`--project-directory`) ; `shellcheck` : 1 info (SC2012, noms maîtrisés) |
| 3 | Route `GET /api/health` et healthcheck de `app` | [~] | 2026-12-03 | Code et tests écrits (`src/lib/health.ts`) ; tests contre MySQL à lancer par `make test` |
| 4 | Compose et Caddy : fermeture des ports, phpMyAdmin privé | [~] | 2026-12-03 | Fait ; YAML valide ; `docker compose config -q` à lancer (pas de Docker ici) |
| 5 | Tests de fumée de prod indépendants des données | [~] | 2026-12-03 | Fait ; tests contre MySQL à lancer par `make test` |
| 6 | Sauvegarde : volume RustFS dans `make backup-prod` | [x] | 2026-12-03 | |
| 7 | Workflow `deploy.yml` | [x] | 2026-12-03 | `actionlint` : 0 erreur (4 infos shellcheck voulues). SSH en direct (empreinte vérifiée) au lieu des actions appleboy : nécessaire pour envoyer le script sur l'entrée standard |
| 8 | Documentation | [x] | 2026-12-03 | `DEPLOYMENT.md` réécrit ; mentions de `deploy.sh` corrigées (`Makefile`, `installation.md`) |
| 9 | Validation en préprod (avec l'utilisateur) | [ ] | | |
| 10 | Premier déploiement de prod (avec l'utilisateur) | [ ] | | |
| 11 | Vérification finale | [ ] | | |

## Fichiers du chantier

Créés : `deploy/env.manifest`, `scripts/deploy/build-env.mjs`, `scripts/deploy/remote-deploy.sh`,
`scripts/__tests__/build-env.test.ts`, `scripts/__tests__/remote-deploy.test.ts`,
`src/lib/health.ts`, `src/lib/__tests__/health.test.ts`, `src/app/api/health/route.ts`,
`src/app/api/health/__tests__/route.test.ts`.

Modifiés : `.github/workflows/deploy.yml`, `docker-compose.yml`, `docker-compose.preprod.yml`,
`Caddyfile`, `.env.production.example`, `scripts/smoke-tests.ts`,
`scripts/__tests__/smoke-tests.test.ts`, `Makefile` (cible `backup-prod` seulement),
`DEPLOYMENT.md`, la spec (journal).

Supprimés : `deploy.sh`, `scripts/__tests__/deploy-sh.test.ts`.

Lecture seule : `Dockerfile`, `.github/workflows/ci.yml`, `src/middleware.ts`, `prisma/**`,
`scripts/migrate-roles.ts`. Besoin d'y toucher → s'arrêter et le signaler.

## Global Constraints

Règles de test de `CLAUDE.md` :

- Vitest sur une base dont le nom finit par `_test` (`make test` la prépare) ;
- pas de mock de la base ni de Prisma : la route `/api/health` est testée contre le vrai MySQL ;
  seuls les services externes se mockent (ici : un faux binaire `docker` pour
  `remote-deploy.sh`, comme dans l'actuel `deploy-sh.test.ts`) ;
- fabriques `src/test/factories.ts` si des données sont nécessaires ;
- ne jamais modifier le code de production pour faire passer un test : s'arrêter et demander ;
- couverture 100 % sur `src/lib/**` et `src/app/api/**` (la route `health` en fait partie).

Autres règles :

- jamais de valeur de secret dans un log, un message d'erreur, un test ou un fichier versionné ;
- scripts shell POSIX (`sh`, pas de bashisme : le serveur exécute `sh -s`) ;
- `build-env.mjs` sans dépendance npm (lancé par `node` sur le runner sans `yarn install`).

## Task 1 — Manifeste des variables et `build-env.mjs`

1. Écrire `deploy/env.manifest` (format de la spec § 1) à partir des clés de
   `.env.production.example`, avec le classement *secret* / *var* de la spec. `required` pour
   toutes les clés sauf `SEED_SUPER_ADMIN_NAME` et `FEDAPAY_*`. `RUSTFS_*` absentes (dérivées).
2. Tests d'abord (`scripts/__tests__/build-env.test.ts`), le script lancé en sous-processus :
   - lit les valeurs dans `VARS_JSON` pour `var`, dans `SECRETS_JSON` pour `secret`, et ignore
     une valeur rangée du mauvais côté ;
   - écrit `KEY=valeur` dans l'ordre du manifeste, droits `600` ;
   - ajoute `RUSTFS_ACCESS_KEY` / `RUSTFS_SECRET_KEY` copiées de `S3_*` ;
   - respecte la colonne `ENV` (une clé `prod` absente du fichier de préprod) ;
   - clé `required` absente ou vide : sortie 1, message listant **les noms** manquants, aucune
     valeur dans la sortie (le test injecte des valeurs reconnaissables et vérifie leur absence
     de stdout et stderr), aucun fichier écrit ;
   - clé `optional` absente : ligne `KEY=` ;
   - valeur contenant `\n` ou `\r` : refus nommant la clé ;
   - ligne de manifeste invalide (type ou présence inconnus) : refus ;
   - `.env.production.example` liste exactement les clés du manifeste plus les clés dérivées.
3. Écrire `scripts/deploy/build-env.mjs` jusqu'au vert. Usage :
   `node scripts/deploy/build-env.mjs <prod|preprod> <fichier-sortie>`.
4. Mettre `.env.production.example` en cohérence (ajouter les clés absentes, commentaire en
   tête : « Les valeurs vivent dans GitHub (environnements prod et preprod), voir DEPLOYMENT.md »).

## Task 2 — `remote-deploy.sh`

1. Tests d'abord (`scripts/__tests__/remote-deploy.test.ts`), en reprenant le harnais de
   `deploy-sh.test.ts` (faux `docker` qui journalise ses arguments et peut échouer sur un motif,
   `HOME` temporaire). Le script est lancé comme sur le serveur : `sh -s <env> <tag> < script`.
   Cas :
   - syntaxe valide (`sh -n`) ;
   - prod, premier lancement (pas de `.deployed-tag`, `badge-db` absent) : pas de dump,
     `pull` sur le compose `.new`, `caddy validate`, installation des `.new` (les anciens en
     `.prev` quand ils existent), `up -d --wait --wait-timeout 300 --remove-orphans`,
     `.deployed-tag` écrit, `migrate-roles`, `Caddyfile` réécrit sur place (même inode : le test
     compare l'inode avant et après), `caddy reload`, `image prune -f` — ordre exact vérifié ;
   - prod avec `badge-db` en marche : dump avant le `pull`, 7 dumps au plus conservés ;
   - échec du dump, du `pull` ou du `caddy validate` : sortie 1, **aucun fichier** de
     `~/prod/badge` modifié (le test compare le contenu des fichiers avant et après), aucun
     `up` ;
   - échec de `up` en prod avec tag précédent : `.prev` remis en place, `up -d --wait` avec
     `BADGE_TAG` = ancien tag, `logs` affichés, `.deployed-tag` inchangé, sortie 1 ;
   - échec de `up` en prod sans tag précédent : pas de retour arrière, sortie 1 ;
   - échec de `up` en préprod : pas de retour arrière, sortie 1 ;
   - préprod : pas de dump ni de Caddy ; `stop app worker` puis `run --rm seed-demo` après le
     `pull` ; échec de `seed-demo` : arrêt sans `up` (message actuel conservé) ;
   - échec de `migrate-roles` : sortie 1, pas de retour arrière ;
   - tag invalide (caractères hors `[A-Za-z0-9._-]`) ou environnement inconnu : refus immédiat.
2. Écrire `scripts/deploy/remote-deploy.sh` jusqu'au vert. `docker compose` toujours appelé avec
   `-p` explicite (`badge` / `badge-preprod`) pour que le compose `.new` vise le même projet.
3. Supprimer `deploy.sh` et `scripts/__tests__/deploy-sh.test.ts`.

## Task 3 — Route `GET /api/health` et healthcheck

1. Test d'abord (`src/app/api/health/__tests__/route.test.ts`) contre la vraie base de test :
   200 et `{"status":"ok"}` ; corps sans autre champ ; en-tête `Cache-Control: no-store`.
   Cas 503 : `src/lib/health.ts` expose `checkHealth(db)` qui reçoit le client ; son test lui
   passe un vrai `PrismaClient` pointant vers une base injoignable (pas de mock). La route ne
   fait qu'appeler `checkHealth(prisma)`.
2. Écrire `src/lib/health.ts` (`SELECT 1` via `db.$queryRaw`, délai court) et
   `src/app/api/health/route.ts` (aucun `logActivity`, `dynamic = "force-dynamic"`).
3. Vérifier que `src/middleware.ts` ne garde pas `/api/health` (son `matcher` ne vise que
   `/api/org`, `/api/platform`, `/api/profile`) : test d'appel sans session.
4. Compose (prod et préprod) : `healthcheck` de `app` (commande `node -e … fetch …` de la
   spec § 7, intervalle 10 s, `timeout` 5 s, `retries` 5, `start_period` 60 s) ; `worker` :
   `depends_on: app: condition: service_healthy`.

## Task 4 — Compose et Caddy

1. `docker-compose.yml` : retirer `ports` de `mysql` ; `phpmyadmin` : `ports: ["127.0.0.1:8080:80"]` ;
   `caddy` : retirer `phpmyadmin` de `depends_on`.
2. `docker-compose.preprod.yml` : retirer les ports `3500`, `33061`, `9002`, `10001` ;
   `phpmyadmin` : `127.0.0.1:8081:80`. Avant de retirer, rechercher tout usage de ces ports dans
   le dépôt (`Makefile`, docs, scripts) et l'adapter ou le signaler.
3. `Caddyfile` : retirer `pma.badge.bj` et `preprod.pma.badge.bj`.
4. Vérifier : `docker compose -f … config -q` pour les deux fichiers (avec un `.env` factice).

## Task 5 — Tests de fumée de prod

1. `scripts/__tests__/smoke-tests.test.ts` : remplacer les cas « prod : une organisation /
   un évènement fait échouer » par « prod : des organisations et évènements en base, ok ».
2. `scripts/smoke-tests.ts` : retirer les contrôles 0 organisation / 0 évènement de
   `BADGE_ENV=prod` ; garder les contrôles indépendants des données.

## Task 6 — Sauvegarde

`Makefile`, cible `backup-prod` : ajouter l'archive du volume `badge_rustfs_data`
(`rustfs-$(TS).tar.gz`), même méthode que `uploads`. Ne pas toucher aux autres cibles.

## Task 7 — Workflow `deploy.yml`

1. Déclencheurs : `release: published` et `workflow_dispatch` (entrées `environment` :
   `prod` | `preprod`, `tag` : chaîne).
2. `resolve` : cible et tag (release ou entrées) ; tag validé `^[A-Za-z0-9._-]+$` ; **prod :
   refus si le commit du tag n'est pas dans `main`** (`fetch-depth: 0`,
   `git merge-base --is-ancestor`) ; sortie `build` = vrai pour une release, faux pour un
   `workflow_dispatch`.
3. `build-and-push` : inchangé, sauté si `build` est faux.
4. `check-image` (dispatch seulement) : l'image `ghcr.io/tigamadou/badge:<tag>` existe
   (`docker manifest inspect`), sinon échec.
5. `deploy` : `environment: <cible>` ; `concurrency: deploy-<cible>`,
   `cancel-in-progress: false` ; étapes :
   - checkout clairsemé (`deploy/`, `scripts/deploy/`, fichiers compose, `Caddyfile`) ;
   - « Construire le fichier d'environnement » : `env: SECRETS_JSON: ${{ toJSON(secrets) }}`,
     `VARS_JSON: ${{ toJSON(vars) }}`, uniquement `node scripts/deploy/build-env.mjs …` dans
     `$RUNNER_TEMP` ;
   - copie des `.new` (`appleboy/scp-action`, `deploy` comme aujourd'hui) puis suppression du
     fichier sur le runner (`if: always()`) ;
   - exécution : `ssh … 'sh -s <cible> <tag>' < scripts/deploy/remote-deploy.sh` (clé et
     empreinte depuis les secrets existants `SSH_KEY`, `VPS_HOST`, `VPS_FINGERPRINT`) ;
   - tests de fumée par SSH ;
   - résumé (`$GITHUB_STEP_SUMMARY`) : cible, tag, `docker compose ps`.
6. Vérifier avec `actionlint` (image Docker `rhysd/actionlint`) : zéro erreur.

## Task 8 — Documentation

`DEPLOYMENT.md` réécrit autour du nouveau fonctionnement :

- où vivent les valeurs, comment en ajouter une (manifeste + GitHub), import initial avec
  `gh secret set -f` / `gh variable set -f` ;
- déployer, redéployer un tag, revenir en arrière (automatique et manuel), restaurer un dump ;
- règle des changements de schéma destructifs en deux versions ;
- accès à phpMyAdmin et MySQL par tunnel SSH ;
- `main` branche principale, release de prod depuis `main` uniquement ;
- suppression des sections devenues fausses (`deploy.sh`, copie manuelle, rsync).

Journal de la spec mis à jour. Pas de page de l'application modifiée : `make docs-check` doit
rester vert sans `docs-stamp`.

## Task 9 — Validation en préprod (avec l'utilisateur)

1. L'utilisateur crée l'environnement `preprod` et y importe les valeurs.
2. Avec son accord : push de la branche, PR vers `development`, fusion, pré-release.
3. Vérifier les critères 1, 2 (pré-release avec une variable volontairement retirée), 3, 5
   (`nmap` depuis l'extérieur), 8, et le comportement de `up --wait` avec `init` (risque de la
   spec ; repli prévu si besoin).

## Task 10 — Premier déploiement de prod (avec l'utilisateur)

1. L'utilisateur crée l'environnement `prod` (relecteur obligatoire) et y importe les valeurs
   corrigées (`S3_ENDPOINT`, `FEDAPAY_*`).
2. Avec son accord : PR `development` → `main`, release depuis `main`.
3. Vérifier les critères 4 et 6 ; connexion du super admin, e-mail reçu, badge généré et scanné ;
   changement du mot de passe du super admin puis retrait de `SEED_SUPER_ADMIN_PASSWORD`.
4. L'utilisateur supprime `deploy.sh` et `Caddyfile.bak-minio` du serveur.

## Task 11 — Vérification finale

`make lint && make typecheck && make test-coverage` verts ; `make docs-check` vert ; spec passée
au statut « implémentée » ; progression de ce plan à jour.

## Review Focus

- Aucune valeur de secret ne peut apparaître dans un log du workflow ni dans une sortie de
  `build-env.mjs` ou `remote-deploy.sh`.
- Tout échec avant l'étape de bascule laisse `~/<env>/badge` strictement inchangé.
- Le retour arrière remet **les trois** fichiers (`compose`, env, tag) de façon cohérente.
- `Caddyfile` réécrit sur place (inode conservé), validé avant.
- Plus aucun port interne publié sur une interface publique.
- `/api/health` n'expose rien d'autre que `status`.
