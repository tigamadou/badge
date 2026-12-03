# Mise en conformité devteam — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : remplir les points 2 (environnement d'agent), 3 (isolation) et 7 (budget) du contrat devteam, pour
que `/devteam:demarrer` accepte le projet.

**Architecture** : moteur d'environnement d'agent du kit devteam (`agent-env.sh`), configuré par
`devteam.agent.conf` ; adaptateurs propres au projet dans `scripts/devteam-adaptateurs/` ; surcouche
`docker-compose.agent.yml` existante ; le Makefile dérive la stack de l'agent de `AGENT_LOT` (`.agent.env`).

**Stack** : Make, Docker Compose, bash (bats pour les tests du kit), Vitest pour le garde-fou.

**Spec** : `docs/v4/specs/2026-12-03-43-v4-conformite-devteam.md` (elle fait autorité). Plan **séquentiel**, hors
mission devteam (le contrat n'est pas encore rempli).

## Exécution

- **Branche** : `chore/installation-devteam` (branche courante) · **Base** : `development` (pour la vérification de l'environnement `essai`, la base retenue a été `chore/installation-devteam`, la branche courante).
- Exécution séquentielle (`superpowers:subagent-driven-development` ou à la main), dans le dépôt principal, stack de
  dev démarrée (`make dev`).
- Aucun commit sans demande explicite du développeur ; message d'une ligne au format Conventional Commits, en français
  ASCII, sans trailer ni mention d'IA. Jamais de `--force`, jamais de `--no-verify`.
- Rien qui touche la préprod, la prod ou un serveur distant.

## Avancement

Statut : ✅ terminé · Prochaine tâche : aucune

- [x] **Tâche 1** Configuration et adaptateurs (`devteam.agent.conf`, `scripts/devteam-adaptateurs/`)
- [x] **Tâche 2** Kit, ensemble `agent` (`kit.sh appliquer`)
- [x] **Tâche 3** Surcouche Compose et dérivation dans le Makefile
- [x] **Tâche 4** Garde-fou de test par lot (`src/test-guard.ts`)
- [x] **Tâche 5** Mesure du budget et chiffres dans `devteam.agent.conf`
- [x] **Tâche 6** Documentation (installation, fichier projet)
- [x] **Tâche 7** Vérification de bout en bout et nouveau diagnostic

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après vérification verte**.

## Fichiers touchés

- `devteam.agent.conf` [nouveau]
- `scripts/devteam-adaptateurs/**` [nouveau]
- `scripts/devteam/agent-env/**`, `make/devteam-agent.mk` [nouveau, copiés par le kit, jamais modifiés à la main]
- `docker-compose.agent.yml`
- `Makefile` (bloc de dérivation de la stack d'agent)
- `src/test-guard.ts`, `src/__tests__/test-guard.test.ts` (ou le test existant du garde-fou)
- `docs/v4/installation.md` (section « Stacks d'agents »), `.claude/devteam.projet.md`
- ce plan (Avancement)

## Contraintes globales

Règles de test de `CLAUDE.md` : base de test dédiée en `_test`, aucun mock de la base ni de Prisma, fabriques
`src/test/factories.ts`, ne jamais modifier le code de production pour faire passer un test (s'arrêter et demander),
couverture 100 % sur `src/lib/**` et `src/app/api/**`. Toutes les commandes passent par `make`. Ne jamais lancer
`make db-reset`, `make db-drop-agent` ni supprimer de volume sans accord.

## Points de revue

1. Un agent ne peut atteindre ni la base de dev `badge`, ni `badge_test`, ni la base d'un autre lot.
2. La stack principale n'est jamais arrêtée ni modifiée par `agent-up` / `agent-down`.
3. Aucun chiffre de budget hors de `devteam.agent.conf`.

---

### Tâche 1 : configuration et adaptateurs

**Fichiers :** créer `devteam.agent.conf` (copie de `<plugin>/kit/devteam.agent.conf.exemple`),
`scripts/devteam-adaptateurs/mysql.sh`, `port.sh`, `plafond.sh` (copies de `<plugin>/kit/adaptateurs-exemples/`).

- [ ] Copier l'exemple de configuration et le remplir : `DEVTEAM_PROJET=badge`, `DEVTEAM_PROFILS="complet"`,
  `DEVTEAM_SERVICES_complet="app worker agent-mailpit"`, `DEVTEAM_PROJET_PRINCIPAL=badge`,
  `DEVTEAM_SERVICES_INFRA="mysql rustfs renderer"`,
  `DEVTEAM_COMPOSE_FICHIERS="docker-compose.dev.yml docker-compose.agent.yml"`,
  `DEVTEAM_RESSOURCES="mysql:badge_{lot} port:3790-3799 plafond:4"`, `DEVTEAM_MARGE_MO=2000` ; coûts laissés à 0
  jusqu'à la tâche 5.
- [ ] Copier les trois adaptateurs. Adapter `mysql.sh` : remplacer les `-` du nom par `_` avant validation (un lot
  peut contenir des tirets, un nom de base MySQL non) et exporter `DB_NAME`.
- [ ] Vérifier : `scripts/devteam-adaptateurs/mysql.sh variables a-b badge_a-b` affiche `export DB_NAME=badge_a_b`.

### Tâche 2 : kit, ensemble `agent`

- [ ] `bash <plugin>/outils/kit.sh appliquer <plugin> <projet>` : copie `scripts/devteam/agent-env/**` et
  `make/devteam-agent.mk` (inclus par le Makefile dès que `devteam.agent.conf` existe).
- [ ] `make devteam-test` (tests bats du kit, en conteneur) vert ; `make -n agent-up LOT=x PROFIL=complet BASE=y`,
  `make -n agent-down LOT=x`, `make -n agent-status` répondent sans « No rule to make target ».

### Tâche 3 : surcouche Compose et dérivation dans le Makefile

**Fichiers :** modifier `docker-compose.agent.yml`, `Makefile`.

- [ ] `docker-compose.agent.yml` : `DATABASE_URL` sur `${DB_NAME}`, port `127.0.0.1:${AGENT_PORT}:3000`,
  `NEXTAUTH_URL` sur `${AGENT_PORT}`, `S3_BUCKET` sur `badge-${AGENT_LOT}`, et `AGENT_LOT: ${AGENT_LOT}` dans
  l'environnement de `app` (lu par le garde-fou). Mettre à jour le commentaire d'en-tête (moteur devteam au lieu de
  `scripts/agent-stack.sh`).
- [ ] `Makefile`, juste après `-include .agent.env` : si `AGENT_LOT` est défini, `DEV_COMPOSE` = `docker compose -p
  badge-ag-$(AGENT_LOT) -f docker-compose.dev.yml -f docker-compose.agent.yml`, `DB_HOST` =
  `host.docker.internal:33060`, `S3_TEST_BUCKET` = `badge-$(AGENT_LOT)-test` ; `DB_NAME` vient de `.agent.env`.
  Mettre à jour le commentaire existant.
- [ ] Vérifier : `make agent-up LOT=essai PROFIL=complet BASE=development` crée `../badge-wt-essai` sur
  `development-essai`, la base `badge_essai`, et démarre `badge-ag-essai` ; dans le worktree, `make -n test` vise
  `badge-ag-essai` et `badge_essai_test` ; la stack principale est intacte (`docker compose -f docker-compose.dev.yml
  ps`).

### Tâche 4 : garde-fou de test par lot

**Fichiers :** modifier `src/test-guard.ts` ; test du garde-fou (existant ou nouveau, à côté des autres tests de
`src/`).

**Interfaces :** `assertTestDatabase(url, lot = process.env.AGENT_LOT)`.

- [ ] Écrire les tests : sans `AGENT_LOT`, comportement actuel (nom en `_test` exigé) ; avec `AGENT_LOT=a-b`, seule
  `badge_a_b_test` passe, `badge_test` et `badge_autre_test` sont refusées avec un message qui nomme la base attendue.
  Les voir échouer.
- [ ] Implémenter ; `make test-cible T=<test du garde-fou>` vert ; `make test-coverage` vert (100 %).

### Tâche 5 : mesure du budget

- [x] Stack principale seule : `docker stats --no-stream` en régime établi, puis pendant `make test-coverage` ; pic
  arrondi → `DEVTEAM_STACK_MO`.
- [x] Environnement `essai` seul : régime établi, puis pendant `make typecheck`, `make test-coverage` et `make e2e`
  lancés dans son worktree ; pic arrondi → `DEVTEAM_COUT_MO_complet`.
- [x] `make agent-status` affiche un budget cohérent (au moins 4 agents si la mesure le permet ; sinon ajuster
  `plafond:` et le noter dans la spec).

### Tâche 6 : documentation

- [x] `docs/v4/installation.md`, section « Stacks d'agents » : retirer l'encart « En cours de remplacement », décrire
  `make agent-up` / `agent-down` / `agent-status`, `devteam.agent.conf`, les adaptateurs, le garde-fou par lot.
- [x] `.claude/devteam.projet.md` : vérifier que les sections `agent_env`, `isolation` et `budget` décrivent ce qui a
  été construit (ports, plafond, noms de ressources).

### Tâche 7 : vérification de bout en bout

- [ ] Dans `../badge-wt-essai` : `make test-cible T=src/lib`, `make lint`, `make typecheck`, `make e2e-fixtures`,
  `make e2e` ; aucune donnée écrite dans `badge` ni `badge_test` (vérifier par phpMyAdmin ou `SELECT` du nombre de
  lignes avant/après).
- [ ] `make agent-down LOT=essai` ; la stack principale tourne toujours.
- [ ] Dans le dépôt principal : `make lint`, `make typecheck`, `make test` verts.
- [ ] `bash <plugin>/outils/diagnostic.sh <projet>` : neuf points `rempli`, structure `ok`.
- [ ] Demander au développeur l'accord pour `make db-drop-agent LOT=essai` et la suppression du worktree
  `../badge-wt-essai` et de la branche `development-essai`.
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commandes et résultats, points à signaler.
