---
route: /platform/pages/[key]
title: Détail d'une page publique
audience: staff
access: site_pages.read
sources:
  - src/app/platform/page-guard.ts
  - src/app/platform/pages/[key]/legal-data.ts
  - src/app/platform/pages/[key]/page.tsx
  - src/app/platform/pages/[key]/tabs.ts
  - src/components/page-docs/DocBody.tsx
  - src/components/staff/site-pages/CharCounter.tsx
  - src/components/staff/site-pages/LegalContentTab.tsx
  - src/components/staff/site-pages/LegalEditor.tsx
  - src/components/staff/site-pages/LegalHistory.tsx
  - src/components/staff/site-pages/LegalPreview.tsx
  - src/components/staff/site-pages/LegalPublishForm.tsx
  - src/components/staff/site-pages/LegalVariables.tsx
  - src/components/staff/site-pages/OgImageField.tsx
  - src/components/staff/site-pages/SearchPreview.tsx
  - src/components/staff/site-pages/SitePageForm.tsx
  - src/components/staff/site-pages/actions.ts
  - src/components/staff/site-pages/legal-actions.ts
  - src/components/staff/site-pages/legal-form.ts
  - src/components/ui/Button.tsx
  - src/components/ui/Card.tsx
  - src/components/ui/Dialog.tsx
  - src/components/ui/Feedback.tsx
  - src/components/ui/FormControls.tsx
  - src/components/ui/Icon.tsx
  - src/components/ui/RadioCards.tsx
  - src/components/ui/TabLinks.tsx
sourceHash: sha256:1f2f2e2dfeec0d7405a7435506499a086099349b7c70084f1c2f91bf9087c66f
updatedAt: 2026-12-07
---

## À quoi sert cet écran

Cet écran règle une page du site public. L'onglet « Référencement » règle ce que les moteurs de recherche et les réseaux sociaux affichent : titre, description, image de partage et indexation. Pour les cinq pages légales (Mentions légales, Confidentialité, Cookies, Conditions générales et Conditions de service), un second onglet, « Contenu », sert à rédiger, publier et suivre les versions du texte ; les autres pages n'ont pas d'onglets. L'onglet ouvert par défaut est « Référencement ». Le lien « ← Pages publiques » ramène à la liste. Sans le droit de modifier les pages publiques, vous voyez l'écran en lecture seule : les champs sont désactivés et les boutons d'action n'apparaissent pas.

Sur un environnement qui n'est pas la production, un message rappelle que l'indexation est fermée quels que soient ces réglages.

## Onglet « Référencement »

Les sections suivantes (aperçu, titre, description, image de partage, indexation, enregistrer et rétablir) décrivent cet onglet.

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

## Onglet « Contenu » (pages légales)

### Brouillon

La zone de texte accepte du Markdown (titres, listes, liens `http`, `https` et `mailto`) ; le HTML brut n'est pas pris en charge. Un compteur indique le nombre de caractères utilisés sur 200 000. Sans le droit de modifier les pages publiques, la zone est désactivée et aucun bouton n'apparaît.

### Aperçu

L'aperçu montre le texte rendu avec les valeurs actuelles des variables. Il se met à jour environ 0,4 seconde après votre dernière frappe. Sous l'aperçu, « Variables inconnues » liste les variables qui n'existent pas et « Variables vides » celles dont la valeur n'est pas renseignée.

### Variables

Les variables s'écrivent `{{groupe.champ}}`, par exemple `{{editeur.denomination}}`. Elles sont regroupées en Éditeur, Hébergeur, Données personnelles et Contact, avec leur valeur actuelle. Une valeur vide est signalée « vide — bloque la publication ». Le bouton **Insérer** place la variable à l'emplacement du curseur (ou remplace le texte sélectionné). Les valeurs se modifient dans les réglages de la plateforme.

### Enregistrer le brouillon

**Enregistrer le brouillon** est actif seulement quand le texte diffère du dernier enregistrement ; « Modifications non enregistrées » s'affiche tant que c'est le cas. Message : « Brouillon enregistré. » Enregistrer ne publie rien : les visiteurs voient toujours la version en vigueur.

:::permission legal.publish
### Publier une version

Le formulaire publie le brouillon **enregistré** ; le bouton **Publier** reste désactivé tant que des modifications ne sont pas enregistrées. Choisissez le type :
- **Correction mineure** : aucune nouvelle acceptation, entrée en vigueur immédiate, pas d'e-mail.
- **Modification substantielle** : pour un document à accepter (Conditions générales, Conditions de service), choisissez une **date d'entrée en vigueur** (par défaut dans 30 jours, au plus tôt demain) ; un e-mail est obligatoirement envoyé aux personnes concernées et l'acceptation leur est redemandée à la connexion à partir de cette date. Pour un document informatif, l'entrée en vigueur est immédiate et la case **Informer par e-mail** (décochée par défaut) permet d'avertir les utilisateurs.

Il ne peut exister qu'une seule version à venir : tant qu'elle n'est pas entrée en vigueur ou annulée, **Publier** est désactivé. Une boîte de confirmation rappelle le type, la date d'entrée en vigueur et l'envoi d'e-mails ; **Confirmer la publication** publie, message « Version n publiée. »

Si la publication est refusée, l'erreur s'affiche dans le formulaire : variables inconnues ou vides (avec leur liste), texte vide, date refusée ou version à venir déjà existante.

### Annuler une version à venir

Dans l'en-tête, le bouton **Annuler la version n** apparaît quand une version est programmée. Après confirmation, elle n'entre pas en vigueur ; message « Version annulée. » Elle ne peut plus être annulée si elle est déjà en vigueur, déjà annulée ou déjà acceptée par au moins une personne. Les e-mails déjà envoyés ne sont pas rappelés.
:::

### Historique des versions

Le tableau (cartes sur un écran étroit) liste chaque version : numéro, type (« Version initiale », « Correction mineure », « Modification substantielle »), date de publication, date d'entrée en vigueur et état (« En vigueur », « À venir », « Remplacée », « Annulée »). **Lire** ouvre le texte de la version, rendu avec les valeurs actuelles des variables.

:::permission legal.acceptances.read
### Nombre d'acceptations

Pour les documents à accepter, la colonne « Acceptations » donne le nombre de personnes ou d'organisations ayant accepté chaque version. Elle n'existe pas pour les documents informatifs.
:::

## Questions fréquentes

**Que se passe-t-il si je vide le titre ?** Le titre par défaut de la page est utilisé, comme avant toute personnalisation.

**Pourquoi mon changement n'apparaît-il pas tout de suite dans Google ?** Les moteurs de recherche et les réseaux sociaux conservent une copie de la page ; l'image de partage est elle-même mise en cache quelques minutes. Comptez un délai avant de voir le changement.
