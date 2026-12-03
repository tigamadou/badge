# Spec v4 — Déploiement entièrement piloté par GitHub Actions (spec 41)

> **Statut** : validée — 2026-12-03
> **Type** : outillage de déploiement + sécurité de l'infrastructure
> **Périmètre** : v4 — `.github/workflows/deploy.yml`, `deploy.sh` (supprimé), scripts de
> déploiement, `docker-compose.yml`, `docker-compose.preprod.yml`, `Caddyfile`, `Makefile`
> (sauvegarde), `scripts/smoke-tests.ts`, route `GET /api/health`, `DEPLOYMENT.md`
> **Source** : échanges du 2026-12-03 et audit SSH du serveur du même jour

## Contexte

Audit du serveur (`ssh badge`, 2026-12-03) :

- **La production ne tourne pas** : seuls `badge-caddy` et la stack de préprod (`pre-v3.3.0`)
  sont démarrés ; `badge.bj` répond 502. Les volumes de prod existent.
- Les fichiers de `~/prod/badge` datent des 9–11 octobre : compose sans `renderer` ni `worker`,
  pas de `Makefile`.
- `.env.production` est écrit à la main sur le serveur et a dérivé de l'exemple versionné :
  `S3_ENDPOINT` vise encore `minio`, `RUSTFS_*` et `FEDAPAY_*` absentes.
- `deploy.sh` relance les services avec `--no-deps` : il ne démarre ni `mysql` ni `rustfs`. Un
  premier déploiement de prod échouerait à l'étape `init`.
- Le `Caddyfile` n'est pas déployé par le workflow (copie manuelle).
- Ports publiés sur l'hôte : MySQL de prod (`3306`) ; en préprod `3500` (app), `8081`
  (phpMyAdmin), `33061` (MySQL), `9002`/`10001` (RustFS). Docker contourne `ufw` : ces ports sont
  joignables depuis Internet dès que le conteneur tourne. `pma.badge.bj` est public.
- Aucune sauvegarde sur le serveur.

Les fichiers `.env*` ne sont **pas** versionnés (`.gitignore`), seul `.env.production.example`
l'est : le problème n'est pas Git mais l'écriture manuelle sur le serveur.

## Objectif

1. Les valeurs de configuration vivent dans GitHub ; le fichier d'environnement est **construit
   à chaque déploiement** et n'est plus jamais écrit à la main.
2. Un déploiement (premier lancement compris) est **une seule action GitHub**, sans script à
   copier ni commande à lancer sur le serveur.
3. Aucun service interne joignable depuis Internet ; une sauvegarde de la base avant chaque
   déploiement de prod.
4. Un échec laisse le site dans un état connu : intact s'il survient avant le démarrage, revenu
   automatiquement à la version précédente (prod) s'il survient pendant.

## Décisions

Proposées le 2026-12-03, **à valider** :

1. **Stockage des valeurs** : une entrée par clé dans les environnements GitHub `prod` et
   `preprod` — *Secrets* pour les mots de passe et clés, *Variables* pour le reste (approche A).
   Écarté : un seul secret `ENV_FILE` contenant tout le fichier (modification par recollage
   intégral, clé oubliée non détectée).
2. **Plus de `deploy.sh` sur le serveur** : la séquence de déploiement devient
   `scripts/deploy/remote-deploy.sh`, versionné et testé, **exécuté par le workflow via SSH**
   (`ssh … 'sh -s' < script`) sans être copié. On garde les tests de la séquence (ceux de
   `deploy-sh.test.ts`), ce que perdrait une séquence écrite en ligne dans le YAML.
3. **Toute la stack démarrée par `docker compose up -d --wait --remove-orphans`** (fin du
   `--no-deps`) : premier lancement et déploiements suivants suivent le même chemin.
4. **Caddy reste le proxy** (Traefik écarté le 2026-12-03 : socket Docker exposé, migration
   risquée au moment du lancement). Le `Caddyfile` est déployé et rechargé par le workflow,
   **uniquement lors d'un déploiement de prod** (il sert aussi la préprod : une pré-release ne
   doit pas modifier le routage de la prod).
5. **phpMyAdmin et MySQL ne sont plus publics** : routes `pma.badge.bj` et `preprod.pma.badge.bj`
   retirées du `Caddyfile`, ports liés à `127.0.0.1` ; accès par tunnel SSH
   (`ssh -L 8080:127.0.0.1:8080 badge`). Alternative non retenue : `basic_auth` Caddy (le hash
   serait versionné, phpMyAdmin resterait exposé aux attaques).
