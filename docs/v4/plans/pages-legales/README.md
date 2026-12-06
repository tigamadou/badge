# Mission `pages-legales` — Pages légales éditables et acceptation des conditions

Spec : `docs/v4/specs/2026-12-06-47-v4-pages-legales-editables-et-acceptation.md` (§ 8 « Organisation du travail »,
arbitrages A1–A15). Branche de la mission : `feature/pages-legales`, partie de `development`. Profil : `complet`.

## Graphe

```
socle ──┬── reglages
        ├── publication ─────┐
        ├── pages-publiques ─┴── panel
        └── acceptation ── inscription
```

## Tableau de bord

| # | Lot | Plan | Dépend de | Issue | État |
|---|---|---|---|---|---|
| 0 | socle | [0-socle.md](0-socle.md) | — | à créer | ⬜ |
| 1 | reglages | [1-reglages.md](1-reglages.md) | socle | à créer | ⬜ |
| 2 | publication | [2-publication.md](2-publication.md) | socle | à créer | ⬜ |
| 3 | panel | [3-panel.md](3-panel.md) | publication, pages-publiques | à créer | ⬜ |
| 4 | pages-publiques | [4-pages-publiques.md](4-pages-publiques.md) | socle | à créer | ⬜ |
| 5 | acceptation | [5-acceptation.md](5-acceptation.md) | socle | à créer | ⬜ |
| 6 | inscription | [6-inscription.md](6-inscription.md) | acceptation | à créer | ⬜ |

Après fusion de tous les lots : issue d'intégration (retrait des clés `legal.*` de `DYNAMIC_KEYS`, A12), puis PR
finale vers `development`, jamais fusionnée par un agent.
