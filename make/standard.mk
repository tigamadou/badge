# Cibles standard du contrat devteam (point 4), lancees depuis le worktree de l'agent.
# Chaque cible renvoie a une commande du Makefile racine ; `lint` et `typecheck` y sont
# deja definies et ne sont pas redefinies ici. Voir .claude/devteam.projet.md, section « cibles ».

.PHONY: help test-cible coverage-diff generate check-generated migrations-check e2e-fixtures e2e

# d'après : réponse du développeur (le Makefile racine n'a pas de cible help)
help: ## Liste les cibles documentees
	@grep -hE '^[a-zA-Z0-9_-]+:.*## ' $(MAKEFILE_LIST) | sed -E 's/^([^:]+):.*## (.*)$$/  \1\t\2/' | sort

# d'après : Makefile, cible `test` (FILE=<chemins>)
test-cible: ## Tests Vitest cibles (T="<chemins>")
	@test -n "$(T)" || { echo "Usage : make test-cible T=\"<chemins>\""; exit 1; }
	@$(MAKE) --no-print-directory test FILE="$(T)"

# d'après : Makefile, cible `test-coverage` ; BASE ignoree (porte globale a 100 %, vitest.config.ts)
coverage-diff: ## Couverture (porte globale 100 %, BASE ignoree)
	@$(MAKE) --no-print-directory test-coverage

# d'après : Makefile, cible `docs-stamp` (reecrit les manifestes *.generated.ts) ; réponse du développeur
generate: ## Retamponne les docs indiquees et reecrit les manifestes (PAGES="<docs>", jamais all)
	@test -n "$(PAGES)" || { echo "Usage : make generate PAGES=\"<docs touchées>\" (jamais all)"; exit 1; }
	@case " $(PAGES) " in *" all "*) echo "PAGES=all interdit : tamponnerait des docs obsoletes sans relecture"; exit 1;; esac
	@$(MAKE) --no-print-directory docs-stamp PAGES="$(PAGES)"

# d'après : Makefile, cible `docs-check`
check-generated: ## Verifie docs des pages et manifestes generes
	@$(MAKE) --no-print-directory docs-check

# d'après : réponse du développeur (pas de migrations versionnees, schema par db push)
migrations-check: ## Valide prisma/schema.prisma
	$(DEV_COMPOSE) exec app npx prisma validate

# d'après : Makefile, cible `db-seed` ; .github/workflows/ci.yml, job e2e (prisma db seed)
e2e-fixtures: ## Donnees de depart des e2e (seed)
	@$(MAKE) --no-print-directory db-seed

# d'après : Makefile, cible `test-e2e`
e2e: ## Tests Playwright (FILE=<chemins> facultatif)
	@$(MAKE) --no-print-directory test-e2e FILE="$(FILE)"
