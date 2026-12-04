# Déploiement

Le déploiement est entièrement piloté par GitHub Actions (spec 41,
[`docs/v4/specs/2026-12-03-41-v4-deploiement-github-actions.md`](docs/v4/specs/2026-12-03-41-v4-deploiement-github-actions.md)).
Aucun fichier n'est écrit à la main sur le serveur, aucun script n'y est copié.

## En bref

| Je veux… | Je fais… |
|---|---|
| Déployer en préprod | Publier une **pré-release** (depuis `development` en général) |
| Déployer en prod | Publier une **release** sur un commit de `main` (le workflow refuse sinon) |
| Appliquer une variable modifiée | *Actions › Build & Deploy Badge › Run workflow* : environnement + tag en service |
| Revenir à une version précédente | Même déclenchement manuel, avec l'ancien tag |
| Ajouter une variable d'environnement | `deploy/env.manifest` + `.env.production.example`, puis la valeur dans GitHub |

Branches : `main` est la branche principale, `development` la branche d'intégration. Une release
de prod vise toujours un commit de `main` (PR `development` → `main` au préalable).

## Où vivent les valeurs

Dans les **environnements GitHub** `prod` et `preprod` (*Settings › Environments*) :

- les mots de passe et clés en **Secrets** ;
- les autres valeurs (URL, hôtes, bucket…) en **Variables**.

La liste faisant foi, avec le type et le caractère obligatoire de chaque clé, est
[`deploy/env.manifest`](deploy/env.manifest). `.env.production.example` documente les mêmes clés
(un test vérifie qu'ils concordent). `RUSTFS_ACCESS_KEY` et `RUSTFS_SECRET_KEY` ne se saisissent
pas : elles sont recopiées de `S3_ACCESS_KEY` et `S3_SECRET_KEY`.

À chaque déploiement, `scripts/deploy/build-env.mjs` construit le fichier (`.env.production` ou
`.env.preprod`). Une clé obligatoire absente ou vide fait échouer le job **avant toute action sur
le serveur**, en citant son nom. Les valeurs ne peuvent contenir ni retour à la ligne ni
apostrophe.

> Changer `MYSQL_ROOT_PASSWORD` ou les identifiants RustFS dans GitHub ne change pas ceux déjà en
> place dans la base ou le stockage : ces valeurs ne servent qu'à la création. Une rotation se
> fait d'abord dans MySQL ou RustFS, puis dans GitHub.

### Ajouter une variable

1. Une ligne dans `deploy/env.manifest` (`NOM TYPE PRESENCE ENV`) et la clé dans
   `.env.production.example`.
2. La valeur dans les environnements GitHub concernés, **avant** de déployer le code qui l'exige.

## Mise en place initiale (une fois)

1. Environnements GitHub `prod` (avec **relecteur obligatoire**) et `preprod`.
2. Secrets de dépôt existants, utilisés par le workflow : `SSH_KEY` (utilisateur `deploy`),
   `VPS_HOST`, `VPS_FINGERPRINT` (empreinte `SHA256:…` d'une clé d'hôte du serveur), `NPM_TOKEN`.
3. Import des valeurs depuis un fichier d'environnement existant (CLI `gh`) :
   ```bash
   gh secret set -f .env.preprod --env preprod      # tout passe en secret…
   gh variable set NEXTAUTH_URL --env preprod --body "https://preprod.badge.bj"
   # …puis, pour chaque clé de type `var` du manifeste : `gh variable set` et `gh secret delete`.
   ```
4. Sur le serveur : réseau partagé `badge_web` (`docker network create badge_web`, une fois) et
   connexion au registre (`docker login ghcr.io`, utilisateur `deploy`).

## Ce que fait un déploiement

Workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) :

1. **resolve** : environnement, tag ; refuse une prod hors de `main`.
2. **build-and-push** (release) : images `app` et `tools` sur GHCR, taguées avec la release et
   l'environnement. **check-image** (déclenchement manuel) : vérifie que les images du tag
   existent.
