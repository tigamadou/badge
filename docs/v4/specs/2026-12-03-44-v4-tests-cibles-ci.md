# Badge : tests ciblés en CI et dans les cibles devteam

> Spec du 2026-12-03, à valider avant implémentation. Complète
> `2026-12-03-43-v4-conformite-devteam.md` (job `ci-ok`, cibles `test-cible` et `coverage-diff`).

## 1. Problème

Chaque PR lance la suite Vitest complète (plus de 5 000 tests, couverture globale) et l'e2e complet (environ 570
tests), y compris une PR qui ne touche que de la documentation. Avec devteam, chaque PR de lot déclenche la CI : le
coût en temps et en minutes devient le goulot.

## 2. Décision

Une **sélection unique**, calculée à partir des fichiers modifiés par rapport à la branche cible, décide ce que
lancent la CI et `make coverage-diff`. Le passage **complet** reste la règle là où un trou coûterait cher.

### 2.1 Quand tout lancer

- push sur `development` (après fusion) ;
- PR vers `main` (release) ;
- lancement manuel (`workflow_dispatch`) ou label `ci:complet` sur la PR ;
- PR qui touche un fichier « transversal » (2.3).

Toutes les autres PR (vers `development`, vers `feature/<slug>`) sont **ciblées**.

### 2.2 Ciblage par catégorie de fichiers

| Fichiers modifiés | lint, typecheck | Vitest | e2e |
| --- | --- | --- | --- |
| seulement `docs/**`, `**/*.md` hors `src/content/page-docs/**` | sautés | sauté | sauté |
| `src/lib/**`, `src/app/api/**`, `src/worker/**` | oui | ciblé | sauté (couverture 100 % par Vitest) |
| `src/app/event/**` | oui | ciblé | `e2e/event/**` |
| `src/app/org/**` | oui | ciblé | `e2e/org/**` |
| `src/app/platform/**` | oui | ciblé | `e2e/platform/**` |
| autres pages de `src/app/**` (public, compte, connexion, marketing…) | oui | ciblé | `e2e/public/**` |
| `src/content/page-docs/**` | oui (docs-check) | sauté | `e2e/transverse/page-docs.spec.ts` |
| `src/components/**`, `src/app/layout.tsx`, `src/middleware.ts`, `src/app/globals.css` | oui | ciblé | complet |
| `e2e/**/*.spec.ts` | oui | sauté | les specs modifiées |
| autre | oui | ciblé | sauté |

Les cibles e2e s'additionnent ; `e2e/transverse/**` est ajouté dès qu'une page est touchée.

### 2.3 Fichiers transversaux (tout lancer)

`prisma/schema.prisma`, `prisma/seed/**`, `package.json`, `yarn.lock`, `vitest.config.ts`, `playwright.config.ts`,
`tsconfig.json`, `next.config.ts`, `src/test-setup.ts`, `src/test-guard.ts`, `src/test/**`, `e2e/helpers/**`,
`e2e/fixtures/**`, `.github/workflows/**`, `Dockerfile*`, `docker-compose*.yml`, `docker/**`.

### 2.4 Vitest ciblé

`vitest related --run <fichiers modifiés>` : Vitest lance les tests dont le graphe d'imports atteint un fichier modifié
(et les fichiers de test modifiés eux-mêmes). Couverture mesurée **sur les seuls fichiers modifiés** de
`src/lib/**` et `src/app/api/**` (`--coverage.include=<fichier>` répété), avec les mêmes seuils de 100 % et les
mêmes exclusions que `vitest.config.ts`. Aucun fichier couvert modifié : pas de couverture, tests liés seulement.

### 2.5 Une seule logique

Un script versionné, `scripts/ci/selection-tests.sh <base>`, lit `git diff --name-only <base>...HEAD` et écrit la
sélection (`complet`, `lint`, `vitest`, liste des fichiers à couvrir, liste des specs e2e). Il est utilisé :

- par un job `selection` en tête de `ci.yml`, dont dépendent `lint`, `typecheck`, `unit-integration`, `e2e` ;
- par `make coverage-diff BASE=<branche>` (aujourd'hui couverture complète) et une nouvelle cible
  `make e2e-cible BASE=<branche>` pour les agents.

Le script a ses tests Vitest dans `scripts/__tests__/`, comme `remote-deploy.sh` (dépôt git temporaire, aucun mock).

### 2.6 `ci-ok`

Un job sauté par la sélection compte comme réussi : `ci-ok` accepte `success` ou `skipped`, refuse `failure` et
`cancelled`, et échoue si le job `selection` lui-même n'a pas réussi (sinon une sélection cassée ferait tout sauter
au vert).

## 3. Risques acceptés

- `vitest related` suit les imports statiques : un test qui charge un module dynamiquement ou lit un fichier peut être
  oublié. Le passage complet après fusion sur `development` le rattrape.
- Les e2e ne sont pas reliés au code par imports : la correspondance dossier → specs (2.2) est une convention, à
  tenir à jour quand une nouvelle zone de pages apparaît (le script refuse une page hors table : passage complet).
- Une régression détectée seulement après fusion bloque `development` jusqu'au correctif.

## 4. Hors périmètre

Parallélisation ou découpage (sharding) des e2e ; cache de build Next en CI.
