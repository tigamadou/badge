# Badge : migrations Prisma versionnées et e2e stables en CI

> Spec du 2026-12-03, à valider avant `/devteam:demarrer`. Deux sujets indépendants dans un même chantier :
> le découpage en lots revient à devteam (contrainte de fichiers partagés en section 6).

## 1. Pourquoi

**Migrations.** Le schéma est appliqué partout par `prisma db push`, et en production par
`npx prisma db push --accept-data-loss` (service `init` de `docker-compose.yml`, idem préproduction). Un renommage
de colonne ou de modèle, ou un changement de type, y supprime la colonne existante et en recrée une vide, sans
confirmation : le premier renommage venu efface des données réelles. Aucun SQL n'est relu avant de tourner en
production, et les transformations de données vivent à côté (`scripts/migrate-roles.ts`).

**e2e.** La CI de la PR #34 (fusionnée de force) est rouge sur `e2e/event/images-badge.spec.ts:90` (recadrer l'image
existante : le logo enregistré reste au format 1:1, aux deux essais) ; `e2e/event/print-request-detail.spec.ts:246`
(pagination des badges d'une commande) est instable. En local, le premier passe 4 fois sur 4 une fois l'app compilée
et n'a échoué qu'à froid ; la CI n'archive pas les traces (`playwright-report/` est archivé, les traces sont écrites
dans `test-results/`), donc l'échec CI n'est pas diagnosticable aujourd'hui.

## 2. Objectifs

1. Plus aucun `db push` sur une base qui porte des données : dev, préproduction, production, agents.
2. Chaque changement de schéma arrive avec une migration SQL versionnée dans `prisma/migrations/`, relue en PR ;
   `make migrations-check` échoue si `schema.prisma` et les migrations divergent.
3. Le premier déploiement après ce chantier bascule la préproduction puis la production sans geste manuel et sans
   perte de données.
4. La CI archive les traces Playwright des échecs ; les deux e2e ci-dessus passent de façon stable en CI.

**Non-objectifs** : réécrire `scripts/migrate-roles.ts` en migration ; changer d'ORM ou de base ; paralléliser les
e2e ; toucher aux autres specs e2e que les deux nommées (sauf aide partagée nécessaire à leur correctif).

**Anti-objectifs** (échec même si « ça marche ») : une migration de base qui ne correspond pas au schéma réellement
en production ; un `--accept-data-loss` ou `--force-reset` qui subsiste sur une base de données réelle ; un e2e
« stabilisé » par un nouvel essai automatique, un délai allongé ou une attente fixe ; une modification du code de
l'app faite pour faire passer un test sans défaut réel.

## 3. Contraintes

- La release en production (`v3.4.0`) et la pre-release en préproduction (`pre-v3.4.0`) ont **exactement** le
  schéma de `development` au 2026-12-03 (vérifié : aucun écart sur `prisma/schema.prisma`) ; aucune PR ouverte ni
  branche distante ne touche ce fichier à cette date. La migration de base est générée depuis ce schéma, dans le
  premier lot qui touche aux migrations. **Aucun changement de `prisma/schema.prisma` ne doit être fusionné dans
  `development` avant la fin de ce chantier** ; s'il y en avait un, la base serait générée depuis le schéma du dernier
  tag déployé et l'écart deviendrait une seconde migration.
