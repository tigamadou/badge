.PHONY: init init-check init-env init-wait \
        dev dev-down dev-build dev-restart \
        dev-https dev-https-hosts dev-https-trust dev-https-check dev-https-untrust \
        prod prod-down prod-build prod-logs \
        prod-db-reset  prod-db-push \
        preprod preprod-down preprod-build preprod-logs preprod-db-push \
        preprod-db-reset preprod-reload-demo \
        backup-prod rollback-prod restore-backup migrate-uploads-clear smoke-tests smoke-tests-preprod \
        test test-db test-unit test-coverage test-all ci test-e2e test-e2e-ui lint docs-check docs-stamp typecheck build logs \
        db-migrate shadow-db migration adaptateur-mysql-check db-push db-seed db-studio db-generate db-reset migrate-roles \
        validate-badge-templates migrate-badge-template-refs migrate-installed-templates migrate-installed-templates-preprod migrate-installed-templates-prod \
        validate-badge-templates-preprod validate-badge-templates-prod \
        verify-engine verify-engine-preprod verify-engine-prod export-engine-corpus export-engine-corpus-prod \
        net-create db-drop-agent \
        download-uploads download-db logs-prod

# Meme compte et meme cle que le workflow GitHub Actions : les stacks vivent
# dans /home/deploy/{prod,preprod}/badge.
SERVER=deploy@161.97.115.135
SSH_KEY?=~/.ssh/badge_deploy
SSH=ssh -i $(SSH_KEY) -o IdentitiesOnly=yes
BACKUP_DIR=backups
TS=$(shell date +%Y%m%d-%H%M%S)

# Arborescence sur le serveur : une stack par dossier, chacune avec son propre
# checkout du depot et son propre fichier d'environnement.
PROD_DIR=~/prod/badge
PREPROD_DIR=~/preprod/badge

PREPROD_COMPOSE=docker compose -f docker-compose.preprod.yml

# Reseau partage entre les deux stacks : le Caddy de prod y joint les
# conteneurs preprod. Declare `external` dans les deux compose, donc il doit
# exister avant tout `up`. Idempotent.
NET=badge_web

# Stack de dev. Dans le worktree d'un agent, `.agent.env` (ecrit par le moteur devteam,
# `make agent-up`) fournit AGENT_LOT, DB_NAME et AGENT_PORT ; la stack de l'agent
# (projet Compose, hote MySQL, bucket de test) en est derivee ici.
-include .agent.env
ifdef AGENT_LOT
DEV_COMPOSE ?= docker compose -p badge-ag-$(AGENT_LOT) -f docker-compose.dev.yml -f docker-compose.agent.yml
DB_HOST ?= host.docker.internal:33060
S3_TEST_BUCKET ?= badge-$(AGENT_LOT)-test
endif
DEV_COMPOSE ?= docker compose -f docker-compose.dev.yml
# Base de test : toujours `<base de dev>_test`, jamais la base de dev (garde-fou
# dans src/test-setup.ts). Le serveur MySQL est celui de la stack de dev.
DB_HOST ?= mysql:3306
DB_NAME ?= badge
TEST_DATABASE_URL ?= mysql://root:password@$(DB_HOST)/$(DB_NAME)_test
# Base fantome des migrations (`make migration`, `make migrations-check`) : `<base>_shadow`,
# distincte de la base de dev et de la base de test ; creee a la demande par `make shadow-db`.
SHADOW_DATABASE_URL ?= mysql://root:password@$(DB_HOST)/$(DB_NAME)_shadow
# Connexion de service pour creer la base fantome (`db execute` refuse la base systeme `mysql`) : la base de dev.
ADMIN_DATABASE_URL ?= mysql://root:password@$(DB_HOST)/$(DB_NAME)
# Bucket de test : separe du bucket de dev (cree par storage.ts au premier usage).
S3_TEST_BUCKET ?= badge-test

net-create:
	@docker network inspect $(NET) >/dev/null 2>&1 || docker network create $(NET)
	@echo "Reseau $(NET) pret."

# ============================================================
#  Initialisation d'un poste de developpement neuf
# ============================================================
# Enchaine tout ce qu'il faut apres un `git clone` : prerequis, jeton du registre
# dans `.env`, build + demarrage de la stack, schema, seed, puis HTTPS local
# (mot de passe admin demande pour /etc/hosts et la CA Caddy). Les etapes sont
# appelees en sequence via $(MAKE) pour rester correctes sous `make -j`.
init:
	@$(MAKE) --no-print-directory init-check
	@$(MAKE) --no-print-directory init-env
	@$(MAKE) --no-print-directory dev-build
	@$(MAKE) --no-print-directory init-wait
	@$(MAKE) --no-print-directory db-push
	@$(MAKE) --no-print-directory db-seed
	@$(MAKE) --no-print-directory dev-https
	@$(MAKE) --no-print-directory dev-https-check
	@echo ""
	@echo "Poste de developpement pret."
	@echo "  App        : https://badge.local (ou http://localhost:3785)"
	@echo "  phpMyAdmin : https://pma.badge.local"
	@echo "  Mailpit    : https://mail.badge.local"
	@echo "  RustFS     : https://s3.badge.local (rustfsadmin / rustfsadmin)"
	@echo "  Compte     : admin@badge.local (SUPER_ADMIN), mot de passe 123456 ; donnees de demo : make db-seed-demo"
	@echo "Types Prisma dans l'IDE : lancer 'yarn install' sur l'hote puis 'make db-generate'."

