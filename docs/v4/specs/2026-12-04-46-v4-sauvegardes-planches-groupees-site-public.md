# Badge : sauvegardes, planches groupées, site public et maintenance

> Spec du 2026-12-04, à valider avant `/devteam:demarrer`. Neuf sujets dans un même chantier ; le découpage en
> lots revient à devteam (fichiers partagés en section 7). Remplace la partie « backups » de
> `2026-05-31-v4-stockage-s3-et-backups.md` (rclone, chiffrement `age`, cron de l'hôte), jamais implémentée.

## 1. Pourquoi

- **Sauvegardes.** Rien n'est automatique : `make backup-prod` se lance à la main depuis un poste, et le seul dump
  régulier est celui d'avant déploiement (base seule, resté sur le serveur). Une panne du serveur emporte la base,
  les photos et les pièces d'identité. Le super-admin doit pouvoir régler et surveiller les sauvegardes depuis le
  panel, sans accès SSH.
- **Planches.** Une planche se génère commande par commande (`OrderQueueTable`), avec une fenêtre par commande :
  fastidieux dès qu'il y a une dizaine de commandes payées.
- **Site public.** Un utilisateur connecté qui ouvre l'accueil est renvoyé vers son espace : il ne peut plus voir le
  site. Le footer porte un lien mort (`/verify`, route inexistante) et un lien vers une page de développement
  (`/styleguide`). Les titres et descriptions des pages sont codés en dur, sans `sitemap` ni `robots`.
- **Exploitation.** Aucun moyen de fermer le site pendant une intervention ; les erreurs 404 affichent la page noire
  par défaut de Next.js.
- **Documentation.** Le panneau du bouton « ? » suffit ; le lien « Documentation » des menus fait doublon.

## 2. Objectifs

1. Le super-admin configure un serveur FTP, une périodicité et une rétention ; les sauvegardes (base **et** bucket)
   partent seules, il peut en lancer une à la main, les lister, les télécharger, les supprimer.
2. Le staff d'impression génère plusieurs planches en une action (sélection, ou tout l'onglet), via la file existante.
3. Un utilisateur connecté navigue librement entre le site public et ses espaces.
4. Le super-admin modifie titre, description, image de partage et indexation de chaque page publique.
5. Un interrupteur ferme le site aux non-staff, avec un message.
6. Les erreurs 404 et 500 ont une page aux couleurs du site.
7. Le panneau de documentation s'ouvre et se ferme avec une animation ; le lien de menu disparaît.

**Non-objectifs** : restaurer depuis le panel (restauration manuelle documentée) ; SFTP ; chiffrement de
l'archive ; copie locale des sauvegardes sur le serveur de l'app ; éditer le contenu des pages publiques ou en créer
(pas de CMS) ; métadonnées des pages `/e/[slug]`, `/login`, `/register` ; pages d'évènement dans le sitemap ;
générer plusieurs planches en parallèle dans le worker ; modifier le contenu ou le fonctionnement du panneau de
documentation ; supprimer les pages `/docs`.

**Anti-objectifs** (échec même si « ça marche ») : une sauvegarde marquée réussie alors que l'archive distante est
incomplète ou absente ; le mot de passe FTP renvoyé par une API, écrit dans un journal ou dans un message d'erreur ;
une sauvegarde qui bloque l'app ou remplit le disque du serveur ; un mode maintenance qui enferme le staff dehors
ou qui fait perdre une notification de paiement ; une panne de lecture du réglage de maintenance qui ferme le
site ; une page SEO vide qui efface le titre par défaut.

## 3. Contraintes

- Version **v4**. Tout changement de `prisma/schema.prisma` arrive avec sa migration versionnée (spec 45).
- Règles de `CLAUDE.md` : permissions du catalogue sur chaque route (`withStaffAuth`), `logActivity` sur chaque
  action sensible, soft delete, uploads 5 Mo en JPEG/PNG/WebP, doc de page (`src/content/page-docs/`) pour chaque
  page créée ou modifiée dans `/platform`, `/org`, `/event`, `/account`, `make docs-check` vert.
- Règles de test : base `_test`, pas de mock de Prisma, fabriques, couverture 100 % sur `src/lib/**` et
  `src/app/api/**`. Le serveur FTP et `mysqldump` sont des services externes : ils s'injectent (modèle
  `defaultRunDeps` de `src/lib/print-sheets/run-generation.ts`) et se remplacent par des faux dans les tests.
- L'image de l'app et du worker (`node:22-alpine`) n'a pas de client MySQL ; le middleware actuel
  (`src/middleware.ts`) ne couvre que les espaces connectés et ne peut pas lire Prisma s'il tourne en runtime edge.
