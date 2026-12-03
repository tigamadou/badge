# Plan — Données de référence en production

> **Spec** : [`../specs/2026-12-03-42-v4-seed-reference-prod.md`](../specs/2026-12-03-42-v4-seed-reference-prod.md)
> **Branche** : `feat/seed-reference-prod` (partie de `development`)

## Exécution

- Plan unique, séquentiel, exécuté dans le **dossier principal** (pas d'`agent-stack.sh`).
- Toutes les commandes `make` dans le conteneur de dev (`make dev` démarré).
- **Aucun commit sans demande** de l'utilisateur.
- La validation de la spec vaut accord pour modifier `docker-compose.yml` et
  `docker-compose.preprod.yml` (service `init` et healthcheck MySQL). Pas d'accord pour une release, une pré-release ni une connexion au serveur :
  demander à chaque fois (tâche 6).

## Progression

| Task | Intitulé | Statut | Date | Notes |
|---|---|---|---|---|
| 1 | `src/lib/reference-data.ts` et ses tests | [x] | 2026-12-03 | 12 tests ; couverture 100 % ; modes `empty-tables` (prod) et `missing-items` (dev) |
| 2 | Mode de seed `reference` | [x] | 2026-12-03 | Templates partages dans `prisma/seed/badge-templates.ts` (branche sans template par defaut non testable hors seed) |
| 3 | Seed `minimal` sur le code partagé | [x] | 2026-12-03 | Tests existants verts sans modification |
| 4 | Service `init` (compose) | [x] | 2026-12-03 | `config -q` OK pour les deux fichiers |
| 5 | Documentation | [x] | 2026-12-03 | `DEPLOYMENT.md`, `Makefile` ; garde de palette : `reference-data.ts` exempte (couleurs du catalogue) |
| 6 | Validation en préprod puis en prod (avec l'utilisateur) | [ ] | | |
| 7 | Vérification finale | [~] | 2026-12-03 | lint, typecheck, docs-check verts ; 5 315 tests verts, seul echec le test instable `event-images-blocking` (hors chantier) ; spec a passer « implementee » apres la tache 6 |

## Fichiers du chantier

Créés : `src/lib/reference-data.ts`, `src/lib/__tests__/reference-data.test.ts`.

Modifiés : `prisma/seed/run.ts`, `prisma/seed/minimal.ts`, `prisma/seed.ts` (commentaire des
modes), `prisma/seed/__tests__/run.test.ts`, `docker-compose.yml`, `docker-compose.preprod.yml`,
`Makefile` (commentaire de `prod-db-push`), `DEPLOYMENT.md`, la spec (journal).

Lecture seule : `src/lib/seed-super-admin.ts`, `src/lib/badge-templates/**`,
`src/lib/permissions/**`, `prisma/schema.prisma`, `scripts/smoke-tests.ts`. Besoin d'y toucher →
s'arrêter et le signaler.

## Global Constraints

Règles de test de `CLAUDE.md` : base `_test`, **pas de mock de la base ni de Prisma** (tests
d'intégration contre MySQL), fabriques `src/test/factories.ts`, jamais de code de prod modifié
pour faire passer un test, couverture 100 % sur `src/lib/**`. Services externes mockés seulement :
le stockage et le rendu suivent ce que font déjà les tests des templates de badge
(`fakeExporter`, stockage de test).

Aucune valeur de secret (`PLATFORM_SMTP_PASSWORD`, `SEED_SUPER_ADMIN_PASSWORD`) dans un log ou un
message d'erreur.

## Task 1 — `src/lib/reference-data.ts`

1. Tests d'abord (`src/lib/__tests__/reference-data.test.ts`), base de test vidée des tables
   concernées avant chaque cas :
   - base vide : `ensureReferenceData` crée `PlatformSettings` avec le SMTP de l'env passé en
     argument, les deux plans, les motifs, le gabarit `A3 standard`, les accessoires ;
   - deuxième appel : aucun élément créé ni modifié (comparer `updatedAt` et le contenu) ;
   - table non vide (un seul plan, motif, gabarit ou accessoire, même différent des valeurs de
     référence) : rien n'y est ajouté, l'élément est inchangé ;
   - élément de référence supprimé alors que la table garde d'autres lignes : pas recréé ;
   - `PlatformSettings` existante avec un SMTP renseigné différent de l'env : inchangée ;
   - `PlatformSettings` existante avec `smtpHost` vide : reçoit le SMTP de l'env, reCAPTCHA et
     `badgeTemplateId` inchangés ;
   - env sans `PLATFORM_SMTP_*` : ligne créée, SMTP vide, pas d'erreur ;
   - plan Standard au prix modifié ou sans prix, plan « Gratuit » existant : inchangés ;
   - accessoire et gabarit modifiés : inchangés ;
   - la sortie console ne contient jamais la valeur de `PLATFORM_SMTP_PASSWORD`.
2. Écrire `src/lib/reference-data.ts` : déplacer depuis `prisma/seed/minimal.ts` les données
   (plans par défaut, motifs, gabarit, accessoires) et écrire `ensurePlatformSettings(env)` et
   `ensureReferenceData(env)` : chaque table remplie **seulement si elle est vide**.

## Task 2 — Mode `reference`

1. Tests d'abord (`prisma/seed/__tests__/run.test.ts`) : `runSeed("reference")` sur base vide crée
   les rôles système, le SUPER_ADMIN (variables `SEED_SUPER_ADMIN_*`), les données de référence
   et les templates de référence (`badgeTemplateId` pointe vers le template par défaut) ;
   relancé, ne modifie rien ; mode inconnu : message listant aussi `reference`.
2. `prisma/seed/run.ts` : ordre `ensureSystemRoles` → `seedSuperAdmin` → `ensureReferenceData` →
   `ensureReferenceTemplates` → correction de `badgeTemplateId` seulement s'il pointe vers un
   template absent. `prisma/seed.ts` : commentaire des modes à jour.

## Task 3 — Seed `minimal`

`prisma/seed/minimal.ts` appelle `ensureReferenceData`, puis ses étapes propres au dev : SMTP
réécrit depuis `PLATFORM_SMTP_*` (repli `mailpit`), SUPER_ADMIN de démo, renommage du plan
« Gratuit », prix du Standard. Tests existants (`minimal.test.ts`) verts sans modification de
leurs attentes.

## Task 4 — Service `init`

Dans `docker-compose.yml` et `docker-compose.preprod.yml` :

- `command` : `SEED_MODE=reference` ;
- `depends_on` : ajouter `rustfs` et `renderer` (`condition: service_healthy`) ;
- healthcheck MySQL (décision 7) `["CMD", "mysqladmin", "ping", "-h",
  "127.0.0.1"]`.

Vérifier `docker compose config -q` sur les deux fichiers (fichier d'environnement factice).
Vérifier en dev que `init` passe sur une base de test vide si un service `init` existe en dev ;
sinon, lancer `SEED_MODE=reference` dans le conteneur `app` contre la base de test.

## Task 5 — Documentation

- `DEPLOYMENT.md`, section « Initialisation : service `init` » : données de référence créées
  si absentes, jamais modifiées ; SMTP pris dans GitHub au premier démarrage seulement, ensuite
  géré dans `/platform/settings`.
- `Makefile` : commentaire de `prod-db-push` à jour.
- Journal de la spec. Pas de page de l'application modifiée : `make docs-check` vert sans
  `docs-stamp`.

## Task 6 — Validation (avec l'utilisateur)

1. Avec son accord : push, PR vers `development`, fusion, pré-release ; en préprod, test de fumée
   vert.
2. Avec son accord : PR `development` → `main`, release ; en prod, `init` crée les données de
   référence (la ligne `PlatformSettings` sans SMTP éventuelle reçoit celui de GitHub), test de
   fumée vert, e-mail reçu (par exemple une réinitialisation de mot de passe).

## Task 7 — Vérification finale

`make lint && make typecheck && make test-coverage` verts ; `make docs-check` vert ; spec passée
au statut « implémentée » ; progression de ce plan à jour.

## Review Focus

- Aucun `update` sur une donnée de référence existante dans le mode `reference` ; une table non
  vide n'est jamais complétée.
- Le SMTP n'est écrit que si `smtpHost` est vide.
- `init` ne démarre qu'avec MySQL, RustFS et le service de rendu sains.
- Aucune valeur de secret dans les logs.
