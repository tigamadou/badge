# Mission `migrations-e2e` : migrations Prisma versionnées et e2e stables

Spec : `docs/v4/specs/2026-12-03-45-v4-migrations-prisma-et-e2e-stables.md` (section 9 : organisation).
Branche de mission : `feature/migrations-e2e` (depuis `development`). Profil de tous les lots : `complet`.

## Graphe

```
traces-ci ──┬──> recadrage
            ├──> pagination
            └──┐
migrations-socle ──┬──> migrations-dev
                   ├──> migrations-deploiement
                   └──> migrations-ci  (attend aussi traces-ci)
```

## Tableau de bord

| N° | Lot | Plan | Dépend de | Issue | PR | État |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `traces-ci` | [1-traces-ci.md](1-traces-ci.md) | — | | #35 | | à faire |
| 2 | `migrations-socle` | [2-migrations-socle.md](2-migrations-socle.md) | — | | #36 | | à faire |
| 3 | `recadrage` | [3-recadrage.md](3-recadrage.md) | traces-ci | | #37 | | à faire |
| 4 | `pagination` | [4-pagination.md](4-pagination.md) | traces-ci | | #38 | | à faire |
| 5 | `migrations-dev` | [5-migrations-dev.md](5-migrations-dev.md) | migrations-socle | | #39 | | à faire |
| 6 | `migrations-deploiement` | [6-migrations-deploiement.md](6-migrations-deploiement.md) | migrations-socle | | #40 | | à faire |
| 7 | `migrations-ci` | [7-migrations-ci.md](7-migrations-ci.md) | migrations-socle, traces-ci | | #41 | | à faire |

PR finale vers `development`, jamais fusionnée par un agent.
