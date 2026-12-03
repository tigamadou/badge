#!/bin/sh
# Sequence de deploiement executee SUR LE SERVEUR par le workflow GitHub (spec 41).
# Jamais copiee sur le serveur : le workflow l'envoie sur l'entree standard de SSH :
#   ssh <hote> 'sh -s <prod|preprod> <tag>' < scripts/deploy/remote-deploy.sh
#
# Le workflow a depose au prealable, dans ~/<env>/badge/, des fichiers en `.new`
# (compose, fichier d'environnement et, en prod, Caddyfile). Deux phases :
#   1. preparation (sauvegarde, pull, validation du Caddyfile) : un echec laisse les
#      fichiers en service strictement inchanges ;
#   2. bascule : installation des fichiers, demarrage de toute la stack ; en prod, un
#      echec du demarrage remet automatiquement la version precedente.
# La base n'est jamais restauree automatiquement.
set -eu
umask 077

ENV=${1:-}
TAG=${2:-}

case "$ENV" in
  prod) PROJECT=badge; COMPOSE=docker-compose.yml; ENVFILE=.env.production ;;
  preprod) PROJECT=badge-preprod; COMPOSE=docker-compose.preprod.yml; ENVFILE=.env.preprod ;;
  *) echo "ERREUR : environnement inconnu ($ENV), attendu prod ou preprod." >&2; exit 1 ;;
esac
case "$TAG" in
  '' | *[!A-Za-z0-9._-]*) echo "ERREUR : tag invalide ($TAG)." >&2; exit 1 ;;
esac

cd "$HOME/$ENV/badge"
for f in "$COMPOSE.new" "$ENVFILE.new"; do
  [ -f "$f" ] || { echo "ERREUR : $f absent, rien n'a ete modifie." >&2; exit 1; }
done
chmod 600 "$ENVFILE.new"
if [ "$ENV" = "prod" ] && [ ! -f Caddyfile.new ]; then
  echo "ERREUR : Caddyfile.new absent, rien n'a ete modifie." >&2
  exit 1
fi

export BADGE_TAG="$TAG"
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT

dc() { docker compose -p "$PROJECT" -f "$COMPOSE" "$@"; }

echo "Deploiement de $TAG en $ENV..."

# ---------- 1. Preparation : aucun fichier en service n'est modifie ----------

# 1a. Sauvegarde de la base de prod si elle tourne (absente au premier lancement).
if [ "$ENV" = "prod" ] && docker ps --format '{{.Names}}' | grep -qx badge-db; then
  echo "Sauvegarde de la base..."
  if ! docker exec badge-db sh -c 'mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers badge' > "$STAGE/dump.sql"; then
    echo "ERREUR : la sauvegarde de la base a echoue, rien n'a ete modifie." >&2
    exit 1
  fi
  mkdir -p -m 700 backups
  gzip -c "$STAGE/dump.sql" > "backups/pre-deploy-$TAG-$(date +%Y%m%d-%H%M%S).sql.gz"
  # 7 dernieres sauvegardes conservees.
  ls -1t backups/pre-deploy-*.sql.gz | tail -n +8 | while read -r old; do rm -f "$old"; done
fi

# 1b. Images du nouveau tag, a partir des fichiers .new copies a part : le compose
# en service et son fichier d'environnement ne sont pas touches.
cp "$COMPOSE.new" "$STAGE/$COMPOSE"
cp "$ENVFILE.new" "$STAGE/$ENVFILE"
if ! docker compose -p "$PROJECT" --project-directory "$STAGE" -f "$STAGE/$COMPOSE" pull; then
  echo "ERREUR : le telechargement des images a echoue, rien n'a ete modifie." >&2
  exit 1
fi

# 1c. Validation du Caddyfile (prod).
if [ "$ENV" = "prod" ]; then
  if ! docker run --rm -i caddy:2-alpine caddy validate --adapter caddyfile --config /dev/stdin < Caddyfile.new; then
    echo "ERREUR : Caddyfile.new invalide, rien n'a ete modifie." >&2
    exit 1
  fi
fi

# ---------- 2. Bascule ----------

PREV_TAG=$(cat .deployed-tag 2>/dev/null || true)
[ -f "$COMPOSE" ] && cp -p "$COMPOSE" "$COMPOSE.prev"
[ -f "$ENVFILE" ] && cp -p "$ENVFILE" "$ENVFILE.prev"
mv "$COMPOSE.new" "$COMPOSE"
mv "$ENVFILE.new" "$ENVFILE"
chmod 600 "$ENVFILE"
# Serveur neuf : le Caddyfile doit exister avant le demarrage (montage d'un fichier).
if [ "$ENV" = "prod" ] && [ ! -f Caddyfile ]; then
  cp Caddyfile.new Caddyfile
fi

# Preprod : base remise a zero puis remplie, app et worker arretes pendant l'operation.
if [ "$ENV" = "preprod" ]; then
  echo "Rechargement de la preprod avec la demo..."
  dc stop app worker
  if ! dc run --rm seed-demo; then
    echo "ERREUR : seed-demo a echoue sur $ENV. app et worker restent arretes." >&2
    echo "Corriger la cause puis relancer le deploiement (workflow_dispatch, tag $TAG)." >&2
    exit 1
  fi
fi

if ! dc up -d --wait --wait-timeout 300 --remove-orphans; then
  echo "ERREUR : le demarrage de $TAG a echoue en $ENV." >&2
  dc ps -a || true
  dc logs --tail 100 || true
  if [ "$ENV" = "prod" ] && [ -n "$PREV_TAG" ] && [ -f "$COMPOSE.prev" ] && [ -f "$ENVFILE.prev" ]; then
    echo "Retour automatique a $PREV_TAG..." >&2
    cp -p "$COMPOSE.prev" "$COMPOSE"
    cp -p "$ENVFILE.prev" "$ENVFILE"
    export BADGE_TAG="$PREV_TAG"
    if dc up -d --wait --wait-timeout 300 --remove-orphans; then
      echo "Retour a $PREV_TAG effectue. La base n'a pas ete restauree (voir DEPLOYMENT.md)." >&2
    else
      echo "ERREUR : le retour a $PREV_TAG a aussi echoue. Intervention manuelle (DEPLOYMENT.md)." >&2
    fi
  fi
  exit 1
fi
printf '%s\n' "$TAG" > .deployed-tag

# Migration des roles : idempotente. En echec, l'app se rabat sur les colonnes d'enum.
if ! dc run --rm tools yarn tsx scripts/migrate-roles.ts; then
  echo "ERREUR : migrate-roles a echoue. $TAG est en service ; relancer le deploiement." >&2
  exit 1
fi

# Caddyfile reecrit SUR PLACE : il est monte seul dans le conteneur, un mv changerait
# l'inode et Caddy garderait l'ancien contenu.
if [ "$ENV" = "prod" ]; then
  cat Caddyfile.new > Caddyfile
  rm -f Caddyfile.new
  if ! docker exec badge-caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile; then
    echo "ERREUR : rechargement de Caddy en echec." >&2
    exit 1
  fi
fi

docker image prune -f
echo "Deploiement de $TAG en $ENV termine."
