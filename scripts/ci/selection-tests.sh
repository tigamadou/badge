#!/usr/bin/env bash
# Selection des tests a lancer (spec 44), une seule logique pour la CI et les cibles make.
#
#   scripts/ci/selection-tests.sh [--complet] <base>
#
# Lit `git diff --name-only <base>...HEAD`, applique les regles de la spec (2.1 a 2.3) et ecrit
# sur la sortie standard des lignes `cle=valeur`, utilisables telles quelles dans $GITHUB_OUTPUT :
#   complet=true|false     tout lancer (declencheur transversal, ou --complet demande par l'appelant)
#   lint=true|false        lint, typecheck et docs-check
#   vitest=true|false      Vitest a lancer
#   couverture=<fichiers>  fichiers modifies de src/lib/** et src/app/api/** a couvrir a 100 %
#   sources=<fichiers>     fichiers modifies a passer a `vitest related`
#   e2e=none|complet|<chemins>  specs ou dossiers Playwright (filtres de `playwright test`)
# Les listes sont triees, separees par des espaces. Le workflow decide seul des declencheurs qu'un
# diff ne montre pas (push sur development, PR vers main, label, lancement manuel) et passe --complet.
set -euo pipefail
export LC_ALL=C

complet_force=false
base=""
for arg in "$@"; do
  case "$arg" in
    --complet) complet_force=true ;;
    -*) echo "option inconnue : $arg" >&2; exit 2 ;;
    *) base="$arg" ;;
  esac
done
[ -n "$base" ] || { echo "usage : $0 [--complet] <base>" >&2; exit 2; }

fichiers=$(git diff --no-renames --name-only "$base"...HEAD)

complet=$complet_force
lint=false
vitest=false
e2e_complet=false
couverture=()
sources=()
e2e=()

# Dossiers de src/app dont les pages relevent de e2e/public (spec 2.2, ligne « autres pages »).
# Un dossier absent de cette liste est une zone inconnue : passage complet (spec 3).
est_page_publique() {
  case "$1" in
    "(marketing)"/*|account/*|e/*|forgot-password/*|login/*|register/*|reset-password/*|select/*|setup-password/*|styleguide/*|verify/*|verify-email/*) return 0 ;;
    *) return 1 ;;
  esac
}

# Fichier couvert par la porte de vitest.config.ts : include src/lib/** et src/app/api/**, moins
# ses exclusions et les fichiers de test (pas du code a couvrir).
# Les exclusions sont dupliquees depuis vitest.config.ts ; un test (selection-tests.test.ts) verifie
# qu'elles restent alignees.
est_couvert() {
  case "$1" in
    src/lib/*|src/app/api/*) ;;
    *) return 1 ;;
  esac
  case "$1" in
    *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs) ;;
    *) return 1 ;;
  esac
  case "$1" in
    */__tests__/*|*.test.*|*.spec.*) return 1 ;;
    src/lib/prisma.ts) return 1 ;;
    src/lib/badge-templates/*/types.ts) return 1 ;;
    "src/app/api/auth/[...nextauth]/route.ts") return 1 ;;
  esac
  return 0
}

while IFS= read -r f; do
  [ -n "$f" ] || continue
  existe=false
  git cat-file -e "HEAD:$f" 2>/dev/null && existe=true

  # Fichiers transversaux (2.3) : tout lancer. Teste en premier, avant la regle des docs.
  case "$f" in
    prisma/schema.prisma|prisma/seed/*|prisma/migrations/*|package.json|yarn.lock|vitest.config.ts|playwright.config.ts|\
tsconfig.json|next.config.ts|src/test-setup.ts|src/test-guard.ts|src/test/*|e2e/helpers/*|\
e2e/fixtures/*|.github/workflows/*|Dockerfile*|docker-compose*.yml|docker/*)
      complet=true
      continue
      ;;
  esac

  # Documentation seule : rien a lancer (les docs des pages ont leur ligne plus bas).
  case "$f" in
    src/content/page-docs/*) ;;
    docs/*|*.md) continue ;;
  esac

  lint=true
  vitest_cible=true
  case "$f" in
    src/content/page-docs/*)
      vitest_cible=false
      e2e+=("e2e/transverse/page-docs.spec.ts")
      ;;
    e2e/*.spec.ts)
      vitest_cible=false
      $existe && e2e+=("$f")
      ;;
    src/lib/*|src/app/api/*|src/worker/*) ;;
    src/components/*|src/app/layout.tsx|src/middleware.ts|src/app/globals.css) e2e_complet=true ;;
    src/app/event/*) e2e+=("e2e/event/" "e2e/transverse/") ;;
    src/app/org/*) e2e+=("e2e/org/" "e2e/transverse/") ;;
    src/app/platform/*) e2e+=("e2e/platform/" "e2e/transverse/") ;;
    src/app/__tests__/*|src/app/icon.*) ;;
    src/app/*)
      if est_page_publique "${f#src/app/}"; then
        e2e+=("e2e/public/" "e2e/transverse/")
      else
        # Page hors table : zone inconnue, on ne devine pas.
        complet=true
      fi
      ;;
  esac

  if $vitest_cible; then
    vitest=true
    $existe && sources+=("$f")
  fi
  if $existe && est_couvert "$f"; then
    couverture+=("$f")
  fi
done <<< "$fichiers"

# --coverage.include prend un motif glob : on echappe les metacaracteres pour que les routes
# dynamiques ([orgId], (groupe), [...x]) ne soient pas lues comme des motifs.
echappe_glob() {
  sed 's/[][(){}*?!]/\\&/g'
}

# Ecrit une liste triee, sans doublon, separee par des espaces.
liste() {
  [ "$#" -gt 0 ] || return 0
  printf '%s\n' "$@" | sort -u | paste -sd' ' -
}

if $complet; then
  echo "complet=true"
  echo "lint=true"
  echo "vitest=true"
  echo "couverture="
  echo "sources="
  echo "e2e=complet"
  exit 0
fi

# Le dossier transverse englobe la spec page-docs : inutile de la lister en plus.
e2e_liste=$(liste ${e2e[@]+"${e2e[@]}"})
case " $e2e_liste " in
  *" e2e/transverse/ "*) e2e_liste=$(printf '%s\n' $e2e_liste | grep -vx 'e2e/transverse/page-docs.spec.ts' | paste -sd' ' -) ;;
esac
if $e2e_complet; then
  e2e_valeur=complet
elif [ -n "$e2e_liste" ]; then
  e2e_valeur=$e2e_liste
else
  e2e_valeur=none
fi

echo "complet=false"
echo "lint=$lint"
echo "vitest=$vitest"
echo "couverture=$(liste ${couverture[@]+"${couverture[@]}"} | echappe_glob)"
echo "sources=$(liste ${sources[@]+"${sources[@]}"})"
echo "e2e=$e2e_valeur"
