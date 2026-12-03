# Spec v4 — Données de référence en production (spec 42)

> **Statut** : validée — 2026-12-03
> **Type** : correctif de déploiement (données initiales)
> **Périmètre** : v4 — `prisma/seed/**`, nouveau `src/lib/reference-data.ts`, service `init` de
> `docker-compose.yml` et `docker-compose.preprod.yml`, `Makefile` (commentaire), `DEPLOYMENT.md`
> **Source** : premier déploiement de prod (`v3.0.0`, 2026-12-03) — test de fumée
> « PlatformSettings singleton » en échec

## Contexte

En prod (et en préprod), le service `init` lance `prisma db push` puis le seed en mode
`super-admin` : il ne crée **que** les rôles système et le premier SUPER_ADMIN. Le `Makefile` le
dit (« Pas de seed de données en production »). Les données de référence créées par le seed
`minimal` n'existent donc pas en prod :

| Donnée | Effet de son absence |
|---|---|
| `PlatformSettings` (ligne `singleton`, SMTP, reCAPTCHA, template par défaut) | `getPlatformSmtp()` et `getPlatformRecaptcha()` lèvent une erreur : **aucun e-mail ne part**, les pages qui lisent le reCAPTCHA échouent |
| Plans par défaut (gratuit, Standard) | pas de plan à attribuer aux organisations |
| Templates de badge de référence | pas de template par défaut pour générer un badge |
| Gabarit d'impression `A3 standard`, accessoires de la boutique | service d'impression vide |
| Motifs de rejet | catalogue vide pour la validation des profils et inscriptions |

La page `/platform/settings` crée une ligne `PlatformSettings` **vide** (SMTP non renseigné) si
on l'ouvre : la prod peut donc déjà avoir une ligne sans SMTP.

Le seed `minimal` ne convient pas tel quel en prod : il **réécrit le SMTP à chaque lancement**
(pensé pour remettre `mailpit` en dev après les essais) et remet un prix au plan Standard s'il
n'en a pas. Lancé à chaque déploiement, il écraserait des réglages faits depuis l'interface.

## Objectif

À chaque démarrage, `init` remplit les données de référence **là où elles sont vides**, sans
**jamais** modifier, recréer ou compléter une donnée déjà présente ni un réglage fait depuis
l'interface. Un premier déploiement
de prod donne une application utilisable : e-mails, plans, template de badge, impression.

## Décisions (validées le 2026-12-03)

1. **Nouveau mode de seed `reference`**, lancé par `init` en prod et en préprod à la place de
   `super-admin`. Il fait : rôles système, `PlatformSettings`, plans, motifs de rejet, gabarit
   d'impression, accessoires, SUPER_ADMIN (règle actuelle de `seedSuperAdmin`), templates de
   badge de référence.
1 bis. **Règle de remplissage (précisée par l'utilisateur le 2026-12-03)** : plans, motifs de
   rejet, gabarits d'impression et accessoires ne sont remplis **que si leur table est vide** ;
   sinon rien n'est créé, modifié ni complété. Un élément supprimé ou renommé depuis l'interface
   ne revient donc jamais. Écarté : création élément par élément (par nom), qui recréait à chaque
   déploiement un élément supprimé. Contrepartie assumée : un élément de référence ajouté au code
   plus tard n'arrive pas dans une table déjà remplie ; il se traite explicitement dans la version
   qui l'apporte (reprise de données) ou depuis l'interface.
1 ter. **Exception — templates de badge de référence** : installés **par famille absente** (règle
   actuelle), car ils font partie de l'application : une nouvelle famille livrée avec une version
   arrive en prod sans intervention, une famille présente n'est jamais réinstallée.
2. **SMTP de la plateforme** : écrit depuis `PLATFORM_SMTP_*` **uniquement si le SMTP n'est pas
   encore configuré** (ligne absente, ou `smtpHost` vide). Une fois configuré, il appartient à
   l'interface (`/platform/settings`) : modifier `PLATFORM_SMTP_*` dans GitHub ne le change plus.
   Écarté : SMTP toujours aligné sur GitHub (l'écran de réglages deviendrait trompeur, ses
   modifications perdues au déploiement suivant).
3. **Plans** : remplis si la table est vide (décision 1 bis), sans renommage de « Gratuit » ni
   correction du prix du Standard (ces deux reprises de données restent au seed `minimal`, propres
   au dev).
4. **Template par défaut** : `PlatformSettings.badgeTemplateId` n'est corrigé que s'il pointe
   vers un template absent (règle actuelle du seed `minimal`).
5. **Code partagé** : la logique et les données de référence passent dans
   `src/lib/reference-data.ts` (`ensureReferenceData(env)`), appelée par le mode `reference` et
   par le seed `minimal`, qui garde ses deux comportements propres au dev (SMTP réécrit,
   SUPER_ADMIN de démo, renommage du plan, prix du Standard). `src/lib/**` est couvert à 100 %.
6. **`init` attend `rustfs` et `renderer` sains** : installer un template de badge envoie ses
   fichiers dans le stockage et produit une épreuve par le service de rendu.
7. **Healthcheck MySQL par TCP** (`mysqladmin ping -h
   127.0.0.1`) dans les deux compose : au premier démarrage d'un volume vide, MySQL fait tourner
   un serveur temporaire joignable seulement par le socket ; le test actuel (`-h localhost`, par
   le socket) le déclare sain trop tôt et `init` échoue (`P1001`, constaté au premier
   déploiement de prod). Sans effet sur les données : le conteneur `badge-db` est recréé une fois
   sur le même volume.

## Conception

- `src/lib/reference-data.ts` :
  - données : plans par défaut, motifs de rejet, gabarit `A3 standard`, accessoires (déplacés de
    `prisma/seed/minimal.ts`) ;
  - `ensureReferenceData(env)` : pour chaque table (plans, motifs, gabarits, accessoires), remplie
    seulement si elle est vide ; journal console de ce qui a été rempli ou laissé ; aucune valeur
    de secret affichée ;
  - `ensurePlatformSettings(env)` : crée la ligne si absente ; renseigne les champs SMTP depuis
    `PLATFORM_SMTP_*` si `smtpHost` est vide ; ne touche ni reCAPTCHA ni template ; ne lève pas
    d'erreur si `PLATFORM_SMTP_*` sont vides (SMTP à configurer depuis l'interface).
