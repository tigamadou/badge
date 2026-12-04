# Migrations en CI (lot migrations-ci) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : la CI applique le schéma par `prisma migrate deploy` (jobs `unit-integration` et `e2e`), contrôle en
continu que `schema.prisma` et `prisma/migrations/` ne divergent pas (`migrations-check` avec une base fantôme de
service), et tout changement de `prisma/migrations/**` déclenche la CI complète.

**Architecture** : (1) `selection-tests.sh` : `prisma/migrations/*` rejoint les fichiers transversaux, test d'abord.
(2) `ci.yml` : étape `yarn prisma migrate deploy` à la place de `yarn prisma db push --skip-generate` dans les deux
jobs ; nouveau job `migrations-check` (MySQL de service, base fantôme) agrégé par `ci-ok`, conditionné comme `lint` et
`typecheck` par la sélection. (3) validation par actionlint en conteneur.

**Stack** : GitHub Actions, Bash, Vitest (test du script), Prisma 6, MySQL 8.

**Spec** : docs/v4/specs/2026-12-03-45-v4-migrations-prisma-et-e2e-stables.md (section « Organisation du travail » ; elle
fait autorité). Plan de la mission `migrations-e2e`, lot 7 sur 7.

## Exécution

- **Mission** : `migrations-e2e` · **Issue** : à renseigner par le superviseur
- **Branche** : `feature/migrations-e2e-migrations-ci` · **Base** : `feature/migrations-e2e` · **Profil** : complet
- **Dépendances** : `migrations-socle` (migration de base et `migration_lock.toml` présents dans `prisma/migrations/`),
  `traces-ci` (modifie aussi `ci.yml`, job `e2e` ; fusionné avant ce lot) : lots qui doivent être fusionnés dans la base avant de démarrer.
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 3

- [x] **Tâche 1** `prisma/migrations/*` transversal dans la sélection · `feature/migrations-e2e-migrations-ci`
  - [x] Cas de test ajoutés (rouge)
  - [x] Règle ajoutée dans `selection-tests.sh` (vert)
- [x] **Tâche 2** `migrate deploy` dans `unit-integration` et `e2e`
  - [x] Remplacer les deux étapes `db push`
- [ ] **Tâche 3** Job `migrations-check` agrégé par `ci-ok`, validation actionlint
  - [ ] Job, `needs` et résultats de `ci-ok`
  - [ ] actionlint vert, commande Prisma exécutée en local
- [ ] **Tâche 4** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `.github/workflows/ci.yml` (étapes Prisma des jobs `unit-integration` et `e2e`, nouveau job `migrations-check`, `ci-ok`)
- `scripts/ci/selection-tests.sh`
- `scripts/__tests__/selection-tests.test.ts`
- `docs/v4/plans/migrations-e2e/7-migrations-ci.md` (ce plan : Avancement)

## Fichiers en lecture seule

