---
route: /event/[eventId]/scan
title: Scanner
audience: staff
access: scan.check-in
sources:
  - src/app/event/[eventId]/_lib/page-access.ts
  - src/app/event/[eventId]/scan/page.tsx
  - src/components/event/QRScanner.tsx
  - src/components/event/QrCamera.tsx
  - src/components/event/ScannerFrame.tsx
  - src/components/ui/Button.tsx
  - src/components/ui/Icon.tsx
  - src/components/ui/Input.tsx
  - src/components/ui/Labels.tsx
  - src/components/ui/StatusBadge.tsx
sourceHash: sha256:4e64db9b13a9da4cceb6278906911a26993e6ec2851ef57d72ebb4254816417d
updatedAt: 2026-12-06
---

## À quoi sert cet écran

Le scanner contrôle l'accès à l'évènement en lisant le QR code des badges. Chaque scan est enregistré dans le journal de l'évènement.

## Lire un badge

Par défaut, la caméra est active (« Caméra active ») : présentez le QR code du badge devant elle. La caméra démarre seule, sur la caméra arrière ou sur celle choisie la dernière fois sur cet appareil. Pendant le démarrage, le cadre affiche « Activation de la caméra… » : acceptez la demande d'accès du navigateur. Une fois la caméra active, l'image s'affiche avec la mention « En direct ». Si l'appareil a plusieurs caméras, la liste **Caméra** sous le cadre permet d'en choisir une (« Caméra arrière 1 », « Caméra arrière 2 », « Caméra avant »…) ; le choix est mémorisé sur cet appareil. Sur un téléphone, si le QR code reste flou, essayez une autre caméra arrière.

Si la caméra ne peut pas démarrer, le cadre l'explique : accès refusé (autorisez la caméra dans les réglages du navigateur), aucune caméra détectée, caméra utilisée par une autre application, ou connexion non sécurisée (la caméra n'est disponible qu'en https). Sauf pour la connexion non sécurisée, **Réessayer** relance la caméra.

Si la caméra ne convient pas, **Saisie manuelle** permet de saisir l'**ID de badge ou contenu QR** puis de cliquer sur **Vérifier** ; **Activer la caméra** revient à la lecture par caméra.

## Le résultat

Un panneau affiche le résultat du dernier scan :
- **Accès autorisé** : l'inscription est approuvée. Le nom, la catégorie et le statut du participant s'affichent.
- **Accès refusé** : l'inscription existe mais n'est pas approuvée (le statut est affiché), ou le badge est inconnu (« Badge inconnu. »).
- **Badge d'un autre événement** : le badge appartient à un autre évènement.

Avant tout scan : « Aucun scan pour le moment. » En cas d'échec de la vérification : « Vérification impossible. Réessayez. »

## Historique de session

La liste **Historique de session** garde les 10 derniers scans de cette session, avec une pastille verte (autorisé) ou rouge (refusé), le nom ou le motif et l'heure. Elle est vidée au rechargement de la page. Sans scan : « Aucun scan. »