- `prisma/seed/run.ts` : mode `reference` = `ensureSystemRoles` → `seedSuperAdmin` →
  `ensureReferenceData` → templates de référence → correction de `badgeTemplateId`. Le mode
  `super-admin` reste (utilisé par d'éventuels scripts) mais n'est plus celui de `init`.
- `prisma/seed/minimal.ts` : appelle `ensureReferenceData`, puis ses étapes propres au dev.
- Compose : `init` → `SEED_MODE=reference` ; `depends_on` `rustfs` et `renderer`
  (`service_healthy`).
- Tests de fumée : inchangés (« PlatformSettings singleton » doit passer après `init`).

## Hors périmètre

Reprise des données de référence modifiées depuis l'interface ; synchronisation du SMTP avec
GitHub après configuration ; seed de démonstration (inchangé, dev et préprod).

## Risques

| Risque | Parade |
|---|---|
| `init` plus long (installation des templates, épreuves) au premier démarrage | `start_period` et `--wait-timeout 300` du déploiement suffisent ; une seule fois par base |
| Échec d'installation d'un template (stockage ou rendu indisponible) | `init` en échec → déploiement en échec et retour arrière (prod) ; dépendances `rustfs` et `renderer` sains |
| Un nom de plan ou de gabarit changé depuis l'interface → recréé au déploiement suivant | Création par nom, comme aujourd'hui ; documenté dans `DEPLOYMENT.md` |

## Critères d'acceptation

1. Sur une base vide, le mode `reference` crée `PlatformSettings` (SMTP depuis
   `PLATFORM_SMTP_*`), les plans, les motifs, le gabarit, les accessoires, le SUPER_ADMIN et les
   templates de référence.
2. Relancé, il ne crée rien et ne modifie rien (test d'idempotence).
3. Une table de référence non vide n'est pas touchée (élément modifié, supprimé ou renommé :
   rien n'est recréé ni complété) ; un SMTP configuré n'est pas touché ; une ligne
   `PlatformSettings` existante sans SMTP reçoit celui de `PLATFORM_SMTP_*`.
4. Le seed `minimal` garde son comportement (tests existants verts).
5. Après déploiement en préprod puis en prod, le test de fumée « PlatformSettings singleton » passe
   et un e-mail part de la prod.
6. `make lint`, `make typecheck`, `make test-coverage` verts ; `DEPLOYMENT.md` à jour.

## Organisation du travail

Un plan séquentiel court, exécuté dans le dossier principal :
[`2026-12-03-2-seed-reference-prod.md`](../plans/2026-12-03-2-seed-reference-prod.md).

## Journal

- 2026-12-03 — Constat au premier déploiement de prod (`v3.0.0`) : base sans données de
  référence. Spec rédigée sur la branche `feat/seed-reference-prod` (partie de `development`).
- 2026-12-03 — Seed `minimal` lancé à la main en prod par l'utilisateur : données de référence
  présentes. Spec validée avec la règle « remplir seulement les tables vides » (décision 1 bis)
  et la décision 7.
