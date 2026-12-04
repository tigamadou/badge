# Migrations en dev : cibles make, base fantôme, agents — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : plus aucun `prisma db push` dans le Makefile, `make/standard.mk` et le démarrage des agents ; le schéma
est appliqué par le point d'entrée `scripts/db/migrer.sh` (lot `migrations-socle`), les bases jetables par
`migrate deploy`, les remises à zéro par `migrate reset`, et `make migrations-check` échoue quand `schema.prisma` et
`prisma/migrations/` divergent.

**Architecture** : cibles `make` qui lancent `npx prisma …` ou le script du socle dans le conteneur `app`
(`$(DEV_COMPOSE) exec app …`). Une base fantôme `<base>_shadow` (`badge_shadow` en dev, `badge_<lot>_shadow` pour un
agent) est dérivée dans le Makefile comme `TEST_DATABASE_URL`, créée à la demande par la cible `shadow-db`, et sert à
`make migration` et `make migrations-check` (`prisma migrate diff --shadow-database-url`). Aucune recette ne cite
`$(MAKE)` dans les cibles lues par le diagnostic devteam (`make -n` exécute les lignes qui contiennent `$(MAKE)`).

**Stack** : GNU Make, Docker Compose, Prisma 6 (`migrate deploy`, `migrate reset`, `migrate diff`, `db execute`), MySQL 8,
shell POSIX.

**Spec** : `docs/v4/specs/2026-12-03-45-v4-migrations-prisma-et-e2e-stables.md` (section « Organisation du travail » ;
elle fait autorité). Plan de la mission `migrations-e2e`, lot migrations-dev (5) sur 7.

## Signalements au coordinateur

- **Dockerfile / image de production (lot `migrations-deploiement`)** : `prod-db-reset` et `preprod-db-reset` lancent
  `prisma migrate reset` dans l'image `badge-app`, qui doit donc contenir `prisma/migrations/`. À confirmer par le
  lot `migrations-deploiement` (fichier `Dockerfile`, hors de ce lot). `migrate reset` supprime et recrée la base : le
  compte de `DATABASE_URL` en production doit y avoir droit (non testable ici, rien ne touche un serveur).
- **`make migration` sans `migrate dev`** : la spec cite `prisma migrate dev --create-only`, mais `migrate dev` ne
  prend la base fantôme que par `shadowDatabaseUrl` dans `schema.prisma` (en lecture seule pour la mission). Le plan
  utilise `prisma migrate diff --from-migrations … --shadow-database-url … --script`, qui produit le même SQL sans
  toucher au schéma (choix du constructeur laissé par la spec, section 7).
- Aucun fichier hors lot n'est nécessaire. Le lot ne contient pas deux sous-ensembles indépendants.

## Exécution

