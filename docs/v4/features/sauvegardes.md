# Sauvegardes (exécution et restauration)

> Spec : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (remplace la partie backups de la spec du 2026-05-31).
> Réglages FTP, fréquence et rétention : lot `sauvegardes-reglages` ; écran : lot `sauvegardes-ecran`.

## Fonctionnement

Le **worker** (`src/worker`) produit seul les sauvegardes.

- **Planification** : une fois par minute au plus, il crée une ligne `AUTO` si l'échéance de la période est passée
  (`periodStart`, heure du Bénin) et qu'aucune `AUTO` n'existe déjà pour cette période, quel que soit son statut.
  Un arrêt de plusieurs jours ne déclenche qu'**une** sauvegarde. Le verrou de ligne sur `BackupSettings` évite tout
  doublon entre deux workers.
- **Une à la fois** : `PENDING` ou `RUNNING` bloque toute nouvelle demande (`BACKUP_IN_PROGRESS`). La sauvegarde
  tourne dans son propre créneau, sans bloquer l'envoi des e-mails ni les planches.
- **Contenu de l'archive** (`badge-AAAAMMJJ-HHMMSS.tar`, UTC) : `database.sql.gz` (dump `mysqldump` compressé),
  `objects/<clé>` (tous les objets du bucket) puis `manifest.json` en dernier (version, date, nombre et poids des
  objets, liste des clés).
- **Mot de passe de la base** : transmis à `mysqldump` par un fichier `0600` (`--defaults-extra-file`) supprimé aussitôt,
  jamais en argument ni en variable d'environnement. Le client vérifie le certificat du serveur MySQL : si celui-ci est
  auto-signé, l'opérateur ajoute `?sslaccept=accept_invalid_certs` à `DATABASE_URL` (même convention que Prisma) ; la
  restauration locale l'accepte d'office. Aucun secret (FTP ou base) dans `Backup.error`, les
  notifications, les e-mails ni les journaux.
- **Envoi en flux** : l'archive est construite et envoyée au vol vers le FTP. Seul le dump compressé passe par le
  disque (dossier temporaire supprimé dans tous les cas). Le bucket ne passe jamais par le disque.
- **Vérification** : la sauvegarde n'est `DONE` que si la taille distante (`SIZE`) est égale aux octets envoyés ; sinon
  le fichier partiel est supprimé et l'essai échoue.
- **Essais** : `AUTO` 2 essais, `MANUAL` 1. À l'échec définitif : statut `FAILED`, journal d'audit
  `BACKUP_FAILED`, notification dans l'application et e-mail aux détenteurs de `backups.manage`.
- **Battement et orphelines** : le worker écrit un battement toutes les 60 s ; une sauvegarde `RUNNING` sans battement
  depuis 15 min est reprise (envoi FTP long, plus tolérant que les 180 s des planches). À l'arrêt du worker la
  sauvegarde en cours est rendue sans consommer d'essai.
- **Rétention** : après une `AUTO` réussie, seules les `retention` plus récentes `AUTO` `DONE` sont gardées (au moins
  une) ; fichier distant puis ligne ; une `MANUAL` n'est jamais supprimée automatiquement. Les lignes `FAILED` de plus
  de 30 jours sont purgées chaque heure.

**Limite connue** : `storage.ts` n'offre pas de lecture en flux ; les objets sont lus un par un en mémoire (mémoire
bornée par la taille du plus gros objet). Un `getFileStream` serait préférable pour de très gros exports.

## Restauration

Aucune restauration depuis le panel. La restauration est **locale** et **destructive** (elle écrase les tables de la
base du conteneur et les objets de même clé du bucket local).

1. Récupérer l'archive `.tar` depuis le serveur FTP et la placer dans `backups/` (dossier ignoré par git).
2. `make restore-backup FILE=backups/<archive>.tar`, puis taper `restaurer` pour confirmer. La cible refuse de
   s'exécuter sans `FILE` ou si le fichier n'existe pas.
3. Le script envoie d'abord les objets, vérifie leur nombre contre `manifest.json`, puis importe le dump (un échec
   avant l'import laisse la base intacte).

L'archive contient la ligne `RUNNING` de la sauvegarde qui la produit : après restauration, elle est reprise comme
orpheline au bout de 15 min (ou supprimez-la depuis l'écran des sauvegardes).

**Procédure manuelle** : extraire l'archive (`tar -xf`), importer le dump avec le client `mysql`
(`gunzip -c database.sql.gz | mysql -u … <base>`, mot de passe par `--defaults-extra-file`), puis repousser le contenu de
`objects/` dans le bucket sous la même clé.

**Outil de développement** : `docker compose … exec app yarn tsx scripts/backups/run-now.ts` crée une sauvegarde
manuelle, l'exécute et télécharge l'archive dans `backups/` pour tester la restauration.

**Points de vigilance** : la restauration est destructive et ne se lance jamais sur la base d'un serveur ; FTPS est
recommandé (le mot de passe FTP circule sinon en clair).
