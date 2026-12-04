---
route: /platform/print/sheets/pending
title: Planches à traiter
audience: staff
access: print.sheets.read
sources:
  - src/app/platform/page-guard.ts
  - src/app/platform/print/sheets/pending/page.tsx
  - src/app/platform/print/sheets/sheets-data.ts
  - src/components/staff/print/GenerationForm.tsx
  - src/components/staff/print/SheetPreview.tsx
  - src/components/staff/print/sheets/GenerateBatchDialog.tsx
  - src/components/staff/print/sheets/GenerateOrderSheetDialog.tsx
  - src/components/staff/print/sheets/GenerationStatePill.tsx
  - src/components/staff/print/sheets/OrderQueueTable.tsx
  - src/components/staff/print/sheets/batch-summary.ts
  - src/components/staff/print/sheets/merge-rows.ts
  - src/components/staff/print/sheets/transitions.ts
  - src/components/ui/Button.tsx
  - src/components/ui/Card.tsx
  - src/components/ui/Dialog.tsx
  - src/components/ui/Feedback.tsx
  - src/components/ui/FormControls.tsx
  - src/components/ui/Icon.tsx
  - src/components/ui/Pagination.tsx
  - src/components/ui/Select.tsx
  - src/components/ui/Table.tsx
  - src/components/ui/TableFrame.tsx
  - src/components/ui/Tabs.tsx
  - src/components/ui/Toolbar.tsx
sourceHash: sha256:b7e0f990db26b7b29b9ba35b1d8f5767e48eb7c4c91856ed1326f889bc6e248f
updatedAt: 2026-12-04
---

## À quoi sert cet écran

L'onglet **À traiter** liste les commandes payées dont la planche n'a pas encore été générée. Le compteur de l'onglet donne leur nombre. La liste est paginée ; lorsqu'une génération est en cours, elle se met à jour toutes les 5 secondes et vous prévient quand une planche est prête (« Planche de … prête ») ou en échec.

## Le tableau

Colonnes : **Commande** (un clic ouvre la commande), **Évènement**, **Organisation**, **Badges**, **Recto-verso** (Oui lorsque le template a deux pages), **Payée le** et **État** (**En attente…**, **Génération en cours…**, **Prête** ou **Échec** avec son message). S'il n'y a rien, l'écran affiche « Aucune commande à traiter. »

:::permission print.sheets.generate
## Générer une planche

Le bouton **Générer** de chaque ligne ouvre « Générer la planche — référence » : le nombre de badges, le **Gabarit** à choisir (« Aucun gabarit : créez-en un dans « Gabarits » avant de générer. » s'il n'y en a pas) et un aperçu de la disposition. Pour un template recto-verso, le recto-verso est imposé. **Générer** lance la génération (« Génération lancée. »). Le bouton est inactif tant qu'une génération est en attente ou en cours.

## Générer plusieurs planches

Cochez les commandes à traiter avec la case de chaque ligne (« Sélectionner la commande … »). **Tout cocher** coche toutes les lignes cochables de la page affichée ; une ligne dont la planche est en attente ou en cours n'a pas de case. La sélection est conservée quand vous changez de page ; le compteur « N sélectionnée(s) » apparaît dès qu'une commande est cochée.

**Générer la sélection** ouvre la fenêtre « Générer les planches ». Le bouton est inactif sans sélection, et au-delà de 500 commandes cochées (l'écran indique combien en décocher).

**Tout générer** lance la génération de toutes les commandes de l'onglet, y compris celles dont la planche a échoué, quelle que soit la page affichée : la fenêtre annonce leur nombre. Il n'y a pas de plafond de 500 pour ce bouton.

La fenêtre indique le nombre de commandes concernées (« N commandes concernées ») et propose le **Gabarit** (« Aucun gabarit : créez-en un dans « Gabarits » avant de générer. » s'il n'y en a pas). Le recto-verso reste imposé par le template de chaque commande. Si des planches existantes seraient remplacées, la fenêtre l'annonce (« N planches existantes seront remplacées ») et **Générer** reste inactif tant que vous n'avez pas coché **Je confirme le remplacement**.

Après **Générer**, la fenêtre affiche le bilan (par exemple « 12 mises en file, 2 ignorées ») et, pour chaque commande ignorée, sa référence et la raison (par exemple une génération déjà en cours). Avec **Tout générer**, les commandes dont la planche est déjà en attente ou en cours comptent aussi parmi les ignorées, même si elles ne figurent pas dans le nombre annoncé. Pendant l'envoi, la fenêtre ne peut pas être fermée. Une commande ignorée n'empêche pas les autres d'être mises en file. **Fermer** vide la sélection ; le suivi des planches (état, mise à jour toutes les 5 secondes, notifications) est inchangé, et le worker génère les planches une à la fois.
:::
