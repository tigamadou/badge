---
route: /platform/backups
title: Sauvegardes
audience: staff
access: backups.read
sources:
  - src/app/platform/backups/page.tsx
  - src/app/platform/page-guard.ts
  - src/components/staff/backups/BackupStatusPill.tsx
  - src/components/staff/backups/BackupsSection.tsx
  - src/components/staff/backups/FtpSettingsCard.tsx
  - src/components/staff/backups/ScheduleCard.tsx
  - src/components/staff/backups/backup-format.ts
  - src/components/staff/backups/backups-poll.ts
  - src/components/staff/backups/backups-view.ts
  - src/components/ui/Button.tsx
  - src/components/ui/Card.tsx
  - src/components/ui/Feedback.tsx
  - src/components/ui/FormControls.tsx
  - src/components/ui/Icon.tsx
  - src/components/ui/Input.tsx
  - src/components/ui/Modal.tsx
  - src/components/ui/Pagination.tsx
  - src/components/ui/Table.tsx
  - src/components/ui/TableFrame.tsx
sourceHash: sha256:b5ed8e294049bcfe07c52b15270b209ac2e09d826aad6592375ea9d202ceefd2
updatedAt: 2026-12-05
---

## À quoi sert cet écran

Cet écran règle où partent les sauvegardes de la plateforme et à quel rythme, et il liste les sauvegardes réalisées. Vous y renseignez le serveur FTP qui reçoit les archives (bloc **Serveur FTP**), la planification des sauvegardes automatiques (bloc **Planification**) et vous suivez, lancez, téléchargez ou supprimez les sauvegardes (bloc **Sauvegardes**). Sans le droit de gérer les sauvegardes, les deux blocs de réglages sont affichés en lecture seule : le message « Ces réglages sont affichés en lecture seule : vous n'avez pas le droit de les modifier. » apparaît, les champs sont inactifs et aucun bouton n'est proposé.

## Serveur FTP

Le bloc **Serveur FTP** (« Destination des archives de sauvegarde. ») contient :
- **Hôte** : l'adresse du serveur FTP.
- **Port** : de 1 à 65535, 21 par défaut.
- **Utilisateur**.
- **Mot de passe** : l'intitulé précise « (rempli — saisir pour remplacer) » lorsqu'un mot de passe est déjà enregistré. Il n'est jamais réaffiché. Laissé vide, le mot de passe actuel est conservé.
- **Dossier distant** : dossier du serveur où sont déposées les archives ; il est créé s'il n'existe pas. Laissé vide, les archives sont déposées à la racine du compte.
- **FTPS (connexion chiffrée)** : interrupteur, activé par défaut. Tant qu'il est éteint, un avertissement indique que les données, dont le mot de passe, transitent en clair sur le réseau ; il apparaît dès que vous éteignez l'interrupteur, avant même l'enregistrement. Avec FTPS, le certificat du serveur est toujours vérifié.

Sous les champs, une ligne indique le résultat du dernier test : « Jamais testé », ou « Dernier test : <date> (heure du Bénin) — réussi », ou « — échec : <message> ».

:::permission backups.manage
Deux boutons sont proposés :
- **Enregistrer** enregistre les réglages du bloc. Aucune modification n'est prise en compte si l'un des champs est invalide.
- **Tester la connexion** vérifie le serveur avec les réglages **enregistrés** (la mention « Le test porte sur les réglages enregistrés. » le rappelle) : connexion, identifiants, dossier distant, puis écriture d'un petit fichier témoin, contrôle de sa taille et suppression. Le résultat est mémorisé et affiché sous les champs. Le bouton est grisé tant que le bloc contient des modifications non enregistrées ou que l'hôte, l'utilisateur ou le mot de passe manque.
:::

## Planification