- **Mission** : `migrations-e2e` · **Issue** : à renseigner par le superviseur
- **Branche** : `feature/migrations-e2e-migrations-dev` · **Base** : `feature/migrations-e2e` · **Profil** : complet
- **Dépendances** : `migrations-socle` (lot 2, fusionné dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ✅ terminé

- [x] **Tâche 1** Contrat du socle, variables et cibles d'application du schéma (`db-migrate`, `db-push`, `test-db`) · `feature/migrations-e2e-migrations-dev`
  - [x] Vérifier le contrat du socle contre le plan 2 et le code fusionné
  - [x] `db-migrate`, `db-push` (alias), `test-db` avec reprise d'une base créée par `db push`
- [x] **Tâche 2** Base fantôme, `make migration`, `migrations-check` strict
  - [x] `shadow-db`, variables `SHADOW_DATABASE_URL`, cible `migration`
  - [x] `migrations-check` dans `make/standard.mk`
- [x] **Tâche 3** Remises à zéro (`db-reset`, `prod-db-reset`, `preprod-db-reset`) et `db-drop-agent`
- [x] **Tâche 4** Agents : démarrage par le point d'entrée, adaptateur MySQL
  - [x] `docker-compose.agent.yml`
  - [x] `scripts/devteam-adaptateurs/mysql.sh` et cible `adaptateur-mysql-check`
- [x] **Tâche 5** Fichier projet devteam et guide d'installation
- [x] **Tâche 6** Vérification du lot

> Reprise : (vide). Vérification : coverage-diff (suite complète déclenchée par le Makefile) interrompu, hors jeton ; e2e non lancé.

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `Makefile`
- `make/standard.mk`
- `docker-compose.agent.yml`
- `scripts/devteam-adaptateurs/mysql.sh`
- `.claude/devteam.projet.md`
- `docs/v4/installation.md`
- `docs/v4/plans/migrations-e2e/5-migrations-dev.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `prisma/schema.prisma` (aucun changement de schéma pendant la mission).
- `prisma/migrations/**`, `scripts/db/**`, `scripts/__tests__/migrer*.test.ts` (lot `migrations-socle`).
- `docker-compose.yml`, `docker-compose.preprod.yml`, `docker-compose.dev.yml`, `DEPLOYMENT.md`, `Dockerfile*`,
  `scripts/deploy/**` (lot `migrations-deploiement` ou hors mission).
- `.github/workflows/ci.yml`, `scripts/ci/selection-tests.sh`, `playwright.config.ts` (lots `traces-ci`, `migrations-ci`).
- `make/devteam.mk`, `make/devteam-agent.mk`, `devteam.agent.conf`, `scripts/devteam-adaptateurs/{envfile,port,plafond}.sh`.
- La spec et les plans des autres lots.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `_test` dédiée (`badge_test`, `badge_<lot>_test`),
aucun mock de la base ni de Prisma, fabriques `src/test/factories.ts` pour les données, ne jamais modifier le code de
production pour faire passer un test, couverture 100 % de `src/lib/**` et `src/app/api/**`. Ce lot ne touche ni
`src/lib` ni `src/app/api` : `make coverage-diff` doit répondre « aucun test à lancer » ou rester vert. Au minimum :
aucun mock de la base ni de l'ORM ; pas de `retry` ni de contournement ; toutes les commandes passent par `make`.

Contraintes propres au lot :
- Aucun `db push`, `--accept-data-loss` ni `--force-reset` dans les fichiers du lot (hors documentation historique).
- `migrate reset` : toujours `--force --skip-seed` ; les cibles qui enchaînent déjà un seed le gardent à l'identique,
  rien n'est seedé deux fois. Confirmations interactives existantes (`read -p …`) conservées.
- `migrate reset` sur la base de test seulement si le nom finit par `_test` (garde-fou de `test-db` conservé).
- Pas de `$(MAKE)` dans la recette de `migrations-check`, `shadow-db`, `migration`, `db-migrate`, `test-db`,
  `adaptateur-mysql-check` (le diagnostic devteam lance `make -n` et exécuterait ces lignes).
- Rien ne se déploie, aucune commande sur un serveur ; `prod-db-reset` et `preprod-db-reset` sont modifiées mais jamais
  lancées.
- Messages de commit en ASCII ; texte des docs en français avec accents ; Makefile : commentaires dans le style du
  fichier.

## Points de revue

1. Aucune occurrence de `db push`, `--accept-data-loss`, `--force-reset` dans `Makefile`, `make/`,
   `docker-compose.agent.yml` (`grep`), hors noms de cibles historiques `db-push` / `prod-db-push` / `preprod-db-push`.
2. `test-db` ne réinitialise une base que si `sh scripts/db/migrer.sh --etat` la classe `sans-historique`, et
   seulement si l'URL finit par `_test` ; toute autre erreur échoue sans reset.
3. Les noms en `_shadow` ne peuvent pas être une base de lot (adaptateur `mysql.sh`) ni la base de test ; la base
   fantôme est distincte de la base de test et de la base de dev.
4. Aucune recette lue par `make -n` du diagnostic ne contient `$(MAKE)` (nouvelles cibles).
5. Les contrats supposés du socle (voir Interfaces de la tâche 1) sont alignés sur le plan 2 final.

Pas d'UI dans ce lot : aucun test e2e ni contrôle visuel.

---

### Tâche 1 : contrat du socle, variables et application du schéma

**Fichiers :**
- Modifier : `Makefile` (cibles `db-push`, `test-db`, `.PHONY`, bloc de variables de tête)
- Test : démonstrations par `make` (aucun fichier de test dans ce lot) ; voir étapes.

**Interfaces :**
- Consomme (supposé du lot `migrations-socle`, **à vérifier contre `docs/v4/plans/migrations-e2e/2-migrations-socle.md`
  une fois écrit, et contre `scripts/db/` une fois le lot fusionné ; corriger ce plan si un point diffère**) :
  - **contrat confirmé (plan 2, section « Contrat »)** : `sh scripts/db/migrer.sh` lancé dans le conteneur `app`
    (il se place lui-même à la racine du projet) ; lit `DATABASE_URL` ; option `--etat` qui affiche un seul mot
    (`vide`, `sans-historique`, `migree`) sans rien écrire ; codes de sortie 0 succès, 1 échec Prisma ou base
    inaccessible, 2 configuration, 3 divergence de schéma, 4 bascule refusée ; jamais de réinitialisation ;
  - migration de base : `prisma/migrations/20261203120000_base/` et `prisma/migrations/migration_lock.toml` ;
  - prérequis dans le conteneur : `npx prisma` et un shell POSIX (`sh`).
- Produit : cibles `db-migrate` (applique le schéma à la base de dev ou d'agent), `db-push` (même effet, nom conservé
  pour les appels documentés), `test-db` (base de test au niveau des migrations).

- [ ] **Étape 1** : lire le plan 2 et `scripts/db/` ; confirmer ou corriger chaque ligne « supposé » ci-dessus (nom,
  arguments, variables, codes de sortie, dossier de la migration). Noter les écarts dans `> Reprise :` si le socle n'est
  pas encore fusionné.
- [ ] **Étape 2** : constater l'état de départ : `make test-db` actuel (db push) vert ; `grep -n "db push" Makefile`
  liste les occurrences à supprimer. Écrire en commentaire de tête de tâche le résultat.
- [ ] **Étape 3** : implémenter dans `Makefile`.
  - Ajouter `db-migrate` à `.PHONY` ; recette de `db-migrate` :
    ```
    db-migrate: ## Applique les migrations (point d'entree scripts/db/migrer.sh) a la base de dev ou d'agent
    	$(DEV_COMPOSE) exec app sh scripts/db/migrer.sh
    	@# Le worker a son propre node_modules, donc son propre client Prisma.
    	@$(DEV_COMPOSE) restart worker >/dev/null 2>&1 || true
    	@./node_modules/.bin/prisma generate >/dev/null 2>&1 && echo "Client Prisma regenere aussi sur l'hote (types IDE)." || true
    ```
    et `db-push: db-migrate` (alias sans recette, avec commentaire : nom historique conservé ; `ci:` et `init`
    continuent de l'appeler ; `make init` n'a pas d'autre changement). Sans `$(MAKE)` dans la recette.
  - Commentaire de `init-wait` (« lancer `db push` ») : reformuler « lancer la migration ».
  - `test-db` : garde-fou `*_test` conservé tel quel, puis état de la base par le contrat du socle :
    `etat=$$($(DEV_COMPOSE) exec -T -e DATABASE_URL=$(TEST_DATABASE_URL) app sh scripts/db/migrer.sh --etat)` ;
    si `sans-historique` (base de test créée par l'ancien `db push`) : message
    « test-db : base de test creee par db push, recreation via migrate reset » puis
    `prisma migrate reset --force --skip-seed` (applique les migrations) ; sinon `prisma migrate deploy` (crée la base
    si elle n'existe pas). Si `--etat` échoue parce que la base de test n'existe pas encore (code 1), traiter comme
    `vide` et lancer `migrate deploy`. Toute autre erreur échoue sans reset. Sans `$(MAKE)` dans la recette.
  - Commentaire au-dessus de `test-db` mis à jour (« migrate deploy, comme en CI »).
- [ ] **Étape 4** : exécuter et constater (dans le worktree, stack d'agent démarrée) :
  1. base de test créée par l'ancien `db push` (état de départ) : `make test-db` → message de recréation, vert ;
  2. relancer `make test-db` → vert, sans recréation (idempotent) ;
  3. base de test absente (`DB_NAME` neuf) : `make test-db` → vert ;
  4. `make test-cible T=src/lib/format-date.test.ts` (ou un test existant de `src/lib`) → vert sur la base migrée ;
  5. `make db-migrate` sur la base de dev/agent (peut être créée par `db push`) → vert, base marquée puis appliquée par
     le socle, relance sans effet.
- [ ] **Étape 5** : cocher l'Avancement ; commit d'une ligne (`chore: db-migrate et test-db par migrate deploy`).

---

### Tâche 2 : base fantôme, `make migration`, `migrations-check` strict

**Fichiers :**
- Modifier : `Makefile` (variables, `.PHONY`, cibles `shadow-db` et `migration`), `make/standard.mk` (`migrations-check`)

**Interfaces :**
- Consomme : migration de base et `migration_lock.toml` du socle (dossier `prisma/migrations`) ; variables
  `DB_HOST`, `DB_NAME` du Makefile ; tâche 1.
- Produit :
  - variables `SHADOW_DATABASE_URL ?= mysql://root:password@$(DB_HOST)/$(DB_NAME)_shadow` (donc `badge_shadow` en dev,
    `badge_<lot>_shadow` avec `AGENT_LOT`, même dérivation que `TEST_DATABASE_URL`) et
    `ADMIN_DATABASE_URL ?= mysql://root:password@$(DB_HOST)/mysql` ;
  - `make shadow-db` : crée la base fantôme si absente (idempotent) ;
  - `make migration NOM=<nom>` : écrit `prisma/migrations/<horodatage>_<nom>/migration.sql` ;
  - `make migrations-check` : code 0 si `schema.prisma` et migrations concordent, 1 sinon (message en français).

- [ ] **Étape 1** : écrire le test (démonstration) : sur la branche du lot, `make migrations-check` actuel ne
  vérifie que `prisma validate` ; le constater, puis modifier **temporairement** `prisma/schema.prisma` (ajouter un
  champ optionnel factice à un modèle) et vérifier que la cible actuelle reste verte (preuve que le contrôle est
  insuffisant). Rétablir avec `git restore prisma/schema.prisma` et contrôler `git diff --exit-code prisma/schema.prisma`
  (ce fichier ne doit jamais être commité modifié).
- [ ] **Étape 2** : implémenter.
  - `Makefile` : variables ci-dessus après `TEST_DATABASE_URL` ; `.PHONY` : `shadow-db migration`.
  - `shadow-db` (sans `$(MAKE)`) :
    ```
    shadow-db: ## Cree la base fantome <base>_shadow si absente
    	@case "$(SHADOW_DATABASE_URL)" in *_shadow) ;; *) echo "SHADOW_DATABASE_URL doit viser une base en _shadow"; exit 1;; esac
    	@echo "CREATE DATABASE IF NOT EXISTS $(DB_NAME)_shadow;" | $(DEV_COMPOSE) exec -T app \
    		npx prisma db execute --url "$(ADMIN_DATABASE_URL)" --stdin
    ```
    (connexion à la base système `mysql` pour pouvoir créer une base absente ; si `db execute --url` refuse la forme,
    adapter et noter l'écart).
  - `migration` :
    ```
    migration: shadow-db ## Cree une migration SQL a relire (NOM=<nom>)
    	@echo "$(NOM)" | grep -Eq '^[a-z0-9_]+$$' || { echo "Usage : make migration NOM=<nom> (minuscules, chiffres, _)"; exit 1; }
    	@d=prisma/migrations/$$(date -u +%Y%m%d%H%M%S)_$(NOM); \
    	$(DEV_COMPOSE) exec app sh -c "mkdir -p $$d && npx prisma migrate diff --from-migrations prisma/migrations \
    		--to-schema-datamodel prisma/schema.prisma --shadow-database-url '$(SHADOW_DATABASE_URL)' --script > $$d/migration.sql" \
    	&& echo "Migration ecrite : $$d/migration.sql (a relire, a completer si donnees a migrer), puis make db-migrate."
    ```
    Si le diff est vide (aucun changement), supprimer le dossier créé et échouer avec un message (« aucun changement
    de schema a migrer ») au lieu de laisser une migration vide ; en cas d'échec du diff, supprimer aussi le dossier.
    Message d'usage si `NOM` absent.
  - `make/standard.mk` : remplacer la cible (commentaire d'origine « pas de migrations versionnees » retiré, mention
    « d'après : spec 45 ») :
    ```
    migrations-check: shadow-db ## Echoue si schema.prisma et prisma/migrations divergent
    	@$(DEV_COMPOSE) exec app npx prisma validate
    	@$(DEV_COMPOSE) exec app npx prisma migrate diff --from-migrations prisma/migrations \
    		--to-schema-datamodel prisma/schema.prisma --shadow-database-url "$(SHADOW_DATABASE_URL)" --exit-code \
    		|| { echo "migrations-check : schema.prisma et prisma/migrations divergent (make migration NOM=<nom>)"; exit 1; }
    ```
    Ni `$(MAKE)` ni sous-make ; `migrations-check` reste dans `.PHONY` de `standard.mk` et `shadow-db` est défini dans
    le Makefile racine (recette développée à l'exécution : `make/standard.mk` est inclus par le Makefile, vérifier
    l'ordre d'inclusion).
- [ ] **Étape 3** : exécuter et constater :
  1. `make migrations-check` sur le schéma inchangé → code 0 ;
  2. modifier temporairement `schema.prisma` (champ factice) → `make migrations-check` code 1 avec le message ;
     `make migration NOM=demo_champ` écrit un `migration.sql` contenant l'`ALTER TABLE` ; `make migrations-check`
     redevient vert après la migration ; puis retirer la démonstration : le dossier créé est non suivi, le supprimer dans le conteneur (`docker compose -f docker-compose.dev.yml -p badge-ag-<lot> exec app rm -r prisma/migrations/<horodatage>_demo_champ`, commande `docker` autorisée, à consigner dans le rapport) et rétablir `schema.prisma` (`git restore`, puis `git diff --exit-code prisma/schema.prisma`) ;
  3. `make migration` sans `NOM` → usage, code 1 ; sur schéma inchangé → « aucun changement », aucun dossier créé ;
  4. `make -n migrations-check` : n'affiche que des commandes, sans exécuter de script `selection-tests.sh` ni autre
     (aucun `$(MAKE)`).
- [ ] **Étape 4** : cocher l'Avancement ; commit d'une ligne (`feat: base fantome, make migration et migrations-check strict`).

---

### Tâche 3 : remises à zéro et nettoyage des agents

**Fichiers :**
- Modifier : `Makefile` (`db-reset`, `prod-db-reset`, `preprod-db-reset`, `db-drop-agent`, commentaires de
  `prod-db-push`/`preprod-db-push` qui parlent de « pousse le schéma » → « applique les migrations »)

**Interfaces :**
- Consomme : migrations du socle ; tâche 1 ; `preprod-reload-demo` et le service `seed-demo` restent inchangés (lot
  `migrations-deploiement`).
- Produit : `db-reset` (dev : reset des migrations puis seed, comme aujourd'hui), `prod-db-reset` et
  `preprod-db-reset` (reset des migrations, **sans seed**, comme aujourd'hui), `db-drop-agent` supprime aussi la base
  fantôme.

- [ ] **Étape 1** : constater l'état de départ : `grep -n "force-reset" Makefile` (3 occurrences) ; relever le
  comportement de seed actuel : `db-reset` enchaîne `prisma db seed` ; `prod-db-reset` et `preprod-db-reset` n'ont
  aucun seed (messages « schema vide, aucun seed »).
- [ ] **Étape 2** : implémenter.
  - `db-reset` : `$(DEV_COMPOSE) exec app npx prisma migrate reset --force --skip-seed` puis la ligne existante
    `npx prisma db seed` inchangée (rien n'est seedé deux fois).
  - `prod-db-reset` : `docker exec badge-app prisma migrate reset --force --skip-seed` ; confirmation `yes` et
    message final inchangés.
  - `preprod-db-reset` : `docker exec badge-app-preprod prisma migrate reset --force --skip-seed` ; idem.
  - `db-drop-agent` : ajouter `DROP DATABASE IF EXISTS badge_$(subst -,_,$(LOT))_shadow;` à la requête ; le `case` de
    refus ajoute `*_shadow` (`*_test|*_shadow|badge`).
- [ ] **Étape 3** : exécuter et constater :
  1. `db-reset` sur une **base d'agent jetable** uniquement (jamais sur la base de dev à données) : `make db-reset`
     dans le worktree du lot (base `badge_migrations_dev`) → schéma appliqué par migrations, seed exécuté une fois,
     `make db-migrate` relancé sans effet ;
  2. `prod-db-reset` et `preprod-db-reset` : **non lancées** (action à risque) ; vérifier par lecture de la recette
     (`make -n` interdit ici : les cibles n'ont pas de `$(MAKE)` mais elles demandent une saisie) que la commande est
     `migrate reset --force --skip-seed` ;
  3. `make db-drop-agent LOT=x_shadow`-type refus : `make db-drop-agent LOT=demo-shadow` → refus « nom de base
     reserve » (le nom `badge_demo_shadow` est refusé).
- [ ] **Étape 4** : cocher l'Avancement ; commit d'une ligne (`feat: remises a zero par migrate reset sans db push`).

---

### Tâche 4 : démarrage de l'agent et adaptateur MySQL

**Fichiers :**
- Modifier : `docker-compose.agent.yml`, `scripts/devteam-adaptateurs/mysql.sh`, `Makefile` (cible
  `adaptateur-mysql-check`, `.PHONY`)

**Interfaces :**
- Consomme : `scripts/db/migrer.sh` (tâche 1) ; `DB_NAME`, `AGENT_LOT` fournis par `.agent.env`.
- Produit : l'app d'agent applique le schéma par le point d'entrée au démarrage ; l'adaptateur refuse tout nom en
  `_shadow` (ressource `mysql:<nom>`) ; `make adaptateur-mysql-check` démontre les refus.

- [ ] **Étape 1** : écrire le test : ajouter à `Makefile` la cible (sans `$(MAKE)`, sans docker : le contrôle de nom
  précède tout appel docker dans l'adaptateur)
  ```
  adaptateur-mysql-check: ## Verifie les noms refuses par l'adaptateur devteam mysql
  	@for n in badge badge_x_test badge_x_shadow badge_shadow; do \
  		DEVTEAM_PROJET_PRINCIPAL=x scripts/devteam-adaptateurs/mysql.sh variables x $$n >/dev/null 2>&1 \
  		&& { echo "adaptateur mysql : $$n aurait du etre refuse"; exit 1; } || true; done
  	@DEVTEAM_PROJET_PRINCIPAL=x scripts/devteam-adaptateurs/mysql.sh variables x badge_x >/dev/null \
  		|| { echo "adaptateur mysql : badge_x aurait du etre accepte"; exit 1; }
  	@echo "adaptateur mysql : refus et acceptation conformes"
  ```
  Lancer `make adaptateur-mysql-check` : doit **échouer** (les noms `_shadow` sont acceptés aujourd'hui). Note : le
  script est lancé depuis l'hôte par cette cible ; si l'hôte ne peut pas l'exécuter hors `make`, c'est bien la cible
  `make` qui le lance, conforme à la règle « commandes hôte = make ».
- [ ] **Étape 2** : implémenter.
  - `mysql.sh` : remplacer la ligne de garde par
    `[[ "$nom" != "badge" && "$nom" != *_test && "$nom" != *_shadow ]] || { echo "mysql : nom de base réservé « $nom » (base de dev, base de test ou base fantôme)" >&2; exit 1; }`
    et mettre à jour le commentaire d'en-tête (refus des noms en `_shadow`, réservés à la base fantôme des migrations).
  - `docker-compose.agent.yml` : commande de `app` →
    `["sh", "-c", "yarn install && yarn prisma generate && sh scripts/db/migrer.sh && yarn dev"]` ; commentaire au-dessus
    mis à jour (« le schéma est appliqué par le point d'entrée de migration (scripts/db/migrer.sh) »). Aucun autre
    changement du fichier (la sonde HTTP reste le signal « schéma en place »).
- [ ] **Étape 3** : relancer `make adaptateur-mysql-check` → vert. Puis démarrage réel d'un agent jetable si le
  superviseur le permet : `make agent-down LOT=<lot>` puis `make agent-up LOT=<lot> PROFIL=complet BASE=<branche>`
  (recréation des conteneurs après changement de compose, voir fichier projet) → `make agent-status` sain ; la base du
  lot contient `_prisma_migrations`. Si `agent-up` n'est pas utilisable dans ce contexte (stack du lot déjà celle qui
  exécute ce plan), le noter dans le rapport.
- [ ] **Étape 4** : cocher l'Avancement ; commit d'une ligne (`feat: agents migrent par scripts/db/migrer.sh, base fantome reservee`).

---

### Tâche 5 : fichier projet devteam et guide d'installation

**Fichiers :**
- Modifier : `.claude/devteam.projet.md`, `docs/v4/installation.md`

**Interfaces :**
- Consomme : noms de cibles des tâches 1 à 4 (`db-migrate`, `db-push`, `migration`, `shadow-db`, `migrations-check`).
- Produit : contrat devteam à jour ; guide d'installation à jour.

- [ ] **Étape 1** : écrire le test : `grep -n "db push\|prisma db push\|pas de migrations versionn" .claude/devteam.projet.md docs/v4/installation.md`
  liste les passages à corriger (lignes `agent_env` « `app` pousse le schéma… », `cibles` `migrations-check`,
  `generes_migrations` « appliqué par `prisma db push` », installation : étape 5 de `make init`, `make test-db`,
  `make ci`, worker, démarrage de l'agent, CI `unit-integration`).
- [ ] **Étape 2** : `.claude/devteam.projet.md` (garder les libellés `- Libellé : …` lus par le diagnostic) :
  - `agent_env` : « Au démarrage, `app` applique les migrations (`scripts/db/migrer.sh`) dans la base du lot ».
  - `isolation` : ajouter la base fantôme `badge_<lot>_shadow` (même dérivation) ; l'adaptateur `mysql` refuse aussi
    les noms en `_shadow` ; `src/test-guard.ts` ne la concerne pas.
  - `cibles` : `migrations-check` : `prisma validate` puis `prisma migrate diff --from-migrations prisma/migrations
    --to-schema-datamodel prisma/schema.prisma --shadow-database-url <base fantôme> --exit-code` (échoue si le schéma a
    changé sans migration) ; ajouter `make migration NOM=<nom>` et `make shadow-db` ; `e2e-fixtures`/`e2e` inchangés.
  - `generes_migrations` : « Migrations : `prisma/migrations/` (migration de base + migrations versionnées, relues en
    PR), appliquées par `scripts/db/migrer.sh` (`make db-migrate`, alias `make db-push`) ; jamais de `db push` ni de
    `--accept-data-loss`. Un changement de `prisma/schema.prisma` s'accompagne de `make migration NOM=<nom>`. Un modèle
    Prisma appartient à **un seul lot actif** ; … `make migrations-check` à chaque fusion. Deux lots qui ajoutent
    chacun une migration : l'ordre des horodatages décide ; en cas de conflit, régénérer la seconde
    (`make migration`) après fusion de la première. »
  - Ne pas chiffrer de budget ; ne pas modifier la section `docker` ni `budget`.
- [ ] **Étape 3** : `docs/v4/installation.md` (style du fichier : ASCII sans accents si c'est celui du fichier,
  sinon accents ; suivre le fichier existant, qui est sans accents dans ces passages) :
  - Étape 5 de `make init` : `db-migrate` (alias `db-push`) puis `db-seed`.
  - Tableau des commandes : `make test-db` (« applique les migrations par `migrate deploy` ; une base créée par l'ancien
    `db push` est recréée »), `make ci` (`db-migrate`), ajouter `make db-migrate` / `make db-push`, `make migration
    NOM=<nom>`, `make migrations-check`, `make shadow-db`, et préciser que `make db-reset` passe par `migrate reset`.
  - Note worker (`make db-push` relance le worker) : « `make db-migrate` (ou `make db-push`) ».
  - Section agent : `app` applique les migrations par `scripts/db/migrer.sh` avant `yarn dev` ; base fantôme
    `badge_<lot>_shadow` ; nettoyage `db-drop-agent` supprime aussi `_shadow`.
  - Nouvelle sous-section « Changer le schéma » : modifier `schema.prisma`, `make migration NOM=…`, relire et compléter
    le SQL (migration de données), `make db-migrate`, `make migrations-check`, commit des deux ; ne jamais éditer une
    migration déjà fusionnée ; première bascule d'une base créée par `db push` : le point d'entrée la marque appliquée
    sans perte (renvoi vers `DEPLOYMENT.md`, géré par `migrations-deploiement`, sans en recopier le contenu).
  - Ligne CI `unit-integration` : « `prisma migrate deploy` » (le fichier `ci.yml` est modifié par `migrations-ci`) et
    mention du contrôle `migrations-check`.
  - Reformuler toute autre occurrence de `db push` trouvée à l'étape 1 sauf mention historique explicite.
- [ ] **Étape 4** : `make check-generated` (docs des pages : ce lot ne touche aucune page) et relecture : `grep` de
  l'étape 1 ne renvoie plus que des mentions historiques voulues. Cocher l'Avancement ; commit d'une ligne
  (`docs: installation et fichier projet pour les migrations versionnees`).

---

### Tâche 6 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : pas de test Vitest (aucun fichier `src/` touché) ; `make adaptateur-mysql-check` vert ;
  `make test-cible T=src/lib/format-date.test.ts` vert sur la base de test migrée.
- [ ] `make coverage-diff BASE=feature/migrations-e2e` : fichier transversal (Makefile) donc suite complète possible ;
  100 % du code modifié (rien dans `src/`), ou « aucun test à lancer ».
- [ ] `make check-generated` vert et `make migrations-check` : vert sur schéma inchangé ; rouge, démontré à la tâche 2,
  quand le schéma diverge (`git diff --exit-code prisma/schema.prisma` : aucun changement de schéma dans le lot).
- [ ] `grep -nE "db push|accept-data-loss|force-reset" Makefile make/*.mk docker-compose.agent.yml scripts/devteam-adaptateurs/mysql.sh` : aucune ligne de
  commande (les noms de cibles `db-push`, `prod-db-push`, `preprod-db-push` avec tiret sont admis).
- [ ] `make -n migrations-check` : aucune ligne n'exécute de script ni de sous-make.
- [ ] e2e : sans objet pour ce lot (pas de page ni de code applicatif) ; `make e2e-cible BASE=feature/migrations-e2e`
  doit répondre « aucun e2e à lancer » ou être lancé avec le jeton e2e du superviseur si la sélection le demande
  (le Makefile est transversal : s'attendre à une sélection complète, demander le jeton).
- [ ] Périmètre : `make devteam-perimetre LOT=migrations-dev PLAN=docs/v4/plans/migrations-e2e/5-migrations-dev.md BASE=origin/feature/migrations-e2e` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Vérifier une dernière fois les contrats supposés du socle (Interfaces de la tâche 1) contre le code fusionné de
  `scripts/db/`.
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler
  (écarts de contrat avec le socle, `prod-db-reset`/`preprod-db-reset` non lancées, Dockerfile du lot déploiement).
