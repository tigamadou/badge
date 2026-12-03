# Migrations : déploiement (services `init`, rechargement de démo, guide) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : en préproduction et en production, remplacer `prisma db push --accept-data-loss` (service `init`) par le
point d'entrée de migration du lot `migrations-socle`, et `db push --force-reset --accept-data-loss` (service
`seed-demo`) par `prisma migrate reset --force --skip-seed` ; documenter le premier déploiement après la bascule et la
création d'une migration. Rien n'est déployé : vérification locale uniquement.

**Architecture** : deux changements de `command` dans `docker-compose.yml` et `docker-compose.preprod.yml` (le seed
`reference` et les seeds enchaînés de la démo restent inchangés), une mise à jour de `DEPLOYMENT.md`, et un contrôle
(sans modification attendue) que l'image `tools` (stage `builder` du `Dockerfile`, `COPY . .`) contient `scripts/db/`
et peut l'exécuter (Alpine : pas de `bash`).

**Stack** : Docker Compose, Prisma 6.19, MySQL 8, `sh` (Alpine), Markdown.

**Spec** : `docs/v4/specs/2026-12-03-45-v4-migrations-prisma-et-e2e-stables.md` (section « Organisation du travail » ;
elle fait autorité). Plan de la mission `migrations-e2e`, lot `migrations-deploiement` (6) sur 7.

## Signalements au coordinateur

- **Dépend du contrat du socle** (nom du script, arguments, codes de sortie, shell) : le plan
  `docs/v4/plans/migrations-e2e/2-migrations-socle.md` n'existait pas à la rédaction. L'« Interfaces » ci-dessous est une
  **hypothèse à vérifier** ; la tâche 1 commence par la confronter au plan du socle.
- **Exigence sur le socle** : le script est lancé dans l'image `tools` (`node:22-alpine`, **ni `bash` ni client
  `mysql`**) ; il doit donc être du `sh` POSIX, n'utiliser que `prisma` / `node`, et être invoqué par `sh scripts/db/…`
  (pas de dépendance au bit exécutable). À faire écrire dans le contrat du socle.
- **Ordre de déploiement préprod** : `remote-deploy.sh` lance `seed-demo` (donc `migrate reset`) **avant** `up`. La
  préprod ne passera donc jamais par la bascule « marquer appliquée » : elle est recréée par `migrate reset`. Seule la
  production exerce la bascule, via `init`. La préprod ne valide donc pas la bascule : le dire dans `DEPLOYMENT.md`.
- `migrate reset` sur MySQL supprime et recrée la base : l'utilisateur de la préprod doit avoir ce droit (comme pour
  `db push --force-reset` aujourd'hui, qui supprimait déjà les tables). À confirmer par la démonstration locale
  (compte non root) si possible, sinon à signaler au développeur avant la pre-release.
- Fichiers hors lot nécessaires : aucun (`Makefile` `preprod-reload-demo` appelle `seed-demo` sans toucher à la
  commande ; `preprod-db-reset` est dans `migrations-dev`). Pas de sous-ensemble indépendant : lot non scindable.

## Exécution