init-check:
	@missing=""; \
	for c in docker openssl curl nc; do command -v $$c >/dev/null 2>&1 || missing="$$missing $$c"; done; \
	if [ -n "$$missing" ]; then echo "Erreur : outils manquants :$$missing"; exit 1; fi
	@docker compose version >/dev/null 2>&1 || { echo "Erreur : Docker Compose v2 requis ('docker compose')."; exit 1; }
	@docker info >/dev/null 2>&1 || { echo "Erreur : le daemon Docker ne repond pas (Docker Desktop demarre ?)."; exit 1; }
	@# Ports lus dans le compose plutot qu'ecrits en dur. Controle saute si la stack
	@# tourne deja : ses propres ports seraient alors signales a tort.
	@if [ -z "$$($(DEV_COMPOSE) ps -q 2>/dev/null)" ]; then \
	  busy=""; \
	  for p in $$($(DEV_COMPOSE) config 2>/dev/null \
	      | grep -oE 'published: "?[0-9]+' | grep -oE '[0-9]+' | sort -un); do \
	    nc -z -w1 127.0.0.1 $$p 2>/dev/null && busy="$$busy $$p"; \
	  done; \
	  if [ -n "$$busy" ]; then \
	    echo "Erreur : ports deja occupes sur l'hote :$$busy"; \
	    echo "Arreter le service concerne (autre stack Docker ?) puis relancer 'make init'."; \
	    exit 1; \
	  fi; \
	fi
	@echo "Prerequis OK (docker, docker compose, openssl, curl, ports libres)."

# Le package @tigamadou/pdf-engine est prive : sans NPM_TOKEN le build echoue en 401.
# Ordre de recherche : `.env` existant, variable du shell, puis saisie masquee.
init-env:
	@if grep -qE '^NPM_TOKEN=.+' .env 2>/dev/null; then \
	  echo ".env : NPM_TOKEN deja renseigne."; \
	else \
	  token="$${NPM_TOKEN:-}"; \
	  if [ -z "$$token" ]; then \
	    printf "Jeton GitHub classic (portee read:packages) : "; \
	    stty -echo 2>/dev/null; read -r token; stty echo 2>/dev/null; echo ""; \
	  fi; \
	  if [ -z "$$token" ]; then \
	    echo "Erreur : NPM_TOKEN requis (cf. docs/v4/installation.md, section Jeton du registre)."; \
	    exit 1; \
	  fi; \
	  touch .env; \
	  if grep -q '^NPM_TOKEN=' .env; then \
	    sed -i.bak "s|^NPM_TOKEN=.*|NPM_TOKEN=$$token|" .env && rm -f .env.bak; \
	  else \
	    printf 'NPM_TOKEN=%s\n' "$$token" >> .env; \
	  fi; \
	  echo "NPM_TOKEN ecrit dans .env (gitignore)."; \
	fi

# Le CMD du conteneur app refait `yarn install` + `prisma generate` avant `next dev` :
# attendre qu'il reponde evite de lancer la migration pendant que node_modules bouge.
init-wait:
	@echo "Attente du demarrage de l'app (premier lancement : plusieurs minutes)..."
	@i=0; \
	until curl -s -m 60 -o /dev/null http://localhost:3785/; do \
	  i=$$((i+1)); \
	  if [ $$i -ge 150 ]; then \
	    echo "Erreur : app injoignable sur localhost:3785. Voir 'make logs'."; \
	    exit 1; \
	  fi; \
	  sleep 2; \
	done
	@echo "App joignable sur http://localhost:3785."

# ============================================================
#  Developpement
# ============================================================
dev:
	$(DEV_COMPOSE) up -d

dev-build:
	$(DEV_COMPOSE) up --build -d

dev-down:
	$(DEV_COMPOSE) down

dev-restart:
	$(DEV_COMPOSE) down && $(DEV_COMPOSE) up -d

# ============================================================
#  Production
# ============================================================
# Plus de build sur le serveur : l'image est construite par GitHub Actions et
# publiee sur GHCR (cf. .github/workflows/deploy.yml). Ces cibles pull le tag
# BADGE_TAG (defaut : `prod`, dernier build de `main`) puis relancent la stack.
prod: net-create
	docker compose pull && docker compose up -d

prod-build: prod

prod-down:
	docker compose down

prod-logs:
	docker compose logs -f

# Pas de seed `minimal` ni de demo en production : `make db-seed` est reserve au
# developpement. Le service compose `init` (lance a chaque `up`, donc par
# scripts/deploy/remote-deploy.sh) applique les migrations puis lance le seed `reference`
# (spec 42) : SUPER_ADMIN initial (SEED_SUPER_ADMIN_*) si absent, donnees de reference
# seulement dans les tables vides, jamais modifiees.
prod-db-push:
	docker compose up init

# Ancien reset v1 (conserve pour compatibilite, deconseille en v2)
prod-db-reset:
	@echo "WARNING: This will ERASE all production data!"
	@read -p "Type 'yes' to confirm: " confirm && [ "$$confirm" = "yes" ] || (echo "Cancelled." && exit 1)
	docker exec badge-app prisma migrate reset --force --skip-seed
	@echo "Production database reset (schema vide, aucun seed)."

# ============================================================
#  Preproduction (a executer dans ~/preprod/badge sur le serveur)
# ============================================================
preprod: net-create
	$(PREPROD_COMPOSE) pull && $(PREPROD_COMPOSE) up -d

preprod-build: preprod

preprod-down:
	$(PREPROD_COMPOSE) down