- **Fichiers à risque touchés, à faire valider par le développeur au moment du lot** : `Dockerfile` (ajout du client
  MySQL), `docker-compose.dev.yml` (serveur FTP de développement, client MySQL du worker),
  `docker-compose.agent.yml` et `.github/workflows/ci.yml` (même serveur FTP, pour que l'e2e de sauvegarde tourne
  dans les environnements d'agent et en CI — choix de la spec). Aucun autre fichier d'infrastructure ; aucun
  déploiement, aucune commande serveur.
- Le chantier s'arrête à `development` vert en local et en CI.

## 4. Approches envisagées

### 4.1 Sauvegardes

| Approche | Avantage | Inconvénient | Retenue |
| --- | --- | --- | --- |
| Tâche du **worker** pilotée par le panel, envoi FTP en flux | réglable et visible dans le panel, pas de SSH, réutilise la file et la planification du worker | client MySQL à ajouter à l'image ; FTP moins sûr qu'un stockage chiffré | **oui** (demande du développeur) |
| Script + cron de l'hôte (spec du 2026-05-31) | indépendant de l'app, chiffré | invisible dans le panel, réglages par SSH | non |
| Conteneur de sauvegarde dédié | isole l'outillage | un service de plus à déployer et à relier au panel | non |

Contenu : base et bucket à **chaque** sauvegarde (choix du développeur ; l'option « fichiers moins souvent » a été
écartée). Restauration : manuelle (choix du développeur).

### 4.2 Lecture du mode maintenance

| Approche | Avantage | Inconvénient | Retenue |
| --- | --- | --- | --- |
| **Middleware** étendu à toutes les routes, état lu avec un cache mémoire court (10 s) | couvre pages et API d'un seul endroit, y compris en navigation douce | état lu hors Prisma si le middleware reste en edge (route interne) | **oui** (choix de la spec) |
| Contrôle dans le layout racine et dans les wrappers d'API | pas de middleware à toucher | les layouts ne sont pas re-rendus en navigation douce ; routes sans wrapper oubliées | non |
| Variable d'environnement | trivial | pas activable depuis le panel | non |

Le lot vérifie si Next.js 16 permet au middleware de tourner en runtime Node (lecture Prisma directe) ; sinon il lit
l'état par une route interne non cacheable par le navigateur. Dans les deux cas, cache mémoire de 10 s au plus.

## 5. Conception

### 5.1 Sauvegardes (`/platform/backups`)

**Accès.** Deux permissions PLATFORM nouvelles, accordées à aucun rôle système (donc `SUPER_ADMIN` seul) :
`backups.read` (voir réglages sans secret et liste) et `backups.manage` (régler, tester, lancer, télécharger,
supprimer). Entrée « Sauvegardes » dans le groupe « Plateforme » du menu.

**Données.**
- `BackupSettings` (singleton, comme `PlatformSettings`) : `ftpHost`, `ftpPort` (défaut 21), `ftpSecure` (FTPS,
  **activé par défaut**), `ftpUser`, `ftpPassword`, `ftpDirectory`, `frequency` (`DISABLED` | `DAILY` | `WEEKLY` |
  `MONTHLY`), `hour` (0-23), `weekday` (si hebdomadaire), `dayOfMonth` (1-28, si mensuelle), `retention` (nombre de
  sauvegardes automatiques gardées, défaut 7, min 1), `lastCheckAt`, `lastCheckOk`, `lastCheckError`.
- `Backup` : à la fois l'entrée de la liste et la tâche (modèle `PrintSheetGeneration`) : `trigger` (`AUTO` |
  `MANUAL`), `status` (`PENDING` | `RUNNING` | `DONE` | `FAILED`), `fileName`, `sizeBytes`, `objectCount`,
  `startedAt`, `finishedAt`, `error`, `createdById`, `attempts`, `lockedBy`, `heartbeatAt`.
- Le mot de passe FTP suit la règle du SMTP : stocké comme lui, jamais renvoyé (`ftpPasswordSet: boolean`), chaîne
  vide = valeur conservée, audit sans la valeur.