6. **Rien n'est modifié sur le serveur avant le démarrage** : sauvegarde et `pull` passent avant
   l'installation du nouveau fichier d'environnement (validé le 2026-12-03).
7. **Healthcheck de `app`** sur une route `GET /api/health`, pour que `--wait` attende une
   application réellement fonctionnelle (validé le 2026-12-03).
8. **Retour arrière automatique en prod** si le démarrage échoue : ancien tag et ancien fichier
   d'environnement remis en place, job en échec. La base n'est **jamais** restaurée
   automatiquement : restaurer un dump écrase les données saisies depuis, c'est une décision
   humaine (validé le 2026-12-03).
9. **Branches** : `main` est la branche principale, jamais supprimée ; `development` est la
   branche d'intégration (précisé par l'utilisateur le 2026-12-03). Une **release de prod doit
   viser un commit de `main`** : le job `resolve` le vérifie et refuse sinon. Les pré-releases
   (préprod) peuvent viser `development`.

## Conception

### 1. Manifeste des variables

Nouveau fichier `deploy/env.manifest`, une ligne par clé :

```
# NOM                      TYPE    PRÉSENCE   ENV
DATABASE_URL               secret  required   all
NEXTAUTH_URL               var     required   all
SEED_SUPER_ADMIN_NAME      var     optional   all
FEDAPAY_SECRET_KEY         secret  optional   all
...
```

- `TYPE` : où la valeur est lue (`secret` → `secrets`, `var` → `vars`).
- `PRÉSENCE` : `required` fait échouer le déploiement si la valeur manque ou est vide.
- `ENV` : `all`, `prod` ou `preprod`.
- Clés dérivées, absentes du manifeste : `RUSTFS_ACCESS_KEY` = `S3_ACCESS_KEY`,
  `RUSTFS_SECRET_KEY` = `S3_SECRET_KEY`.
- `.env.production.example` reste la documentation lisible ; un test vérifie qu'il liste
  exactement les clés du manifeste (hors clés dérivées).