preprod-logs:
	$(PREPROD_COMPOSE) logs -f

preprod-db-push:
	$(PREPROD_COMPOSE) up init

# Reset destructif limite a la preprod : n'affecte jamais les volumes de prod
# (projet compose `badge-preprod`, volumes suffixes `_preprod`). Schema vide, aucun seed :
# pour une preprod remplie, utiliser `make preprod-reload-demo`.
preprod-db-reset:
	@echo "WARNING: This will ERASE all PREPROD data (not production)."
	@read -p "Type 'yes' to confirm: " confirm && [ "$$confirm" = "yes" ] || (echo "Cancelled." && exit 1)
	docker exec badge-app-preprod prisma migrate reset --force --skip-seed
	@echo "Preprod database reset (schema vide, aucun seed)."

# Reset + seed minimal + seed de demo (meme service que le deploiement en preprod).
# Destructif : toute donnee saisie a la main en preprod est perdue.
preprod-reload-demo:
	@echo "WARNING: This will ERASE all PREPROD data (not production) and reload the demo."
	@read -p "Type 'yes' to confirm: " confirm && [ "$$confirm" = "yes" ] || (echo "Cancelled." && exit 1)
	$(PREPROD_COMPOSE) stop app worker
	$(PREPROD_COMPOSE) run --rm seed-demo
	$(PREPROD_COMPOSE) up -d app worker
	@echo "Preprod rechargee avec la demo."

# ============================================================
#  Caddy
# ============================================================
# Validation hors ligne : syntaxe + coherence de la config. N'a besoin d'aucun
# conteneur en cours. Ne verifie PAS que les upstreams existent (caddy validate
# ne resout pas le DNS) -> enchainer avec caddy-check apres demarrage.
caddy-validate:
	docker run --rm -v $(PWD)/Caddyfile:/etc/caddy/Caddyfile:ro caddy:2-alpine \
	  caddy validate --config /etc/caddy/Caddyfile

# Signale les ecarts de formatage sans modifier le fichier.
caddy-fmt:
	docker run --rm -v $(PWD)/Caddyfile:/etc/caddy/Caddyfile:ro caddy:2-alpine \
	  caddy fmt --diff /etc/caddy/Caddyfile

# Applique la config au Caddy en cours, sans coupure de service et sans
# redemarrer le conteneur. Echoue sans rien casser si la config est invalide.
caddy-reload:
	docker exec badge-caddy caddy reload --config /etc/caddy/Caddyfile

# Verifie que Caddy joint reellement chaque upstream (resolution DNS + port),
# depuis l'interieur du conteneur. A lancer sur le serveur, stacks demarrees.
caddy-check:
	@for up in badge-app:3000 badge-pma:80 badge-rustfs:9001 \
	           badge-app-preprod:3000 badge-pma-preprod:80 badge-rustfs-preprod:9001; do \
	  if docker exec badge-caddy wget -q -T3 -O /dev/null "http://$$up" 2>/dev/null; then \
	    echo "OK   $$up"; \
	  else \
	    echo "FAIL $$up"; \
	  fi; \
	done

# Erreurs et problemes de certificat uniquement.
caddy-logs:
	docker logs --tail 200 badge-caddy 2>&1 | grep -iE "error|warn|certificate|acme" || echo "Aucune erreur recente."

# ============================================================
#  HTTPS local (dev)
# ============================================================
# Caddy dev signe les certificats *.badge.local avec sa propre CA (`tls internal`,
# cf. Caddyfile.dev). Rien a generer donc : il suffit de resoudre les domaines
# vers 127.0.0.1 et de faire confiance a la racine de cette CA.
#
# Les domaines sont lus dans Caddyfile.dev plutot qu'ecrits en dur : ajouter un
# site au proxy suffit a le prendre en compte ici.
DEV_DOMAINS=$(shell grep -oE '^[A-Za-z0-9.-]+\.local' Caddyfile.dev | sort -u)
CADDY_ROOT_CRT=.caddy-root.crt

dev-https: dev-https-hosts dev-https-trust
	@echo ""
	@echo "HTTPS local pret. Verifier avec : make dev-https-check"
	@echo "Firefox utilise son propre magasin de certificats : importer la racine"
	@echo "via Parametres > Vie privee et securite > Certificats si besoin."
	@if [ -f .env ] && grep -q '^NEXTAUTH_URL=' .env && ! grep -q '^NEXTAUTH_URL=https://badge.local' .env; then \
	  echo ""; \
	  echo "ATTENTION : le .env racine surcharge docker/compose.dev.env et ne pointe pas"; \
	  echo "vers https://badge.local. Les liens d'email et les callbacks NextAuth seront"; \
	  echo "incoherents tant que la valeur n'est pas alignee."; \
	fi

# Ajoute a /etc/hosts les seuls domaines manquants (idempotent, sudo requis).
dev-https-hosts:
	@missing=""; \
	for d in $(DEV_DOMAINS); do \
	  grep -qE "^[^#]*[[:space:]]$$d([[:space:]]|\$$)" /etc/hosts || missing="$$missing $$d"; \
	done; \
	if [ -z "$$missing" ]; then \
	  echo "/etc/hosts : deja a jour ($(DEV_DOMAINS))."; \
	else \
	  echo "Ajout a /etc/hosts (mot de passe admin requis) :$$missing"; \
	  echo "127.0.0.1$$missing" | sudo tee -a /etc/hosts >/dev/null; \
	fi

