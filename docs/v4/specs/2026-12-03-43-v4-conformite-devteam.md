# Badge : mise en conformité avec le contrat devteam

> Rédigée par `/devteam:conformite` le 2026-12-03 ; à valider par le développeur avant exécution. Elle s'exécute de
> façon **séquentielle** (le contrat n'étant pas rempli, une mission parallèle est impossible), par exemple avec
> `superpowers:subagent-driven-development`, à partir du plan joint
> (`docs/v4/plans/2026-12-03-3-conformite-devteam.md`).

## 1. Diagnostic de départ

Structure : **ok** (un seul dépôt). Après la génération directe du 2026-12-03 (fichier projet, kit, `make/standard.mk`,
inclusions du Makefile, job `ci-ok`, protection de `development` et `main`, `.claude/settings.json`) :

| # | Point | État attendu | Reste à faire |
| --- | --- | --- | --- |
| 1 | docker | rempli | — |
| 2 | agent_env | absent | `agent-up` / `agent-down` / `agent-status` (moteur devteam) |
| 3 | isolation | partiel | branchement des ressources par lot sur le moteur |
| 4 | cibles | rempli | — |
| 5 | branches | rempli | — |
| 6 | ci | rempli | — |
| 7 | budget | absent | `devteam.agent.conf` et coûts mesurés |
| 8 | generes_migrations | rempli | — |
| 9 | taches_planifiees | rempli | — |

## 2. Ce qui reste à construire, et pourquoi

### Point 2 : environnement d'agent

- **Moteur : celui du kit devteam** (`scripts/devteam/agent-env/agent-env.sh`, `make/devteam-agent.mk`,
  `devteam.agent.conf`). Le projet avait son propre script (`scripts/agent-stack.sh`, retiré au commit 4aa0907) ; le
  moteur du kit apporte le budget mémoire, le verrou, le signal « pas de place » (code 75) et ses tests bats, que le
  script maison n'avait pas. La surcouche `docker-compose.agent.yml` existante est conservée et adaptée.
- **Profil unique `complet`** : services `app`, `worker`, `agent-mailpit`. MySQL, RustFS et le renderer restent ceux
  de la stack principale (projet Compose `badge`, `DEVTEAM_SERVICES_INFRA="mysql rustfs renderer"`).
- **Branchement sur le Makefile** : le moteur écrit `.agent.env` dans le worktree (lignes `export NOM=valeur`, sans
  espace), déjà inclus par le Makefile (`-include .agent.env`). Comme une valeur ne peut pas contenir d'espace,
  `DEV_COMPOSE`, `DB_HOST`, `TEST_DATABASE_URL` et `S3_TEST_BUCKET` sont **dérivés dans le Makefile** quand
  `AGENT_LOT` est défini (projet `badge-ag-<lot>`, fichiers `docker-compose.dev.yml` + `docker-compose.agent.yml`,
  MySQL par `host.docker.internal:33060`).
- **`docker-compose.agent.yml`** : lit `DB_NAME` et `AGENT_PORT` (écrits par les adaptateurs) au lieu de
  `AGENT_LOT` / `AGENT_APP_PORT` ; port de l'app publié sur `127.0.0.1` seulement ; aucun nom de conteneur figé (déjà
  le cas).
- **Branche du lot** : le moteur crée `<base>-<lot>`, soit `feature/<slug>-<lot>` (convention retenue).

### Point 3 : isolation des données

| Ressource | Isolation par lot | Adaptateur |
| --- | --- | --- |
| Base MySQL | `badge_<lot>` (tirets du lot changés en `_`) | `mysql` (copié du kit, adapté) |
| Base de test | `badge_<lot>_test`, créée par `make test-db` | — (dérivée dans le Makefile) |
| Stockage S3 | buckets `badge-<lot>` et `badge-<lot>-test`, créés par `storage.ts` au premier usage | — (variables seules) |
| Emails | Mailpit propre à l'agent (`agent-mailpit`) | — (surcouche Compose) |
| Port de l'app | un port de `3790-3799` sur `127.0.0.1` | `port` (copié du kit) |
| Nombre d'agents | 4 au plus | `plafond` (copié du kit) |

Garde-fou : `src/test-guard.ts` refuse toute base dont le nom ne finit pas par `_test`. Il est **renforcé** : quand
`AGENT_LOT` est défini, seule `badge_<lot>_test` (lot normalisé) est acceptée, pour qu'un agent ne puisse pas viser la
base de test d'un autre agent ni `badge_test`. Le changement est testé (Vitest, cas avec et sans `AGENT_LOT`).

### Point 7 : budget machine

Docker dispose de 20 Go (10 CPU). Méthode de mesure : la stack principale seule, en régime établi puis pendant
`make test-coverage` et un e2e ; puis un environnement `complet` seul, en régime établi puis pendant ses commandes les
plus lourdes (`make typecheck`, `make test-coverage`, `make e2e`) ; valeur retenue = pic observé arrondi à la centaine
de Mo supérieure. Le serveur de dev gonfle fortement pendant un e2e complet, bien au-delà de son pic hors e2e. Comme
un seul e2e tourne à la fois (jeton e2e : 1), ce surcoût n'est pas compté dans chaque agent : le coût d'un agent est
son pic hors e2e (`DEVTEAM_COUT_MO_complet`), et le surcoût de l'e2e unique est réservé une seule fois dans la marge
(`DEVTEAM_MARGE_MO` = marge machine + pic d'un agent en e2e − son coût hors e2e). `DEVTEAM_STACK_MO` est le pic de la
stack principale. Le nombre d'agents est le quotient entier du budget restant par le coût d'un agent ; plafond de
4 agents (adaptateur `plafond`). Les chiffres vivent dans `devteam.agent.conf`, jamais ailleurs.

## 3. Hors périmètre

- Code applicatif (hors `src/test-guard.ts`), déploiement, préprod et production.
- Passage aux migrations Prisma versionnées : **chantier séparé** (sa propre spec), qui rendra `migrations-check`
  plus strict (`prisma migrate diff … --exit-code`).
- Nettoyage des anciens worktrees de `.worktrees/` et des états `.superpowers/sdd/` des chantiers terminés.

## 4. Critère de fin

`bash <plugin>/outils/diagnostic.sh <projet>` sort en 0 (neuf points `rempli`, structure `ok`), un environnement
d'agent monte, passe `make test-cible`, `make lint` et `make e2e` dans son worktree sans toucher aux données de la
stack principale, puis s'arrête ; `/devteam:conformite` ne propose plus rien à écrire.