Classement initial : *Secrets* = `DATABASE_URL`, `MYSQL_ROOT_PASSWORD`, `NEXTAUTH_SECRET`,
`PLATFORM_SMTP_PASSWORD`, `SEED_SUPER_ADMIN_PASSWORD`, `RECAPTCHA_SECRET_KEY`,
`UPLOAD_TOKEN_SECRET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `FEDAPAY_SECRET_KEY`,
`FEDAPAY_WEBHOOK_SECRET` ; *Variables* = toutes les autres. `FEDAPAY_*` facultatives (paiement
désactivé si vides).

### 2. Génération du fichier

`scripts/deploy/build-env.mjs` (Node, sans dépendance) :

- entrée : nom d'environnement, manifeste, `SECRETS_JSON` (`toJSON(secrets)`) et `VARS_JSON`
  (`toJSON(vars)`) passés en variables d'environnement à **cette seule étape** ;
- sortie : `.env.<env>` écrit avec `umask 077` dans `$RUNNER_TEMP` ;
- échec avant toute action sur le serveur si une clé `required` manque, en listant **les noms**,
  jamais les valeurs ; refus des valeurs contenant un retour à la ligne ;
- aucune action tierce dans l'étape qui reçoit `toJSON(secrets)`.

### 3. Séquence de déploiement

Job `deploy` (environnement GitHub `prod` ou `preprod`, `concurrency` par environnement, sans
annulation d'un déploiement en cours) :

1. Générer le fichier d'environnement (§ 2).
2. Copier sur le serveur, dans `~/<env>/badge/`, **sous des noms en `.new`** qui ne touchent à
   rien de ce qui tourne : le fichier compose de l'environnement, le fichier d'environnement
   (`.env.<env>.new`, `chmod 600`) et, en prod seulement, le `Caddyfile`.
3. Exécuter `remote-deploy.sh <env> <tag>` par SSH. Étapes **préparatoires** (un échec laisse
   le serveur strictement inchangé) :
   1. prod : si `badge-db` tourne, dump compressé dans `backups/pre-deploy-<tag>-<date>.sql.gz`,
      7 derniers dumps conservés ; échec du dump = arrêt ;
   2. `docker compose pull` du nouveau tag, en lisant le compose `.new` ;
   3. prod : `caddy validate` sur `Caddyfile.new` ; échec = arrêt.

   Étapes de **bascule** :
   4. noter le tag en place (`.deployed-tag`, vide au premier lancement) ;
   5. installer le compose et `.env.<env>.new` (les anciens fichiers sont gardés en `.prev`) ;
   6. préprod : arrêt de `app` et `worker`, `run --rm seed-demo` (inchangé) ;
   7. `docker compose up -d --wait --wait-timeout 300 --remove-orphans` ;
   8. **si l'étape 7 échoue en prod et qu'un tag précédent existe** : compose et fichier
      d'environnement `.prev` remis en place, `up -d --wait` avec l'ancien tag, logs des conteneurs en échec affichés, sortie en
      erreur. Le schéma déjà poussé par `init` reste en place : les changements de schéma du
      projet sont additifs, l'ancienne version fonctionne dessus (vérifié pour cette version :
      seul `role` devient facultatif) ;
   9. écrire le nouveau tag dans `.deployed-tag` ;
   10. `docker compose run --rm tools yarn tsx scripts/migrate-roles.ts` (idempotent ; en échec,
       l'app se rabat sur les colonnes d'enum : job en échec, pas de retour arrière) ;
   11. prod : réécriture **sur place** du `Caddyfile` (`cat Caddyfile.new > Caddyfile` : le fichier
       est monté seul, un `mv` changerait l'inode et le conteneur garderait l'ancien contenu) et
       `caddy reload` ;
   12. `docker image prune -f`.
4. Tests de fumée : `docker compose run --rm tools yarn tsx scripts/smoke-tests.ts`.
5. Résumé du job : tag déployé, `docker compose ps`.

### 4. Déclencheurs

- Release publiée → prod ; pré-release → préprod (inchangé ; build des images puis déploiement).
- `workflow_dispatch` (nouveau) : entrées `environment` (`prod` | `preprod`) et `tag` (tag
  d'image existant sur GHCR). Pas de build ; vérifie que l'image existe. Sert à appliquer une
  variable modifiée et au retour arrière (redéployer l'ancien tag).
- L'environnement GitHub `prod` exige un relecteur.

### 5. Compose et Caddy

- Prod : port MySQL retiré ; phpMyAdmin lié à `127.0.0.1:8080:80`.
- Préprod : ports `3500`, `33061`, `9002`, `10001` retirés ; phpMyAdmin lié à `127.0.0.1:8081:80`.
- `Caddyfile` : blocs `pma.badge.bj` et `preprod.pma.badge.bj` retirés ; `depends_on: phpmyadmin`
  de Caddy retiré.

### 6. Tests de fumée en prod

Les contrôles « 0 organisation, 0 évènement » de `BADGE_ENV=prod` sont retirés : ils échoueraient
dès le premier client. Les contrôles indépendants des données (rôles système, connexion base,
stockage, service de rendu) restent.

### 7. Healthcheck de l'application

- Route publique `GET /api/health` : `200 {"status":"ok"}` si la base répond (`SELECT 1`), `503`
  sinon ; aucune donnée ni version exposée ; non journalisée ; exclue des gardes du middleware.
- `healthcheck` de `app` dans les deux compose, sans dépendance ajoutée à l'image :
  `node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"`,
  intervalle 10 s, `start_period` 60 s, 5 essais. Le `worker` attend `app` sain.
- Couverture 100 % (route sous `src/app/api/**`).

### 8. Sauvegarde manuelle

`make backup-prod` sauvegarde aussi le volume `badge_rustfs_data`.

## Mise en place initiale (une fois, par l'utilisateur)

0. Mettre `main` à jour : PR `development` → `main` (561 commits de retard au 2026-12-03), puis
   release de prod depuis `main`.

1. Créer les environnements GitHub `prod` (relecteur obligatoire) et `preprod`.
2. Y saisir les valeurs : `gh secret set -f <fichier> --env <env>` puis `gh variable set` pour
   les clés `var`, à partir de `.env.preprod` actuel et d'un `.env.production` corrigé
   (`S3_ENDPOINT=http://badge-rustfs:9000`, `FEDAPAY_*`).
3. Supprimer `deploy.sh` et `Caddyfile.bak-minio` du serveur après le premier déploiement réussi.

## Hors périmètre

Traefik ; sauvegardes planifiées et externalisées ; rotation des mots de passe MySQL et RustFS
(changer la valeur dans GitHub ne change pas le mot de passe déjà en place dans la base ou le
stockage) ; restauration automatique de la base ; retour arrière automatique en préprod (la base
y est rechargée à chaque déploiement).