# Extrait la racine de la CA Caddy et l'installe dans le magasin systeme.
dev-https-trust:
	@rm -f $(CADDY_ROOT_CRT)
	@i=0; \
	until $(DEV_COMPOSE) cp \
	    caddy:/data/caddy/pki/authorities/local/root.crt $(CADDY_ROOT_CRT) >/dev/null 2>&1; do \
	  i=$$((i+1)); \
	  if [ $$i -ge 10 ]; then \
	    echo "Erreur : racine CA introuvable dans le conteneur caddy."; \
	    echo "Verifier que la stack dev tourne ('make dev') puis relancer."; \
	    exit 1; \
	  fi; \
	  sleep 1; \
	done
	@fp=$$(openssl x509 -in $(CADDY_ROOT_CRT) -noout -fingerprint -sha1 | cut -d= -f2 | tr -d ':' | tr 'a-z' 'A-Z'); \
	case "$$(uname -s)" in \
	  Darwin) \
	    if security find-certificate -a -Z /Library/Keychains/System.keychain 2>/dev/null | grep -q "$$fp"; then \
	      echo "CA Caddy deja approuvee dans le trousseau Systeme ($$fp)."; \
	    else \
	      echo "Ajout de la CA Caddy au trousseau Systeme (mot de passe admin requis)..."; \
	      sudo security add-trusted-cert -d -r trustRoot \
	        -k /Library/Keychains/System.keychain $(CADDY_ROOT_CRT); \
	    fi ;; \
	  Linux) \
	    echo "Installation de la CA Caddy dans /usr/local/share/ca-certificates (sudo requis)..."; \
	    sudo cp $(CADDY_ROOT_CRT) /usr/local/share/ca-certificates/caddy-badge-local.crt; \
	    sudo update-ca-certificates ;; \
	  *) \
	    echo "OS non gere ($$(uname -s)) : approuver manuellement $(CADDY_ROOT_CRT)."; \
	    exit 1 ;; \
	esac; \
	rm -f $(CADDY_ROOT_CRT)

# Verifie la redirection HTTP -> HTTPS et la validite de la chaine SANS -k :
# un echec ici signifie que la CA n'est pas (ou plus) approuvee.
dev-https-check:
	@for d in $(DEV_DOMAINS); do \
	  http=$$(curl -sS -o /dev/null -w "%{http_code}" "http://$$d/" 2>/dev/null || true); \
	  https=$$(curl -sS -o /dev/null -w "%{http_code}" "https://$$d/" 2>/dev/null || true); \
	  if [ "$$https" = "000" ]; then \
	    echo "KO   $$d (http=$$http) : certificat refuse ou domaine non resolu"; \
	  else \
	    echo "OK   $$d (http=$$http -> https=$$https)"; \
	  fi; \
	done

# Retire la CA du magasin systeme (utile apres un `down -v` qui regenere la CA :
# l'ancienne racine devient obsolete et encombre le trousseau).
dev-https-untrust:
	@case "$$(uname -s)" in \
	  Darwin) \
	    hashes=$$(security find-certificate -a -Z /Library/Keychains/System.keychain 2>/dev/null \
	      | awk '/^SHA-1 hash: /{h=$$3} /"labl"<blob>=".*Caddy Local Authority/{print h}'); \
	    if [ -z "$$hashes" ]; then \
	      echo "Aucune CA Caddy dans le trousseau Systeme."; \
	    else \
	      for h in $$hashes; do \
	        echo "Suppression de la CA Caddy $$h (mot de passe admin requis)..."; \
	        sudo security delete-certificate -Z "$$h" -t /Library/Keychains/System.keychain; \
	      done; \
	    fi ;; \
	  Linux) \
	    sudo rm -f /usr/local/share/ca-certificates/caddy-badge-local.crt; \
	    sudo update-ca-certificates --fresh ;; \
	  *) echo "OS non gere ($$(uname -s))." ;; \
	esac

# ============================================================
#  Reset & deploiement v2 (procedure dediee)
# ============================================================

# Backup integral (dump SQL + tar uploads + tar RustFS) avant tout reset destructif.
backup-prod:
	@mkdir -p $(BACKUP_DIR)
	@echo "Dump MySQL en cours..."
	docker exec badge-db sh -c 'mysqldump -u root -p"$$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers badge' > $(BACKUP_DIR)/badge-$(TS).sql
	@echo "Archive des uploads en cours..."
	docker run --rm -v badge_uploads_data:/data -v $(PWD)/$(BACKUP_DIR):/backup alpine tar -czf /backup/uploads-$(TS).tar.gz -C /data .
	@echo "Archive du stockage S3 (RustFS) en cours..."
	docker run --rm -v badge_rustfs_data:/data:ro -v $(PWD)/$(BACKUP_DIR):/backup alpine tar -czf /backup/rustfs-$(TS).tar.gz -C /data .
	@echo "Backup termine: $(BACKUP_DIR)/badge-$(TS).sql + uploads-$(TS).tar.gz + rustfs-$(TS).tar.gz"

# Vide le volume uploads en production.
migrate-uploads-clear:
	@echo "WARNING: This will DELETE every file in uploads_data!"
	@read -p "Type 'yes' to confirm: " confirm && [ "$$confirm" = "yes" ] || (echo "Cancelled." && exit 1)
	docker exec badge-app sh -c 'rm -rf /app/uploads/* /app/uploads/.[!.]* 2>/dev/null; true'
	@echo "Uploads cleared."