3. **deploy** (environnement GitHub ciblé ; jamais deux à la fois sur un même environnement) :
   construit le fichier d'environnement, vérifie l'empreinte du serveur, copie dans
   `~/<env>/badge/` des fichiers **en `.new`** (compose, fichier d'environnement et, en prod,
   `Caddyfile`), puis exécute [`scripts/deploy/remote-deploy.sh`](scripts/deploy/remote-deploy.sh)
   par SSH (le script est envoyé sur l'entrée standard, jamais copié), lance les tests de fumée et
   écrit l'état des conteneurs dans le résumé du job.

`remote-deploy.sh` procède en deux phases :

- **Préparation**, sans rien modifier de ce qui tourne : en prod, sauvegarde de la base dans
  `backups/pre-deploy-<tag>-<date>.sql.gz` (7 dernières gardées) si elle tourne ; `pull` des
  images ; en prod, validation du `Caddyfile`.
- **Bascule** : anciens compose et fichier d'environnement gardés en `.prev`, nouveaux installés ;
  en préprod, base recréée par `prisma migrate reset` puis rechargée avec la démo ;
  `docker compose up -d --wait` de **toute** la stack
  (premier lancement compris) ; tag noté dans `.deployed-tag` ; migration des rôles (idempotente) ;
  en prod, `Caddyfile` réécrit sur place et Caddy rechargé ; nettoyage des images.

## En cas d'échec

Le job passe en rouge, GitHub prévient par e-mail, les logs sont dans le job.

| Échec pendant… | État | Que faire |
|---|---|---|
| Construction du fichier d'environnement | Serveur intact | Ajouter la valeur citée dans GitHub, relancer |
| Copie, sauvegarde, `pull`, validation du `Caddyfile` | Serveur intact | Corriger la cause, relancer |
| Chargement de la démo (préprod) | Préprod arrêtée | Corriger, relancer |
| Démarrage (prod) | **Retour automatique** au tag précédent (compose, fichier d'environnement, images) | Lire les logs, corriger, redéployer |
| Démarrage (préprod, ou premier lancement de prod) | Pas de retour automatique | Corriger, redéployer |
| Migration des rôles | Nouvelle version en service (l'app se rabat sur les anciennes colonnes de rôle) | Relancer |
| Tests de fumée | Nouvelle version en service, douteuse | Vérifier, garder ou redéployer l'ancien tag |

**La base n'est jamais restaurée automatiquement** : restaurer un dump écrase les données saisies
depuis. Le retour automatique repose sur une règle : **un changement de schéma destructif
(suppression ou renommage de colonne) se déploie en deux versions** — la première cesse d'utiliser
la colonne, la seconde la supprime. Sinon l'ancienne version ne démarre pas sur la base mise à jour.
La migration SQL correspondante est relue avant fusion.

### Retour arrière manuel et restauration

1. Redéployer un tag connu : déclenchement manuel du workflow (environnement + tag). Seuls les tags
   publiés après la spec 41 peuvent être redéployés ainsi.
2. Si la base doit revenir en arrière (décision humaine) : sur le serveur, dans `~/prod/badge`,
   ```bash
   gunzip -c backups/pre-deploy-<tag>-<date>.sql.gz > /tmp/restore.sql
   make rollback-prod SQL=/tmp/restore.sql UPLOADS=<archive uploads>
   ```

## Accès à la base et à phpMyAdmin

Aucun port interne n'est publié (Docker contourne `ufw`), phpMyAdmin n'a plus de route publique.
Accès par tunnel SSH :

```bash
ssh -L 8080:127.0.0.1:8080 badge   # prod    → http://localhost:8080
ssh -L 8081:127.0.0.1:8081 badge   # préprod → http://localhost:8081
```

Ou directement : `docker exec -it badge-db mysql -u root -p badge`.

## Sauvegardes

- Automatique : un dump de la base avant chaque déploiement de prod (`~/prod/badge/backups/`).
- Manuelle et complète (base + uploads + stockage RustFS) : `make backup-prod` dans le dépôt
  cloné sur le serveur, ou les mêmes commandes à la main. Copier les sauvegardes hors du serveur.

## Référence des services

### Stockage S3 : RustFS

| | Prod | Preprod |
|---|---|---|
| Conteneur | `badge-rustfs` | `badge-rustfs-preprod` |
| Volume | `badge_rustfs_data` | `badge-preprod_rustfs_data_preprod` |
| Console | `https://s3.badge.bj` | `https://preprod.s3.badge.bj` |
| `S3_ENDPOINT` | `http://badge-rustfs:9000` | `http://badge-rustfs-preprod:9000` |

`S3_ENDPOINT` vise le `container_name`, pas l'alias `rustfs`, ambigu sur le réseau partagé
`badge_web`. Le bucket est créé par l'app au premier upload.

### Initialisation : service `init`

À chaque démarrage, `init` (image `tools`) applique le schéma par
[`scripts/db/migrer.sh`](scripts/db/migrer.sh) (`prisma migrate deploy`, **seul endroit** où le
schéma est appliqué) puis lance le seed en mode `reference` (spec 42). `init` attend MySQL, RustFS
et le service de rendu sains ; `app` attend sa fin. Un échec du script arrête `init` avant le seed :
`app` ne démarre pas et la base n'est jamais réinitialisée.

Jamais `prisma db push`, `--accept-data-loss` ni `--force-reset` sur une base qui contient des
données.

#### Premier déploiement après la bascule vers les migrations

La production a été créée par `db push` : ses tables existent sans table `_prisma_migrations`.
`init` le constate, vérifie que le schéma réel correspond à `prisma/schema.prisma`, marque la
migration de base `prisma/migrations/<horodatage>_base/` comme appliquée, puis lance
`migrate deploy` (rien à appliquer). Aucun geste manuel, aucune perte. Relancé, `init` ne fait
rien de plus ; sur une base vide, `migrate deploy` crée tout.

**La préproduction ne valide pas la bascule** : `seed-demo` y recrée la base avant `up`, la
bascule « marquer appliquée » n'y est jamais exercée. La production est le seul environnement qui
la vit.

**Contrainte : la release de bascule ne contient que la migration de base.** Aucune autre
migration ne doit exister dans `prisma/migrations/` avant que préproduction et production aient
basculé. Sinon le script **refuse** la bascule (« bascule refusée, prisma/migrations contient
d'autres migrations que la base », code 4) : rien n'est marqué, `init` échoue. Même refus, code 3,
si le schéma réel diffère de `schema.prisma` (« le schéma de la base diffère de
prisma/schema.prisma ») : le développeur tranche à la main, jamais en forçant. La sauvegarde
`pre-deploy-*.sql.gz` faite par `remote-deploy.sh` reste le filet de la production.

#### Créer une migration (développement)

1. Modifier `prisma/schema.prisma`, puis `make migration NOM=<nom>` : écrit
   `prisma/migrations/<horodatage>_<nom>/migration.sql` sans l'appliquer.
2. Relire le SQL en PR (le compléter à la main pour une migration de données), l'appliquer en
   local (`make db-push` ou `make db-migrate`), puis `make migrations-check` doit être vert.
3. La migration est déployée avec la release suivante, par `init`.

- **SUPER_ADMIN initial** créé **si la base n'en contient aucun**, à partir de
  `SEED_SUPER_ADMIN_EMAIL` et `SEED_SUPER_ADMIN_PASSWORD` (6 caractères minimum). Après le premier
  login, changer le mot de passe puis retirer `SEED_SUPER_ADMIN_PASSWORD` de l'environnement GitHub.
- **Données de référence** — plans, motifs de rejet, gabarits d'impression, accessoires de la
  boutique : chaque table n'est remplie **que si elle est vide**. Une table non vide n'est jamais
  complétée ni modifiée : un élément supprimé ou renommé depuis l'interface ne revient pas, et un
  élément de référence ajouté plus tard au code n'arrive pas tout seul (à reprendre dans la version
  qui l'apporte, ou depuis l'interface).
- **Templates de badge de référence** : installés par famille absente ; une famille présente n'est
  jamais réinstallée.
- **Réglages de la plateforme** : ligne créée si absente ; le SMTP est pris dans `PLATFORM_SMTP_*`
  **seulement s'il n'est pas encore configuré**. Ensuite il se règle dans `/platform/settings` :
  modifier `PLATFORM_SMTP_*` dans GitHub ne le change plus.

Ne jamais lancer le seed `minimal` en prod : il réécrit le SMTP depuis l'environnement.

### Préprod rechargée à chaque déploiement

**Destructif : toute donnée saisie à la main en préprod est perdue à chaque déploiement.** Le
service `seed-demo` remet la base à zéro (`prisma migrate reset --force --skip-seed` : base
recréée, migrations réappliquées, le compte de la base doit donc pouvoir la recréer), lance le seed minimal puis le seed de démo (qui vide le
préfixe `demo/` du stockage). À la main : `make preprod-reload-demo`. Comptes de démo
`*@demo.local` et `admin2@badge.local`, mot de passe de démo public (`123456`) : aucune donnée
réelle en préprod. Le seed de démo refuse de tourner si `BADGE_ENV` ne vaut pas `dev` ou `preprod`.

### Worker d'emails : service `worker`

Même image que `app`, `entrypoint: ["node", "worker.cjs"]` ; attend `app` sain ;
`stop_grace_period: 150s` pour finir les envois en cours. Variables facultatives :
`JOB_POLL_INTERVAL_MS` (2000), `JOB_EMAIL_CONCURRENCY` (5).

### Service de rendu : `renderer`

Image `ghcr.io/tigamadou/pdf-engine-renderer:<version du moteur>` (linux/amd64), jamais publiée,
sur le réseau interne `rendu` sans accès sortant. `RENDERER_URL` est posé par le compose.

### Santé de l'application

`GET /api/health` répond `200 {"status":"ok"}` si la base répond, `503` sinon. Le healthcheck
Docker de `app` l'interroge ; `docker compose up --wait` attend qu'il soit vert.
