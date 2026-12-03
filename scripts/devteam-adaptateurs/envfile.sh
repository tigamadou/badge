#!/usr/bin/env bash
# Adaptateur devteam de Badge : fichier d'environnement du depot principal, lu par app et worker de l'agent.
# Ressource : envfile:<fichier> (ex. envfile:.env). Ecrit AGENT_ENV_FILE = chemin absolu du fichier dans le depot
# principal (le worktree n'a pas le .env, non versionne). Le fichier peut ne pas exister (env_file required: false).
set -euo pipefail

action="${1:-}" fichier="${3:-}"

case "$action" in variables | creer | liberer) ;; *) echo "Usage : $0 variables|creer|liberer <lot> <fichier>" >&2; exit 2 ;; esac
[ "$action" = variables ] || exit 0
[[ "$fichier" =~ ^[A-Za-z0-9_.-]+$ ]] || { echo "envfile : nom de fichier invalide « $fichier »" >&2; exit 1; }
commun="$(git rev-parse --path-format=absolute --git-common-dir)" || { echo "envfile : depot git introuvable" >&2; exit 1; }
chemin="$(dirname "$commun")/$fichier"
[[ "$chemin" =~ ^[A-Za-z0-9_.:/@+-]*$ ]] || { echo "envfile : chemin « $chemin » avec des caracteres non supportes dans .agent.env (espaces, accents...)" >&2; exit 1; }
echo "export AGENT_ENV_FILE=$chemin"