# Smoke tests post-deploiement (scripts/ absent du runner : service `tools`).
smoke-tests:
	docker compose run --rm tools yarn tsx scripts/smoke-tests.ts

# Attend la demo chargee (deploiement ou `make preprod-reload-demo`).
smoke-tests-preprod:
	$(PREPROD_COMPOSE) run --rm tools yarn tsx scripts/smoke-tests.ts

# Restauration depuis le dernier backup (interactif).
# Usage: make rollback-prod SQL=backups/badge-XXXX.sql UPLOADS=backups/uploads-XXXX.tar.gz
rollback-prod:
	@if [ -z "$(SQL)" ] || [ -z "$(UPLOADS)" ]; then \
	  echo "Usage: make rollback-prod SQL=<path.sql> UPLOADS=<path.tar.gz>"; \
	  exit 1; \
	fi
	@echo "WARNING: Rollback va ECRASER la base et les uploads actuels !"
	@read -p "Type 'rollback' to confirm: " confirm && [ "$$confirm" = "rollback" ] || (echo "Cancelled." && exit 1)
	docker exec badge-db sh -c 'mysql -u root -p"$$MYSQL_ROOT_PASSWORD" -e "DROP DATABASE IF EXISTS badge; CREATE DATABASE badge;"'
	docker exec -i badge-db sh -c 'mysql -u root -p"$$MYSQL_ROOT_PASSWORD" badge' < $(SQL)
	docker exec badge-app sh -c 'rm -rf /app/uploads/* /app/uploads/.[!.]* 2>/dev/null; true'
	docker run --rm -v badge_uploads_data:/data -v $(PWD)/$(UPLOADS):/backup.tar.gz alpine sh -c 'tar -xzf /backup.tar.gz -C /data'
	@echo "Rollback termine. Verifier l'application."

# Restauration LOCALE d'une archive de sauvegarde (base du conteneur dev + objets du bucket local).
# Destructive : ecrase les tables et les objets de meme cle. Aucune variable de serveur, aucun ssh.
# Usage: make restore-backup FILE=backups/badge-XXXX.tar
restore-backup:
	@if [ -z "$(FILE)" ]; then \
	  echo "Usage : make restore-backup FILE=<archive.tar>"; \
	  exit 1; \
	fi
	@if [ ! -f "$(FILE)" ]; then \
	  echo "Fichier introuvable : $(FILE)"; \
	  exit 1; \
	fi
	@echo "WARNING: la restauration va ECRASER la base du conteneur dev ($(DB_NAME)) et les objets de meme cle du bucket local."
	@read -p "Taper 'restaurer' pour confirmer : " confirm && [ "$$confirm" = "restaurer" ] || (echo "Annule." && exit 1)
	$(DEV_COMPOSE) exec app yarn tsx scripts/backups/restore.ts $(FILE)

# ============================================================
#  Commandes dans le conteneur dev
# ============================================================
# FILE=<chemin> limite l'execution a un fichier. Vitest tourne sur la base de test
# (TEST_DATABASE_URL), jamais sur la base de dev : le worker peut rester demarre.
FILE ?=

# Base de test : creee au besoin et mise au niveau des migrations par `migrate deploy`, comme en CI
# (pas de seed : la suite prepare ses propres donnees). Une base creee par l'ancien `db push`
# (etat `sans-historique`) est recreee par `migrate reset` ; base absente : creee par `migrate deploy` ; serveur injoignable : echec explicite.
test-db:
	@case "$(TEST_DATABASE_URL)" in *_test) ;; *) echo "TEST_DATABASE_URL doit viser une base en _test"; exit 1;; esac
	@etat=$$($(DEV_COMPOSE) exec -T -e DATABASE_URL=$(TEST_DATABASE_URL) app sh scripts/db/migrer.sh --etat 2>/dev/null); code=$$?; \
	if [ $$code -ne 0 ]; then \
		serveur="$(TEST_DATABASE_URL)"; serveur="$${serveur%/*}/mysql"; \
		if $(DEV_COMPOSE) exec -T -e DATABASE_URL="$$serveur" app sh scripts/db/migrer.sh --etat >/dev/null 2>&1; then \
			etat=vide; \
		else \
			echo "test-db : migrer.sh --etat a echoue (code $$code) et le serveur MySQL est injoignable ou refuse la connexion"; exit 1; \
		fi; \
	fi; \
	if [ "$$etat" = "sans-historique" ]; then \
		echo "test-db : base de test creee par db push, recreation via migrate reset"; \
		$(DEV_COMPOSE) exec -e DATABASE_URL=$(TEST_DATABASE_URL) app npx prisma migrate reset --force --skip-seed; \
	else \
		$(DEV_COMPOSE) exec -e DATABASE_URL=$(TEST_DATABASE_URL) app npx prisma migrate deploy; \
	fi

test: test-db
	$(DEV_COMPOSE) exec -e DATABASE_URL=$(TEST_DATABASE_URL) -e S3_BUCKET=$(S3_TEST_BUCKET) app yarn vitest run $(FILE)

# Tests unitaires cibles sur la logique metier de src/lib (sous-ensemble de `test`).
test-unit: test-db
	$(DEV_COMPOSE) exec -e DATABASE_URL=$(TEST_DATABASE_URL) -e S3_BUCKET=$(S3_TEST_BUCKET) app yarn vitest run src/lib

# Suite Vitest complete avec rapport de couverture V8 (seuils 100% = gate, cf. vitest.config.ts).
test-coverage: test-db
	$(DEV_COMPOSE) exec -e DATABASE_URL=$(TEST_DATABASE_URL) -e S3_BUCKET=$(S3_TEST_BUCKET) app yarn vitest run --coverage

