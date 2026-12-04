# Valeurs du projet pour devteam

Réponses de Badge au contrat de devteam : une section par clé. Les lignes de la forme `- Libellé : …` sont lues
par le diagnostic : garder leur libellé exact. Les chiffres de budget ne sont **jamais recopiés ici** : ils vivent
dans le document cité par `budget`.

## docker

Toutes les commandes de build, test, lint et génération passent par des cibles `make` qui lancent des conteneurs
(`$(DEV_COMPOSE) exec app …`). Sur l'hôte : `docker`, `make`, `git`, `gh` seulement.

- Hors contrat : `make test-e2e-ui` (débogage visuel Playwright sur l'hôte) n'est jamais lancé par un agent.

## agent_env

- `make agent-up LOT=<lot> PROFIL=<profils> BASE=<branche>`, `make agent-down LOT=<lot>`, `make agent-status`.
- Worktree `../badge-wt-<lot>` sur la branche `<BASE>-<lot>` ; projet Compose `badge-ag-<lot>` (surcouche
  `docker-compose.agent.yml`). Moteur du kit configuré par `devteam.agent.conf` et les adaptateurs de
  `scripts/devteam-adaptateurs/`.
- Au démarrage, `app` applique les migrations (`scripts/db/migrer.sh`) dans la base du lot ; `worker` attend que `app` soit
  sain ; `app` et `worker` lisent le `.env` du dépôt principal (adaptateur `envfile`).
- `agent-down` arrête les conteneurs et garde worktree, branche et bases ; après un changement de
  `docker-compose.agent.yml`, `agent-down` puis `agent-up` pour recréer les conteneurs. Nettoyage manuel d'un lot
  fusionné (destructif, à faire une fois le lot fusionné) : `make db-drop-agent LOT=<lot>`, `git worktree remove`, `git branch -d`.
- Worktree d'intégration `../badge-wt-integration` sur `feature/<slug>`.
- Profil `complet` : app, worker et Mailpit propres à l'agent ; MySQL, RustFS et le renderer sont ceux de la stack
  principale (partagés).
- « Pas de place » de `agent-up` : ligne `agent-env : pas de place : …` (code 75 du script, réessayer plus tard) ;
  autres échecs = erreur.
- La stack principale se lance toujours depuis le dépôt principal.

## isolation

- Ressources isolées par lot : base `badge_<lot>` (tirets du lot remplacés par `_`), base de test `badge_<lot>_test`, base fantôme des migrations `badge_<lot>_shadow` (même dérivation ; l'adaptateur
  `mysql` refuse aussi les noms en `_shadow`, que `src/test-guard.ts` ne concerne pas), buckets
  `badge-<lot>` et `badge-<lot>-test`, Mailpit propre, port de l'app réservé à l'agent dans la plage 3790-3799
  (publié sur `127.0.0.1`). Le serveur MySQL, RustFS et le renderer sont
  partagés (une base et un bucket par agent, jamais un service dupliqué).
- Garde-fou : `src/test-guard.ts`
- Avec `AGENT_LOT`, le garde-fou n'accepte que `badge_<lot>_test` (ni `badge`, ni `badge_test`, ni un autre lot) ;
  l'adaptateur `mysql` refuse aussi `badge` et les noms en `_test`.

## cibles

Toutes lancées depuis le worktree : `make test-cible T=<chemins>`, `make coverage-diff BASE=<branche>`, `make lint`,
`make typecheck`, `make generate`, `make check-generated`, `make migrations-check`, `make e2e-fixtures`, `make e2e`,
`make e2e-cible BASE=<branche>`.

- `test-cible` : `make test FILE="<chemins>"`.
- `coverage-diff` : `scripts/ci/selection-tests.sh <BASE>` (sur l'hôte : git seulement) décide ; fichier transversal
  modifié : `make test-coverage` (suite et couverture globales) ; sinon `yarn vitest related --run <fichiers modifiés>`
  dans le conteneur `app`, avec couverture à 100 % sur les seuls fichiers modifiés de `src/lib/**` et `src/app/api/**` ;
  rien à lancer (docs seules) : sortie sans test. `BASE` obligatoire. Même sélection que la CI (spec 44).
- `e2e-cible` : e2e choisis par le même script : `make test-e2e` complet, ou seulement les specs et dossiers
  sélectionnés (`FILE="<chemins>"`), ou rien. À lancer en plus de `coverage-diff` quand le diff touche des pages ; le jeton
  e2e du budget s'applique.
- `generate` : `make docs-stamp PAGES="<docs touchées>"` ; `PAGES` obligatoire, **jamais `all`** (cela
  tamponnerait des docs obsolètes sans relecture).
- `check-generated` : `make docs-check`.
- `migrations-check` : `prisma validate` puis `prisma migrate diff --from-migrations prisma/migrations
  --to-schema-datamodel prisma/schema.prisma --shadow-database-url <base fantôme> --exit-code` (échoue si le schéma a
  changé sans migration). `make migration NOM=<nom>` écrit la migration à relire ; `make shadow-db` crée la base fantôme.
- `e2e-fixtures` : `make db-seed` ; `e2e` : `make test-e2e`.

## branches

- Intégration : `development`
- Protégées : `development`, `main`.
- Nommage : `feature/<slug>`, `feature/<slug>-<lot>`, `fix/<slug>-<sujet>`.
- PR de lot vers `feature/<slug>`, fusionnée en merge commit par le lead dev ; PR finale vers la branche
  d'intégration, **jamais fusionnée par un agent**.
- Commits : Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, scope facultatif), en français
  ASCII ; aucune mention d'IA, aucun trailer.

## ci

- Check requis : `ci-ok`
- Déclenché sur toute PR. `gh` authentifié (`gh auth status`).
- Job agrégateur `ci-ok` de `.github/workflows/ci.yml`, qui dépend de `selection`, `lint`, `typecheck`,
  `unit-integration` et `e2e` (un job sauté par la sélection compte comme réussi). Runners hébergés par GitHub.
- Une PR de lot est **ciblée** (`scripts/ci/selection-tests.sh`) ; push sur `development`, PR vers `main`, label
  `ci:complet` ou fichier transversal : CI complète.

## budget

- Document : `devteam.agent.conf`
- Jeton e2e : 1
- Plafond d'agents simultanés, coûts et marge : dans ce document (`plafond:` de `DEVTEAM_RESSOURCES`) ; le surcoût du
  seul e2e à la fois est réservé une fois dans la marge.

## generes_migrations

- Générés : `src/content/page-docs/index.generated.ts`, `src/content/page-docs/manifest.generated.ts`
- En conflit sur un fichier généré : prendre un côté, `make generate PAGES="<docs touchées>"`, puis
  `make check-generated`.
- Migrations : `prisma/migrations/` (migration de base + migrations versionnées, relues en PR), appliquées par
  `scripts/db/migrer.sh` (`make db-migrate`, alias `make db-push`) ; jamais de `db push` ni de `--accept-data-loss`.
  Un changement de `prisma/schema.prisma` s'accompagne de `make migration NOM=<nom>`. Un modèle Prisma appartient à
  **un seul lot actif** ; un modèle partagé remonte dans un lot amont. `make migrations-check` à chaque fusion.
  Deux lots qui ajoutent chacun une migration : l'ordre des horodatages décide ; en cas de conflit, régénérer la
  seconde (`make migration`) après fusion de la première.

## taches_planifiees

Application de bureau Claude ouverte, machine éveillée, Docker lancé.

## stack_principale

Démarrage : `make dev` ; vérification : `docker compose -f docker-compose.dev.yml ps` (tous les services
`running`).

## notification

Outil `PushNotification` s'il est disponible dans la session, sinon une ligne `NOTIF …` dans
`.superpowers/sdd/<slug>/state.md`.

## plans

- Specs : `docs/v4/specs` ; plans : `docs/v4/plans/<slug>/<n>-<lot>.md` + `README.md` de la mission.
- Labels : `devteam:<slug>`, `lot:<id>`, `role:dev`, `role:testeur`, `role:planificateur`, `type:lot`, `type:ci`,
  `type:test`, `type:revue`, `etat:pret`, `etat:en-cours`, `etat:en-revue`, `etat:a-corriger`, `etat:bloque`,
  `revue:ok`.