## Risques

| Risque | Parade |
|---|---|
| `up --wait` traite mal le service ponctuel `init` (terminé avec le code 0) | Vérifié en préprod au premier déploiement ; repli : `run --rm init` puis `up -d --wait` des autres services |
| `toJSON(secrets)` expose tous les secrets à une étape | Étape sans action tierce, script versionné, aucune valeur affichée |
| Un retour à la ligne dans une valeur casse le fichier | Refus par `build-env.mjs` |
| Retrait des ports préprod casse un usage oublié | Liste vérifiée avant la PR ; accès par tunnel SSH documenté |
| Une future version supprime une colonne : le retour arrière automatique démarre l'ancienne version sur un schéma incompatible | Règle dans `DEPLOYMENT.md` : un changement de schéma destructif se déploie en deux versions (arrêt d'usage, puis suppression) ; à défaut, restauration manuelle du dump |
| Le retour arrière lui-même échoue | Job en échec avec les logs ; procédure manuelle dans `DEPLOYMENT.md` (dump de `backups/`, `workflow_dispatch` d'un tag connu) |
| `/api/health` bloquée par le middleware d'authentification | Exclusion explicite et test dédié |

## Critères d'acceptation

1. Une pré-release déploie la préprod sans aucun fichier écrit à la main sur le serveur.
2. Une clé obligatoire absente fait échouer le job avant toute action sur le serveur, en la
   nommant.
3. `workflow_dispatch` redéploie un tag existant.
4. Le premier déploiement de prod démarre toute la stack et `badge.bj` répond 200.
5. Depuis Internet, seuls 22, 80 et 443 répondent (contrôle `nmap` depuis l'extérieur).
6. Un dump existe dans `~/prod/badge/backups/` après un déploiement de prod.
7. Un échec simulé à chaque étape préparatoire laisse le serveur inchangé ; un échec simulé au
   démarrage en prod remet l'ancien tag et l'ancien fichier d'environnement (tests de
   `remote-deploy.sh` avec un faux `docker`).
8. `app` passe `healthy` seulement quand `/api/health` répond 200.
9. `make lint`, `make typecheck`, `make test` verts ; `DEPLOYMENT.md` à jour.

## Organisation du travail

**Un seul plan séquentiel**, sans lots parallèles ni tâche planifiée d'orchestration :
`docs/v4/plans/2026-12-03-1-deploiement-github-actions.md`, exécuté dans le dossier principal.
Le chantier touche une dizaine de fichiers d'infrastructure, tous liés au workflow, et sa
validation passe par des déploiements réels de la préprod, qui ne se parallélisent pas.
Ordre : scripts et tests → compose et Caddy → workflow → doc → pré-release de validation →
déploiement de prod.

## Journal

- 2026-12-03 — Audit SSH du serveur (constats ci-dessus). Branches locales fusionnées nettoyées ;
  branches distantes `feat/service-impression` et `fix/ci-development` (fusionnées) à supprimer
  par l'utilisateur.
- 2026-12-03 — Traefik envisagé puis écarté (décision 4).
- 2026-12-03 — `main` est la branche principale et n'est jamais supprimée ; `development` est la
  branche d'intégration (décision 9). À noter : `CLAUDE.md` indique encore « Branche principale :
  `development` » (à corriger à part, hors chantier, après accord).
- 2026-12-03 — Spec validée ; organisation : un plan séquentiel
  [`2026-12-03-1-deploiement-github-actions.md`](../plans/2026-12-03-1-deploiement-github-actions.md).
- 2026-12-03 — Comportement en cas d'échec revu : étapes préparatoires avant toute modification,
  healthcheck de `app`, retour arrière automatique en prod (décisions 6 à 8).
- 2026-12-03 — Implémentation (tâches 1 à 8 du plan). Écarts à la spec : présence `required:prod`
  pour le SMTP, reCAPTCHA et `SEED_SUPER_ADMIN_*` facultatives ; valeurs écrites entre apostrophes
  dans le fichier (Compose n'interpole pas `$` et ne coupe pas sur `#`), apostrophe refusée comme
  le retour à la ligne ; SSH lancé directement par le workflow (empreinte vérifiée contre
  `VPS_FINGERPRINT`) au lieu des actions `appleboy`, pour envoyer `remote-deploy.sh` sur l'entrée
  standard ; un redéploiement manuel n'est possible que pour un tag publié après cette spec (il
  reprend les fichiers de déploiement de son propre tag).
