# Installation - Badge v4

> Cette page complete le `README.md` racine avec les specificites v4. Pour la
> methode generale de demarrage (`make dev`, seed, variables d'environnement),
> se referer au README.

## Initialiser un nouveau poste

```bash
git clone <depot> && cd badge
make init
```

`make init` enchaine, en s'arretant au premier echec :

| Etape | Cible | Role |
|-------|-------|------|
| 1 | `init-check` | Verifie `docker`, `docker compose` v2, `openssl`, `curl`, `nc`, le daemon Docker et que les ports publies par `docker-compose.dev.yml` sont libres (controle saute si la stack tourne deja). |
| 2 | `init-env` | Garantit `NPM_TOKEN` dans `.env` : valeur existante, sinon variable du shell, sinon saisie masquee (voir « Jeton du registre »). N'ecrit que cette ligne. |
| 3 | `dev-build` | Build de l'image dev et demarrage de la stack. |
| 4 | `init-wait` | Attend que l'app reponde sur `localhost:3785` (5 min max ; le premier `yarn install` est long). |
| 5 | `db-migrate` (alias `db-push`) puis `db-seed` | Migrations Prisma et donnees de dev (dont les templates de badge). |
| 6 | `dev-https` puis `dev-https-check` | `/etc/hosts` + CA Caddy (mot de passe admin demande), puis verification. |

Compte cree par le seed minimal (`make db-seed`) : `admin@badge.local` (SUPER_ADMIN, dev
uniquement), mot de passe `123456` (cf. `prisma/seed/minimal.ts`).

### Seed de demonstration (dev)

`make db-seed-demo` (apres `make db-seed`) remplit la base de dev avec des organisations,
evenements, profils et inscriptions fictifs a tous les statuts. Il est idempotent : il
supprime d'abord ses propres donnees (organisations `demo-*`, utilisateurs `@demo.local`,
objets sous `demo/` du stockage) puis les recree, sans `make db-reset`.

- **Garde-fou** : refuse de tourner si `BADGE_ENV` ne vaut pas `dev` ou `preprod`.
- **Comptes** : tous en `@demo.local` (`owner.grosse-org@`, `manager.moyenne-1@`,
  `event-operator@`, `participant.blocked@`, `invitation.pending@`...) plus les comptes
  staff `admin2@`, `support@`, `observer@badge.local` ; **mot de passe commun `123456`**.
  La liste complete (email, role, cas) est ecrite dans `.demo/comptes-demo.md`.
- **`DEMO_SCALE`** (defaut `1`) : multiplie les volumes (ex. `DEMO_SCALE=0.1` pour un jeu reduit).
- **`DEMO_ACCOUNTS_FILE`** : chemin du fichier de comptes (defaut `.demo/comptes-demo.md`).
- **Volumes et duree (`DEMO_SCALE=1`)** : 12 organisations, 28 evenements, 7 510 inscriptions (dont 3 200 sur l'evenement de la
  grosse organisation), 4 892 utilisateurs, 5 116 envois de profil ; duree mesuree d'environ
  9 s (nettoyage inclus), identique a la relance. Les etapes impression, facturation et
  notifications/journal sont completees par les lots suivants.

### Préprod : démo rechargée

À chaque déploiement en préprod (`BADGE_ENV=preprod`), le déploiement (`scripts/deploy/remote-deploy.sh`) remet la base à zéro puis
la remplit (seed minimal + seed de démo) via le service compose `seed-demo`. Sur le serveur, la
même opération se lance avec `make preprod-reload-demo` (confirmation `yes`). Comptes :
`*@demo.local` et `admin2@badge.local`, mot de passe commun `123456` (liste dans
`.demo/comptes-demo.md`, selon `DEMO_ACCOUNTS_FILE`). Détails, avertissements et fichiers à
recopier : `DEPLOYMENT.md`, section « Préprod rechargée à chaque déploiement ».

> Un port deja pris (autre stack Docker exposant 80/443, MySQL local sur 33060...) fait
> echouer `init-check` avec la liste des ports : arreter le service concerne et relancer.
> Pour que l'IDE voie les types Prisma, lancer aussi `yarn install` sur l'hote (avec
> `NPM_TOKEN` exporte) puis `make db-generate`.