**Écran.** Trois blocs :
1. *Serveur FTP* : formulaire, bouton « Tester la connexion », statut (dernier test : date, réussi ou message
   d'erreur). Le test porte sur les réglages **enregistrés** (comme le test SMTP) : connexion, authentification,
   accès au dossier, écriture puis suppression d'un petit fichier témoin. Si FTPS est désactivé, un avertissement
   rappelle que les données transitent en clair.
2. *Planification* : périodicité, heure, jour, rétention, date de la prochaine exécution. L'heure s'entend en heure du
   Bénin (`Africa/Porto-Novo`, fuseau fixe, pas de champ de réglage — choix de la spec) ; l'écran le nomme.
3. *Sauvegardes* : tableau (date, déclenchement, taille, durée, statut, erreur), bouton « Nouvelle sauvegarde »,
   actions « Télécharger » et « Supprimer » (confirmation). Rafraîchissement toutes les 5 s tant qu'une ligne est
   en attente ou en cours, onglet visible (comportement des planches).

**Exécution (worker).**
- Une seule sauvegarde à la fois ; prise par `FOR UPDATE SKIP LOCKED`, battement et reprise des orphelines comme
  les planches. « Nouvelle sauvegarde » répond 409 si une sauvegarde est en attente ou en cours. Sans FTP
  configuré, création refusée.
- Étapes : dump MySQL (`mysqldump --single-transaction --routines --triggers`, compressé) dans un fichier
  temporaire du worker ; puis une archive `tar` **en flux** vers le FTP contenant le dump, tous les objets du bucket
  (taille connue par le listing S3) et un `manifest.json` (date, version de l'app, nombre d'objets, tailles). Le
  bucket ne passe jamais par le disque. Nom : `badge-AAAAMMJJ-HHMMSS.tar`. Fichier temporaire supprimé dans tous les
  cas.
- Réussite seulement si l'envoi se termine et que la taille distante égale le nombre d'octets envoyés. Sinon
  `FAILED`, fichier distant partiel supprimé. Deux essais au plus pour une sauvegarde automatique, un seul pour
  une manuelle. À l'échec **définitif** seulement : notification dans l'app (type nouveau, modèle `EMAIL_FAILED`)
  **et e-mail** aux détenteurs de `backups.manage` (choix de la spec : un échec nocturne doit être vu sans ouvrir
  le panel).
- **Périmètre** : tout le bucket, sans exclusion de préfixe (choix du développeur : « tout »). Les lignes `FAILED`
  sont purgées après 30 jours par la purge horaire du worker.
- **Planification** : à chaque minute, le worker crée une sauvegarde `AUTO` si l'échéance de la période courante est
  passée et qu'aucune sauvegarde `AUTO` n'existe pour cette période (pas de rattrapage multiple après un arrêt).
- **Rétention** : après une sauvegarde automatique réussie, les automatiques réussies au-delà de `retention` sont
  supprimées (FTP puis ligne). Les manuelles ne sont jamais supprimées automatiquement.
- **Téléchargement** : la route relaie le fichier du FTP vers le navigateur en flux. **Suppression** : fichier FTP
  puis ligne ; un fichier déjà absent n'empêche pas la suppression de la ligne.
- Audit : nouveaux `ActivityType` pour réglages modifiés, test de connexion, sauvegarde lancée, téléchargée,
  supprimée, échouée.

**Outillage.** Client MySQL ajouté à l'image de l'app/worker. Le lot commence par vérifier que le client fourni par
Alpine dialogue avec MySQL 8 (authentification `caching_sha2_password`) ; sinon il choisit une image ou un paquet
qui le fait, et le signale. Un serveur FTP de développement est ajouté à `docker-compose.dev.yml` pour les essais
manuels et les e2e.

**Restauration.** `make restore-backup FILE=<archive>` (local, destructif, à ajouter aux actions à risque de
`CLAUDE.md`) et procédure pas à pas dans `docs/v4/` : extraire, importer le dump, repousser les objets dans le
bucket.

### 5.2 Planches groupées (`/platform/print/sheets`)

- Onglets « À traiter » et « Générées » : case à cocher par ligne, case « tout cocher » (page affichée), compteur,
  bouton « Générer la sélection » ; bouton « Tout générer » sur « À traiter » seulement. Visibles avec
  `print.sheets.generate`.
- Une fenêtre unique reprend les options de la fenêtre actuelle (gabarit, etc.), appliquées à tout le lot, et
  annonce le nombre de commandes concernées.
- Nouvelle route de lot (permission `print.sheets.generate`) : reçoit soit une liste de commandes (500 au plus),
  soit « toute la file À traiter », résolue côté serveur et sans plafond (l'onglet n'a pas de filtre, on n'en ajoute
  pas). « Tout générer » relance donc aussi les commandes dont la planche a échoué. Une sélection qui contient des
  planches déjà générées les **remplace** : la fenêtre l'annonce (« N planches existantes seront remplacées ») et
  demande confirmation. Elle appelle `createGeneration`
  pour chaque commande (mêmes validations, même audit, même fil de commande) et renvoie un bilan par commande :
  mise en file, ou ignorée avec sa raison (déjà en cours, commande non éligible, images non conformes). Une commande
  refusée n'annule pas les autres.
- Après envoi : résumé (« 12 mises en file, 2 ignorées » avec le détail), sélection vidée. Suivi et notifications
  inchangés ; le worker traite toujours une planche à la fois.

### 5.3 Panneau de documentation

- `PageDocPanel` : entrée en glissement depuis la droite avec fondu, sortie en glissement vers la droite avec
  fondu (environ 200 ms, calque inclus) ; le démontage attend la fin de la sortie ; sans animation si
  `prefers-reduced-motion`. Focus, Échap et fermeture au changement de route inchangés.
- Retrait du lien « Documentation » des quatre menus (`StaffShell`, `org-nav`, `event-nav`, `AccountNav`). Les
  pages `/docs` restent, atteintes par « Toute la documentation » en pied de panneau.

### 5.4 Site public pour un utilisateur connecté

- L'accueil `/` ne redirige plus un utilisateur connecté. `/login` continue d'envoyer vers `/select`.
- `PublicSiteHeader` (bureau et mobile) : « Mon espace » (vers `/select`, qui résout l'espace) à la place de « Se
  connecter » quand une session existe.
- Lien « Voir le site » (vers `/`) dans les quatre espaces connectés, à l'endroit du menu de l'utilisateur.

### 5.5 Footer et galerie

- `PublicSiteFooter` : retrait de « Vérifier un badge » et de « Galerie des écrans ». `/verify/[badgeId]` (cible des
  QR codes) est inchangé.
- `/styleguide` répond 404 dès que `NODE_ENV=production` (production et préproduction) ; il reste accessible en
  développement.

### 5.6 Pages publiques et SEO (`/platform/pages`)

- **Registre** dans le code : les huit pages (`/`, `/fonctionnalites`, `/tarifs`, `/a-propos`, `/contact`,
  `/mentions-legales`, `/confidentialite`, `/cgu`) avec clé, chemin, libellé et valeurs par défaut (titres et
  descriptions actuels).
- **Modèle** `SitePage` (une ligne par clé, créée à la première modification) : `title`, `description`,
  `ogImageKey`, `noindex`, `updatedAt`, `updatedById`. Champ vide = valeur par défaut du registre.
- **Écran** : liste des huit pages (titre effectif, indexation, dernière modification) et formulaire par page :
  titre (compteur, repère à 60 caractères, max 120), description (repère à 160, max 320), image de partage (règles
  d'upload du projet, via `storage.ts`, retirable), case « Ne pas indexer », bouton « Rétablir les valeurs par
  défaut », aperçu du résultat dans un moteur de recherche.
- **Rendu** : chaque page publique passe à `generateMetadata` par un helper commun (titre, description, canonical,
  Open Graph, Twitter, `robots`). `metadataBase` défini dans le layout racine à partir de l'URL publique de l'app.
- `sitemap.xml` (pages du registre indexables) et `robots.txt` (interdit `/platform`, `/org`, `/event`, `/account`,
  `/api` ; pointe vers le sitemap). Hors production réelle (`BADGE_ENV` différent de `prod`, donc en préproduction) :
  `Disallow: /` et `noindex` sur toutes les pages, quels que soient les réglages.
- Permissions PLATFORM `site_pages.read` et `site_pages.update`, `SUPER_ADMIN` seul par défaut ; entrée « Pages »
  dans le groupe « Plateforme » ; audit à chaque modification.

### 5.7 Mode maintenance

- `PlatformSettings` : `maintenanceEnabled` (défaut `false`), `maintenanceMessage` (texte, facultatif). Nouvel onglet
  « Maintenance » des paramètres, permission PLATFORM `settings.maintenance.update` (`SUPER_ADMIN` seul), activation
  avec confirmation, audit à chaque bascule.
- **Activé** :
  - toute page demandée par un non-staff affiche la page de maintenance (titre, message ou texte par défaut) avec
    le statut **503** et `Retry-After` ; toute API répond 503 `{ error: "MAINTENANCE" }` ;
  - restent ouverts : `/login`, `/api/auth/**`, `/api/health`, les fichiers statiques, les **webhooks de paiement**
    et la page de retour de paiement (le lot en dresse la liste) ;
  - la vérification publique d'un badge (`/verify/[badgeId]`) est **fermée** comme le reste (choix de la spec : le
    contrôle à l'entrée passe par l'espace évènement, fermé lui aussi) ;
  - le staff plateforme (jeton `isStaff`) passe partout ; un bandeau « Mode maintenance activé » s'affiche dans
    tous les espaces connectés tant qu'il est actif, avec un lien vers le réglage pour qui en a le droit ;
  - le worker continue (e-mails, planches, sauvegardes).
- Prise d'effet en 10 s au plus. Si l'état ne peut pas être lu, le site reste **ouvert**.
- La page de maintenance n'est pas indexée.

### 5.8 Pages 404 et erreur

- `src/app/not-found.tsx` : page aux couleurs du site (logo, « Page introuvable », retour à l'accueil, et « Mon
  espace » si une session existe), non indexée ; elle sert aussi les `notFound()` des espaces connectés.
- `src/app/error.tsx` et `src/app/global-error.tsx` dans le même style, avec « Réessayer » ; aucun détail technique
  affiché.

## 6. Tests et documentation

- **Unitaires et intégration** (vrai MySQL) : planification (échéances, pas de doublon par période), rétention,
  cycle de vie d'une sauvegarde avec faux FTP et faux dump (réussite, échec d'envoi, taille incohérente, reprise
  d'orpheline, nettoyage), routes et matrice de permissions, route de lot des planches (bilan mixte), résolution des
  métadonnées (défaut, surcharge, `noindex`), décision de maintenance (staff, non-staff, exceptions, lecture en
  panne).
- **e2e** ciblés : sauvegarde manuelle de bout en bout contre le FTP de développement ; génération groupée ;
  accueil visible connecté ; édition d'une page et balises rendues ; maintenance activée puis désactivée ; 404.
  Les e2e existants qui s'appuient sur le lien « Documentation », les liens du footer ou la redirection de l'accueil
  sont adaptés.
- **Docs** : `docs/v4/features/` (sauvegardes et restauration, pages publiques, maintenance, mise à jour de
  l'impression), `docs/v4/architecture.md` (permissions, worker), mention « remplacée par la spec 46 » dans la spec
  du 2026-05-31, `CLAUDE.md` (action à risque `make restore-backup`), docs de page pour `/platform/backups`,
  `/platform/pages`, l'onglet Maintenance, les planches et les quatre menus.

## 7. Découpage : fichiers partagés

Sujets indépendants sur le fond, mais plusieurs fichiers sont touchés par plus d'un sujet : `prisma/schema.prisma`
et ses migrations (sauvegardes, pages, maintenance, `ActivityType`, notification), `src/lib/permissions/catalog.ts`
et `system-roles.ts` avec leurs tests de matrice, `StaffShell.tsx` (retrait du lien docs, entrées « Sauvegardes » et
« Pages », bandeau, « Voir le site »), les trois autres shells, `src/middleware.ts`, `src/lib/jobs/worker-loop.ts`,
`PublicSiteHeader.tsx` et `PublicSiteFooter.tsx`, `src/app/layout.tsx`. Recommandation : un lot « socle » en premier
(schéma, migration, permissions, entrées de menu, shells), puis des lots parallèles par sujet ; les sauvegardes sont
le lot le plus gros, à scinder (réglages et test FTP ; exécution et planification ; écran et téléchargement).

## 8. Laissé au constructeur

Bibliothèques FTP et tar ; forme exacte des routes et des composants ; libellés secondaires ; emplacement précis de
« Voir le site » dans chaque shell ; mise en cache de l'état de maintenance et des métadonnées ; façon de servir
publiquement l'image de partage ; valeurs de battement et de délai d'orpheline des sauvegardes (plus longues que
celles des planches : un envoi de plusieurs Go peut durer).

## 9. Organisation du travail

Mission `sauvegardes-site-public`, branche `feature/sauvegardes-site-public` partie de `development`. Profil unique
`complet` pour tous les lots (seul profil déclaré dans `devteam.agent.conf`).

### 9.1 Graphe

```
socle ──┬──> panneau-docs
        ├──> maintenance
        ├──> pages-seo            (attend aussi site-public)
        └──> sauvegardes-reglages (attend aussi sauvegardes-infra) ──> sauvegardes-execution ──> sauvegardes-ecran
site-public ──────> pages-seo
sauvegardes-infra ─> sauvegardes-reglages
planches-groupees   (aucune dépendance)
pages-erreur        (aucune dépendance)
```

`socle`, `site-public`, `sauvegardes-infra`, `planches-groupees` et `pages-erreur` démarrent tout de suite ; les
autres dès que leurs amonts sont fusionnés dans la branche de la mission.

### 9.2 Lots

| N° | Lot | Contenu | Dépend de | Fichiers exclusifs |
| --- | --- | --- | --- | --- |
| 1 | `socle` | schéma et migration de **tous** les modèles de la mission ; permissions, libellés ; extraction du moteur de la matrice de permissions ; menus : retrait du lien « Documentation », entrées « Sauvegardes » et « Pages », lien « Voir le site » | — | `prisma/schema.prisma`, `prisma/migrations/**`, `src/lib/permissions/**`, `src/lib/activity-labels.ts`, `src/lib/notifications/types.ts`, `src/lib/notifications/messages.ts`, `src/app/api/platform/__tests__/permission-matrix.test.ts`, `src/app/api/platform/__tests__/permission-matrix.shared.ts`, `src/components/staff/StaffShell.tsx`, `src/components/admin/OrgShell.tsx`, `src/components/admin/org-nav.ts`, `src/components/event/EventShell.tsx`, `src/components/event/event-nav.ts`, `src/components/public/AccountNav.tsx`, `src/app/account/layout.tsx`, leurs tests `__tests__` voisins, `e2e/transverse/page-docs.spec.ts`, `e2e/transverse/roles-socle.spec.ts`, `e2e/*/permissions-nav.spec.ts`, `docs/v4/architecture.md`, `docs/v4/features/roles-permissions.md` |
| 2 | `site-public` | accueil sans redirection, « Mon espace » dans l'en-tête, retraits du footer, `/styleguide` en 404 hors développement | — | `src/app/(marketing)/page.tsx`, `src/app/(marketing)/layout.tsx`, `src/components/marketing/PublicSiteHeader.tsx`, `src/components/marketing/PublicSiteFooter.tsx`, `src/components/marketing/__tests__/**`, `src/app/styleguide/**`, `src/lib/org-redirect.ts`, `src/lib/__tests__/org-redirect.test.ts`, `e2e/public/marketing.spec.ts`, `e2e/public/misc.spec.ts`, `e2e/public/select.spec.ts`, `e2e/public/login.spec.ts` |
| 3 | `sauvegardes-infra` | client MySQL dans l'image, serveur FTP de développement, d'agent et de CI, dépendances FTP et tar | — | `Dockerfile`, `docker-compose.dev.yml`, `docker-compose.agent.yml`, `.github/workflows/ci.yml`, `package.json`, `yarn.lock`, `docs/v4/installation.md` |
| 4 | `planches-groupees` | sélection multiple, « Générer la sélection », « Tout générer », route de lot | — | `src/components/staff/print/sheets/**`, `src/app/platform/print/sheets/**`, `src/app/api/platform/print/sheets/batch/**`, `src/lib/print-sheets/batch.ts`, `src/lib/print-sheets/order-queue.ts`, `src/lib/print-sheets/__tests__/batch*.test.ts`, `src/lib/print-sheets/__tests__/order-queue*.test.ts`, `src/app/api/platform/__tests__/permission-matrix-planches-groupees.test.ts`, `src/content/page-docs/platform/print/sheets/**`, `e2e/platform/print-sheets.spec.ts`, `e2e/platform/print-sheets-batch.spec.ts`, `docs/v4/features/impression-planches.md` |
| 5 | `pages-erreur` | pages 404 et d'erreur | — | `src/app/not-found.tsx`, `src/app/error.tsx`, `src/app/global-error.tsx`, `src/components/errors/**`, `e2e/public/not-found.spec.ts` |
| 6 | `panneau-docs` | animation d'entrée et de sortie du panneau | `socle` | `src/components/page-docs/PageDocPanel.tsx`, `src/components/page-docs/PageDocButton.tsx`, `src/components/page-docs/__tests__/**`, `src/app/globals.css`, `e2e/transverse/page-docs.spec.ts`, `docs/v4/features/documentation-pages.md` |
| 7 | `maintenance` | réglage, middleware, page de maintenance, bandeau | `socle` | `src/middleware.ts`, `src/__tests__/middleware*.test.ts`, `src/lib/maintenance-mode.ts`, `src/lib/__tests__/maintenance-mode*.test.ts`, `src/app/maintenance/**`, `src/app/api/internal/maintenance/**`, `src/app/api/platform/settings/maintenance/**`, `src/app/api/platform/__tests__/permission-matrix-maintenance.test.ts`, `src/lib/platform-settings-tabs.ts`, `src/lib/__tests__/platform-settings-tabs*.test.ts`, `src/app/platform/settings/page.tsx`, `src/components/staff/MaintenanceSettingsForm.tsx`, `src/components/maintenance/**`, les quatre shells (`StaffShell.tsx`, `OrgShell.tsx`, `EventShell.tsx`, `src/app/account/layout.tsx`), `src/content/page-docs/platform/settings.md`, `e2e/platform/maintenance.spec.ts`, `docs/v4/features/maintenance.md` |
| 8 | `pages-seo` | registre, modèle, écran « Pages », métadonnées, sitemap, robots | `socle`, `site-public` | `src/lib/site-pages/**`, `src/app/platform/pages/**`, `src/app/api/platform/pages/**`, `src/app/api/public/site-pages/**`, `src/app/api/platform/__tests__/permission-matrix-pages-seo.test.ts`, `src/components/staff/site-pages/**`, `src/app/(marketing)/**/page.tsx`, `src/app/layout.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/content/page-docs/platform/pages/**`, `src/content/page-docs/platform/pages.md`, `src/test/factories-pages-seo.ts`, `e2e/platform/site-pages.spec.ts`, `e2e/helpers/site-pages.ts`, `docs/v4/features/pages-publiques.md` |
| 9 | `sauvegardes-reglages` | réglages FTP et planification, client FTP, test de connexion, blocs 1 et 2 de l'écran | `socle`, `sauvegardes-infra` | `src/lib/backups/settings.ts`, `src/lib/backups/ftp.ts`, `src/lib/backups/schedule.ts`, leurs tests, `src/app/api/platform/backups/settings/**`, `src/app/api/platform/backups/test-ftp/**`, `src/app/api/platform/__tests__/permission-matrix-sauvegardes-reglages.test.ts`, `src/app/platform/backups/**`, `src/components/staff/backups/**`, `src/content/page-docs/platform/backups.md`, `src/test/factories-backups.ts`, `e2e/platform/backups.spec.ts`, `e2e/helpers/backups.ts` |
| 10 | `sauvegardes-execution` | dump, archive en flux, envoi, planification et rétention dans le worker, notification et e-mail d'échec, restauration manuelle | `sauvegardes-reglages` | `src/lib/backups/backups.ts`, `src/lib/backups/run-backup.ts`, `src/lib/backups/dump.ts`, `src/lib/backups/archive.ts`, `src/lib/backups/retention.ts`, leurs tests, `src/lib/jobs/worker-loop.ts`, `src/lib/jobs/maintenance.ts`, `src/lib/jobs/constants.ts`, `src/lib/jobs/__tests__/**`, `src/worker/**`, `src/lib/notifications/triggers.ts`, `src/lib/notifications/recipients.ts`, `src/lib/notifications/__tests__/triggers*.test.ts`, `src/lib/notifications/__tests__/recipients*.test.ts`, `src/lib/mail.ts`, `src/lib/__tests__/mail*.test.ts`, `Makefile`, `scripts/backups/**`, `docs/v4/features/sauvegardes.md`, `docs/v4/specs/2026-05-31-v4-stockage-s3-et-backups.md`, `CLAUDE.md` |
| 11 | `sauvegardes-ecran` | bloc 3 de l'écran : liste, création manuelle, téléchargement, suppression ; e2e de bout en bout | `sauvegardes-execution` | `src/app/api/platform/backups/route.ts`, `src/app/api/platform/backups/[backupId]/**`, `src/app/api/platform/__tests__/permission-matrix-sauvegardes-ecran.test.ts`, `src/lib/backups/list.ts` et son test, `src/app/platform/backups/**`, `src/components/staff/backups/**`, `src/content/page-docs/platform/backups.md`, `e2e/platform/backups.spec.ts`, `e2e/helpers/backups.ts`, `src/test/factories-backups.ts` |

Règles communes :

- En lecture seule pour tous sauf `socle` : `prisma/schema.prisma`, `prisma/migrations/**`, `src/lib/permissions/**`.
  Un besoin de schéma découvert en cours de lot est signalé dans l'issue, jamais corrigé localement.
- `src/test/factories.ts` et `e2e/helpers/db.ts` sont en lecture seule pour tous : un lot ajoute ses fabriques dans
  `src/test/factories-<sujet>.ts` et ses aides e2e dans `e2e/helpers/<sujet>.ts` (précédent : `factories-billing.ts`).
- Fichiers générés (`src/content/page-docs/*.generated.ts`) : jamais fusionnés à la main ; un lot qui touche une doc
  de page lance `make generate PAGES="<docs touchées>"` puis `make check-generated`.
- Fichiers à risque : seuls `sauvegardes-infra` (`Dockerfile`, `docker-compose.dev.yml`, `docker-compose.agent.yml`,
  `.github/workflows/ci.yml`) et `sauvegardes-execution` (`Makefile` : cible `restore-backup`, `CLAUDE.md`) en
  touchent ; ce sont les exceptions accordées pour la mission.

### 9.3 Contrats entre lots

- **Schéma (`socle`)** : `BackupSettings` et `Backup` (champs de 5.1 ; enums `BackupFrequency`, `BackupTrigger`,
  `BackupStatus`), `SitePage` (`key` unique, champs de 5.6), `PlatformSettings.maintenanceEnabled` et
  `maintenanceMessage`. `ActivityType` : `BACKUP_SETTINGS_UPDATED`, `BACKUP_FTP_TESTED`, `BACKUP_REQUESTED`,
  `BACKUP_DOWNLOADED`, `BACKUP_DELETED`, `BACKUP_FAILED`, `SITE_PAGE_UPDATED`, `MAINTENANCE_UPDATED`.
  `NotificationType` : `BACKUP_FAILED`.
- **Permissions (`socle`)** : `backups.read`, `backups.manage`, `site_pages.read`, `site_pages.update`,
  `settings.maintenance.update` ; aucune n'est accordée à un rôle système.
- **Menus (`socle`)** : entrées vers `/platform/backups` (`backups.read`) et `/platform/pages` (`site_pages.read`).
- **Matrice (`socle`)** : `permission-matrix.shared.ts` exporte `GROUPS`, le type `Row` et `runMatrix(rows)` ; chaque
  lot qui crée des routes plateforme écrit son `permission-matrix-<lot>.test.ts`.
- **Infra (`sauvegardes-infra`)** : binaire `mysqldump` présent dans les conteneurs `app` et `worker` (dev, agent,
  image de production) ; service Compose `ftp` de la stack principale (hôte `ftp`, port 21, identifiant et mot de
  passe `badge`), partagé par les agents, chacun dans un dossier distant à son nom ; mêmes valeurs en CI ;
  dépendances `basic-ftp` et `tar-stream` installées.
- **Réglages (`sauvegardes-reglages`)** : `getBackupSettings()` (avec secret, `null` si absent) et
  `isFtpConfigured(settings)` dans `settings.ts` ; `connectBackupFtp(settings)` dans `ftp.ts`, qui renvoie
  `{ upload(name, readable): Promise<number>, size(name): Promise<number | null>, download(name): Promise<Readable>, remove(name): Promise<void>, check(): Promise<void>, close(): Promise<void> }` ;
  `nextRunAt(settings, now)` et `periodStart(settings, now)` dans `schedule.ts` (heure du Bénin).
- **Exécution (`sauvegardes-execution`)** : `requestBackup({ trigger, userId? })` (erreurs `BACKUP_IN_PROGRESS`,
  `FTP_NOT_CONFIGURED`) et `deleteBackup(id)` dans `backups.ts`.

### 9.4 Table de contrôle

| Lots | Fichier ou interface | Producteur → consommateur | Verdict |
| --- | --- | --- | --- |
| `socle` / `maintenance` | les quatre shells | `socle` (menus, « Voir le site ») puis `maintenance` (bandeau) | résolu : dépendance, jamais actifs ensemble |
| `socle` / `panneau-docs` | `e2e/transverse/page-docs.spec.ts` | `socle` (lien de menu retiré) puis `panneau-docs` (animation) | résolu : dépendance |
| `site-public` / `pages-seo` | `src/app/(marketing)/page.tsx` | `site-public` (redirection) puis `pages-seo` (`generateMetadata`) | résolu : dépendance |
| `sauvegardes-reglages` / `-ecran` | `src/app/platform/backups/**`, composants, doc de page, e2e, fabriques | `reglages` puis `ecran` | résolu : chaîne de dépendances |
| `sauvegardes-infra` / `-reglages`, `-execution` | `package.json`, FTP de test, `mysqldump` | infra → consommateurs | résolu : dépendance ; contrat en 9.3 |
| `socle` / tous les lots à routes | matrice de permissions | `socle` (moteur partagé) → un fichier de matrice par lot | résolu : fichiers distincts |
| `socle` / lots à modèles | schéma, `ActivityType`, permissions | `socle` → consommateurs | résolu : dépendance ; contrat en 9.3 |
| `maintenance` / `pages-seo` | pages publiques | middleware d'un côté, métadonnées de l'autre | résolu : fichiers distincts |
| `maintenance` / `pages-erreur` | page de maintenance et page 404 | indépendants | résolu : fichiers distincts |
| plusieurs lots | `src/content/page-docs/*.generated.ts` | chacun régénère | résolu : fichiers générés |
| `sauvegardes-execution` / `socle` | `src/lib/notifications/**` | `socle` (type et libellé) puis `execution` (déclencheur, destinataires) | résolu : fichiers distincts et dépendance |

### 9.5 Arbitrages de la relecture croisée (2026-12-04)

Ces arbitrages complètent 9.2 et 9.3 et font autorité en cas d'écart.

**Fichiers ajoutés aux lots**

- Tout lot qui modifie une doc de page a aussi `src/content/page-docs/index.generated.ts` et
  `src/content/page-docs/manifest.generated.ts` dans ses fichiers (régénérés par `make generate`, jamais édités à la
  main) : `socle`, `planches-groupees`, `maintenance`, `pages-seo`, `sauvegardes-reglages`, `sauvegardes-ecran`.
- `socle` : `src/lib/notifications/notify.ts` (`EMAIL_BY_TYPE` exige la clé `BACKUP_FAILED: true`),
  `src/test-setup.ts` (vidage de `Backup`, `BackupSettings`, `SitePage` entre les tests : le socle crée ces modèles,
  les autres lots n'ont pas à le refaire), `src/lib/__tests__/schema-sauvegardes-site-public.test.ts`,
  `src/components/layout/ViewSiteLink.tsx` et son test, `src/components/layout/__tests__/space-shells.test.tsx`,
  `src/content/page-docs/account/index.md`, `src/content/page-docs/event/index.md`,
  `src/lib/notifications/__tests__/messages-backups.test.ts`.
- `maintenance` : `src/components/layout/__tests__/space-shells.test.tsx` et les tests voisins des quatre shells
  (après `socle`).
- `site-public` : `src/app/(marketing)/__tests__/**`.
- `sauvegardes-infra` : `Dockerfile.dev` (les images `app` et `worker` de dev et d'agent en sont construites) et
  `devteam.agent.conf` (`DEVTEAM_SERVICES_INFRA` reçoit `ftp`, en dernière tâche). Ce sont deux fichiers
  d'infrastructure de plus dans l'exception accordée au lot.
- `sauvegardes-execution` : son glob de tests de notifications est restreint à
  `src/lib/notifications/__tests__/triggers*.test.ts` et `recipients*.test.ts` ; ses aides de test dans
  `src/lib/backups/__tests__/helpers-execution.ts`.
- `sauvegardes-ecran` : `src/app/api/platform/backups/__tests__/**`.
- `planches-groupees` : `src/test/factories-planches-groupees.ts`.

**Contrats précisés**

- Schéma : `Backup.createdAt` existe ; `Backup.sizeBytes` est un `BigInt` ; `BackupSettings.weekday` suit la
  convention ISO (1 = lundi, 7 = dimanche) ; ligne unique d'id `"singleton"`.
- Planification : `nextRunAt(settings, now): Date | null` (première échéance après `now`) ;
  `periodStart(settings, now): Date | null` (dernière échéance passée ou égale à `now`) ; `null` si désactivée. Une
  sauvegarde `AUTO` est due quand `periodStart` n'est pas `null` et qu'aucune `AUTO` n'a `createdAt >= periodStart`.
- Faux FTP : `makeFakeBackupFtp` et `overrideBackupFtp` (lot `sauvegardes-reglages`) servent aux trois lots de
  sauvegarde ; pas de second faux client.
- Audit des sauvegardes : `requestBackup` écrit `BACKUP_REQUESTED` (la route ne le refait pas) ; `deleteBackup`
  n'écrit rien : la route écrit `BACKUP_DELETED` et `BACKUP_DOWNLOADED`. `deleteBackup` lève `BACKUP_IN_PROGRESS`
  pour une sauvegarde en attente ou en cours et `BACKUP_NOT_FOUND` pour un id inconnu.
- e2e FTP : en FTP simple (`ftpSecure` désactivé) contre le serveur de test ; aucune option « ignorer le
  certificat » n'est ajoutée au produit.
- Maintenance : `src/middleware.ts` reste en place (pas de passage à `proxy.ts`) ; l'état est lu par la route
  interne `GET /api/internal/maintenance`.
- `/styleguide` : l'e2e attend 404 en CI (build de production) et la page en développement.
- `planches-groupees` : sa matrice de permissions est autonome (le lot démarre avant `socle`).

**À faire en fin de mission (issue de correctif du lead dev)**

- Retirer `backups.manage`, `site_pages.update` et `settings.maintenance.update` de `DYNAMIC_KEYS`
  (`src/lib/permissions/**`) une fois les routes qui les citent fusionnées.

**Geste manuel du développeur**

- Après la fusion de `sauvegardes-infra` dans la branche de la mission : reconstruire les images et relancer la
  stack principale depuis le dépôt principal (`make dev-build` puis `make dev`), pour que `mysqldump` et le service
  `ftp` existent ; les lots `sauvegardes-reglages`, `-execution` et `-ecran` ne démarrent qu'ensuite.
