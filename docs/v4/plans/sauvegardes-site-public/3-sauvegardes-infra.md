# Sauvegardes : infrastructure (client MySQL, serveur FTP, dépendances) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : fournir aux lots `sauvegardes-reglages` et `sauvegardes-execution` l'outillage dont ils dépendent : le
binaire `mysqldump` dans les conteneurs `app` et `worker` (dev, agent, image de production), un serveur FTP de test
(service Compose `ftp`) partagé par les environnements d'agent et rejoint par la CI, et les dépendances `basic-ftp` et
`tar-stream`. Aucun code applicatif, aucun déploiement.

**Architecture** : `mysql-client` ajouté aux images (`Dockerfile` stage `runner`, et `Dockerfile.dev` dont sont
construits `app` et `worker` en dev et, par les tags `badge-app` / `badge-worker`, en agent) ; service `ftp`
(`stilliard/pure-ftpd`, FTP simple, FTPS explicite facultatif) dans `docker-compose.dev.yml`, sur un réseau Compose
**interne** `sauvegardes` (jamais de port publié) que `app` et `worker` rejoignent, y compris dans la surcouche d'agent
(réseau externe `badge_sauvegardes`, sur le modèle de `badge_rendu`) ; dans `ci.yml`, un conteneur de service `ftp` dans
le job `e2e` (joignable sous le nom `ftp`, port 21, mêmes identifiants) et le client MySQL sur le runner ;
`ftp` ajouté aux services d'infrastructure de `devteam.agent.conf` ; documentation dans `docs/v4/installation.md`.

**Stack** : Docker, Docker Compose, Alpine (`node:22-alpine`), MySQL 8 (`mysql:8` = 8.4 à ce jour), pure-ftpd,
GitHub Actions, Yarn (Corepack), Markdown.

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail », arbitrages 9.5 compris ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot
`sauvegardes-infra` (3) sur 11.

## Signalements au coordinateur

- **Arbitrage spec 9.5 (fait autorité)** : `Dockerfile.dev` (les images `app` et `worker` de dev et d'agent en sont
  construites) et `devteam.agent.conf` sont **dans les fichiers exclusifs du lot** (exception « fichiers à risque »
  étendue). `DEVTEAM_SERVICES_INFRA="mysql rustfs renderer"` devient `"mysql rustfs renderer ftp"` dans l'**avant-dernière
  tâche** (tâche 7), juste avant la vérification. Budget mémoire : pure-ftpd pèse quelques dizaines de Mo ;
  `DEVTEAM_STACK_MO` est arrondi à la centaine supérieure, donc probablement sans changement, mais à remesurer
  (tâche 8) ; `DEVTEAM_COUT_MO_complet` et `DEVTEAM_SERVICES_complet` ne changent pas.