## Services et URLs (dev)

Le reverse proxy Caddy sert les sous-domaines `*.badge.local` en **HTTPS** via
sa CA interne (`tls internal`). Le HTTP est redirige vers HTTPS.

| Service | Port direct | URL via Caddy (HTTPS) | Description |
|---------|-------------|-----------------------|-------------|
| `app` | 3785 | `https://badge.local` | Next.js avec hot reload |
| `mysql` | 33060 | -- | Base de donnees MySQL |
| `phpmyadmin` | 8080 | `https://pma.badge.local` | Interface admin BDD |
| `worker` | -- | -- | Worker de la queue d'emails (`tsx watch`, polling 500 ms) |
| `renderer` | -- (jamais publie) | -- | Service de rendu des badges (Chromium) : PDF, document fige, epreuve PNG. Image `ghcr.io/tigamadou/pdf-engine-renderer`, tag egal a la version du moteur, **linux/amd64** (emulee par Rosetta sur Mac Apple Silicon). Reseau compose interne `rendu`, joint par `app` via `RENDERER_URL=http://renderer:3000`. Premier telechargement : `docker login ghcr.io` (jeton `read:packages`). |
| `mailpit` | 8025 | `https://mail.badge.local` | Capture d'emails |
| `rustfs` | 9001 | `https://s3.badge.local` | Console RustFS (stockage S3, `rustfsadmin` / `rustfsadmin`) |
| `ftp` | -- (jamais publie) | -- | Serveur FTP de test des sauvegardes (`badge` / `badge`). Reseau compose interne `sauvegardes` (`badge_sauvegardes`), hote `ftp` port 21, joint par `app` et `worker` seulement. |
| `caddy` | 80 / 443 | -- | Reverse proxy dev HTTPS |

Les ports directs (`localhost:3785`, `localhost:8080`, `localhost:8025`)
restent exposes en parallele.

## Sauvegardes : outillage (FTP de test et mysqldump)

**Client MySQL.** Les images `app` et `worker` (`Dockerfile.dev`, et stage `runner` de `Dockerfile`) installent
`mysql-client` et `mariadb-connector-c` (Alpine 3.24 : client **MariaDB** 11.8, `mysqldump` de MariaDB). Le second
paquet est obligatoire : il fournit le plugin `caching_sha2_password` de MySQL 8 (sans lui : `Plugin
caching_sha2_password could not be loaded`). Le client verifie le certificat TLS par defaut, or celui de MySQL est
auto-signe : ajouter **`--skip-ssl-verify-server-cert`**. Commande mesuree (code 0, dump complet et reimportable) :
`mysqldump -h mysql -u<user> -p<mdp> --skip-ssl-verify-server-cert --single-transaction --routines --triggers <base>`.

**Serveur FTP.** Service `ftp` (`delfer/alpine-ftp-server`, vsftpd, image multi-arch figee par son condensat ;
pure-ftpd, amd64 seul, plante sous Rosetta), compte `badge` / `badge` (identifiants de test), FTP simple (pas de FTPS :
l'image l'impose des qu'il est configure ; les e2e n'en ont pas besoin). Ports passifs 30000-30009. Il n'est **jamais
publie** : aucune cle `ports:`, reseau interne `sauvegardes`. Le volume `ftp_data_dev` grossit a chaque sauvegarde ;
le vider (stack arretee) : `docker volume rm badge_ftp_data_dev`. La racine FTP d'un compte est son dossier :
`/badge-<AGENT_LOT>` pour un agent, `/badge-dev` hors agent et en CI (dossier cree par le client a la premiere ecriture).

**Apres une modification de `Dockerfile.dev` ou de `docker-compose.dev.yml`** : geste manuel du developpeur, depuis le
depot principal, `make dev-build` puis `make dev` (images, service `ftp`, reseau `badge_sauvegardes`), puis
`make agent-down` / `make agent-up` de chaque lot actif. Tant que ce n'est pas fait, `agent-up` refuse (`ftp` fait
partie des services d'infrastructure requis).

## HTTPS local