- **La bascule part dans une release qui ne contient que la migration de base** (pas d'autre migration tant que
  préproduction et production n'ont pas basculé) : c'est ce qui permet au garde-fou de 5.1 de comparer la base réelle
  à `schema.prisma` sans base fantôme sur les serveurs.
- Le chantier s'arrête à `development` vert en local et en CI : aucun déploiement, aucune commande sur le serveur.
  Le premier déploiement est fait par le développeur (release ou pre-release GitHub).
- Règles de test de `CLAUDE.md` (base `_test`, pas de mock de la base, couverture 100 % de `src/lib` et
  `src/app/api`) ; contrat devteam (`.claude/devteam.projet.md`).
- Bases jetables (`badge_test`, `badge_<lot>_test`, bases d'agent, bases de CI) : on peut les recréer ; bases à
  données (`badge` en dev, préproduction, production) : jamais.

## 4. Approches envisagées (migrations)

| Approche | Avantage | Inconvénient | Retenue |
| --- | --- | --- | --- |
| Base marquée appliquée **automatiquement** par le déploiement quand la table `_prisma_migrations` est absente, puis `migrate deploy` | aucun geste manuel, identique en préproduction et en production | logique de bascule dans le déploiement | **oui** (choix du développeur) |
| Commande manuelle une fois par environnement avant le premier déploiement | visible | étape oubliable, différente par environnement | non |
| Garder `db push` mais sans `--accept-data-loss` | changement minime | `db push` refuse alors tout changement destructif sans offrir de migration de données ; pas de SQL relu | non |

`migrate deploy` est utilisé **partout**, y compris sur les bases de test, d'agent et de CI : les tests valident
ainsi les migrations elles-mêmes, pas seulement le schéma (choix proposé et accepté).

## 5. Conception

### 5.1 Migrations

- **Migration de base** `prisma/migrations/<horodatage>_base/migration.sql`, générée par
  `prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script`, plus
  `prisma/migrations/migration_lock.toml` (provider `mysql`).
- **Un seul point d'entrée** pour appliquer le schéma à une base à données, `scripts/db/migrer.sh` (nom au choix du
  constructeur) : si la base contient des tables mais pas `_prisma_migrations`, il marque la migration de base
  appliquée (`prisma migrate resolve --applied <base>`) ; puis il lance `prisma migrate deploy`. Base vide : `migrate
  deploy` seul. Idempotent. Il échoue (code non nul, message en français) si `migrate deploy` échoue, sans jamais
  réinitialiser la base.
  - Garde-fou : avant de marquer la base appliquée, vérifier que le schéma réel correspond au schéma
    (`prisma migrate diff --from-url <base> --to-schema-datamodel prisma/schema.prisma --exit-code`, sans base
    fantôme, donc utilisable en préproduction et en production) ; refuser aussi la bascule si `prisma/migrations/`
    contient autre chose que la migration de base (contrainte de section 3). En cas de divergence ou de refus, échouer
    sans rien marquer (le développeur tranche). C'est ce qui empêche l'anti-objectif « base qui ne correspond pas à la
    production ». *(choix de conception, à corriger si besoin)*
- **Utilisateurs de ce point d'entrée** : services compose `init` de `docker-compose.yml` et
  `docker-compose.preprod.yml`, lancés à chaque `up` par `scripts/deploy/remote-deploy.sh` (à la place de
  `db push --accept-data-loss` ; le seed `reference` reste ensuite inchangé ; `scripts/deploy/` et `deploy.yml` n'ont
  pas d'autre changement que la doc), `make db-push` (renommée
  ou doublée en `make db-migrate`, au choix, sans casser les appels existants documentés), démarrage de l'app d'agent
  (`docker-compose.agent.yml`).
- **Bases jetables** : `make test-db` applique `migrate deploy` ; si la base de test a été créée par `db push`
  (pas de `_prisma_migrations`), elle est vidée et recréée (`prisma migrate reset --force --skip-seed`, autorisé
  uniquement sur un nom en `_test`, garde-fou existant de la cible conservé). CI (`unit-integration`, `e2e`) :
  `prisma migrate deploy` à la place de `db push --skip-generate`.
- **Remises à zéro** : `make db-reset` (dev), `prod-db-reset`, `preprod-db-reset` et le service de rechargement de
  démo de `docker-compose.preprod.yml` passent de `db push --force-reset` à `prisma migrate reset --force`, **avec
  exactement le comportement de seed d'aujourd'hui** : `--skip-seed` partout, puisque `migrate reset` lance sinon le
  seed de `package.json` (les cibles qui enchaînent déjà un seed le gardent tel quel, rien n'est seedé deux fois).
  Les confirmations interactives existantes restent. *(choix de conception)*
- **Nouveau changement de schéma** : `make migration NOM=<nom>` lance `prisma migrate dev --create-only --name <nom>`
  dans le conteneur (le développeur relit et peut compléter le SQL, par exemple une migration de données), puis
  `make db-push`/`db-migrate` l'applique.
- **Base fantôme** (shadow database) nécessaire à `migrate dev` et au contrôle : `badge_shadow` sur le MySQL de dev,
  `badge_<lot>_shadow` pour un agent (dérivée dans le Makefile comme la base de test), une base de service en CI.
  Ces noms sont refusés comme bases de travail par l'adaptateur `mysql.sh` s'ils peuvent entrer en collision ; le
  garde-fou de test (`src/test-guard.ts`) n'est pas concerné (Vitest ne les utilise pas).
- **`make migrations-check`** (contrat devteam, `make/standard.mk`) : `prisma migrate diff --from-migrations
  prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url <base fantôme> --exit-code` ;
  échoue si le schéma a changé sans migration. Ajouté à la CI (job `lint` ou job dédié agrégé par `ci-ok`).
- **Fichiers transversaux** de la sélection CI (`scripts/ci/selection-tests.sh`, spec 44) : ajouter
  `prisma/migrations/**` (passage complet).

### 5.2 e2e stables

- **Traces en CI** : le job `e2e` archive `test-results/` (traces, captures, contexte d'erreur) en cas d'échec, en
  plus ou à la place de `playwright-report/` (qui n'est pas produit par la configuration actuelle : à vérifier et
  corriger dans le même geste).
- **Diagnostic d'abord** : pour chacun des deux tests, cause racine établie à partir d'une trace d'échec CI (ou d'un
  échec reproduit localement à froid), documentée dans le rapport du lot. Pistes déjà vues, à confirmer ou écarter :
  enregistrement du formulaire d'évènement avant la fin de l'envoi de l'image recadrée, ou envoi de l'image recadrée
  refusé ; pour la pagination, clic sur « Page suivante » avant que la liste ne soit prête.
- **Correctif** : si le défaut est dans l'app, on corrige l'app et on ajoute un test qui reproduit le défaut ; si
  c'est l'attente du test, on corrige le test en attendant un état observable (jamais un délai fixe). Aucun nouvel
  essai automatique ni délai allongé.
- **Ordre du diagnostic** : reproduire d'abord à froid en local (app redémarrée, un seul passage, trace activée),
  puis confirmer en CI ; pas de contrainte connue sur les minutes CI. *(choix de conception)*
- **Critère** : `retries: 1` de `playwright.config.ts` est conservé pour la suite ; les deux tests ne doivent
  apparaître ni « failed » ni « flaky » dans le rapport Playwright sur 3 passages CI consécutifs (ou 3 passages
  locaux à froid et un passage CI). *(choix de conception)*
- **Écart accepté (pagination, test `print-request-detail.spec.ts`)** : sur 7 passages à froid locaux sans retry,
  2 échecs, tous deux dus au 404 du serveur de dev Turbopack au premier chargement d'une route (cause diagnostiquée
  sur trace) ; jamais observé en CI, qui exécute `yarn build` + `yarn start`. Aucun défaut de l'app, test inchangé,
  aucun retry ni délai ajouté. Écart au critère ci-dessus accepté (issue #38).

## 6. Organisation pour devteam

- Deux sujets indépendants : migrations (5.1) et e2e (5.2).
- **Fichier partagé** : `.github/workflows/ci.yml` (archivage des traces d'un côté, `migrate deploy` et
  `migrations-check` de l'autre). Un seul lot peut le posséder : soit un petit lot amont qui fait l'archivage des
  traces et dont les deux autres dépendent, soit le lot migrations qui porte aussi l'archivage et dont le lot e2e
  dépend. Au choix du découpage devteam.
- Le lot migrations touche aussi `Makefile`, `make/standard.mk`, `docker-compose*.yml`, `scripts/deploy/`,
  `scripts/ci/selection-tests.sh` et ses tests, `.claude/devteam.projet.md` (section `generes_migrations` :
  `migrations-check` strict, règle des migrations), `docs/v4/installation.md`, `DEPLOYMENT.md`.

## 7. Laissé au constructeur

Nom et emplacement du script de migration, nom de la cible pour créer une migration, place de `migrations-check`
dans la CI, forme exacte du garde-fou de divergence (5.1), manière de produire un échec reproductible des e2e en
local.

## 8. Critère de fin

- `prisma/migrations/` contient la migration de base ; `make migrations-check` vert, et rouge si l'on modifie
  `schema.prisma` sans migration (vérifié par un test ou une démonstration dans le rapport).
- Plus aucune occurrence de `db push` dans `Makefile`, `make/`, `docker-compose*.yml`, `.github/workflows/`,
  `scripts/` (hors documentation historique).
- Bascule démontrée en local sur une copie de base créée par `db push` (avec données) : le point d'entrée la marque,
  applique, ne perd aucune ligne ; relancé, il ne fait rien.
- CI verte sur la PR finale, les deux e2e passant sans nouvel essai ; traces archivées vérifiées sur un échec
  provoqué ou sur la configuration.
- Doc à jour (`docs/v4/installation.md`, `DEPLOYMENT.md` : premier déploiement après bascule, création d'une
  migration) ; `.claude/devteam.projet.md` à jour.

## 9. Organisation du travail

Mission `migrations-e2e`, branche `feature/migrations-e2e` partie de `development`. Profil unique `complet` pour
tous les lots (seul profil déclaré dans `devteam.agent.conf`).

### 9.1 Graphe

```
traces-ci ──┬──> recadrage
            ├──> pagination
            └──┐
migrations-socle ──┬──> migrations-dev
                   ├──> migrations-deploiement
                   └──> migrations-ci  (attend aussi traces-ci)
```

`traces-ci` et `migrations-socle` démarrent tout de suite ; les quatre autres dès que leurs amonts sont fusionnés
dans `feature/migrations-e2e`.

### 9.2 Lots

| Lot | Contenu | Dépend de | Fichiers exclusifs |
| --- | --- | --- | --- |
| `traces-ci` | archivage de `test-results/` en CI sur échec ; rapport Playwright exploitable en CI | — | `.github/workflows/ci.yml` (job `e2e`, étapes d'archivage), `playwright.config.ts` |
| `recadrage` | cause et correctif de `images-badge.spec.ts:90` | `traces-ci` | `e2e/event/images-badge.spec.ts`, `e2e/helpers/images-2a.ts`, `src/components/event/EventSettingsForm.tsx`, `src/components/ui/ImageCropper.tsx`, `src/components/ui/__tests__/ImageCropper.test.tsx`, `src/content/page-docs/event/settings.md` |
| `pagination` | cause et correctif de `print-request-detail.spec.ts:246` | `traces-ci` | `e2e/event/print-request-detail.spec.ts`, `src/components/print/OrderBadgesDialog.tsx`, `src/components/print/__tests__/OrderBadgesDialog.test.tsx` (créé si le défaut est dans l'app), `src/content/page-docs/platform/print/orders/detail.md` |
| `migrations-socle` | migration de base, `migration_lock.toml`, point d'entrée de migration (5.1) et ses tests | — | `prisma/migrations/**`, `scripts/db/**`, `scripts/__tests__/migrer*.test.ts` |
| `migrations-dev` | Makefile (`db-push`/migration, `test-db`, `db-reset`, `prod-db-reset`, `preprod-db-reset`, création de migration, base fantôme), `migrations-check` strict, démarrage de l'agent, adaptateur MySQL, fichier projet, guide d'installation | `migrations-socle` | `Makefile`, `make/standard.mk`, `docker-compose.agent.yml`, `scripts/devteam-adaptateurs/mysql.sh`, `.claude/devteam.projet.md`, `docs/v4/installation.md` |
| `migrations-deploiement` | services `init` et rechargement de démo (préproduction) passent au point d'entrée et à `migrate reset` ; guide de déploiement | `migrations-socle` | `docker-compose.yml`, `docker-compose.preprod.yml`, `DEPLOYMENT.md`, `Dockerfile` (seulement si l'image outils ne contient pas `scripts/db/`) |
| `migrations-ci` | `migrate deploy` dans `unit-integration` et `e2e`, `migrations-check` en CI, `prisma/migrations/**` transversal pour la sélection | `migrations-socle`, `traces-ci` | `.github/workflows/ci.yml`, `scripts/ci/selection-tests.sh`, `scripts/__tests__/selection-tests.test.ts` |

En lecture seule pour tous : `prisma/schema.prisma` (aucun changement de schéma pendant la mission), la spec, les
plans des autres lots. Fichiers générés (`src/content/page-docs/*.generated.ts`) : jamais fusionnés à la main ;
un lot qui modifie une doc de page lance `make generate PAGES="<docs touchées>"` et `make check-generated`, et un
conflit sur eux se règle par régénération (`.claude/devteam.projet.md`, `generes_migrations`).

### 9.3 Table de contrôle

| Lots | Fichier ou interface | Producteur → consommateur | Verdict |
| --- | --- | --- | --- |
| `traces-ci` / `migrations-ci` | `.github/workflows/ci.yml` | `traces-ci` (job `e2e`, archivage) puis `migrations-ci` (étapes Prisma, `migrations-check`) | résolu : `migrations-ci` dépend de `traces-ci`, jamais actifs ensemble |
| `traces-ci` / `recadrage`, `pagination` | traces CI | `traces-ci` → diagnostic CI des deux lots e2e | résolu : dépendance |
| `migrations-socle` / `migrations-dev`, `-deploiement`, `-ci` | point d'entrée `scripts/db/…` (nom, arguments, codes de sortie, messages) et nom de la migration de base | socle → trois consommateurs | résolu : dépendance ; contrat écrit dans le plan du socle |
| `migrations-dev` / `migrations-ci` | nom de la base fantôme et commande de `migrations-check` | `migrations-dev` (Makefile, base `badge_shadow` / `badge_<lot>_shadow`) ; `migrations-ci` (base de service en CI, commande Prisma directe) | résolu : chacun sa base fantôme, même commande Prisma (5.1) ; pas de fichier commun |
| `recadrage` / `pagination` | `src/content/page-docs/*.generated.ts` | les deux peuvent régénérer | résolu : fichiers générés, conflit réglé par `make generate` |
| `migrations-dev` / `migrations-deploiement` | `prod-db-reset`, `preprod-db-reset` (Makefile) vs service de démo (`docker-compose.preprod.yml`) | indépendants | résolu : fichiers distincts |

### 9.4 Arbitrages de la relecture croisée (2026-12-03)

- `migrations-dev` aligné sur le contrat du socle (plan 2) : appel `sh scripts/db/migrer.sh` ; `test-db` décide
  du reset par `migrer.sh --etat` (`sans-historique`) au lieu d'analyser l'erreur Prisma P3005.
- `migrations-ci` : la vérification locale de `migrations-check` passe par `docker compose … exec` si
  `migrations-dev` n'est pas encore fusionné (docker est autorisé sur l'hôte) ; pas d'arrêt pour cible manquante.
- `pagination` : ajout du glob `src/components/print/__tests__/OrderBadgesDialog.test.tsx` (créé seulement si le
  défaut est dans l'app).
- `migrations-deploiement` : en préproduction, `remote-deploy.sh` lance `seed-demo` (donc `migrate reset`) avant
  `up` : la bascule « marquer appliquée » n'y est jamais exercée ; seule la production la vit. Conséquence : la
  démonstration locale de bascule sur une base créée par `db push` avec données (tâche du lot) est le seul essai
  avant production ; c'est documenté dans `DEPLOYMENT.md`.
- `migrations-dev` : `make migration` utilise `prisma migrate diff --from-migrations … --shadow-database-url …
  --script` plutôt que `migrate dev --create-only` (la base fantôme ne se passe à `migrate dev` que par
  `schema.prisma`, en lecture seule) ; même SQL produit.