- **Geste manuel du développeur après fusion (jamais fait par l'agent)** : les agents utilisent les images construites
  depuis le dépôt principal et le réseau de la stack principale. Après fusion du lot, le **développeur** lance depuis le
  dépôt principal `make dev-build` puis `make dev` (images, service `ftp`, réseau `badge_sauvegardes`), puis
  `make agent-down` / `make agent-up` pour chaque lot actif. Tant que ce n'est pas fait, `agent-up` refuse à cause de
  `ftp` dans `DEVTEAM_SERVICES_INFRA` et les lots `sauvegardes-reglages` et suivants ne démarrent pas. L'agent du lot
  n'exécute jamais ces commandes sur la stack principale.
- **Dépendances et make** : aucune cible `make` n'ajoute une dépendance Yarn. La tâche 2 édite `package.json` puis laisse
  `yarn install` (lancé par la commande du conteneur `app`) réécrire `yarn.lock`, avec `docker compose` (commande `docker`
  permise) ; si le superviseur préfère une cible `make`, il doit l'ajouter.
- **FTPS facultatif (spec 9.5)** : les e2e FTP se font en **FTP simple** (`ftpSecure` désactivé) ; le FTPS du serveur de
  test (certificat auto-signé) n'est qu'une commodité, non exigée, et aucune option « ignorer le certificat » n'est
  attendue dans le produit. Dossier distant d'un agent : `/badge-<AGENT_LOT>` ; hors agent et en CI :
  `/badge-dev` (convention écrite dans `docs/v4/installation.md`).
- Pas de sous-ensemble indépendant : les images, le serveur FTP et la CI s'enchaînent sur le même contrat ; lot non
  scindable.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-sauvegardes-infra` · **Base** : `feature/sauvegardes-site-public` ·
  **Profil** : `complet`
- **Dépendances** : aucune (lots qui doivent être fusionnés dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : 🟡 en cours · Prochaine tâche : aucune

- [x] **Tâche 1** Vérifier le client MySQL d'Alpine contre MySQL 8 · `feature/sauvegardes-site-public-sauvegardes-infra`
  - [x] Mesurer : version d'Alpine, paquet fourni, connexion `caching_sha2_password` (cache plein et vide)
  - [x] Mesurer : `mysqldump --single-transaction --routines --triggers` complet
  - [x] Écrire la décision dans « Décision de la tâche 1 » (ce plan)
- [x] **Tâche 2** Dépendances `basic-ftp` et `tar-stream`
- [x] **Tâche 3** Client MySQL dans les images (`Dockerfile`, `Dockerfile.dev`)
- [x] **Tâche 4** Service `ftp` (stack principale, agents)
- [x] **Tâche 5** CI : service `ftp` et client MySQL du job `e2e`
- [x] **Tâche 6** Documentation `docs/v4/installation.md`
- [x] **Tâche 7** `devteam.agent.conf` : `ftp` dans `DEVTEAM_SERVICES_INFRA`
- [x] **Tâche 8** Vérification du lot

> Reprise : (vide)
>
> Écart tâche 4 : pure-ftpd (amd64 seul) plante sous Rosetta (`mmap failed`) ; remplacé par `delfer/alpine-ftp-server` (vsftpd, multi-arch, figé par condensat), FTP simple, pas de FTPS (l image l impose dès qu il est configuré), santé `nc -z`, racine FTP = `/home/badge` (chroot). Paquets client : `mysql-client mariadb-connector-c`.

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

### Décision de la tâche 1

Mesuré le 2026-12-04 contre `mysql:8` (8.4.13), Alpine 3.24.4 (`node:22-alpine`).

- Avant installation : `mysqldump: not found` (l'image n'a pas le client).
- Paquet `mysql-client` 11.8.10-r0 = client **MariaDB** (programmes `mysql`, `mysqldump` dépréciés au profit de
  `mariadb`, `mariadb-dump`, toujours présents). **Il ne suffit pas seul** : `caching_sha2_password` échoue
  (`Plugin caching_sha2_password could not be loaded … No such file`), à cache chaud comme froid. Le plugin vient du
  paquet **`mariadb-connector-c`** 3.4.6-r0 : il faut installer `mysql-client mariadb-connector-c`.
- Avec les deux paquets : connexion TLS (TLS_AES_256_GCM_SHA384) OK, cache chaud et froid (`FLUSH PRIVILEGES`) OK.
  Le client MariaDB **vérifie le certificat par défaut** : le certificat auto-signé de MySQL est refusé
  (`ERROR 2026 … self-signed certificate in certificate chain`). Option exigée :
  **`--skip-ssl-verify-server-cert`** (TLS conservé, certificat non vérifié). `--skip-ssl` passe aussi.
- `mysqldump -h mysql -uroot -ppassword --skip-ssl-verify-server-cert --single-transaction --routines --triggers badge_test`
  : code 0, 73569 octets, 40 `CREATE TABLE` (la base n'a pas de trigger) ; réimport dans une base jetable : 40 tables
  sur 40, base jetable supprimée.
- **Verdict : OK**, avec les paquets `mysql-client` et `mariadb-connector-c` et l'option
  `--skip-ssl-verify-server-cert` (à transmettre à `sauvegardes-execution`).

## Fichiers du lot (exclusifs)

- `Dockerfile` (stage `runner` : client MySQL ; changement strictement limité à cela)
- `Dockerfile.dev` (spec 9.5 : images `app` et `worker` de dev et d'agent)
- `docker-compose.dev.yml` (service `ftp`, réseau `sauvegardes`, volume du FTP ; réseau ajouté à `app` et `worker`)
- `docker-compose.agent.yml` (réseau externe `badge_sauvegardes`, service `ftp` en profil `manual`)
- `.github/workflows/ci.yml` (job `e2e` seulement)
- `devteam.agent.conf` (spec 9.5 : seulement `DEVTEAM_SERVICES_INFRA`, tâche 7)
- `package.json` (`basic-ftp`, `tar-stream`, `@types/tar-stream`)
- `yarn.lock`
- `docs/v4/installation.md`
- `docs/v4/plans/sauvegardes-site-public/3-sauvegardes-infra.md` (ce plan : Avancement, décision de la tâche 1)

## Fichiers en lecture seule

`Makefile`, `make/**`, `docker-compose.yml`, `docker-compose.preprod.yml`, `DEPLOYMENT.md`, `docker/compose.dev.env`,
`.env*`, `scripts/**` (dont `scripts/ci/selection-tests.sh`, qui classe déjà `Dockerfile*`, `docker-compose*.yml` et
`.github/workflows/*` en fichiers transversaux), `prisma/**`, `src/**`, `e2e/**`, `CLAUDE.md`, la spec et les plans
des autres lots.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `_test` dédiée pour Vitest, aucun mock de la base ni
de Prisma, fabriques `src/test/factories.ts`, ne jamais modifier le code de production pour faire passer un test,
couverture de 100 % de `src/lib/**` et `src/app/api/**`. Ce lot ne touche aucun code applicatif : pas de test Vitest
nouveau ; la preuve passe par `docker compose config`, des builds d'image, une vraie session FTP et `mysqldump` contre
le MySQL de la stack, et la CI de la PR. En plus :

- **Fichiers à risque** (`Dockerfile`, `Dockerfile.dev`, `docker-compose.dev.yml`, `docker-compose.agent.yml`,
  `.github/workflows/ci.yml`, `devteam.agent.conf`) : exception accordée pour ce lot ; **limiter les changements
  strictement à ce que le contrat 9.3 exige**. Aucun autre fichier d'infrastructure (`docker-compose.yml`,
  `docker-compose.preprod.yml`, `Caddyfile*`, `.env*`).
- **Jamais** de déploiement, de SSH, ni de commande sur un serveur ; pas de `docker compose up` de
  `docker-compose.yml` / `docker-compose.preprod.yml`.
- **Le service `ftp` n'est jamais publié hors de la machine** : aucune clé `ports:` sur ce service dans aucun fichier
  Compose, réseau `internal: true`. Seule exception : le conteneur de service de la CI (runner jetable), où les ports
  sont liés au runner.
- **Isolation** : toute vérification d'infrastructure qui démarre un service utilise un projet Compose jetable
  (`-p badge-infra-check`), jamais le projet `badge` de la stack principale ni les bases `badge`, `badge_test` ;
  les conteneurs et volumes jetables sont supprimés en fin de tâche (`down -v` du projet jetable seulement).
  Pas de `make dev-down`, `make dev-build` ni `make dev` visant la stack principale : sa reconstruction et son
  redémarrage sont un geste manuel du développeur, jamais fait par l'agent.
- Pas de `retry` ni de délai fixe pour masquer une instabilité ; sur l'hôte : `docker`, `make`, `git`, `gh` seulement.
- Ne jamais écrire de secret réel ; les identifiants `badge` / `badge` du FTP sont des valeurs de test, valables
  uniquement sur un réseau interne.
- Aucune doc de page (`src/content/page-docs/`) concernée : pas de `make generate`.

## Points de revue

1. Le verdict de la tâche 1 est écrit **avec les mesures** (version, sorties), et le paquet installé est celui qui a
   été mesuré.
2. Le service `ftp` n'a aucune clé `ports:`, est sur un réseau `internal: true`, et `docker compose port ftp 21` échoue.
3. L'environnement d'agent joint `badge_sauvegardes` en réseau **externe** sans rejoindre `badge_default` (le Caddy
   principal y résout `app`) ; le service `ftp` de la surcouche est en profil `manual`.
4. `Dockerfile` : seule la ligne `apk add` du stage `runner` change. `docker-compose.yml` (production) n'est pas
   touché : l'image de production est la même pour `app` et `worker`.
5. `ci.yml` : seul le job `e2e` change ; les valeurs (hôte `ftp`, port 21, `badge` / `badge`) sont celles du dev.
6. `yarn.lock` ne contient que les ajouts attendus (pas de montée de version d'autres paquets).
7. `devteam.agent.conf` : une seule ligne change (`DEVTEAM_SERVICES_INFRA`), en dernière tâche avant la vérification.

Pour toute UI : sans objet (aucune UI dans ce lot).

---

### Tâche 1 : vérifier le client MySQL d'Alpine contre MySQL 8

**Fichiers :**
- Créer : aucun.
- Modifier : ce plan (section « Décision de la tâche 1 »).
- Test : sessions jetables `docker run` contre le MySQL de la stack principale, en lecture seule.

**Interfaces :**
- Consomme : le MySQL de la stack principale (`mysql:8`, compte `root` / `password`, base de test `badge_test` ; réseau
  `badge_default`, hôte `mysql`, qui doit tourner : `docker compose -f docker-compose.dev.yml ps`).
- Produit : la décision (paquet, options, verdict) que lisent les tâches 3 et 6 et les lots `sauvegardes-reglages` /
  `sauvegardes-execution` (qui écrivent `dump.ts`).

- [ ] **Étape 1** : relever les versions. `docker run --rm node:22-alpine sh -c 'cat /etc/alpine-release && apk update >/dev/null && apk search mysql-client mariadb-client'`
  et `docker compose -f docker-compose.dev.yml exec mysql mysqld --version` (attendu : 8.4.x). Noter que, sur
  Alpine, `mysql-client` est un paquet de **MariaDB**, pas le client d'Oracle : c'est ce qu'on teste.
- [ ] **Étape 2** : écrire le test, le voir échouer (avant installation). `docker run --rm node:22-alpine mysqldump --version`
  doit échouer (`not found`) : preuve que l'image actuelle n'a pas le client.
- [ ] **Étape 3** : mesurer l'authentification `caching_sha2_password`, deux fois : (a) **cache chaud** (le compte vient
  de s'authentifier) et (b) **cache froid** (après `FLUSH PRIVILEGES` côté serveur, qui vide le cache ; c'est le cas
  d'un worker qui se connecte la première fois après un redémarrage du serveur, et le cas qui échoue sans TLS ni clé
  publique). Commande type :
  `docker run --rm --network badge_default node:22-alpine sh -c 'apk add --no-cache mysql-client >/dev/null && mysqldump --version && mysql -h mysql -uroot -ppassword -e "SELECT @@version, CURRENT_USER()"'`
  (le nom du réseau est `badge_default` : vérifier par `docker network ls`). Relever aussi si la connexion
  passe en TLS par défaut et si un certificat non vérifiable la refuse (option du client à ajouter, par exemple
  `--ssl-verify-server-cert=0` ou `--skip-ssl`).
- [ ] **Étape 4** : mesurer le dump réel, **sur la base de test seulement** :
  `docker run --rm --network badge_default node:22-alpine sh -c 'apk add --no-cache mysql-client >/dev/null && mysqldump -h mysql -uroot -ppassword --single-transaction --routines --triggers badge_test | gzip | wc -c'`
  (attendu : code de sortie 0, taille > 0, tables, routines et triggers présents :
  relancer sans `gzip` et chercher `CREATE TABLE` dans la sortie). Vérifier aussi qu'un dump de la base se **réimporte**
  dans une base jetable créée pour l'occasion (`CREATE DATABASE badge_infra_check_tmp`, import, comparaison du nombre
  de tables, `DROP DATABASE badge_infra_check_tmp`) : un dump qui s'exporte mais ne se réimporte pas ne vaut rien pour la
  restauration manuelle.
- [ ] **Étape 5** : écrire dans « Décision de la tâche 1 » : version d'Alpine, nom et version exacte du paquet, options de
  connexion exigées (à transmettre à `sauvegardes-execution` via l'issue et `docs/v4/installation.md`), verdict.
  - **Verdict OK** (cache chaud et froid passent, dump complet et réimportable, éventuellement avec des options de
    connexion) : le paquet `mysql-client` convient ; la suite s'exécute.
  - **Verdict KO** (échec d'authentification à cache froid sans option possible, ou dump inutilisable) : **s'arrêter**,
    statut `BLOCKED`, issue `etat:bloque`, avec les sorties mesurées. Ne pas changer d'image de base de production de
    sa propre initiative. Pistes à soumettre au développeur : (1) client MySQL d'Oracle sur une base Debian
    (`node:22-bookworm-slim` + dépôt apt de MySQL) pour l'image de production, `Dockerfile.dev` restant sur Alpine avec
    les options mesurées ; (2) une image d'outils séparée pour `mysqldump` appelée par le worker (écartée par la spec
    4.1, à reconsidérer seulement si rien d'autre ne marche).
- [ ] **Étape 6** : cocher l'Avancement ; commit d'une ligne (`docs: verdict du client mysql pour la sauvegarde`).

*(Les tâches d'un plan sont dépendantes par construction : chacune a besoin de la précédente.)*

---

### Tâche 2 : dépendances `basic-ftp` et `tar-stream`

**Fichiers :**
- Modifier : `package.json`, `yarn.lock`.
- Créer : aucun.
- Test : import dans le conteneur `app` + `make typecheck`.

**Interfaces :**
- Consomme : le verdict OK de la tâche 1 ; le conteneur `app` du lot (`make agent-up` fait, ou stack principale pour un
  agent sans environnement : voir l'issue).
- Produit : `basic-ftp` et `tar-stream` dans `dependencies`, `@types/tar-stream` dans `devDependencies` (contrat 9.3),
  utilisables par `sauvegardes-reglages` (client FTP) et `sauvegardes-execution` (archive en flux).

- [ ] **Étape 1** : écrire le test, le voir échouer. Dans le conteneur `app` :
  `docker compose -p badge-ag-sauvegardes-infra -f docker-compose.dev.yml -f docker-compose.agent.yml exec app node -e "require('basic-ftp');require('tar-stream')"`
  (équivalent du `$(DEV_COMPOSE)` du Makefile ; le nom de projet vient de `.agent.env`) échoue avec `Cannot find module`.
- [ ] **Étape 2** : implémenter. Ajouter à `package.json` `basic-ftp` et `tar-stream` (dernières versions stables
  compatibles Node 22 ; `tar-stream` version 3, API de flux) en `dependencies`, `@types/tar-stream` en `devDependencies`
  (`basic-ftp` embarque ses types). Laisser `yarn install` réécrire `yarn.lock` :
  `… exec app yarn install` (même préfixe `docker compose` qu'à l'étape 1). Le jeton `NPM_TOKEN` du `.env` est requis
  (registre GitHub Packages pour le moteur).
- [ ] **Étape 3** : relancer, tout vert : le `node -e` de l'étape 1 réussit ; `git diff --stat yarn.lock package.json`
  ne montre que les trois ajouts et leurs dépendances propres (aucune montée de version d'un autre paquet : sinon
  refaire l'ajout en précisant les versions ; pas de `git checkout --` destructif) ; `make typecheck` vert ;
  `make lint` vert. Cocher l'Avancement ; commit d'une ligne (`chore: dependances basic-ftp et tar-stream`).

---

### Tâche 3 : client MySQL dans les images

**Fichiers :**
- Modifier : `Dockerfile` (stage `runner`), `Dockerfile.dev`.
- Test : builds d'image jetables + `mysqldump --version`.

**Interfaces :**
- Consomme : la décision de la tâche 1 (nom du paquet).
- Produit : `mysqldump` dans l'image de production (donc `app` et `worker` de production, même image) et dans l'image de
  dev (donc `app` et `worker` de dev, et, par les tags `badge-app` / `badge-worker`, des environnements d'agent) ;
  contrat 9.3.

- [ ] **Étape 1** : écrire le test, le voir échouer. Construire l'état actuel de l'image de dev :
  `docker build -f Dockerfile.dev --secret id=npm_token,env=NPM_TOKEN -t badge-infra-check-dev .` (`NPM_TOKEN` exporté
  depuis le `.env`) puis `docker run --rm badge-infra-check-dev mysqldump --version` : échoue (`not found`).
- [ ] **Étape 2** : implémenter. `Dockerfile.dev` : ajouter le paquet de la tâche 1 à la ligne `apk add --no-cache bash git …`
  existante (une seule couche). `Dockerfile` : ajouter le même paquet à la ligne `RUN apk add --no-cache openssl` du
  stage `runner` (`apk add --no-cache openssl <paquet>`), rien d'autre ; ne pas toucher aux stages `deps` et `builder`
  (l'image `tools` de production en est issue et n'en a pas besoin).
- [ ] **Étape 3** : relancer, tout vert.
  - Dev : reconstruire (`docker build -f Dockerfile.dev … -t badge-infra-check-dev .`), puis
    `docker run --rm badge-infra-check-dev mysqldump --version` (code 0), puis, avec les options de la tâche 1 :
    `docker run --rm --network badge_default badge-infra-check-dev sh -c 'mysqldump -h mysql -uroot -ppassword <options> --single-transaction --routines --triggers badge_test | wc -c'` (> 0).
  - Production : `docker build --secret id=npm_token,env=NPM_TOKEN --target runner -t badge-infra-check-runner .`
    (long : `yarn build` complet ; une seule fois), puis `docker run --rm --entrypoint mysqldump badge-infra-check-runner --version`
    (code 0). Le worker n'est **pas** lancé : vérifier seulement que `worker.cjs` est présent
    (`docker run --rm --entrypoint ls badge-infra-check-runner worker.cjs`).
  - Supprimer les deux images jetables (`docker rmi badge-infra-check-dev badge-infra-check-runner`).
  - Cocher l'Avancement ; commit d'une ligne (`chore(docker): client mysql dans les images app et worker`).

---

### Tâche 4 : service `ftp` (stack principale et agents)

**Fichiers :**
- Modifier : `docker-compose.dev.yml`, `docker-compose.agent.yml`.
- Test : projet Compose jetable `badge-infra-check`, session FTP réelle avec `basic-ftp` depuis un conteneur `app`.

**Interfaces :**
- Consomme : `basic-ftp` (tâche 2).
- Produit : service Compose `ftp` (hôte `ftp`, port 21, utilisateur et mot de passe `badge`), joignable par `app` et
  `worker` de la stack principale **et** des agents par le réseau `badge_sauvegardes` ; FTP simple pour les e2e, FTPS
  explicite disponible mais facultatif (certificat auto-signé) ; un dossier distant par agent
  (`/badge-<AGENT_LOT>`), créé par le client à la première écriture.

- [ ] **Étape 1** : écrire le test, le voir échouer. Un contrôle jetable (commandes `docker`, aucun fichier dans le
  dépôt) :
  1. `docker compose -p badge-infra-check -f docker-compose.dev.yml up -d ftp` échoue (service inconnu).
  2. `docker compose -f docker-compose.dev.yml -f docker-compose.agent.yml config --format json` (avec `AGENT_LOT`,
     `AGENT_PORT`, `DB_NAME`, `AGENT_ENV_FILE` fournis par `.agent.env`, ou valeurs factices) ne contient ni service
     `ftp` ni réseau `sauvegardes`.
- [ ] **Étape 2** : implémenter, en suivant le style des commentaires du fichier (ASCII, pourquoi).
  - `docker-compose.dev.yml` : service `ftp` :
    - image `stilliard/pure-ftpd` à **tag figé** (le plus récent stable au moment du lot ; pas `latest`) ;
    - `environment` : `FTP_USER_NAME: badge`, `FTP_USER_PASS: badge`, `FTP_USER_HOME: /home/ftpusers/badge`,
      `FTP_PASSIVE_PORTS: 30000:30009`, `TLS: "1"` (FTPS explicite **autorisé** mais non imposé : l'image génère un
      certificat auto-signé au démarrage ; les e2e restent en FTP simple) ;
    - `volumes` : `ftp_data_dev:/home/ftpusers/badge` (volume nommé déclaré en bas du fichier) ;
    - `networks: [sauvegardes]` seulement, `restart: unless-stopped`, **aucune clé `ports:`**, commentaire expliquant
      pourquoi (jamais publié, réseau interne, identifiants de test) ;
    - `healthcheck` : sonde sur le port 21 (commande présente dans l'image ; à confirmer à l'étape 3 : `pgrep pure-ftpd`
      ou ouverture TCP) ;
    - réseau : ajouter `sauvegardes: { internal: true }` à `networks:` ; ajouter `sauvegardes` à `networks:` de `app` et
      `worker` (`[default, rendu, sauvegardes]`) ; pas de `depends_on` ajouté (le FTP est optionnel pour démarrer l'app).
  - `docker-compose.agent.yml` : ajouter `sauvegardes` externe sur le modèle de `rendu`
    (`sauvegardes: { external: true, name: badge_sauvegardes }`, avec commentaire : réseau interne de la stack principale,
    sans le réseau par défaut) ; ajouter `ftp: { profiles: ["manual"] }` à la liste des services non démarrés ;
    mettre à jour le commentaire d'en-tête (le FTP est celui de la stack principale, joint par `badge_sauvegardes`,
    un dossier distant par agent). `app` et `worker` héritent de `sauvegardes` par la fusion des listes de réseaux
    du fichier dev (à confirmer à l'étape 3).
- [ ] **Étape 3** : relancer, tout vert.
  - `docker compose -f docker-compose.dev.yml config` valide ; avec la surcouche d'agent aussi ; `app` et `worker`
    listent `default`, `rendu`, `sauvegardes` ; `ftp` n'a aucune clé `ports` (`config --format json`).
  - Projet jetable : `docker compose -p badge-infra-check -f docker-compose.dev.yml up -d ftp` ; attendre le statut
    `healthy` (`docker compose … ps`, pas de délai fixe) ; `docker compose -p badge-infra-check -f docker-compose.dev.yml port ftp 21`
    **échoue / ne renvoie rien** (preuve : rien de publié) et `docker inspect` du conteneur ne montre aucun port lié à
    l'hôte.
  - Session réelle : connecter le conteneur `app` du lot au réseau jetable
    (`docker network connect badge-infra-check_sauvegardes <conteneur app>`) et y lancer un `node -e` avec `basic-ftp`
    qui : se connecte à `ftp:21` (`badge` / `badge`) **en FTP simple** (cas des e2e) ; `ensureDir('/badge-infra-check-a')` ;
    envoie un flux de 1 Mo ; lit sa taille (`size`) ; le télécharge ; le supprime ; refait `ensureDir('/badge-infra-check-b')`
    pour montrer qu'un second dossier coexiste ; supprime les deux dossiers. Tout doit réussir. Essai facultatif en
    FTPS explicite (`secure: true`, certificat auto-signé accepté **dans ce contrôle seulement**) : s'il échoue, le
    noter sans bloquer. Déconnecter le réseau (`docker network disconnect …`).
  - Nettoyer : `docker compose -p badge-infra-check -f docker-compose.dev.yml down -v` (projet jetable seulement).
  - Stack principale non touchée : après fusion, `make dev-build` puis `make dev` depuis le dépôt principal sont un
    geste manuel du développeur, jamais fait par l'agent ; à écrire dans le rapport.
  - Cocher l'Avancement ; commit d'une ligne (`chore(docker): serveur ftp de test pour les sauvegardes`).

---

### Tâche 5 : CI, job `e2e`

**Fichiers :**
- Modifier : `.github/workflows/ci.yml` (job `e2e` seulement).
- Test : lecture seule du fichier par un linter de workflows + la CI de la PR du lot (le fichier est transversal : CI
  complète).

**Interfaces :**
- Consomme : le service pure-ftpd de la tâche 4 (même image, même tag, mêmes identifiants) ; la décision de la tâche 1.
- Produit : dans le job `e2e`, un FTP joignable sous le nom `ftp` (port 21, `badge` / `badge`) et `mysqldump` sur le
  runner, pour le worker (`node build/worker.cjs`, lancé sur la VM) et l'app (`yarn start`) ; mêmes valeurs qu'en dev.

- [ ] **Étape 1** : écrire le test, le voir échouer : le linter de workflows passe sur le fichier actuel
  (`docker run --rm -v "$PWD":/repo -w /repo rhysd/actionlint:latest .github/workflows/ci.yml`, si l'image est
  téléchargeable ; sinon relire à la main) ; constater qu'aucune ligne du job `e2e` ne mentionne `ftp` ni `mysqldump`.
- [ ] **Étape 2** : implémenter, dans le job `e2e` uniquement :
  - sous `services:`, un service `ftp` : même image et même tag que la tâche 4 ; `env` : `FTP_USER_NAME: badge`,
    `FTP_USER_PASS: badge`, `FTP_USER_HOME: /home/ftpusers/badge`, `FTP_PASSIVE_PORTS: 30000:30009`,
    `PUBLICHOST: 127.0.0.1` ; `ports` : `21:21` et `30000-30009:30000-30009` (le runner est jetable ; les ports ne
    sortent pas du runner) ; `options` : santé équivalente à celle de la tâche 4 ;
  - une étape (avant `yarn start`) qui rend le nom `ftp` résolvable sur le runner :
    `echo "127.0.0.1 ftp" | sudo tee -a /etc/hosts` (même hôte et même port que partout : contrat 9.3) ;
  - une étape qui garantit le client MySQL : `command -v mysqldump || sudo apt-get install -y mysql-client`, puis
    `mysqldump --version` (les runners `ubuntu-24.04` en ont normalement un ; l'étape évite la dépendance à l'image) ;
  - une étape d'attente après le démarrage de l'app : `npx wait-on tcp:127.0.0.1:21 --timeout 60000` ;
  - aucune variable d'environnement applicative ajoutée (le contrat ne l'exige pas) ; pas de changement aux jobs
    `unit-integration`, `lint`, `typecheck`, `migrations-check`, `ci-ok` : leurs tests injectent un faux FTP et un faux
    dump (spec section 3).
- [ ] **Étape 3** : relancer, tout vert : le linter passe ; `git diff .github/workflows/ci.yml` ne touche que le job
  `e2e` ; la preuve de bout en bout est la CI de la PR du lot (job `e2e` vert, étape d'attente du FTP réussie). Si
  l'étape `ftp` échoue en CI, **corriger la cause** (ports passifs, nom d'hôte, santé), jamais `retry`. Cocher
  l'Avancement ; commit d'une ligne (`ci: serveur ftp et client mysql pour l'e2e des sauvegardes`).

---

### Tâche 6 : documentation `docs/v4/installation.md`

**Fichiers :**
- Modifier : `docs/v4/installation.md`.
- Test : relecture + `make docs-check` (inclus dans `make lint`) vert.

**Interfaces :**
- Consomme : la décision de la tâche 1, les noms et valeurs des tâches 3 à 5.
- Produit : la documentation que lisent `sauvegardes-reglages`, `sauvegardes-execution` et les développeurs.

- [ ] **Étape 1** : constater que la doc ne mentionne ni `ftp` ni `mysqldump` (`git grep -n "ftp\|mysqldump" docs/v4/installation.md`
  ne renvoie rien).
- [ ] **Étape 2** : rédiger, dans le style du fichier (ASCII, tables existantes) :
  - tableau « Services et URLs (dev) » : ligne `ftp` (`--`, jamais publié ; FTP de test, `badge` / `badge`, réseau
    interne `badge_sauvegardes`, hôte `ftp` port 21 pour `app` et `worker` seulement) ;
  - nouvelle section « Sauvegardes : outillage (FTP de test et mysqldump) » : le client MySQL de l'image (paquet, version
    mesurée, options de connexion de la tâche 1), le service `ftp` (FTP simple pour les e2e ; FTPS explicite à
    certificat auto-signé facultatif ; volume `ftp_data_dev` qui grossit à chaque sauvegarde et se vide par
    `docker volume rm` une fois la stack arrêtée ; jamais publié), la convention du dossier distant
    (`/badge-<AGENT_LOT>` pour un agent, `/badge-dev` sinon et en CI), la CI (même hôte `ftp`, même port, mêmes
    identifiants), et ce qu'il faut faire après modification de `Dockerfile.dev` ou de `docker-compose.dev.yml`
    (geste manuel du développeur : `make dev-build` puis `make dev` depuis le dépôt principal, puis `agent-down` /
    `agent-up` des lots actifs) ;
  - section « Stacks d'agents » : le FTP est partagé, joint par `badge_sauvegardes` (l'agent ne rejoint toujours pas
    `badge_default`), un dossier distant par agent ;
  - section « Integration continue » : le job `e2e` compte aussi un service `ftp` (point 5 de la liste) et `mysqldump`.
  - **Ne pas** modifier `CLAUDE.md` (lot `sauvegardes-execution`) ni `DEPLOYMENT.md` (hors lot) ; ne rien écrire sur
    le déploiement ou le serveur de production.
- [ ] **Étape 3** : relancer, tout vert : `make lint` vert (docs-check compris) ; relire le rendu. Cocher l'Avancement ;
  commit d'une ligne (`docs(install): serveur ftp et mysqldump pour les sauvegardes`).

---

### Tâche 7 : `devteam.agent.conf`, service d'infrastructure `ftp`

**Fichiers :**
- Modifier : `devteam.agent.conf` (la seule ligne `DEVTEAM_SERVICES_INFRA`).
- Test : lecture du diff.

**Interfaces :**
- Consomme : le service `ftp` de la tâche 4.
- Produit : `agent-up` vérifie que `ftp` tourne dans la stack principale. Aucun budget modifié ici ; la mesure de la
  tâche 8 dit si `DEVTEAM_STACK_MO` doit changer (à signaler dans le rapport, pas modifié sans mesure).

- [ ] **Étape 1** : constater `DEVTEAM_SERVICES_INFRA="mysql rustfs renderer"`.
- [ ] **Étape 2** : le remplacer par `"mysql rustfs renderer ftp"` ; rien d'autre dans le fichier.
- [ ] **Étape 3** : `git diff devteam.agent.conf` = cette seule ligne. Ne pas lancer `agent-up` pour d'autres lots : il
  refusera tant que le développeur n'a pas relancé la stack principale (geste manuel après fusion, voir Signalements).
  Cocher l'Avancement ; commit d'une ligne (`chore(devteam): ftp parmi les services d'infrastructure des agents`).

---

### Tâche 8 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : sans objet (aucun code applicatif) ; en remplacement, rejouer le contrôle de l'étape 3 de la
  tâche 4 (config, session FTP) sur le projet jetable, puis `down -v`, et vérifier qu'il ne reste rien :
  `docker ps -a --filter name=badge-infra-check`, `docker network ls`, `docker volume ls` (aucune ressource
  `badge-infra-check*`, aucune image `badge-infra-check-*`).
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : fichier transversal modifié, la suite complète tourne
  et reste verte (aucune régression due à `package.json` / `yarn.lock`).
- [ ] `make check-generated` (docs de page non touchées : vert) et `make migrations-check` : sans objet (aucun schéma).
- [ ] e2e du lot : **sans objet en local** (aucune page). La preuve de bout en bout est la CI de la PR (job `e2e` vert).
  Si le superviseur le demande, un `make e2e-cible BASE=feature/sauvegardes-site-public` avec le jeton e2e.
- [ ] Mesure mémoire (pour `devteam.agent.conf`) : relever `docker stats --no-stream` du service `ftp` (projet jetable
  `badge-infra-check`) ; consigner dans le rapport si l'écart avec `DEVTEAM_STACK_MO` justifie un changement.
- [ ] Périmètre : `make devteam-perimetre LOT=sauvegardes-infra PLAN=docs/v4/plans/sauvegardes-site-public/3-sauvegardes-infra.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire
  disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler
  (verdict de la tâche 1 et options de connexion, nom du paquet, tag de l'image FTP, `devteam.agent.conf`, mesure
  mémoire) ; **écrire que la reconstruction des images et le redémarrage de la stack principale après fusion
  (`make dev-build` puis `make dev` depuis le dépôt principal) sont un geste manuel du développeur, jamais fait par
  l'agent**.