# Chaine de verification complete : s'arrete au premier echec (ordre des prerequis).
# Les tests e2e seedent leurs propres fixtures (e2e/helpers/db.ts), non impactes par le vidage.
test-all: lint typecheck test test-e2e
	@echo "OK : lint + typecheck + vitest + e2e passes."

# Memes jobs que .github/workflows/ci.yml, dans le container app : schema a jour,
# lint, typecheck, vitest avec seuils de couverture (gate), e2e.
ci: db-push lint typecheck test-coverage test-e2e
	@echo "OK : tous les checks de la CI passent."

test-e2e:
	@echo "Playwright tests s'executent dans le container app (chromium Alpine systeme) contre http://localhost:3000."
	@echo "Pre-requis : make dev demarre. Premiere fois : '$(DEV_COMPOSE) exec --user root app apk add --no-cache chromium nss freetype ttf-freefont harfbuzz ca-certificates' (deja fait pour v2-11)."
	$(DEV_COMPOSE) exec -e PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium-browser app yarn playwright test $(FILE)

# Mode UI Playwright (debug visuel, fenetre Electron native). S'execute sur
# l'hote macOS, pas dans le container : il faut un display. Pre-requis :
#   - make dev demarre (l'app doit etre joignable sur localhost:3785)
#   - yarn install (cote hote)
#   - yarn playwright install chromium (telecharge le binaire local, une seule fois)
# Sans PLAYWRIGHT_CHROMIUM_EXECUTABLE, Playwright utilise son chromium integre.
# Les helpers e2e (db.ts, mailpit.ts) tournent dans le process Node de l'hote :
# ils doivent viser les ports exposes sur localhost, pas les hostnames internes
# du reseau Docker (mysql, mailpit) qui ne resolvent que dans les containers.
test-e2e-ui:
	@echo "Lancement de Playwright en mode UI depuis l'hote (fenetre Electron)."
	@echo "Cible https://badge.local (via Caddy) : requiert /etc/hosts (127.0.0.1 badge.local)"
	@echo "et la CA Caddy de confiance (ou ignoreHTTPSErrors, deja actif dans la config)."
	DATABASE_URL="mysql://root:password@localhost:33060/badge" \
	MAILPIT_URL="http://localhost:8025" \
	PLAYWRIGHT_VIDEO=on \
	PLAYWRIGHT_BASE_URL=https://badge.local yarn playwright test --ui

validate-badge-templates:
	$(DEV_COMPOSE) exec app yarn tsx scripts/validate-badge-templates.ts

validate-badge-templates-preprod:
	$(SSH) $(SERVER) "cd $(PREPROD_DIR) && export BADGE_TAG=$(or $(TAG),preprod) && $(PREPROD_COMPOSE) --profile tools pull tools && $(PREPROD_COMPOSE) --profile tools run --rm tools yarn tsx scripts/validate-badge-templates.ts"

validate-badge-templates-prod:
	$(SSH) $(SERVER) "cd $(PROD_DIR) && export BADGE_TAG=$(or $(TAG),prod) && docker compose --profile tools pull tools && docker compose --profile tools run --rm tools yarn tsx scripts/validate-badge-templates.ts"

# Migre les templates installes vers le format v3 (dry-run par defaut, ARGS=--apply
# pour ecrire) et genere leur epreuve proof.png par le service de rendu. Le moteur
# 2.x ne sait pas rendre une ligne restee en v1 ; une ligne v2 est lue en memoire.
migrate-installed-templates:
	$(DEV_COMPOSE) exec app yarn tsx scripts/migrate-installed-templates-v3.ts $(ARGS)

migrate-installed-templates-preprod:
	$(SSH) $(SERVER) "cd $(PREPROD_DIR) && export BADGE_TAG=$(or $(TAG),preprod) && $(PREPROD_COMPOSE) --profile tools pull tools && $(PREPROD_COMPOSE) --profile tools run --rm tools yarn tsx scripts/migrate-installed-templates-v3.ts $(ARGS)"

migrate-installed-templates-prod:
	$(SSH) $(SERVER) "cd $(PROD_DIR) && export BADGE_TAG=$(or $(TAG),prod) && docker compose --profile tools pull tools && docker compose --profile tools run --rm tools yarn tsx scripts/migrate-installed-templates-v3.ts $(ARGS)"

# Montee de version du moteur : rend chaque template installe en HTML avec ses
# echantillons et ses prereglages, compare l'empreinte a la reference (S3
# badge-templates/_engine/), regenere l'epreuve (proof-engine-<version>.png, ecrite dans le S3 de l'environnement meme sans
# --accept) des templates dont le rendu change ou installes apres la derniere reference.
# Templates archives inclus. ARGS=--accept enregistre la reference de CET environnement
# (chaque environnement a la sienne), apres examen de ses epreuves. Code 1 si refuse.
verify-engine:
	$(DEV_COMPOSE) exec app yarn tsx scripts/verify-engine-upgrade.ts $(ARGS)