Il n'y a **aucun certificat a generer** : Caddy signe lui-meme les certificats
`*.badge.local` avec une autorite locale (`Caddy Local Authority`) creee au
premier demarrage et persistee dans le volume `caddy_data_dev`. Le travail
consiste seulement a resoudre les domaines vers `127.0.0.1` et a faire confiance
a cette racine.

### 1. Tout configurer en une commande

```bash
make dev            # la stack doit tourner (la CA est generee par le conteneur)
make dev-https      # /etc/hosts + approbation de la CA (mot de passe admin demande)
make dev-https-check
```

`make dev-https` est **idempotent** : il n'ajoute a `/etc/hosts` que les domaines
manquants et ne reinstalle pas une CA deja approuvee. Les domaines traites sont
lus dans `Caddyfile.dev`, donc ajouter un site au proxy suffit a le couvrir.

| Commande | Role |
|----------|------|
| `make dev-https` | Enchaine `dev-https-hosts` + `dev-https-trust`. |
| `make dev-https-hosts` | Ajoute les domaines manquants a `/etc/hosts`. |
| `make dev-https-trust` | Extrait la racine CA du conteneur et l'installe dans le magasin systeme (macOS : trousseau Systeme ; Linux : `/usr/local/share/ca-certificates`). |
| `make dev-https-check` | Verifie sans `-k` que la chaine est valide sur chaque domaine. |
| `make dev-https-untrust` | Retire les CA Caddy du magasin systeme. |

> **Apres un `docker compose -f docker-compose.dev.yml down -v`** : le volume
> `caddy_data_dev` disparait, Caddy regenere une CA differente et l'ancienne
> racine approuvee ne vaut plus rien. Lancer `make dev-https-untrust` puis
> `make dev-https` pour repartir propre (sinon les vieilles racines s'accumulent
> dans le trousseau).

**Firefox** utilise son propre magasin de certificats et n'est pas couvert par
ces cibles : importer la racine via *Parametres > Vie privee et securite >
Certificats*. Pour l'obtenir :

```bash
docker compose -f docker-compose.dev.yml cp caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt
```

### 2. Aligner l'URL de base de l'app

L'app doit se savoir servie en `https://badge.local` pour que les liens des
emails et les callbacks NextAuth soient coherents. La valeur committable vit
dans `docker/compose.dev.env` :

```
NEXTAUTH_URL=https://badge.local
```