- **Mission** : `migrations-e2e` · **Issue** : à renseigner par le superviseur
- **Branche** : `feature/migrations-e2e-migrations-deploiement` · **Base** : `feature/migrations-e2e` · **Profil** : `complet`
- **Dépendances** : `migrations-socle` (lot qui doit être fusionné dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 1

- [ ] **Tâche 1** Vérifier le contrat du socle et l'image outils · `feature/migrations-e2e-migrations-deploiement`
  - [ ] Confronter les hypothèses d'« Interfaces » au plan et au script du socle
  - [ ] Vérifier que `scripts/db/` entre dans l'image `tools` et s'exécute sous `sh` Alpine (Dockerfile inchangé si oui)
- [ ] **Tâche 2** Services `init` (production et préproduction)
  - [ ] Test de non-régression par `docker compose config` (échoue d'abord)
  - [ ] Remplacer la commande des deux `init` et leurs commentaires
- [ ] **Tâche 3** Service `seed-demo` (`migrate reset --force --skip-seed`)
- [ ] **Tâche 4** `DEPLOYMENT.md`
- [ ] **Tâche 5** Démonstration locale de la bascule sur base jetable
- [ ] **Tâche 6** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `docker-compose.yml` (service `init`)
- `docker-compose.preprod.yml` (services `init` et `seed-demo`)
- `DEPLOYMENT.md`
- `Dockerfile` (seulement si l'image outils ne contient pas `scripts/db/` ; modification **non attendue**)
- `docs/v4/plans/migrations-e2e/6-migrations-deploiement.md` (ce plan : Avancement)

## Fichiers en lecture seule

`prisma/schema.prisma`, `prisma/migrations/**` et `scripts/db/**` (lot `migrations-socle`), `scripts/deploy/**` et
`.github/workflows/deploy.yml` (aucun changement attendu, spec 5.1), `Makefile`, `make/standard.mk`,
`docker-compose.dev.yml`, `docker-compose.agent.yml`, `.dockerignore`, `docs/v4/installation.md`,
`.claude/devteam.projet.md` (lot `migrations-dev`), `.github/workflows/ci.yml` (lot `migrations-ci`), la spec et les
plans des autres lots.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `_test` dédiée pour Vitest, aucun mock de la base ni
de Prisma, fabriques `src/test/factories.ts`, ne jamais modifier le code de production pour faire passer un test,
couverture de 100 % de `src/lib/**` et `src/app/api/**`. Ce lot ne touche aucun code applicatif : pas de test Vitest
nouveau, la preuve passe par `docker compose config` et la démonstration locale. En plus :

- **Jamais** de déploiement, de SSH, ni de commande sur un serveur ; pas de `docker compose up` des fichiers
  `docker-compose.yml` / `docker-compose.preprod.yml` (production/préprod) en local.
- Aucune commande sur les bases `badge`, `badge_test` ni sur une base à données. La démonstration utilise une base
  jetable `badge_bascule_tmp` (ou `badge_<lot>_bascule`), supprimée à la fin.
- Plus aucun `--accept-data-loss` ni `--force-reset` dans les deux fichiers compose.
- Pas de `retry` ni de délai fixe ; toutes les commandes sur l'hôte passent par `docker`, `make`, `git`, `gh`.
- Textes de `DEPLOYMENT.md` en français avec accents, style existant (vouvoiement non requis, ton du fichier).
- Aucune doc de page (`src/content/page-docs/`) concernée : pas de `make generate`.

## Points de revue

1. Les deux `init` appellent exactement le même point d'entrée, le seed `reference` est inchangé et reste enchaîné par
   `&&` (un échec de migration arrête avant le seed et fait échouer `init`, donc `app`).
2. `seed-demo` : `migrate reset --force --skip-seed` ; les deux seeds enchaînés (`prisma/seed.ts` puis
   `SEED_MODE=demo`) inchangés, rien n'est seedé deux fois (`--skip-seed` obligatoire, sinon `migrate reset` lance le
   seed de `package.json`).
3. `grep` : plus de `db push`, `accept-data-loss`, `force-reset` dans les deux fichiers compose.
4. `DEPLOYMENT.md` : contrainte « release de bascule = seule migration de base », comportement de refus du
   garde-fou, premier déploiement, création d'une migration, préprod non représentative de la bascule.
5. Aucune modification de `scripts/deploy/` ni du `Dockerfile` sans justification écrite dans le rapport.

---

### Tâche 1 : vérifier le contrat du socle et l'image outils

**Fichiers :**
- Modifier : `Dockerfile` **uniquement** si l'une des vérifications ci-dessous échoue.

**Interfaces :**
- Consomme (**hypothèse à vérifier contre `docs/v4/plans/migrations-e2e/2-migrations-socle.md` et le script livré**) :
  - Script `scripts/db/migrer.sh`, sans argument, lit `DATABASE_URL` dans l'environnement du conteneur ; exécutable
    par `sh scripts/db/migrer.sh` depuis `/app` (répertoire de travail de l'image `tools`).
  - Codes de sortie : `0` = schéma appliqué ou déjà à jour (idempotent, y compris relancé) ; non nul = échec
    (divergence du schéma réel, `prisma/migrations/` contenant autre chose que la migration de base, `migrate deploy`
    en échec) avec message en français sur la sortie d'erreur ; jamais de réinitialisation de la base.
  - Base vide : `migrate deploy` seul ; base avec tables sans `_prisma_migrations` : contrôle de divergence puis
    `migrate resolve --applied <horodatage>_base`, puis `migrate deploy`.
  - Dossier de la migration de base : `prisma/migrations/<horodatage>_base/` (+ `migration_lock.toml`, provider
    `mysql`).
  - POSIX `sh` seulement, aucune dépendance à `bash` ni au client `mysql`.
- Produit : confirmation écrite (rapport) de ces points, ou liste des écarts et adaptation des tâches 2 et 3 au nom et
  aux arguments réels.

- [ ] **Étape 1** : lire le plan du socle et `scripts/db/` ; noter tout écart avec les hypothèses (nom, arguments,
  `DATABASE_URL`, codes, shell). Un écart bloquant (script en `bash`, besoin du client `mysql`) : **s'arrêter**,
  signaler dans l'issue (le socle doit corriger), ne pas contourner dans ce lot.
- [ ] **Étape 2** : vérifier que `scripts/db/` n'est pas exclu de l'image : `scripts/db` absent de `.dockerignore` (seuls
  `*.md`, `.git`, etc. y sont) et `Dockerfile` stage `builder` en `COPY . .` : `docker build --target builder` n'est pas
  nécessaire ; contrôle par `git ls-files scripts/db` et lecture de `.dockerignore`.
- [ ] **Étape 3** : vérifier la syntaxe sous le shell de l'image :
  `docker run --rm -v "$PWD/scripts/db:/s:ro" node:22-alpine sh -n /s/migrer.sh` (code 0 attendu ; adapter le nom de
  fichier au contrat réel). Échec ou dépendance à un fichier absent de l'image → modifier le `Dockerfile` (seul cas où
  il est touché) et le justifier dans le rapport.
- [ ] **Étape 4** : cocher l'Avancement ; commit d'une ligne seulement si le `Dockerfile` a changé.

---

### Tâche 2 : services `init` (production et préproduction)

**Fichiers :**
- Modifier : `docker-compose.yml` (service `init`, lignes ~23-41), `docker-compose.preprod.yml` (service `init`,
  lignes ~18-36).
- Test : contrôle par commandes (pas de fichier de test dans le lot).

**Interfaces :**
- Consomme : `sh scripts/db/migrer.sh` (tâche 1).
- Produit : `command` des deux `init` :
  `["sh", "-c", "sh scripts/db/migrer.sh && SEED_MODE=reference npx tsx prisma/seed.ts"]`.
  Les commentaires de tête ne disent plus « seul endroit où tourne `prisma db push` » mais « seul endroit où le schéma
  est appliqué (`scripts/db/migrer.sh` : `migrate deploy`, bascule automatique d'une base existante) ».

- [ ] **Étape 1 (test d'abord)** : lancer et constater l'échec :
  `grep -nE "db push|accept-data-loss|force-reset" docker-compose.yml docker-compose.preprod.yml` doit encore
  trouver les occurrences (état de départ) ; puis écrire le contrôle cible qui doit être vide après correction, et
  `docker compose -f docker-compose.yml config --quiet` (et idem pour `-f docker-compose.preprod.yml`) : sort 0 ou
  signale une variable manquante (les fichiers `.env.production`/`.env.preprod` locaux suffisent ; si une
  interpolation échoue, utiliser `--no-interpolate` plutôt que de créer un `.env`).
- [ ] **Étape 2** : remplacer la `command` et les commentaires des deux services `init`. Ne rien changer d'autre
  (`depends_on`, image, réseaux).
- [ ] **Étape 3** : `docker compose -f docker-compose.yml config` et `-f docker-compose.preprod.yml config` : sortie 0 ;
  lire la section `init` rendue : la commande attendue y figure. `grep -nE "db push|accept-data-loss"` sur les deux
  fichiers : une occurrence restante est la seule du `seed-demo` (traitée tâche 3). Cocher l'Avancement ; commit
  d'une ligne (`chore(deploy): init applique les migrations versionnees`).

---

### Tâche 3 : service `seed-demo` (préproduction)

**Fichiers :**
- Modifier : `docker-compose.preprod.yml` (service `seed-demo`, commentaire et `command`, lignes ~207-226).

**Interfaces :**
- Consomme : `prisma migrate reset` (CLI Prisma de l'image `tools`).
- Produit : suite de commandes
  `npx prisma migrate reset --force --skip-seed && yarn tsx prisma/seed.ts && SEED_MODE=demo yarn tsx prisma/seed.ts`.
  Commentaire de tête adapté (« base remise à zéro par `migrate reset`, migrations réappliquées, puis seed minimal et
  seed de démo ») ; rester explicite sur le caractère destructif et préprod seulement.

- [ ] **Étape 1 (test d'abord)** : constater que `grep -n "force-reset" docker-compose.preprod.yml` trouve la ligne
  avant correction.
- [ ] **Étape 2** : remplacer la ligne de commande ; **conserver** `--skip-seed` (sinon `migrate reset` lancerait le
  seed de `package.json`, puis `prisma/seed.ts` le relancerait).
- [ ] **Étape 3** : `docker compose -f docker-compose.preprod.yml config` : sortie 0 ; `grep -nE "db push|accept-data-loss|force-reset" docker-compose.yml docker-compose.preprod.yml` : **aucune ligne**. Cocher l'Avancement ;
  commit d'une ligne (`chore(deploy): seed-demo remet a zero par migrate reset`).

---

### Tâche 4 : `DEPLOYMENT.md`

**Fichiers :**
- Modifier : `DEPLOYMENT.md` — section « Ce que fait un déploiement » (phase Bascule), « En cas d'échec » (règle de
  schéma destructif), « Initialisation : service `init` » (remplacer `prisma db push --accept-data-loss`), « Préprod
  rechargée à chaque déploiement » ; nouvelles sections ci-dessous.

**Interfaces :**
- Consomme : contrat du script (tâche 1) et noms de cibles `make` réellement livrés par `migrations-dev` (création de
  migration : `make migration NOM=<nom>` selon la spec 5.1 ; vérifier le nom dans le `Makefile` de la base ; écrire
  celui qui existe).
- Produit : documentation.

Contenu à écrire :

- **`init`** : applique le schéma par `scripts/db/migrer.sh` (`prisma migrate deploy`), plus jamais `db push` ni
  `--accept-data-loss` ; un échec arrête `init`, donc `app` ne démarre pas, la base n'est jamais réinitialisée.
- **Premier déploiement après la bascule** : base existante créée par `db push` (production) → `init` constate des
  tables sans `_prisma_migrations`, vérifie que le schéma réel correspond à `schema.prisma`, marque la migration de
  base appliquée, puis lance `migrate deploy` (rien à appliquer). Aucun geste manuel, aucune perte. Relancé : ne fait
  rien. Base vide : `migrate deploy` crée tout.
- **Contrainte « release de bascule = seule migration de base »** : la première release qui contient les migrations ne
  doit contenir **que** la migration de base `prisma/migrations/<horodatage>_base/` ; aucune autre migration avant que
  préproduction et production aient basculé. Sinon le script **refuse** la bascule (`prisma/migrations/` contient autre
  chose) : rien n'est marqué, `init` échoue, le développeur tranche. Même refus si le schéma réel diffère de
  `schema.prisma` (divergence) : cas à traiter à la main, jamais en forçant.
- **Préproduction** : à chaque déploiement `seed-demo` fait un `prisma migrate reset --force --skip-seed` (base
  recréée, migrations réappliquées) avant `up` ; la bascule « marquer appliquée » n'y est donc **jamais exercée** : la
  production est le seul environnement qui la vit, d'où l'importance de la sauvegarde `pre-deploy-*.sql.gz` (déjà
  faite par `remote-deploy.sh`).
- **Créer une migration** (développement) : `make migration NOM=<nom>` crée le fichier SQL sans l'appliquer ; relire
  le SQL en PR (le compléter à la main pour une migration de données) ; l'appliquer en local (cible `make db-push` ou
  `db-migrate` livrée par `migrations-dev`) ; `make migrations-check` doit être vert. Une migration est déployée avec
  la release suivante par `init`.
- **Règle de retour arrière** : la phrase sur le changement de schéma destructif en deux versions reste vraie ;
  ajouter que la migration SQL correspondante est relue avant fusion.
- Remplacer dans « En bref » / « Ce que fait un déploiement » toute mention de synchronisation par `db push`.
- Rappel : jamais `db push`, `--accept-data-loss`, `--force-reset` sur une base à données.

- [ ] **Étape 1 (test d'abord)** : `grep -nE "db push|accept-data-loss|force-reset" DEPLOYMENT.md` : liste des
  occurrences à traiter (état de départ).
- [ ] **Étape 2** : rédiger les modifications ; ne rien inventer sur le script : reprendre ses messages et son nom
  réels (tâche 1).
- [ ] **Étape 3** : même `grep` : plus d'occurrence hors phrase d'interdiction explicite ; vérifier que les liens et
  ancres existantes restent valides ; cocher l'Avancement ; commit d'une ligne (`docs(deploy): bascule vers les
  migrations versionnees`).

---

### Tâche 5 : démonstration locale de la bascule (base jetable)

**Fichiers :** aucun (résultat consigné dans le rapport).

**Interfaces :**
- Consomme : le script du socle, la stack de dev démarrée (`make dev` ; MySQL partagé), la migration de base livrée.
- Produit : trace de la démonstration dans le rapport final.

Pré-requis : MySQL de dev en marche. `DEV` désigne la commande de compose du `Makefile` (`docker compose -f
docker-compose.dev.yml`, avec `-p badge-ag-<lot>` et `-f docker-compose.agent.yml` dans un worktree d'agent). Base
jetable `badge_bascule_tmp` ; **jamais** `badge` ni `badge_test`.

- [ ] **Étape 1** : créer la base : `DEV exec mysql mysql -uroot -ppassword -e "CREATE DATABASE badge_bascule_tmp"`.
- [ ] **Étape 2** : la peupler **comme aujourd'hui** par `db push` :
  `DEV exec -e DATABASE_URL=mysql://root:password@mysql:3306/badge_bascule_tmp app npx prisma db push --skip-generate`
  (seul `db push` permis, base jetable vide), puis insérer des lignes (ex. `INSERT INTO Plan (id, name, updatedAt)
  VALUES ('t1','plan-a',NOW()),('t2','plan-b',NOW())` ; adapter aux colonnes obligatoires) et compter
  (`SELECT COUNT(*)`).
- [ ] **Étape 3 (bascule)** : lancer le script dans le conteneur avec la même `DATABASE_URL` :
  `DEV exec -e DATABASE_URL=… app sh scripts/db/migrer.sh` : sortie 0 ; `_prisma_migrations` contient la migration de
  base ; les comptes de lignes sont identiques.
- [ ] **Étape 4 (idempotence)** : relancer : sortie 0, aucun changement (message « déjà à jour » du contrat).
- [ ] **Étape 5 (refus)** : sur une seconde base jetable `badge_bascule_tmp2` créée par `db push`, ajouter une colonne
  à la main (`ALTER TABLE Plan ADD COLUMN x INT`), lancer le script : code non nul, message de divergence, **rien
  marqué** (`_prisma_migrations` absente). Facultatif si le socle le démontre déjà dans ses tests.
- [ ] **Étape 6 (reset de démo)** : sur `badge_bascule_tmp`, `DEV exec -e DATABASE_URL=… app npx prisma migrate reset
  --force --skip-seed` : base recréée, vide, `_prisma_migrations` renseignée, aucun seed lancé.
- [ ] **Étape 7** : nettoyer (`DROP DATABASE` des deux bases jetables) et noter dans le rapport les commandes et leurs
  résultats. Si MySQL de dev ou le client indisponible : le dire, ne pas improviser sur une autre base.

---

### Tâche 6 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `grep -nE "db push|accept-data-loss|force-reset" docker-compose.yml docker-compose.preprod.yml` : aucune ligne.
- [ ] `docker compose -f docker-compose.yml config --quiet` et `docker compose -f docker-compose.preprod.yml config --quiet` : sortie 0.
- [ ] `make lint` et `make typecheck` verts (aucun code modifié : doit rester vert ; `docs-check` inclus).
- [ ] Tests ciblés : sans objet (aucun code ; démonstration de la tâche 5). `make coverage-diff BASE=feature/migrations-e2e` : sortie « rien à lancer » ou verte.
- [ ] `make check-generated` : vert ; `make migrations-check` : vert, ou « sans objet » si le lot `migrations-dev` n'est pas encore dans la base.
- [ ] e2e : sans objet (aucun changement d'application).
- [ ] Périmètre : `make devteam-perimetre LOT=migrations-deploiement PLAN=docs/v4/plans/migrations-e2e/6-migrations-deploiement.md BASE=origin/feature/migrations-e2e` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats (dont la démonstration de
  bascule), points à signaler (dont : préprod ne valide pas la bascule ; droits `DROP DATABASE` du compte préprod).