# Sur le serveur, AVANT de deployer l'application : pull l'image `tools` du commit
# a verifier (TAG=sha-<commit>, publiee par GitHub Actions ; defaut : tag de
# l'environnement) et verifie contre les donnees de l'environnement, sans toucher
# au conteneur `app`. Les epreuves sont ecrites dans le S3 de l'environnement
# (a ouvrir via /api/files/<proofPath>).
# ARGS=--accept : uniquement apres examen des epreuves de cet environnement.
verify-engine-preprod:
	$(SSH) $(SERVER) "cd $(PREPROD_DIR) && export BADGE_TAG=$(or $(TAG),preprod) && $(PREPROD_COMPOSE) --profile tools pull tools && $(PREPROD_COMPOSE) --profile tools run --rm tools yarn tsx scripts/verify-engine-upgrade.ts $(ARGS)"

verify-engine-prod:
	$(SSH) $(SERVER) "cd $(PROD_DIR) && export BADGE_TAG=$(or $(TAG),prod) && docker compose --profile tools pull tools && docker compose --profile tools run --rm tools yarn tsx scripts/verify-engine-upgrade.ts $(ARGS)"

# Exporte les templates installes vers un dossier a deposer dans le corpus de
# pdfStudio (packages/engine/corpus/). OUT=dossier (defaut : backups/engine-corpus).
export-engine-corpus:
	$(DEV_COMPOSE) exec app yarn tsx scripts/export-engine-corpus.ts $(or $(OUT),backups/engine-corpus)

export-engine-corpus-prod:
	$(SSH) $(SERVER) "rm -rf /tmp/engine-corpus && cd $(PROD_DIR) && docker compose --profile tools pull tools && docker compose --profile tools run --rm -v /tmp/engine-corpus:/out tools yarn tsx scripts/export-engine-corpus.ts /out"
	@mkdir -p backups/engine-corpus
	$(SSH) $(SERVER) "tar -C /tmp/engine-corpus -cf - ." | tar -C ./backups/engine-corpus -xf -

# v4 (plan 12) : convertit les anciennes references texte ("default-v1") vers les cuid
# des templates installes. Idempotent. Utile sur une base de dev anterieure au plan 12 ;
# une base neuve est deja correcte apres `make db-seed`.
migrate-badge-template-refs:
	$(DEV_COMPOSE) exec app yarn tsx scripts/migrate-badge-template-refs.ts

lint:
	$(DEV_COMPOSE) exec app yarn lint
	@$(MAKE) --no-print-directory docs-check

# Docs des pages (spec 40) : verification hors ligne (obsoletes, manquantes, orphelines, format)
# et tampon apres mise a jour du texte (PAGES = identifiants, routes, espaces ou all).
docs-check:
	$(DEV_COMPOSE) exec app yarn --silent tsx scripts/page-docs/cli.ts check

docs-stamp:
	@test -n "$(PAGES)" || { echo "Usage : make docs-stamp PAGES=\"org/events/new platform\" (identifiants, routes, espaces ou all)"; exit 1; }
	$(DEV_COMPOSE) exec app yarn --silent tsx scripts/page-docs/cli.ts stamp $(PAGES)

typecheck:
	$(DEV_COMPOSE) exec app yarn tsc --noEmit

build:
	$(DEV_COMPOSE) exec app yarn build

logs:
	$(DEV_COMPOSE) logs -f

# ============================================================
#  Base de donnees (dev)
# ============================================================
# Le client Prisma est genere DEUX fois : dans le conteneur (execution) et sur l'hote
# (types lus par l'editeur). Sans la seconde, l'IDE ignore tout modele ajoute et signale
# « Property 'x' does not exist on type 'PrismaClient' » alors que `make typecheck` passe.
# La generation hote est silencieuse et non bloquante : elle echoue sans casser la cible
# si les node_modules de l'hote sont absents (installation 100% conteneur).
db-migrate:
	$(DEV_COMPOSE) exec app sh scripts/db/migrer.sh
	@# Le worker a son propre node_modules, donc son propre client Prisma.
	@$(DEV_COMPOSE) restart worker >/dev/null 2>&1 || true
	@./node_modules/.bin/prisma generate >/dev/null 2>&1 && echo "Client Prisma regenere aussi sur l'hote (types IDE)." || true

# Cree la base fantome <base>_shadow si absente (idempotent).
shadow-db:
	@case "$(SHADOW_DATABASE_URL)" in *_shadow) ;; *) echo "SHADOW_DATABASE_URL doit viser une base en _shadow"; exit 1;; esac
	@echo "CREATE DATABASE IF NOT EXISTS $(DB_NAME)_shadow;" | $(DEV_COMPOSE) exec -T app \
		npx prisma db execute --url "$(ADMIN_DATABASE_URL)" --stdin

# Ecrit prisma/migrations/<horodatage>_<NOM>/migration.sql a relire (diff migrations -> schema.prisma,
# sans `migrate dev` : la base fantome est passee en option, schema.prisma reste inchange).
# Le diff est ecrit dans un fichier temporaire du conteneur : le dossier n'est cree que s'il y a un changement.
# Usage : make migration NOM=<nom>
migration: shadow-db
	@echo "$(NOM)" | grep -Eq '^[a-z0-9_]+$$' || { echo "Usage : make migration NOM=<nom> (minuscules, chiffres, _)"; exit 1; }
	@d=prisma/migrations/$$(date -u +%Y%m%d%H%M%S)_$(NOM); \
	$(DEV_COMPOSE) exec app sh -c "npx prisma migrate diff --from-migrations prisma/migrations \
		--to-schema-datamodel prisma/schema.prisma --shadow-database-url '$(SHADOW_DATABASE_URL)' --script > /tmp/migration.sql \
		|| exit 1; \
		if grep -q '^-- This is an empty migration' /tmp/migration.sql || ! grep -q '[^[:space:]]' /tmp/migration.sql; then exit 3; fi; \
		mkdir -p $$d && cp /tmp/migration.sql $$d/migration.sql"; \
	rc=$$?; \
	if [ $$rc -eq 3 ]; then echo "migration : aucun changement de schema a migrer"; exit 1; fi; \
	[ $$rc -eq 0 ] || { echo "migration : echec du diff"; exit 1; }; \
	echo "Migration ecrite : $$d/migration.sql (a relire, a completer si donnees a migrer), puis make db-migrate."