`prisma/schema.prisma` (aucun changement de schéma), `prisma/migrations/**` (lot `migrations-socle`), `scripts/db/**`
(point d'entrée du socle : voir Interfaces), `Makefile`, `make/standard.mk` (lot `migrations-dev` : sa cible
`migrations-check` locale), `vitest.config.ts`, `package.json`, la spec et les autres plans.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `_test` dédiée, aucun mock de la base ni de Prisma,
fabriques `src/test/factories.ts` pour les données, ne jamais modifier le code de production pour faire passer un test,
couverture de 100 % du code modifié, pas de `retry` ni de délai fixe pour masquer une instabilité. Au minimum : aucun
mock de la base ni de l'ORM ; ne jamais modifier le code de production pour faire passer un test (s'arrêter et le
signaler) ; toutes les commandes passent par `make` (sur l'hôte : `docker`, `make`, `git`, `gh` seulement).

Propres au lot : aucun `--accept-data-loss` ni `--force-reset` ; aucun changement de `prisma/schema.prisma` ; la base
fantôme de CI est une base **de service jetable**, jamais la base de travail des tests ; le point d'entrée
`scripts/db/…` du socle sert aux bases à données, pas à la CI (qui est vide à chaque run : `prisma migrate deploy`
direct, comme la spec 5.1 le dit).

## Points de revue

1. Les deux étapes `yarn prisma db push --skip-generate` ont disparu de `ci.yml` (recherche de `db push` : zéro
   occurrence), remplacées par `yarn prisma migrate deploy` placé **avant** le seed et les tests ; l'ordre des
   étapes de `traces-ci` dans le job `e2e` est intact.
2. `migrations-check` : la commande Prisma est celle de la spec 5.1 (`migrate diff --from-migrations prisma/migrations
   --to-schema-datamodel prisma/schema.prisma --shadow-database-url <base fantôme> --exit-code`) ; la base fantôme est
   distincte de la base de travail ; un écart fait échouer le job.
3. `ci-ok` : le job est dans `needs` **et** dans `RESULTATS` ; `success|skipped` seuls acceptés, la condition
   `if: always()` est inchangée ; un job sauté par la sélection compte comme réussi.
4. Sélection ciblée (spec 44) respectée : le job porte la même condition que `lint`/`typecheck`
   (`needs.selection.outputs.lint == 'true'`) ; une PR de docs seules ne le lance pas, et toute PR qui touche
   `schema.prisma` ou `prisma/migrations/**` passe en complet donc le lance.
5. Test du script : un fichier sous `prisma/migrations/` (migration SQL **et** `migration_lock.toml`) donne
   `complet=true`, alors qu'un `docs/` voisin reste sans effet.
6. actionlint sans erreur ni avertissement nouveau.

---

### Tâche 1 : `prisma/migrations/*` transversal dans la sélection

**Fichiers :**
- Modifier : `scripts/ci/selection-tests.sh` (motif du `case` des fichiers transversaux, sections « 2.3 ») ;
  `scripts/__tests__/selection-tests.test.ts` (tableau `it.each` de « passage complet »)
- Test : `scripts/__tests__/selection-tests.test.ts`

**Interfaces :**
- Consomme : le format de sortie existant du script (`complet`, `lint`, `vitest`, `couverture`, `sources`, `e2e`).
- Produit : tout fichier `prisma/migrations/*` (le motif `*` du `case` Bash couvre les sous-dossiers) donne la sortie
  « complet » ; aucune autre ligne de sortie ne change.

- [ ] **Étape 1** : dans `selection-tests.test.ts`, ajouter au `it.each` « fichier transversal » les entrées
  `prisma/migrations/20261203000000_base/migration.sql` et `prisma/migrations/migration_lock.toml`. Ajouter un cas
  qui vérifie qu'une migration parmi d'autres fichiers suffit à tout lancer. Lancer
  `make test-cible T=scripts/__tests__/selection-tests.test.ts` : les nouveaux cas échouent (la `.toml` est lue comme
  ni docs ni transversal ; le `.sql` donnerait un résultat ciblé).
- [ ] **Étape 2** : dans `selection-tests.sh`, ajouter `prisma/migrations/*` au motif des fichiers transversaux (à
  côté de `prisma/schema.prisma|prisma/seed/*`), sans toucher au reste ; mettre à jour le commentaire de tête si la
  liste des transversaux y figure.
- [ ] **Étape 3** : relancer le test ciblé, tout vert (y compris le test d'alignement des exclusions de couverture) ;
  cocher l'Avancement ; commit d'une ligne (ex. `ci: prisma/migrations transversal pour la selection`).

---

### Tâche 2 : `migrate deploy` dans `unit-integration` et `e2e`

**Fichiers :**
- Modifier : `.github/workflows/ci.yml` (étape `yarn prisma db push --skip-generate` du job `unit-integration`, et la
  même étape du job `e2e`)

**Interfaces :**
- Consomme : `prisma/migrations/` du socle (migration de base + `migration_lock.toml`) ; `DATABASE_URL` déjà définie
  au niveau du job (`badge_test` pour `unit-integration`, `badge` pour `e2e`, MySQL de service vide).
- Produit : bases de CI créées par `yarn prisma migrate deploy` ; les migrations sont donc exercées par les tests.

- [ ] **Étape 1** : relire `ci.yml` **tel qu'il est après la fusion de `traces-ci`** (ne pas repartir d'une copie
  ancienne), repérer les deux étapes `db push`.
- [ ] **Étape 2** : remplacer chacune par `- run: yarn prisma migrate deploy` (adapter le commentaire de
  `unit-integration` : « applique les migrations versionnées sur la MySQL de service »). Rien d'autre ne change :
  `prisma generate` reste avant, le seed (`e2e`) après.
- [ ] **Étape 3** : `grep -n "db push" .github/workflows/ci.yml` ne renvoie plus rien (sinon l'occurrence est dans un
  commentaire à reformuler). Cocher l'Avancement ; commit d'une ligne (ex. `ci: migrate deploy a la place de db push`).

---

### Tâche 3 : job `migrations-check` agrégé par `ci-ok`

**Fichiers :**
- Modifier : `.github/workflows/ci.yml` (nouveau job, `needs` et `RESULTATS` de `ci-ok`, commentaire d'en-tête qui
  compte les jobs)

**Interfaces :**
- Consomme : `needs.selection.outputs.lint` (même condition que `lint`/`typecheck`) ; `prisma/migrations/` et
  `prisma/schema.prisma` ; Prisma local (`yarn prisma`). Hypothèse sur le lot `migrations-dev` : le `make
  migrations-check` local appelle la même commande Prisma avec `badge_shadow` ; **pas de fichier commun**, la CI
  écrit la commande directement (spec 9.3).
- Produit : job `migrations-check` (nom d'affichage identique) ; dans `ci-ok` : `needs: [selection, lint, typecheck,
  migrations-check, unit-integration, e2e]` et `${{ needs.migrations-check.result }}` ajouté à `RESULTATS`.

Forme du job :

```yaml
  # Schema et migrations alignes (spec 45) : echoue si schema.prisma a change sans migration.
  # Prisma rejoue les migrations dans une base fantome jetable (service MySQL de ce job), puis
  # compare le resultat au schema. Meme commande que `make migrations-check`.
  migrations-check:
    needs: selection
    if: needs.selection.outputs.lint == 'true'
    runs-on: ubuntu-latest
    services:
      mysql:
        image: mysql:8
        env:
          MYSQL_ROOT_PASSWORD: password
          MYSQL_DATABASE: badge_shadow
        ports:
          - 3306:3306
        options: >-
          --health-cmd="mysqladmin ping -h 127.0.0.1 -uroot -ppassword"
          --health-interval=10s --health-timeout=5s --health-retries=10
    env:
      # Non utilisee par la commande (--from-migrations), mais exigee par le schema (env("DATABASE_URL")).
      DATABASE_URL: mysql://root:password@127.0.0.1:3306/badge_shadow
    steps:
      - (checkout, setup-node, corepack, garde NPM_TOKEN, yarn install, prisma generate : comme `lint`)
      - run: >-
          yarn prisma migrate diff --from-migrations prisma/migrations
          --to-schema-datamodel prisma/schema.prisma
          --shadow-database-url mysql://root:password@127.0.0.1:3306/badge_shadow --exit-code
```

(Écrire les étapes d'installation en toutes lettres, copiées du job `lint`. `--exit-code` : 0 = aucun écart, 2 = écart,
1 = erreur ; tout code non nul fait échouer le job, ce qui est voulu. Si, à l'exécution réelle de l'étape 3, Prisma
refuse d'utiliser la base `badge_shadow` parce qu'elle est la base de `DATABASE_URL`, utiliser un nom distinct pour
`MYSQL_DATABASE` et la base fantôme ; ne pas contourner par `--force`.)

- [ ] **Étape 1** : ajouter le job entre `typecheck` et `unit-integration` ; compléter `ci-ok` (`needs`, `RESULTATS`)
  et le commentaire d'en-tête du fichier (nombre de jobs bloquants).
- [ ] **Étape 2** : actionlint en conteneur, depuis le worktree :
  `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest -color .github/workflows/ci.yml` ; attendu : aucune
  sortie, code 0. Corriger tout message (expressions, `needs` inconnu, shellcheck sur les `run`).
- [ ] **Étape 3** : exécuter la même commande Prisma en local, sur la base fantôme de dev du lot (`make
  migrations-check` si `migrations-dev` est fusionné, sinon `docker compose -f docker-compose.dev.yml exec -T app npx
  prisma migrate diff …` — `docker` est autorisé sur l'hôte ; la base fantôme peut être créée de la même façon avec
  `docker compose … exec mysql mysql …`, sous un nom en `_shadow` propre au lot). Attendu : code 0 avec le schéma et les migrations du socle. Contre-épreuve
  facultative : sur un fichier temporaire non commité, un écart donne le code 2 (revenir à l'état propre ensuite).
- [ ] **Étape 4** : cocher l'Avancement ; commit d'une ligne (ex. `ci: job migrations-check agrege par ci-ok`).

---

### Tâche 4 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T=scripts/__tests__/selection-tests.test.ts`.
- [ ] actionlint (commande de la tâche 3) : zéro message sur `.github/workflows/ci.yml`.
- [ ] `make coverage-diff BASE=feature/migrations-e2e` : le diff est transversal (`.github/workflows/*`), la CI
  complète est donc attendue ; ne pas lancer la suite complète sans l'accord du superviseur (le test du script suffit
  pour ce lot, sans objet pour la couverture : ni `src/lib` ni `src/app/api` modifiés).
- [ ] `make check-generated` : sans objet (aucune doc de page). `make migrations-check` : à lancer (la commande
  validée en tâche 3 est celle de la CI).
- [ ] e2e : sans objet (aucune page ni code applicatif modifiés ; l'e2e CI complet tournera sur la PR, ce lot touche
  un workflow). Pas de jeton e2e demandé.
- [ ] Périmètre : `make devteam-perimetre LOT=migrations-ci PLAN=docs/v4/plans/migrations-e2e/7-migrations-ci.md
  BASE=origin/feature/migrations-e2e` ; attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou
  signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Sur la PR de lot (CI ciblée, mais complète car `ci.yml` est transversal) : `ci-ok` vert, y compris le nouveau
  job `migrations-check` et les étapes `migrate deploy` des deux jobs.
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.