> Attention : un `.env` present a la racine du projet est charge **apres**
> `docker/compose.dev.env` et **ecrase** cette valeur. Si vous avez un `.env`
> local avec `NEXTAUTH_URL=http://localhost:3000`, mettez-le a jour vers
> `https://badge.local` (ou retirez la ligne) puis recreez le conteneur app :
> `docker compose -f docker-compose.dev.yml up -d --no-deps app`. Ce redemarrage
> invalide les sessions en cours (changement d'origine http -> https).

### Verification

```bash
make dev-https-check   # attendu : une ligne "OK <domaine> (http=308 -> https=200)" par site
```

Une ligne `KO` signifie soit que le domaine n'est pas dans `/etc/hosts`, soit que
la CA approuvee ne correspond plus a celle du conteneur (cas du `down -v`).

Dans le navigateur (apres confiance CA) : `https://badge.local` affiche le
cadenas sans avertissement. Les liens captures dans Mailpit
(`https://mail.badge.local`) commencent par `https://badge.local`.

## Stockage S3 : RustFS

Le dev, la CI, la preprod et la prod utilisent [RustFS](https://github.com/rustfs/rustfs)
(Apache-2.0), image `rustfs/rustfs` au tag fige `1.0.1-preview.16`. MinIO n'est plus
distribue : images retirees de Docker Hub puis de quay.io, binaires `dl.min.io` en 410,
depot archive.

En prod/preprod, le service `rustfs` (conteneurs `badge-rustfs` / `badge-rustfs-preprod`,
volumes `rustfs_data` / `rustfs_data_preprod`) lit `RUSTFS_ACCESS_KEY` /
`RUSTFS_SECRET_KEY` dans `.env.production` / `.env.preprod` ; l'app y lit
`S3_ENDPOINT` et `S3_ACCESS_KEY` / `S3_SECRET_KEY` (memes valeurs). `S3_ENDPOINT` vise le
`container_name` (`http://badge-rustfs:9000` / `http://badge-rustfs-preprod:9000`) : l'alias
`rustfs` existe dans les deux stacks sur le reseau partage `badge_web` et serait ambigu.
Les anciennes variables `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` ne servent plus. La
console est servie par Caddy sur `s3.badge.bj` / `preprod.s3.badge.bj`
(`/rustfs/console/`). Les volumes MinIO n'etant pas repris, les anciens volumes
`minio_data*` peuvent etre supprimes une fois la bascule validee.

`storage.ts` ne change pas : RustFS couvre les commandes S3 utilisees (Put/Get/Delete,
ListObjectsV2, DeleteObjects, Head/CreateBucket, `forcePathStyle`). Le bucket `badge-dev`
est cree au premier upload.

> **Poste existant** : l'ancien volume `minio_data_dev` n'est pas repris. Les fichiers
> uploades en dev avant la bascule sont perdus pour l'app (la base peut encore y faire
> reference) : repartir d'une base propre avec `make db-seed`. Une fois rassure, le
> volume orphelin se supprime avec `docker volume rm badge_minio_data_dev`.

## Paiements FedaPay (dev)

Les abonnements se paient via FedaPay (voir [`features/paiements-fedapay.md`](features/paiements-fedapay.md)). La configuration se fait par variables d'environnement (`.env.example`).

1. Creer un compte **sandbox** sur FedaPay et recuperer la **cle secrete** sandbox (`sk_sandbox_...`).
2. Renseigner dans `.env` : `FEDAPAY_ENVIRONMENT=sandbox`, `FEDAPAY_SECRET_KEY` (cle secrete) et `FEDAPAY_WEBHOOK_SECRET` (secret du webhook, etape 3), puis redemarrer `app` et `worker` (`make dev`). Ces secrets ne sont ni en base ni dans une reponse API.
3. Declarer le webhook dans le tableau de bord FedaPay avec l'URL `${NEXTAUTH_URL}/api/webhooks/fedapay`, evenements `transaction.*`, et copier son secret dans `FEDAPAY_WEBHOOK_SECRET`.
4. FedaPay doit joindre l'app : exposer le port via un tunnel (ex. `cloudflared tunnel --url http://localhost:3785`), mettre l'URL du tunnel dans `NEXTAUTH_URL` puis redemarrer `app`. Sans tunnel, le paiement reste confirme par la page de retour, et le webhook peut etre rejoue a la main depuis le tableau de bord FedaPay.
5. Donner un `price` a un plan dans `/platform/plans`, puis payer depuis `/org/[orgId]/subscription` avec un compte `OWNER` (numeros de test de la sandbox FedaPay).

Rappels et paiements orphelins sont traites par le conteneur `worker` : le relancer apres modification de `endDate` pour tester sans attendre l'heure suivante.

## Tests

Toutes les commandes tournent dans le conteneur dev (`make dev` prealable).

| Commande | Description |
|----------|-------------|
| `make test [FILE=chemin]` | Suite Vitest complete (unitaire lib + integration API), ou un seul fichier, sur la **base de test** `badge_test` et le bucket `badge-test` (jamais la base de dev). |
| `make test-db` | Cree la base de test et applique les migrations (`prisma migrate deploy`, comme en CI) ; une base creee par l'ancien `db push` est recreee ; appele par `make test`, `test-unit` et `test-coverage`. |
| `make test-unit` | Sous-ensemble unitaire cible sur `src/lib`. |
| `make test-coverage` | Vitest + rapport de couverture V8. **Seuils 100%** (lignes/branches/fonctions/statements) sur `src/lib/**` et `src/app/api/**` = gate (`vitest.config.ts`). |
| `make test-e2e [FILE=chemin]` | Playwright (chromium systeme) dans le conteneur, contre `http://localhost:3000`. Le worker doit tourner (les specs qui lisent Mailpit en dependent). |
| `make test-e2e-ui` | Playwright mode UI depuis l'hote (fenetre Electron ; app sur `localhost:3785`). |
| `make test-all` | `lint` + `typecheck` + `test` + `test-e2e`, s'arrete au premier echec. |
| `make db-migrate` (alias `make db-push`) | Applique les migrations a la base de dev ou d'agent par `scripts/db/migrer.sh` ; relance le worker. |
| `make migration NOM=<nom>` | Ecrit `prisma/migrations/<horodatage>_<nom>/migration.sql` (diff entre les migrations et `schema.prisma`, via la base fantome) a relire. |
| `make migrations-check` | Echoue si `schema.prisma` et `prisma/migrations` divergent. |
| `make shadow-db` | Cree la base fantome `<base>_shadow` (`badge_shadow`) si absente. |
| `make db-reset` | Remise a zero de la base de dev par `prisma migrate reset` puis seed (destructif). |
| `make ci` | Memes checks que la CI GitHub : `db-migrate` + `lint` + `typecheck` + `test-coverage` (seuils 100 %) + `test-e2e`. |

> **Worker d'emails** (spec 23) : les emails passent par une queue MySQL traitee par le service
> `worker`. Variables `JOB_POLL_INTERVAL_MS` (defaut 2000, 500 en dev) et
> `JOB_EMAIL_CONCURRENCY` (defaut 5). Diagnostic :
> `docker compose -f docker-compose.dev.yml logs -f worker`. `make db-migrate` (ou `make db-push`) relance le
> worker (il a son propre client Prisma). Voir `docs/v4/features/queue-emails.md`.

> **Base de test** : Vitest tourne sur `<base de dev>_test` (`badge_test`), que
> `src/test-setup.ts` vide avant chaque test ; la base de dev n'est plus touchee et le
> worker n'est plus arrete. Un garde-fou (`src/test-guard.ts`) refuse toute base dont le nom
> ne finit pas par `_test` : lancer Vitest a la main sur la base de dev echoue. Les nouveaux
> tests preparent leurs donnees avec `src/test/factories.ts` (`@faker-js/faker`, vraie base,
> pas de mock de Prisma) ; regles completes : `CLAUDE.md`, « Regles de test ». Les tests e2e
> tournent contre l'app (base de dev) avec leurs propres fixtures (`e2e/helpers/`).

> **Templates de badge** (v4, plan 12) : `make db-seed` installe aussi les modeles de
> badge livres avec l'application, depuis `prisma/badge-templates/`. Sans lui, aucun
> badge n'est imprimable et `resolveTemplate` echoue explicitement. `make
> validate-badge-templates` verifie qu'aucune reference n'est orpheline, que chaque
> template installe est au format v3 (le moteur ne sait plus rendre du v1 ; une ligne v2
> est lue en memoire) et que ses
> liaisons de variables sont completes ; `make migrate-badge-template-refs` convertit
> les anciennes references texte d'une base anterieure au plan 12 (inutile sur une
> base neuve).

| Commande | Description |
|----------|-------------|
| `make migrate-installed-templates [ARGS=--apply]` | Migre les templates installes (formats v1 et v2) vers le format 3 et genere leur epreuve `proof.png` par le service de rendu (dry-run par defaut ; une ligne sautee n'ecrit rien) |

Voir `docs/v4/features/templates-badges.md` pour le format du manifeste.

> **Release du moteur 2.0.0 — ordre de deploiement.** Une ligne au format 2 s'imprime
> (migration en memoire), une ligne au format 1 est refusee (message qui nomme
> `make migrate-installed-templates`). Procedure complete (sauvegarde, service de rendu,
> `verify-engine`, deploiement, migration, verification, retour arriere) : `DEPLOYMENT.md`,
> « Moteur 2.0.0 : service de rendu ». Cibles `-preprod` / `-prod` : `make
> migrate-installed-templates-prod` (conteneur `tools`, qui contient `scripts/`, `src/` et
> `tsx`), `make validate-badge-templates-prod`. Detail :
> `docs/v4/features/templates-badges.md`, « Migration d'une base anterieure ».

**Pre-requis Playwright / RustFS** : le chromium systeme est installe dans le conteneur
`app` (cf. commentaire de la cible `test-e2e` dans le `Makefile`) ; le stockage objet
(RustFS) doit tourner (`make dev` le demarre) pour les tests d'upload.

## Changer le schema

1. Modifier `prisma/schema.prisma`.
2. `make migration NOM=<nom>` ecrit la migration dans `prisma/migrations/`.
3. Relire le SQL et le completer si des donnees doivent etre migrees.
4. `make db-migrate`, puis `make migrations-check` (doit etre vert).
5. Commiter ensemble le schema et la migration.

Ne jamais editer une migration deja fusionnee. Une base creee par l'ancien `db push` est marquee
appliquee sans perte au premier `make db-migrate` (voir `DEPLOYMENT.md`).

## Stacks d'agents

Pour paralleliser le travail de sous-agents, chacun dispose d'un worktree et d'une **stack
legere** : `app`, `worker` et `agent-mailpit` lui sont propres (profil `complet`) ; MySQL,
RustFS, le renderer et le FTP de test sont ceux de la stack principale, qui doit tourner (`make dev`). Le
moteur est celui du plugin devteam (`scripts/devteam/**`, `make/devteam-agent.mk` : fichiers
du kit, jamais modifies a la main) ; les valeurs de Badge sont dans `devteam.agent.conf` et
`scripts/devteam-adaptateurs/`.

| Commande | Description |
|----------|-------------|
| `make agent-up LOT=<lot> PROFIL=complet BASE=<branche>` | Cree le worktree `../badge-wt-<lot>` sur la branche `<BASE>-<lot>`, reserve les ressources du lot et demarre le projet Compose `badge-ag-<lot>` (idempotent). Refuse (code 75, « pas de place ») si le budget machine est atteint : reessayer plus tard |
| `make agent-down LOT=<lot>` | Supprime les conteneurs de l'agent et leurs volumes anonymes (`compose down -v`) et libere ses ports. Conserve le worktree, la branche, les bases et le fichier `.agent.env` |
| `make agent-status` | Lots actifs, budget memoire total, utilise et libre |
| `make db-drop-agent LOT=<lot>` | Supprime les bases `badge_<lot>`, `badge_<lot>_test` et la base fantome `badge_<lot>_shadow` (destructif, apres fusion du lot ; `<lot>` en minuscules, chiffres et tirets, les tirets devenant `_` dans le nom de base) |

**Configuration.** `devteam.agent.conf` (racine) liste les profils et leurs services, les
fichiers Compose (`docker-compose.dev.yml` + `docker-compose.agent.yml`), les services de la
stack principale requis et les ressources isolees par lot. Il est aussi le seul endroit du
budget memoire (cout d'un agent, stack principale, marge, plafond d'agents) : ne pas recopier
ces chiffres dans la documentation. Un seul `make e2e` complet a la fois (jeton e2e : 1) :
son surcout est reserve une fois dans la marge, pas par agent.

**Ressources par lot** (`DEVTEAM_RESSOURCES`, un adaptateur par type dans
`scripts/devteam-adaptateurs/`) :

| Adaptateur | Effet |
|------------|-------|
| `mysql:badge_{lot}` | Cree la base `badge_<lot>` (les tirets du lot deviennent `_`) ; refuse `badge` et tout nom en `_test` |
| `port:3790-3799` | Reserve un port libre de la plage pour l'app de l'agent, publie sur `127.0.0.1` |
| `plafond:<n>` (valeur dans `devteam.agent.conf`) | Nombre maximal d'environnements d'agent simultanes |
| `envfile:.env` | `app` et `worker` de l'agent lisent le `.env` du depot principal (le worktree n'a pas le sien) |

Les adaptateurs ecrivent le fichier `.agent.env` du worktree (non versionne), lu par le
`Makefile` : des qu'il definit `AGENT_LOT`, `DEV_COMPOSE`, `DB_HOST` et `S3_TEST_BUCKET`
visent la stack de l'agent. Dans le worktree, toutes les commandes `make` travaillent donc sur
la base `badge_<lot>`, les tests sur `badge_<lot>_test` et le bucket `badge-<lot>-test`.

**Base fantome.** Chaque lot dispose aussi de `badge_<lot>_shadow` (creee par `make shadow-db`), utilisee par
`make migration` et `make migrations-check` ; l'adaptateur `mysql` refuse les noms en `_shadow`.

**Garde-fou par lot.** Avec `AGENT_LOT`, `src/test-guard.ts` n'accepte que la base
`badge_<lot>_test` : ni `badge`, ni `badge_test`, ni la base d'un autre lot.

**Demarrage de l'agent.** La base du lot est creee vide : au demarrage, `app` applique les migrations
(`scripts/db/migrer.sh`) avant de lancer le serveur de dev, et `worker` attend que `app` soit
sain. Le premier `agent-up` d'un lot prend donc une trentaine de secondes. L'agent ne rejoint
pas le reseau par defaut de la stack principale (le Caddy principal y resout `app`) : MySQL et
RustFS sont joints par `host.docker.internal`, le renderer par le reseau `badge_rendu`, le FTP de test par le reseau interne `badge_sauvegardes` (partage : un dossier distant par agent, `/badge-<lot>`). Images
`badge-app` et `badge-worker` reutilisees (construites par la stack principale), `NPM_TOKEN`
requis dans `.env`.

**Apres une modification de `docker-compose.agent.yml`**, `agent-up` ne recree pas les
conteneurs d'un lot deja actif (il refuse : lot deja actif). Faire `make agent-down LOT=<lot>`
puis `make agent-up LOT=<lot> PROFIL=complet BASE=<branche>` : le worktree et les bases sont
conserves, seuls les conteneurs sont recrees.

**Nettoyage d'un lot termine** (manuel, apres fusion, avec accord) : `make agent-down`, puis
`make db-drop-agent LOT=<lot>` (bases), `git worktree remove ../badge-wt-<lot>` et
`git branch -d <BASE>-<lot>`. Les buckets RustFS `badge-<lot>` et `badge-<lot>-test` ne sont supprimes
par aucune cible : a retirer depuis la console RustFS. `make db-drop-agent` accepte les lots a tiret
(`2a-b` supprime `badge_2a_b` et `badge_2a_b_test`).

## Jeton du registre

Le moteur de rendu est le package `@tigamadou/pdf-engine`, publié depuis pdfStudio sur GitHub Packages. Monter de version : `yarn add @tigamadou/pdf-engine@<version>`, puis `make verify-engine` (voir « Monter de version le moteur »).

Le package est privé : l'installation exige un jeton GitHub (classic) de portée
`read:packages`, lu par `.npmrc` dans la variable `NPM_TOKEN`. Il n'est jamais écrit dans
un fichier versionné. Trois emplacements :

1. **Poste local** : `NPM_TOKEN=...` dans le `.env` du dépôt (gitignoré) ; Compose le
   transmet au build de `Dockerfile.dev` (secret de build) et au conteneur.
2. **CI** : secret de dépôt GitHub `NPM_TOKEN` (Settings > Secrets and variables > Actions).
   Les pull requests venant d'un fork ne reçoivent pas ce secret : leur installation
   échoue en 401.
3. **Serveur** : dans le `.env` du dossier de déploiement (celui qui contient le
   `docker-compose.yml`), lu par Compose pour l'interpolation, ou dans l'environnement du
   shell. Jamais dans `.env.production` / `.env.preprod` : ces fichiers sont copiés dans
   une couche de l'image du builder et y laisseraient le jeton.

## Integration continue (GitHub Actions)

Le workflow `.github/workflows/ci.yml` s'execute sur chaque **push** vers `development`, sur toute **pull
request** et a la demande (`workflow_dispatch`). Un job **selection** ouvre le workflow : il lit les fichiers
modifies par rapport a la branche cible (`scripts/ci/selection-tests.sh`, spec 44) et decide ce que lancent les
cinq jobs paralleles bloquants :

1. **lint** — `yarn lint` (ESLint, 0 erreur ; warnings au niveau baseline toleres).
2. **typecheck** — `yarn tsc --noEmit`.
3. **migrations-check** — service MySQL 8, `make migrations-check` : echoue si `schema.prisma` a change sans migration (les migrations sont rejouees dans une base fantome puis comparees au schema).
4. **unit-integration** — service MySQL 8, `prisma migrate deploy`, Vitest (les seuils 100% font gate). Le service de rendu y est remplace par un faux exporteur (`src/test-setup.ts`) : aucune image Chromium.
5. **e2e** — services MySQL + Mailpit + RustFS + `renderer` (`ghcr.io/tigamadou/pdf-engine-renderer`, port 3100, `RENDERER_URL=http://127.0.0.1:3100`) + `ftp` (`delfer/alpine-ftp-server`, hote `ftp` resolu par `/etc/hosts`, port 21, `badge` / `badge`, comme en dev ; client `mysqldump` garanti sur le runner), `prisma db seed`, build Next + `yarn start`, Playwright (rapport uploade en artefact si echec).

### Passage complet ou cible

- **Complet** (`yarn vitest run --coverage`, `yarn playwright test`) : push sur `development` (apres fusion), PR
  vers `main`, lancement manuel, PR portant le label **`ci:complet`**, ou PR qui touche un fichier transversal
  (`prisma/schema.prisma`, `prisma/seed/**`, `package.json`, `yarn.lock`, configs Vitest/Playwright/TypeScript/Next,
  `src/test-setup.ts`, `src/test/**`, `e2e/helpers/**`, `e2e/fixtures/**`, `.github/workflows/**`, `Dockerfile*`,
  `docker-compose*.yml`, `docker/**`, ou une page hors de la table du script). Poser ou retirer le label relance la CI. Les autres labels
  (`etat:*`, `revue:ok`...) ne relancent rien : `ci-ok` reprend le dernier resultat du meme commit.
- **Cible** (les autres PR, vers `development` ou `feature/<slug>`) : `yarn vitest related --run <fichiers modifies>`,
  avec couverture a 100 % mesuree sur les seuls fichiers modifies de `src/lib/**` et `src/app/api/**` ; e2e limite aux
  dossiers de la zone touchee (`e2e/event/`, `e2e/org/`, `e2e/platform/`, `e2e/public/`, plus `e2e/transverse/` des
  qu'une page change), a la spec `page-docs` pour une doc de page, aux specs modifiees pour un changement d'e2e, et
  complet si `src/components/**`, le layout, le middleware ou `globals.css` changent. Une PR de documentation seule
  ne lance rien (lint, Vitest et e2e sautes).
- **Reprise** : une PR dont le code a deja passe un run complet vert ne relance aucun job (cas type : la PR
  `development` -> `main` d'une release, dont le commit de tete a deja ete teste au push sur `development`). Il faut
  que l'arbre de fusion de la PR soit identique a celui de son commit de tete, et que ce commit ait un run vert lance
  par un push ou a la main. Le label **`ci:complet`** force un vrai passage.
- Un job saute par la selection compte comme reussi ; le job agregateur **`ci-ok`** echoue si `selection` ou un
  autre job echoue ou est annule.

En local, la meme logique est exposee par `make coverage-diff BASE=<branche>` (Vitest cible + couverture des fichiers
modifies) et `make e2e-cible BASE=<branche>` (e2e choisis par le diff). Une nouvelle zone de pages hors table passe
la CI en complet : ajouter sa ligne dans `scripts/ci/selection-tests.sh` (et son cas dans
`scripts/__tests__/selection-tests.test.ts`).

> Le job **e2e** reste rouge tant que la couverture E2E (Phase 3 du plan
> `v4-02`) n'est pas verte. Ne l'ajouter aux checks **requis** qu'une fois la
> suite Playwright stabilisee.

### Protection de branche (action manuelle GitHub)

Regles sur `development` et `main` (**Settings > Branches**, ou `gh api` par l'administrateur du depot) :

- **Require a pull request before merging** (interdit le push direct).
- **Require status checks to pass before merging** avec un seul check requis : `ci-ok`, le job
  agregateur de `ci.yml` qui n'est vert que si `selection` a reussi et si `lint`, `typecheck`, `unit-integration` et `e2e` ont reussi ou ete sautes par la selection.
- **Require branches to be up to date before merging**.

> Le workflow ne peut pas activer ces regles lui-meme : c'est une operation de l'administrateur du depot.
