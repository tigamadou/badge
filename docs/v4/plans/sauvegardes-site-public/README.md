# Mission `sauvegardes-site-public` : sauvegardes, planches groupées, site public et maintenance

Spec : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section 9 : organisation ;
9.5 : arbitrages de la relecture croisée, qui font autorité).
Branche de mission : `feature/sauvegardes-site-public` (depuis `development`). Profil de tous les lots : `complet`.

## Graphe

```
socle ──┬──> panneau-docs
        ├──> maintenance
        ├──> pages-seo            (attend aussi site-public)
        └──> sauvegardes-reglages (attend aussi sauvegardes-infra) ──> sauvegardes-execution ──> sauvegardes-ecran
site-public ──────> pages-seo
sauvegardes-infra ─> sauvegardes-reglages
planches-groupees   (aucune dépendance)
pages-erreur        (aucune dépendance)
pages-seo ────────> televersements-mime (lot correctif ajouté en cours de mission, issue #106)
```

## Tableau de bord

| N° | Lot | Plan | Dépend de | Issue | PR | État |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `socle` | [1-socle.md](1-socle.md) | — | | | à faire |
| 2 | `site-public` | [2-site-public.md](2-site-public.md) | — | | | à faire |
| 3 | `sauvegardes-infra` | [3-sauvegardes-infra.md](3-sauvegardes-infra.md) | — | | | à faire |
| 4 | `planches-groupees` | [4-planches-groupees.md](4-planches-groupees.md) | — | | | à faire |
| 5 | `pages-erreur` | [5-pages-erreur.md](5-pages-erreur.md) | — | | | à faire |
| 6 | `panneau-docs` | [6-panneau-docs.md](6-panneau-docs.md) | socle | | | à faire |
| 7 | `maintenance` | [7-maintenance.md](7-maintenance.md) | socle | | | à faire |
| 8 | `pages-seo` | [8-pages-seo.md](8-pages-seo.md) | socle, site-public | | | à faire |
| 9 | `sauvegardes-reglages` | [9-sauvegardes-reglages.md](9-sauvegardes-reglages.md) | socle, sauvegardes-infra | | | à faire |
| 10 | `sauvegardes-execution` | [10-sauvegardes-execution.md](10-sauvegardes-execution.md) | sauvegardes-reglages | | | à faire |
| 11 | `sauvegardes-ecran` | [11-sauvegardes-ecran.md](11-sauvegardes-ecran.md) | sauvegardes-execution | | | à faire |
| 12 | `televersements-mime` | [12-televersements-mime.md](12-televersements-mime.md) | pages-seo | | | à faire |

## Points hors agents

- Après la fusion de `sauvegardes-infra` : `make dev-build` puis `make dev` depuis le dépôt principal (geste du
  développeur), avant de lancer les lots 9 à 11.
- Fin de mission : issue de correctif pour retirer trois clés de `DYNAMIC_KEYS` (spec 9.5).

PR finale vers `development`, jamais fusionnée par un agent.
