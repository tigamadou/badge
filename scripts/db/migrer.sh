#!/bin/sh
# Point d'entrée unique d'application du schéma Prisma à une base MySQL.
# Ne réinitialise jamais une base : classer, refuser, comparer, marquer, déployer.
set -u

cd "$(dirname "$0")/../.." || exit 2

BASE=20261203120000_base
SCHEMA="${MIGRER_SCHEMA:-prisma/schema.prisma}"
PRISMA="${MIGRER_PRISMA:-npx prisma}"
MIGRATIONS="$(dirname "$SCHEMA")/migrations"

info() {
  echo "migrer : $1"
}

erreur() {
  code=$1
  shift
  echo "migrer : $*" >&2
  exit "$code"
}

ETAT_SEUL=0
case "${1:-}" in
  "") ;;
  --etat) ETAT_SEUL=1 ;;
  *) erreur 2 "option inconnue : $1." ;;
esac

[ -n "${DATABASE_URL:-}" ] || erreur 2 "DATABASE_URL est absente."
[ -f "$SCHEMA" ] || erreur 2 "schéma introuvable : $SCHEMA."
[ -f "$MIGRATIONS/$BASE/migration.sql" ] || erreur 2 "migration de base introuvable : $MIGRATIONS/$BASE/migration.sql."

ETAT=$(node scripts/db/etat-base.mjs 2>/dev/null) || erreur 1 "impossible de lire l'état de la base."

if [ "$ETAT_SEUL" = 1 ]; then
  echo "$ETAT"
  exit 0
fi

deployer() {
  $PRISMA migrate deploy --schema "$SCHEMA" || erreur 1 "échec de l'application des migrations."
  info "migrations appliquées."
}

case "$ETAT" in
  vide)
    info "base vide, application des migrations."
    deployer
    ;;
  migree)
    info "base déjà suivie par Prisma, application des migrations en attente."
    deployer
    ;;
  sans-historique)
    info "base existante sans historique de migrations, vérification du schéma avant bascule."
    AUTRES=$(ls -1 "$MIGRATIONS" | grep -v -x -e "$BASE" -e migration_lock.toml | tr '\n' ' ' | sed 's/ $//')
    if [ -n "$AUTRES" ]; then
      erreur 4 "bascule refusée, prisma/migrations contient d'autres migrations que la base ($AUTRES). Aucune modification n'a été faite."
    fi
    $PRISMA migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel "$SCHEMA" --exit-code >/dev/null
    case $? in
      0) ;;
      2) erreur 3 "le schéma de la base diffère de prisma/schema.prisma. Aucune modification n'a été faite ; le développeur doit trancher." ;;
      *) erreur 1 "impossible de comparer le schéma de la base." ;;
    esac
    $PRISMA migrate resolve --applied "$BASE" --schema "$SCHEMA" || erreur 1 "échec du marquage de la migration de base."
    info "schéma conforme, migration de base $BASE marquée appliquée."
    deployer
    ;;
esac
