---
route: /platform/pages/[key]
title: Détail d'une page publique
audience: staff
access: site_pages.read
sources:
  - src/app/platform/page-guard.ts
  - src/app/platform/pages/[key]/page.tsx
  - src/components/staff/site-pages/CharCounter.tsx
  - src/components/staff/site-pages/OgImageField.tsx
  - src/components/staff/site-pages/SearchPreview.tsx
  - src/components/staff/site-pages/SitePageForm.tsx
  - src/components/staff/site-pages/actions.ts
  - src/components/ui/Button.tsx
  - src/components/ui/Card.tsx
  - src/components/ui/Feedback.tsx
  - src/components/ui/FormControls.tsx
  - src/components/ui/Icon.tsx
sourceHash: sha256:bdf1f96b6bfdf87388d882e0f034da3110e2991c335b635caec685edeabce069
updatedAt: 2026-12-04
---

## À quoi sert cet écran

Cet écran règle ce que les moteurs de recherche et les réseaux sociaux affichent pour une page du site public : titre, description, image de partage et indexation. Le lien « ← Pages publiques » ramène à la liste. Sans le droit de modifier les pages publiques, vous voyez l'écran en lecture seule : les champs sont désactivés et les boutons d'action n'apparaissent pas.

Sur un environnement qui n'est pas la production, un message rappelle que l'indexation est fermée quels que soient ces réglages.

## L'aperçu

Un aperçu montre l'adresse, le titre et la description tels qu'un moteur de recherche les présenterait. Il suit votre saisie en direct. Si un champ est vide, l'aperçu affiche la valeur par défaut. La description y est coupée à 160 caractères.

## Titre

Texte affiché comme titre dans les résultats de recherche et lors d'un partage. Le champ montre le titre par défaut de la page en grisé tant qu'il est vide. Le compteur indique le nombre de caractères : le repère conseillé est de 60 caractères, au-delà le titre risque d'être tronqué ; le maximum est de 120 caractères. Un titre vide (ou composé d'espaces) remet le titre par défaut : une page n'est jamais publiée sans titre.

## Description

Texte affiché sous le titre. Le champ montre la description par défaut en grisé tant qu'il est vide. Repère conseillé : 160 caractères ; maximum : 320 caractères. Une description vide remet la description par défaut.

## Image de partage

Image affichée lorsque le lien de la page est partagé sur un réseau social ou une messagerie.
- **Téléverser une image** (ou **Remplacer l'image** s'il y en a déjà une) : formats JPEG, PNG ou WebP, 5 Mo maximum. Le format conseillé est 1200 × 630 px. L'ancienne image est supprimée.
- **Retirer l'image** : le partage s'affiche alors sans visuel.

Le téléversement est enregistré tout de suite, sans passer par **Enregistrer**.

## Ne pas indexer cette page

Case désactivée par défaut. Activée, elle demande aux moteurs de recherche de ne pas référencer la page, qui disparaît aussi du plan du site. Sur un environnement qui n'est pas la production, la page est de toute façon fermée aux moteurs.

## Enregistrer et rétablir

- **Enregistrer** : actif seulement quand vous avez modifié le titre, la description ou la case d'indexation. Message : « Page enregistrée. »
- **Rétablir les valeurs par défaut** : après confirmation, efface le titre, la description, l'image de partage et la case d'indexation de la page. Message : « Valeurs par défaut rétablies. »

Chaque modification est inscrite au journal d'activité.

## Questions fréquentes

**Que se passe-t-il si je vide le titre ?** Le titre par défaut de la page est utilisé, comme avant toute personnalisation.

**Pourquoi mon changement n'apparaît-il pas tout de suite dans Google ?** Les moteurs de recherche et les réseaux sociaux conservent une copie de la page ; l'image de partage est elle-même mise en cache quelques minutes. Comptez un délai avant de voir le changement.
