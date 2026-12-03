# Traces et rapport Playwright exploitables en CI — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : quand un e2e échoue (ou passe au retry) en CI, les traces, captures et le rapport HTML Playwright sont archivés et téléchargeables, pour diagnostiquer `images-badge.spec.ts:90` et `print-request-detail.spec.ts:246`.

**Architecture** : `playwright.config.ts` produit en CI un rapport HTML (`playwright-report/`) en plus du reporter `github` ; les traces et captures restent dans `test-results/` (`outputDir` par défaut). Le job `e2e` de `.github/workflows/ci.yml` archive les deux dossiers dans un seul artefact, y compris quand la suite passe grâce au retry (trace de la première tentative conservée).

**Stack** : Playwright (`@playwright/test`), GitHub Actions (`actions/upload-artifact@v4`).

**Spec** : `docs/v4/specs/2026-12-03-45-v4-migrations-prisma-et-e2e-stables.md` (section « Organisation du travail » ; elle fait autorité). Plan de la mission `migrations-e2e`, lot 1 sur 7.

## Exécution

- **Mission** : `migrations-e2e` · **Issue** : à renseigner par le superviseur
- **Branche** : `feature/migrations-e2e-traces-ci` · **Base** : `feature/migrations-e2e` · **Profil** : complet
- **Dépendances** : aucune (lots qui doivent être fusionnés dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Signalements au coordinateur

- Les tâches 1 et 2 sont liées (le workflow archive ce que la config produit) : un seul lot, pas de scission.
- `.github/workflows/ci.yml` est aussi exclusif de `migrations-ci`, qui dépend de ce lot (jamais actifs ensemble) : ne toucher que le job `e2e`, étapes d'archivage.
- Aucun test unitaire possible pour ces deux fichiers ; la validation réelle est une exécution CI sur la PR du lot (voir tâche 3). Aucun fichier manquant dans le périmètre.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 1

- [ ] **Tâche 1** Reporter et traces de `playwright.config.ts` · `feature/migrations-e2e-traces-ci`
  - [ ] Reporter CI : `github` + `html` (`outputFolder: "playwright-report"`, `open: "never"`)
  - [ ] Trace CI conservée pour les tentatives en échec, local inchangé
- [ ] **Tâche 2** Archivage dans le job `e2e` de `ci.yml`
  - [ ] Étape d'upload de `test-results/` et `playwright-report/` après l'étape Playwright
- [ ] **Tâche 3** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `.github/workflows/ci.yml` (job `e2e`, étapes d'archivage uniquement)
- `playwright.config.ts`
- `docs/v4/plans/migrations-e2e/1-traces-ci.md` (ce plan : Avancement)

## Fichiers en lecture seule

`Makefile`, `make/standard.mk`, `.gitignore` (`/test-results/` et `/playwright-report/` y sont déjà), `e2e/**`, `scripts/ci/selection-tests.sh`, `prisma/schema.prisma`, la spec, les plans des autres lots.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test lues dans `.claude/devteam.projet.md` et `CLAUDE.md` : base `_test` dédiée, pas de mock de la base ni de Prisma, fabriques `src/test/factories.ts`, ne jamais modifier le code de production pour faire passer un test, couverture 100 % de `src/lib/**` et `src/app/api/**`. Au minimum :
aucun mock de la base ni de l'ORM ; fabriques pour les données ; ne jamais modifier le code de production pour faire
passer un test (s'arrêter et le signaler) ; couverture de 100 % du code modifié (sans objet ici : ni `src/lib` ni `src/app/api`) ; pas de `retry` ni de contournement
pour masquer une instabilité (`retries: 1` reste tel quel, ne pas l'augmenter) ; toutes les commandes passent par `make`. Rien ne se déploie ; aucun changement de `prisma/schema.prisma`. Le comportement local (`reporter: list`, `make test-e2e`) ne change pas.

## Points de revue

1. Le reporter `html` est déclaré seulement sous `process.env.CI` ; hors CI la config est identique à l'actuelle.
2. `outputFolder` du rapport (`playwright-report`) n'est pas un sous-dossier de `test-results/` (Playwright efface `outputDir` au lancement).
3. L'étape d'archivage s'exécute aussi quand la suite passe au retry (`!cancelled()`), avec `if-no-files-found: ignore`, et ne masque pas un échec de l'étape Playwright.
4. Aucune autre partie de `ci.yml` n'est modifiée (le lot `migrations-ci` y ajoutera ses étapes).

---

### Tâche 1 : reporter et traces de `playwright.config.ts`

**Fichiers :**
- Créer : aucun
- Modifier : `playwright.config.ts`
- Test : aucun test unitaire ; vérification par lancement Playwright (tâche 3)

**Interfaces :**
- Consomme : variable `CI` posée par GitHub Actions.
- Produit : en CI, `playwright-report/` (HTML) et `test-results/` (traces `trace.zip`, captures) pour la tâche 2.

- [ ] **Étape 1** : constater l'état actuel, hors CI : `make e2e FILE=e2e/platform` (ou un seul petit spec) ne crée pas `playwright-report/`.
- [ ] **Étape 2** : remplacer `reporter: process.env.CI ? "github" : "list"` par `process.env.CI ? [["github"], ["html", { outputFolder: "playwright-report", open: "never" }]] : "list"` ; garder `trace: "retain-on-failure"` (supprimer l'espace final de la ligne) et ajouter un commentaire en français sur le pourquoi (le reporter `github` seul ne produit pas de rapport, d'où l'ancien artefact vide).
- [ ] **Étape 3** : `make typecheck` vert (la config est typée) ; relancer le spec ciblé de l'étape 1, toujours vert, sortie `list` inchangée ; cocher l'Avancement ; commit d'une ligne (`chore(ci): rapport html playwright en ci`).

---

### Tâche 2 : archivage dans le job `e2e` de `.github/workflows/ci.yml`

**Fichiers :**
- Modifier : `.github/workflows/ci.yml` (étape `actions/upload-artifact@v4` en fin du job `e2e`)
- Test : validation par l'exécution CI de la PR (tâche 3)

**Interfaces :**
- Consomme : `playwright-report/` et `test-results/` de la tâche 1.
- Produit : un artefact `playwright-report` (rétention 7 jours) téléchargeable depuis l'exécution du workflow ; les autres lots (`recadrage`, `pagination`, `migrations-ci`) s'en servent pour diagnostiquer.

- [ ] **Étape 1** : remplacer `if: failure()` par `if: ${{ !cancelled() }}`, garder `name: playwright-report`, mettre `path` en liste multiligne (`playwright-report/` et `test-results/`), ajouter `if-no-files-found: ignore`, garder `retention-days: 7`. Ne rien changer d'autre dans le fichier.
- [ ] **Étape 2** : relire le diff (`git diff`) : seul le bloc d'upload du job `e2e` change ; indentation YAML cohérente.
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne (`ci: archiver test-results et le rapport playwright`).

---

### Tâche 3 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : sans objet (aucun test unitaire) ; e2e local ciblé déjà relancé en tâche 1.
- [ ] `make coverage-diff BASE=feature/migrations-e2e` : attendu « rien à lancer » ou sortie sans test (aucun fichier `src/**`).
- [ ] `make check-generated` et `make migrations-check` : sans objet pour les fichiers du lot, lancés par sécurité.
- [ ] e2e du lot : ouvrir la PR du lot vers `feature/migrations-e2e` ; le workflow doit passer. Contrôle de l'artefact : dans le job `e2e`, vérifier avec `gh run view <id>` / `gh run download <id> -n playwright-report` (dans un dossier vide du scratchpad) qu'un artefact `playwright-report` existe, contient `index.html`, et, si un test a été relancé, des `trace.zip` sous `test-results/`. Si la sélection saute le job `e2e` pour cette PR (fichiers hors `src`), poser le label `ci:complet` pour le forcer, avec le jeton e2e du superviseur. Aucun échec simulé dans le code.
- [ ] Périmètre : `make devteam-perimetre LOT=traces-ci PLAN=docs/v4/plans/migrations-e2e/1-traces-ci.md BASE=origin/feature/migrations-e2e` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.
