---
route: /platform/pages
title: Pages publiques
audience: staff
access: site_pages.read
sources:
  - src/app/platform/page-guard.ts
  - src/app/platform/pages/page.tsx
  - src/components/staff/site-pages/SitePagesTable.tsx
  - src/components/ui/Feedback.tsx
  - src/components/ui/Icon.tsx
sourceHash: sha256:e88733a1af9b35cf48f8858b8d587d7484a6daeec894ed3ebd65fddcd2c72150
updatedAt: 2026-12-07
---

## À quoi sert cet écran

Cet écran liste les dix pages du site public (Accueil, Fonctionnalités, Tarifs, À propos, Contact, Mentions légales, Confidentialité, Cookies, Conditions générales et Conditions de service) et montre comment chacune apparaît dans les moteurs de recherche et lors d'un partage de lien. Pour changer le titre, la description, l'image de partage ou l'indexation d'une page, utilisez le lien **Modifier** de sa ligne. Les cinq pages légales (Mentions légales, Confidentialité, Cookies, Conditions générales et Conditions de service) ont en plus un onglet « Contenu » dans leur détail, pour rédiger et publier leur texte.

## Le tableau

Colonnes :
- **Page** et **Chemin** : le nom de la page et son adresse sur le site.
- **Titre** : le titre effectivement utilisé. Tant que vous n'avez rien saisi, c'est le titre par défaut de la page.
- **Indexation** : « Indexée » ou « Non indexée » selon la case « Ne pas indexer cette page » de la page. Sur un environnement qui n'est pas la production, toutes les pages affichent « Fermée hors production ».
- **Contenu** : pour une page légale, la version en vigueur (« Version 2 ») et, s'il y en a une, la version programmée (« Version 3 à venir ») ; « — » pour les autres pages.
- **Dernière modification** : date et heure de la dernière modification, ou « Jamais » si la page n'a pas été personnalisée.
- **Modifier** : ouvre le détail de la page (onglet « Référencement » ; les pages légales ont aussi l'onglet « Contenu »).

Sur un écran étroit, chaque page s'affiche sous forme de carte avec les mêmes informations.

## Environnements autres que la production

Hors production, un message rappelle que l'indexation est fermée : les moteurs de recherche n'indexent rien, quels que soient les réglages des pages. Les réglages restent enregistrés et prennent effet en production.

## Questions fréquentes

**Pourquoi ma page n'apparaît-elle pas dans Google ?** Vérifiez d'abord que vous êtes bien sur l'environnement de production : ailleurs, l'indexation est toujours fermée. Vérifiez ensuite que la case « Ne pas indexer cette page » est décochée. Même ainsi, les moteurs de recherche mettent parfois plusieurs jours à tenir compte d'un changement.