Le bloc **Planification** (« Sauvegardes automatiques, en heure du Bénin (Africa/Porto-Novo). ») contient :
- **Périodicité** : Désactivée (par défaut), Quotidienne, Hebdomadaire ou Mensuelle.
- **Heure** : de 0 à 23, en heure du Bénin.
- **Jour de la semaine** : visible seulement en périodicité hebdomadaire, du lundi au dimanche.
- **Jour du mois** : visible seulement en périodicité mensuelle, de 1 à 28 pour que la date existe tous les mois.
- **Rétention** : nombre de sauvegardes automatiques conservées (au minimum 1, 7 par défaut).

La ligne « Prochaine exécution : <date> (heure du Bénin) » donne la prochaine échéance d'après les réglages enregistrés ; elle se met à jour après l'enregistrement. Si la périodicité est désactivée, elle affiche « Aucune : sauvegardes automatiques désactivées ». Quand une périodicité est active alors que le serveur FTP n'est pas configuré, un avertissement précise qu'aucune sauvegarde ne partira tant que le serveur FTP n'est pas configuré.

:::permission backups.manage
**Enregistrer** enregistre la planification.
:::

## Sauvegardes

Le bloc **Sauvegardes** liste les sauvegardes de la plus récente à la plus ancienne, par pages. Chaque ligne indique :
- **Date** : le moment où la sauvegarde a été demandée.
- **Déclenchement** : « Automatique » (planification) ou « Manuelle » (lancée depuis cet écran).
- **Taille** : celle de l'archive, ou « — » tant qu'elle n'est pas connue.
- **Durée** : le temps d'exécution, ou « — » tant que la sauvegarde n'est pas terminée.
- **Statut** : « En attente… » ou « En cours… » (avec un indicateur d'activité), « Réussie », ou « Échec » suivi du message d'erreur.

Tant qu'une sauvegarde est en attente ou en cours et que l'onglet est affiché, la liste se met à jour toute seule toutes les 5 secondes. Quand plus aucune sauvegarde n'est active, le rafraîchissement s'arrête. Si aucune sauvegarde n'existe, le message « Aucune sauvegarde pour le moment. » s'affiche. Les sauvegardes manuelles ne sont jamais supprimées automatiquement ; seules les automatiques sont soumises à la rétention du bloc **Planification**.

:::permission backups.manage
Une colonne **Actions** et un bouton complètent le tableau :
- **Nouvelle sauvegarde** lance une sauvegarde manuelle : le message « Sauvegarde lancée. » confirme la demande, puis une ligne « En attente… » apparaît. Une seule sauvegarde peut être en attente ou en cours à la fois : le bouton est grisé tant qu'une sauvegarde est active. Il est aussi grisé, avec la mention « Configurez d'abord le serveur FTP. », tant que le serveur FTP n'est pas configuré.
- **Télécharger** (sauvegardes réussies) : le fichier `badge-AAAAMMJJ-HHMMSS.tar` est relayé depuis le serveur FTP. Si le fichier a disparu du serveur, un message l'indique et rien n'est téléchargé.
- **Supprimer** (sauvegardes réussies ou en échec) : une confirmation « Supprimer la sauvegarde ? » précise que le fichier sera supprimé du serveur FTP et que l'action est irréversible. Le fichier est supprimé du serveur FTP, puis la ligne disparaît de la liste ; si le fichier n'existe déjà plus sur le serveur, la ligne est quand même supprimée. Une sauvegarde en attente ou en cours ne peut pas être supprimée, et si le serveur FTP est injoignable la ligne est conservée.
:::

## Questions fréquentes

**Pourquoi le bouton « Tester la connexion » est-il grisé ?** Le test porte sur les réglages enregistrés : enregistrez d'abord vos modifications. Il est aussi grisé tant que l'hôte, l'utilisateur ou le mot de passe n'est pas renseigné.

**Que se passe-t-il si je change l'hôte ?** Le résultat du dernier test est effacé (« Jamais testé »), car il ne correspond plus au serveur enregistré. Il en va de même si vous changez le port, FTPS, l'utilisateur, le mot de passe ou le dossier.