# Verifie les noms refuses par l'adaptateur devteam mysql (le controle de nom precede tout appel docker).
adaptateur-mysql-check:
	@for n in badge badge_x_test badge_x_shadow badge_shadow; do \
		DEVTEAM_PROJET_PRINCIPAL=x scripts/devteam-adaptateurs/mysql.sh variables x $$n >/dev/null 2>&1 \
		&& { echo "adaptateur mysql : $$n aurait du etre refuse"; exit 1; } || true; done
	@DEVTEAM_PROJET_PRINCIPAL=x scripts/devteam-adaptateurs/mysql.sh variables x badge_x >/dev/null \
		|| { echo "adaptateur mysql : badge_x aurait du etre accepte"; exit 1; }
	@echo "adaptateur mysql : refus et acceptation conformes"

# Nom historique conserve pour les appels documentes (`init`, `ci`) : meme effet que db-migrate.
db-push: db-migrate

# Renseigne roleId depuis les colonnes d'enum (staff, membres d'org et d'evenement).
# Idempotent ; ARGS=--dry-run pour previsualiser. Dev uniquement dans ce chantier.
migrate-roles:
	$(DEV_COMPOSE) exec app yarn tsx scripts/migrate-roles.ts $(ARGS)

# Seed minimal : plans, motifs, templates de badge, gabarits et catalogue d'impression,
# plus admin@badge.local (dev uniquement, mot de passe 123456).
db-seed:
	$(DEV_COMPOSE) exec app npx prisma db seed

# Seed de demonstration (refuse hors BADGE_ENV=dev|preprod) : organisations, evenements,
# profils et inscriptions fictifs, comptes @demo.local au mot de passe commun 123456.
# Dev et preprod ; refuse en prod (garde-fou BADGE_ENV). Idempotent (nettoie ses propres donnees puis recree, sans db-reset). Options :
# DEMO_SCALE (volumes) et DEMO_ACCOUNTS_FILE (defaut .demo/comptes-demo.md).
db-seed-demo:
	$(DEV_COMPOSE) exec -e SEED_MODE=demo app npx prisma db seed

db-studio:
	$(DEV_COMPOSE) exec app npx prisma studio

db-generate:
	$(DEV_COMPOSE) exec app npx prisma generate
	@./node_modules/.bin/prisma generate >/dev/null 2>&1 && echo "Client Prisma regenere aussi sur l'hote (types IDE)." || true

db-reset:
	$(DEV_COMPOSE) exec app npx prisma migrate reset --force --skip-seed
	$(DEV_COMPOSE) exec app npx prisma db seed

# ============================================================
#  Serveur (le deploiement passe uniquement par GitHub Actions :
#  .github/workflows/deploy.yml, release -> prod, pre-release -> preprod)
# ============================================================
download-uploads:
	@mkdir -p uploads
	$(SSH) $(SERVER) "docker cp badge-app:/app/uploads /tmp/badge-uploads"
	@mkdir -p backups/uploads
	$(SSH) $(SERVER) "tar -C /tmp/badge-uploads -cf - ." | tar -C ./backups/uploads -xf -
	$(SSH) $(SERVER) "rm -rf /tmp/badge-uploads"
	@echo "Uploads telecharges dans ./uploads/"

download-db:
	@mkdir -p backups/db
	$(SSH) $(SERVER) 'docker exec badge-db sh -c "mysqldump -u root -p\$$MYSQL_ROOT_PASSWORD badge"' > backups/db/badge-$(TS).sql
	@echo "Dump sauvegarde dans ./backups/"

logs-prod:
	$(SSH) $(SERVER) "docker logs -f --tail 200 badge-app"

# Supprime les bases d'une stack d'agent (destructif, apres fusion de son lot).
# Usage : make db-drop-agent LOT=2a  (ou 2a-b : les tirets du lot deviennent _ dans le nom de base)
# Refuse comme l'adaptateur mysql les lots dont la base serait reservee (badge, nom en _test ou _shadow).
db-drop-agent:
	@echo "$(LOT)" | grep -Eq '^[a-z0-9]+(-[a-z0-9]+)*$$' || { echo "LOT=<lot> requis (minuscules, chiffres, tirets entre segments)"; exit 1; }
	@case "badge_$(subst -,_,$(LOT))" in *_test|*_shadow|badge) echo "LOT=$(LOT) refuse : nom de base reserve"; exit 1;; esac
	docker compose -f docker-compose.dev.yml exec mysql mysql -uroot -ppassword -e "DROP DATABASE IF EXISTS badge_$(subst -,_,$(LOT)); DROP DATABASE IF EXISTS badge_$(subst -,_,$(LOT))_test; DROP DATABASE IF EXISTS badge_$(subst -,_,$(LOT))_shadow;"

# Kit et cibles standard devteam (voir .claude/devteam.projet.md).
-include make/devteam.mk
-include make/standard.mk
ifneq ($(wildcard devteam.agent.conf),)
-include make/devteam-agent.mk
endif
