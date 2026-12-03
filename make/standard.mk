# Cibles standard du contrat devteam (point 4), lancees depuis le worktree de l'agent.
# Chaque cible renvoie a une commande du Makefile racine ; `lint` et `typecheck` y sont
# deja definies et ne sont pas redefinies ici. Voir .claude/devteam.projet.md, section « cibles ».

.PHONY: help test-cible coverage-diff e2e-cible generate check-generated migrations-check e2e-fixtures e2e

# d'après : réponse du développeur (le Makefile racine n'a pas de cible help)
help: ## Liste les cibles documentees
	@grep -hE '^[a-zA-Z0-9_-]+:.*## ' $(MAKEFILE_LIST) | sed -E 's/^([^:]+):.*## (.*)$$/  \1\t\2/' | sort

# d'après : Makefile, cible `test` (FILE=<chemins>)
test-cible: ## Tests Vitest cibles (T="<chemins>")
	@test -n "$(T)" || { echo "Usage : make test-cible T=\"<chemins>\""; exit 1; }
	@$(MAKE) --no-print-directory test FILE="$(T)"

# d'après : Makefile, cible `test-coverage` ; scripts/ci/selection-tests.sh (spec 44)
# Sur l'hote : git seulement (le script). Complet (fichier transversal) : suite et couverture globales.
# Sinon : `vitest related` sur les fichiers modifies, couverture sur ceux de src/lib et src/app/api.
# Pas de sous-make dans ces recettes : le diagnostic devteam les lance en `make -n`, qui executerait
# toute recette citant $(MAKE) (donc le script sur une base factice). `set -f` : les chemins de
# routes contiennent des crochets que le shell prendrait pour des motifs.
coverage-diff: test-db ## Vitest cible + couverture des fichiers modifies (BASE=<branche>)
	@test -n "$(BASE)" || { echo "Usage : make coverage-diff BASE=<branche>"; exit 1; }
	@set -f; sel=$$(scripts/ci/selection-tests.sh "$(BASE)") || exit 1; \
	get() { printf '%s\n' "$$sel" | sed -n "s/^$$1=//p"; }; \
	if [ "$$(get complet)" = true ]; then \
		echo "coverage-diff : fichier transversal modifie, suite complete."; \
		$(DEV_COMPOSE) exec -e DATABASE_URL=$(TEST_DATABASE_URL) -e S3_BUCKET=$(S3_TEST_BUCKET) app \
			yarn vitest run --coverage; \
	elif [ "$$(get vitest)" != true ]; then \
		echo "coverage-diff : aucun test a lancer pour ce diff."; \
	else \
		cov=""; for f in $$(get couverture); do cov="$$cov --coverage.include=$$f"; done; \
		if [ -n "$$cov" ]; then cov="--coverage $$cov"; else cov="--passWithNoTests"; fi; \
		src="$$(get sources)"; \
		if [ -z "$$src" ]; then echo "coverage-diff : aucun fichier source a relier a des tests."; exit 0; fi; \
		$(DEV_COMPOSE) exec -e DATABASE_URL=$(TEST_DATABASE_URL) -e S3_BUCKET=$(S3_TEST_BUCKET) app \
			yarn vitest related --run $$cov $$src; \
	fi

# d'après : Makefile, cible `test-e2e` (meme commande Playwright) ; scripts/ci/selection-tests.sh (spec 44)
e2e-cible: ## e2e choisis par le diff (BASE=<branche>) : complet, specs ciblees ou rien
	@test -n "$(BASE)" || { echo "Usage : make e2e-cible BASE=<branche>"; exit 1; }
	@set -f; sel=$$(scripts/ci/selection-tests.sh "$(BASE)") || exit 1; \
	e2e=$$(printf '%s\n' "$$sel" | sed -n 's/^e2e=//p'); \
	case "$$e2e" in \
		none) echo "e2e-cible : aucun e2e a lancer pour ce diff." ;; \
		complet) files=""; run=1 ;; \
		*) files="$$e2e"; run=1 ;; \
	esac; \
	[ -z "$$run" ] || $(DEV_COMPOSE) exec -e PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium-browser app \
		yarn playwright test $$files

# d'après : Makefile, cible `docs-stamp` (reecrit les manifestes *.generated.ts) ; réponse du développeur
generate: ## Retamponne les docs indiquees et reecrit les manifestes (PAGES="<docs>", jamais all)
	@test -n "$(PAGES)" || { echo "Usage : make generate PAGES=\"<docs touchées>\" (jamais all)"; exit 1; }
	@case " $(PAGES) " in *" all "*) echo "PAGES=all interdit : tamponnerait des docs obsoletes sans relecture"; exit 1;; esac
	@$(MAKE) --no-print-directory docs-stamp PAGES="$(PAGES)"

# d'après : Makefile, cible `docs-check`
check-generated: ## Verifie docs des pages et manifestes generes
	@$(MAKE) --no-print-directory docs-check

# d'après : spec 45 (migrations Prisma versionnees)
migrations-check: shadow-db ## Echoue si schema.prisma et prisma/migrations divergent
	@$(DEV_COMPOSE) exec app npx prisma validate
	@$(DEV_COMPOSE) exec app npx prisma migrate diff --from-migrations prisma/migrations \
		--to-schema-datamodel prisma/schema.prisma --shadow-database-url "$(SHADOW_DATABASE_URL)" --exit-code \
		|| { echo "migrations-check : schema.prisma et prisma/migrations divergent (make migration NOM=<nom>)"; exit 1; }

# d'après : Makefile, cible `db-seed` ; .github/workflows/ci.yml, job e2e (prisma db seed)
e2e-fixtures: ## Donnees de depart des e2e (seed)
	@$(MAKE) --no-print-directory db-seed

# d'après : Makefile, cible `test-e2e`
e2e: ## Tests Playwright (FILE=<chemins> facultatif)
	@$(MAKE) --no-print-directory test-e2e FILE="$(FILE)"
