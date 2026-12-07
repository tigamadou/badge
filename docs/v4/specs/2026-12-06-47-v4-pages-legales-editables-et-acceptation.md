# Badge : pages légales éditables, versionnées, et acceptation des conditions

> Spec du 2026-12-06, à valider avant `/devteam:demarrer`. Lève le non-objectif « pas de CMS » de
> `docs/v4/features/pages-publiques.md` (spec 46) pour les seules pages légales.

## 1. Pourquoi

- **Responsabilité de la plateforme.** Badge exige la pièce d'identité et valide lui-même les profils
  (`ProfileSubmission`, `profiles.review`) : sur ce traitement, la plateforme est responsable de traitement, pas
  sous-traitant. Les textes publiés disent le contraire.
- **Textes faux et figés dans le code.** `/confidentialite`, `/cgu` et `/mentions-legales` sont écrits en dur
  (`src/app/(marketing)/*/page.tsx`) : « Badge SAS », hébergement « au sein de l'UE », « droit français »,
  `privacy@badge.app`, RGPD seul, aucune mention des pièces d'identité ni de la loi béninoise (Code du numérique,
  livre V ; APDP). Corriger un mot demande un déploiement.
- **Aucune acceptation tracée.** Ni case à cocher, ni version, ni date en base : impossible de prouver qu'un
  utilisateur a accepté les conditions, ni de lui faire accepter une nouvelle version.
- **Coordonnées éparpillées.** Aucune donnée légale ni de contact de la plateforme dans `PlatformSettings` ; elles
  sont recopiées en dur dans les pages et le pied de page.

## 2. Objectifs

1. Le super-admin saisit dans le panel les **informations légales** (une seule entité) et les **coordonnées de
   contact** de la plateforme ; elles alimentent les pages légales, le pied de page, la page Contact et les e-mails
   plateforme.
2. Il **rédige en Markdown**, prévisualise et **publie** le contenu de cinq pages : mentions légales, politique de
   confidentialité, cookies (nouvelle), CGU, conditions de service (nouvelle, pour les organisations clientes).
3. Chaque publication crée une **version figée et numérotée** ; l'historique reste consultable dans le panel et
   publiquement.
4. À la publication, il choisit **modification substantielle** ou **correction mineure**. Une modification
   substantielle d'un document à accepter porte une **date d'entrée en vigueur** et déclenche un **e-mail** aux
   personnes concernées.
5. L'**acceptation** des CGU (et des conditions de service par le propriétaire d'une organisation) est obligatoire à
   l'inscription, puis **redemandée** à la connexion après l'entrée en vigueur d'une version substantielle. Chaque
   acceptation est **prouvable** : qui, quelle version, quand, et le texte exact affiché.

**Non-objectifs** : CMS des autres pages publiques (accueil, tarifs…) ; plusieurs entités juridiques ; plusieurs
langues ; éditeur WYSIWYG ; consentement aux cookies (aucun traceur non essentiel aujourd'hui, donc pas de bandeau) ;
signature électronique ; accord de sous-traitance (DPA) signé par organisation — il est une section des conditions de
service ; rédaction juridique des textes (le contenu final est fourni et validé par un juriste) ; politique de purge
des pièces d'identité (chantier séparé).

**Anti-objectifs** (échec même si « ça marche ») :
- un badge déjà émis refusé, ou un scan d'entrée bloqué, parce que quelqu'un n'a pas accepté une nouvelle version ;
- un utilisateur bloqué avant la date d'entrée en vigueur annoncée ;
- une version publiée modifiée après coup, ou une acceptation qui ne permet plus de retrouver le texte accepté ;
- une page légale publiée avec une variable vide ou inconnue (« Éditeur : ») ;
- un e-mail envoyé pour une correction mineure, ou envoyé deux fois pour la même publication ;
- un envoi massif qui sature le SMTP ou bloque les autres e-mails (validation de profil, inscriptions) ;
- une page légale vide parce que la base est illisible ou qu'aucune version n'est encore publiée ;
- du HTML ou un lien `javascript:` injecté par le Markdown.

## 3. Contraintes

- Version **v4**. Tout changement de `prisma/schema.prisma` arrive avec sa migration versionnée (spec 45).
- Règles de `CLAUDE.md` : permission du catalogue sur chaque route (`withStaffAuth`), `logActivity` sur chaque action
  sensible (nouveaux `ActivityType`), doc de page (`src/content/page-docs/`) pour chaque page créée ou modifiée dans
  `/platform`, `/org`, `/event`, `/account`, `make docs-check` vert.
- Règles de test : base `_test`, pas de mock de Prisma, fabriques (`src/test/factories.ts`), couverture 100 % sur
  `src/lib/**` et `src/app/api/**`. Le SMTP est faux dans les tests (file `Job` vérifiée en base).
- `src/middleware.ts` tourne en runtime edge, sans Prisma (cf. maintenance) : la vérification d'acceptation ne peut
  pas y lire la base directement.
- Les organisations sont créées par la plateforme (`/api/platform/organizations`) ; leurs membres arrivent par
  invitation (`setup-password`). Les participants créent leur compte via `/register` (`/api/auth/register`).
- Rendu Markdown : réutiliser la configuration sûre de `src/lib/page-docs/render.ts` (`markdown-it`, `html: false`,
  liens filtrés) — l'extraire dans un module partagé plutôt que la dupliquer.

## 4. Approches envisagées

**A. Contenu en base, versions immuables, garde d'acceptation dans les layouts des espaces (retenue).**
Tables dédiées (document, brouillon, versions, acceptations) ; les pages publiques lisent la dernière version en
vigueur ; la garde est un Server Component appelé par les layouts `/account`, `/org`, `/event`, `/platform`, qui lit
Prisma et redirige vers `/conditions/accepter`. Simple, testable avec la vraie base, aucune donnée de plus dans le
jeton.

**B. Garde dans le middleware.** Le jeton porterait les versions acceptées et le middleware comparerait avec les
versions exigées, lues par une route interne comme la maintenance. Couvre aussi les API, mais le jeton devient
périmé à chaque acceptation (rafraîchissement de session à gérer) et l'état est dupliqué. Écartée : la garde est
contractuelle, pas une barrière de sécurité ; protéger les pages suffit.

**C. Fichiers Markdown dans le dépôt, versionnés par git.** Historique gratuit, mais chaque modification demande un
déploiement — exactement ce que la demande veut éviter. Écartée.

Choix de la spec (pas une décision du développeur) : **A**.

## 5. Conception

### 5.1 Informations légales et contact

Nouveaux champs dans `PlatformSettings` (tous `String`, défaut `""`), section « Informations légales et contact »
de `/platform/settings`, permission nouvelle `settings.legal.update` (lecture : `settings.read`) :

| Groupe | Champs (variable) |
|---|---|
| Éditeur | `editeur.denomination`, `editeur.forme`, `editeur.capital`, `editeur.rccm`, `editeur.ifu`, `editeur.adresse`, `editeur.directeur_publication` |
| Hébergeur | `hebergeur.nom`, `hebergeur.adresse`, `hebergeur.pays` |
| Données personnelles | `donnees.contact_email` (DPO ou contact vie privée), `donnees.apdp_reference` |
| Contact | `contact.email`, `contact.support_email`, `contact.telephone`, `contact.adresse`, `contact.horaires` |

- Validation aux frontières : e-mails valides ou vides, longueurs maximales.
- Un champ **utilisé par une version en vigueur ou à venir** ne peut pas être vidé (409, message listant les pages
  concernées) : une page publiée n'affiche jamais de variable vide.
- Audit `PLATFORM_LEGAL_SETTINGS_UPDATED` avec les champs modifiés et leurs nouvelles valeurs (aucune donnée
  secrète).
- Usages hors pages légales : pied de page public (`PublicSiteFooter`), page `/contact`, pied des e-mails envoyés
  par la plateforme (adresse de contact). Les valeurs codées en dur disparaissent.

### 5.2 Documents légaux

Cinq documents, clés fixes dans un registre (`src/lib/legal/registry.ts`) :

| Clé | Page | À accepter | Par qui |
|---|---|---|---|
| `legal-notice` | `/mentions-legales` | non | — |
| `privacy` | `/confidentialite` | non | — |
| `cookies` | `/cookies` (nouvelle) | non | — |
| `terms` | `/cgu` | oui | tout utilisateur non staff plateforme |
| `service-terms` | `/conditions-de-service` (nouvelle) | oui | un propriétaire (`OWNER`) au nom de l'organisation |

`cookies` et `service-terms` rejoignent aussi le registre SEO `SITE_PAGES` (titre, description, indexation) et le
pied de page.

**Modèle** (noms indicatifs, le plan les fixe) :

- `LegalDocumentDraft` : une ligne par clé ; `body` (Markdown, `Text`), `updatedAt`, `updatedById`. Le brouillon
  survit aux publications (on repart du texte publié).
- `LegalDocumentVersion` : immuable. `documentKey`, `number` (1, 2, … par clé, unique avec la clé), `body`,
  `change` (`MAJOR` | `MINOR` | `INITIAL`), `publishedAt`, `effectiveAt`, `publishedById`, `notifyByEmail`,
  `emailsEnqueuedAt?`. Aucune route ne la modifie ni ne la supprime.
- `LegalRenderedText` : `sha256` (unique) + `content` (`LongText`) — texte rendu, variables résolues, dédoublonné.
- `LegalAcceptance` : `userId`, `versionId`, `orgId?` (pour `service-terms`), `renderedTextHash`, `acceptedAt`,
  `ipAddress?`, `userAgent?`. Unique `(userId, versionId, orgId)`.

**Variables.** Syntaxe `{{groupe.champ}}`, liste fermée (5.1). Rendu : remplacement des variables puis Markdown sûr.
Une variable inconnue, ou vide au moment de la publication, **bloque la publication** (422, liste des variables en
cause). L'éditeur affiche la liste des variables disponibles avec leur valeur actuelle.

**Version en vigueur.** Pour une clé : la version de plus grand numéro dont `effectiveAt <= maintenant`. Une version
dont `effectiveAt` est future est « à venir ».

**Publication** (`legal.publish`, nouvelle permission) — formulaire :
- type : *correction mineure* ou *modification substantielle* ;
- pour une modification substantielle d'un document à accepter : date d'entrée en vigueur (défaut : J+30, minimum
  J+1), e-mail obligatoire ;
- pour une modification substantielle d'un document informatif : entrée en vigueur immédiate, case « informer par
  e-mail » (décochée par défaut) ;
- correction mineure : entrée en vigueur immédiate, pas d'e-mail, **pas de nouvelle acceptation** ;
- au plus **une version à venir** par clé : toute publication pendant un délai est refusée (409). Pour corriger
  une version à venir, on l'**annule** (`legal.publish`, avant son entrée en vigueur et tant qu'aucune acceptation
  ne la vise), puis on republie. La version annulée reste dans l'historique, marquée (`cancelledAt`), et n'entre
  jamais en vigueur.
- Audit `LEGAL_VERSION_PUBLISHED` / `LEGAL_VERSION_CANCELLED` (clé, numéro, type, dates, e-mail oui/non).

**Version exigée.** Pour un document à accepter, la version exigée d'un utilisateur est la dernière version `MAJOR`
ou `INITIAL` en vigueur. Une acceptation d'une version de numéro supérieur ou égal la satisfait (une correction
mineure ne redemande rien ; accepter en avance une version à venir couvre son entrée en vigueur).

**Contenu initial.** La migration (ou le seed de référence) crée pour chaque clé une version `1` de type `INITIAL`,
publiée et en vigueur, reprenant le texte actuel converti en Markdown (et un texte minimal pour `cookies` et
`service-terms`), plus le brouillon identique. `INITIAL` n'exige **pas** d'acceptation des comptes existants : seule
la première version `MAJOR` le fera. Les pages codées en dur sont supprimées.

**Repli.** Base illisible : la page affiche un message « Document momentanément indisponible » avec l'adresse de
contact de secours du registre, jamais une page vide ni une erreur 500.

### 5.3 Pages publiques

- Chaque page affiche la version en vigueur, avec « Version n — en vigueur depuis le JJ/MM/AAAA ».
- Pendant un délai : encart « Une nouvelle version entre en vigueur le JJ/MM/AAAA » avec lien vers elle.
- `?version=n` affiche une version publiée donnée (annulées comprises, marquées comme telles) ; lien « Historique
  des versions » listant numéro, type, dates.
- Les mentions légales sont le document `legal-notice`, dont le contenu initial est construit avec les variables
  de l'éditeur et de l'hébergeur ; aucune génération à part.

### 5.4 Panel `/platform/pages`

Les lignes des cinq documents légaux gagnent un onglet « Contenu » : éditeur Markdown (zone de texte), aperçu rendu
avec les valeurs actuelles, liste des variables, enregistrement du brouillon (`site_pages.update`), bouton
« Publier » (`legal.publish`), historique des versions avec lecture de chacune et nombre d'acceptations par version
(documents à accepter). Doc de page mise à jour.

### 5.5 Acceptation

**À l'inscription.**
- `/register` (participant) : case obligatoire « J'accepte les CGU » avec lien ; `/api/auth/register` refuse sans
  elle (422) et enregistre l'acceptation de la version exigée dans la même transaction que la création du compte.
- Invitation (`setup-password`, création du mot de passe d'un nouveau compte) : même case pour les CGU ; si le compte
  invité est propriétaire d'une organisation dont les conditions de service ne sont pas acceptées dans la version
  exigée, seconde case pour celles-ci. Un compte existant qui devient propriétaire plus tard est pris par la garde,
  pas par `setup-password`.
- Comptes antérieurs à la mise en production : aucune acceptation n'est enregistrée pour eux tant que la première
  version `MAJOR` n'est pas publiée ; les nouveaux comptes acceptent la version `INITIAL`. Cette inégalité de preuve
  est assumée : les textes actuels étant à réécrire, la première version `MAJOR` est attendue peu après.

**Écran `/conditions/accepter`** : vérifie lui-même la session (sinon redirection vers `/login`), car `/conditions`
n'est pas un préfixe protégé du middleware.

**Garde.** `requireLegalAcceptance()` appelée par les layouts `/account`, `/org/[orgId]` et `/event/[eventId]`.
`/platform` n'est pas gardé : il est réservé au staff (middleware), lui-même exempté. `/account` n'est pas dans les
`PROTECTED_PREFIXES` du middleware : seule sa session de layout compte, la garde s'y ajoute.
- staff plateforme (`isStaff`) : exempté (employés de l'éditeur) ;
- « propriétaire » = même critère que `assertNotLastOwner` (`src/lib/auth-guards.ts` : `roleRef.systemKey = "OWNER"`,
  ou rôle hérité `OWNER` sans `roleId`) ; les organisations archivées sont ignorées ;
- les conditions de service sont acceptées **au nom de l'organisation** : une acceptation par un propriétaire lève
  l'exigence pour tous ses propriétaires ; un propriétaire ajouté ensuite n'a rien à accepter tant qu'aucune
  nouvelle version n'est exigée ;
- un propriétaire de plusieurs organisations en attente voit une case par organisation ;
- si la version exigée des CGU n'est pas acceptée, ou si l'utilisateur est `OWNER` d'une organisation dont les
  conditions de service exigées ne sont acceptées par aucun propriétaire → redirection vers
  `/conditions/accepter?retour=<chemin>` ;
- les autres membres d'une organisation en attente ne sont pas bloqués : bandeau « Les conditions de service
  doivent être acceptées par un propriétaire ».

**Contenu de l'écran** (hors layouts gardés) : textes à accepter (rendus), case par document, bouton
« Accepter et continuer », lien « Se déconnecter », lien « Demander la fermeture de mon compte » (mailto vers
`donnees.contact_email`). L'acceptation enregistre `renderedTextHash` du texte affiché, l'IP et l'agent utilisateur,
puis renvoie vers `retour` (chemin relatif validé). Audit `LEGAL_TERMS_ACCEPTED`.

**Bandeau pendant le délai.** Dans les espaces connectés, si une version à venir à accepter concerne l'utilisateur
et qu'il ne l'a pas acceptée : « Les CGU changent le JJ/MM/AAAA — Consulter et accepter », masquable pour la
session.

**Hors périmètre de la garde, volontairement** : `/e/[slug]` (page publique d'évènement), le scan et la vérification
d'un badge, les routes API (dont l'app de contrôle d'accès) — un badge émis n'est jamais bloqué.

### 5.6 E-mails

- **Un seul envoi, à la publication** (pas à l'entrée en vigueur, pas de relance, pas de balayage périodique :
  l'entrée en vigueur se calcule à la lecture, `effectiveAt <= maintenant`). La route de publication enfile un
  e-mail par destinataire dans la file `Job` existante, par lots (`createMany`), une seule fois (`emailsEnqueuedAt`
  posé dans la même transaction — une republication ou un rejeu n'enfile rien).
- **Priorité basse, à créer** : `EmailPriority` ne connaît que `high` (10) et `normal` (0)
  (`src/lib/jobs/constants.ts`). Ajouter `low` (valeur négative) pour que l'envoi massif passe après les e-mails
  transactionnels (validation de profil, inscriptions).
- Destinataires : `terms` et documents informatifs → comptes non archivés, non bloqués, e-mail vérifié, hors staff
  plateforme ; `service-terms` → propriétaires des organisations non archivées.
- Contenu : nom du document, type de changement, date d'entrée en vigueur, lien vers la nouvelle version, rappel
  qu'il faudra l'accepter à la prochaine connexion après cette date. Nouveau `kind` d'e-mail. Pas de lien de
  désinscription : message de service.

### 5.7 Permissions et audit

| Clé | Portée | Usage |
|---|---|---|
| `settings.legal.update` | PLATFORM | modifier informations légales et contact |
| `site_pages.update` (existante) | PLATFORM | enregistrer un brouillon |
| `legal.publish` | PLATFORM | publier ou annuler une version |
| `legal.acceptances.read` | PLATFORM | voir les comptes d'acceptation |

Seul `SUPER_ADMIN` les détient par défaut. Nouveaux `ActivityType` : `PLATFORM_LEGAL_SETTINGS_UPDATED`,
`LEGAL_DRAFT_UPDATED`, `LEGAL_VERSION_PUBLISHED`, `LEGAL_VERSION_CANCELLED`, `LEGAL_TERMS_ACCEPTED`.

## 6. Laissé au constructeur

- Noms exacts des tables, routes et composants ; découpage en lots.
- Conversion en Markdown du texte actuel des trois pages et texte minimal des deux nouvelles (le contenu final
  viendra du juriste).
- Taille des lots d'enfilement des e-mails.
- Placement exact du bandeau et de l'encart, dans le style des bandeaux existants.

## 7. Documentation à mettre à jour

- `docs/v4/features/pages-publiques.md` (retrait du non-objectif « pas de CMS » pour les pages légales) et nouvelle
  `docs/v4/features/pages-legales-et-acceptation.md`.
- `docs/v4/architecture.md` (garde d'acceptation, nouvelles permissions).
- Docs de page : `/platform/pages`, `/platform/settings`, et l'écran d'acceptation s'il entre dans un espace
  documenté.

## 8. Organisation du travail

Mission `pages-legales` (« Pages légales éditables et acceptation des conditions »), branche `feature/pages-legales`
partie de `development`. Plans : `docs/v4/plans/pages-legales/<n>-<lot>.md`, tableau de bord
`docs/v4/plans/pages-legales/README.md`. Profil de tous les lots : `complet`.

### 8.1 Graphe

```
socle ──┬── reglages
        ├── publication ─────┐
        ├── pages-publiques ─┴── panel
        └── acceptation ── inscription
```

| # | Lot | Dépend de | Contenu |
|---|---|---|---|
| 0 | `socle` | — | schéma + migration, permissions, registre et lecture des versions, variables et rendu sûr, priorité `low`, fabriques, squelette de la doc feature |
| 1 | `reglages` | socle | informations légales et contact (§ 5.1) : lib, API, formulaire, pied de page, page Contact, pied des e-mails |
| 2 | `publication` | socle | brouillon, publication, annulation, e-mails (§ 5.2, 5.6) : lib, API, contenu initial (migration de données) |
| 3 | `panel` | publication, pages-publiques | onglet « Contenu » de `/platform/pages/[key]` (§ 5.4) |
| 4 | `pages-publiques` | socle | cinq pages publiques, historique, `?version=`, registre SEO (§ 5.3) |
| 5 | `acceptation` | socle | lib d'acceptation, garde des layouts, écran `/conditions/accepter`, bandeau (§ 5.5 hors inscription) |
| 6 | `inscription` | acceptation | cases d'acceptation de `/register` et `setup-password` (§ 5.5 « À l'inscription ») |

### 8.2 Contrats fournis par le socle (consommés en lecture seule)

- `prisma/schema.prisma` : tous les modèles de la mission (`LegalDocumentDraft`, `LegalDocumentVersion` avec
  `cancelledAt`, `LegalRenderedText`, `LegalAcceptance`), les champs légaux et de contact de `PlatformSettings`, les
  `ActivityType` du § 5.7 ; une seule migration de schéma.
- `src/lib/legal/registry.ts` : `LEGAL_DOCUMENTS` (clé, chemin, libellé, `requiresAcceptance`, `acceptedBy`
  `"user" | "org-owner"`), `isLegalDocumentKey`.
- `src/lib/legal/variables.ts` : `LEGAL_VARIABLES` (liste fermée § 5.1, avec le champ `PlatformSettings` lié),
  `extractVariables(body)`, `resolveVariables(body, values)` → `{ text, unknown[], empty[] }`,
  `loadLegalValues()` (lecture `PlatformSettings`).
- `src/lib/markdown/safe-render.ts` : rendu sûr extrait de `src/lib/page-docs/render.ts` (qui le réutilise) ;
  `renderLegalHtml(body, values)` dans `src/lib/legal/render.ts`.
- `src/lib/legal/versions-read.ts` : `getCurrentVersion(key, now?)`, `getUpcomingVersion(key, now?)`,
  `getRequiredVersion(key, now?)` (dernière `MAJOR`/`INITIAL` en vigueur, annulées exclues), `getVersion(key, n)`,
  `listVersions(key)`.
- `src/lib/jobs/constants.ts` / `enqueue-email.ts` : `EmailPriority` gagne `low` (valeur négative).
- `src/lib/permissions/catalog.ts` + `system-roles.ts` : `settings.legal.update`, `legal.publish`,
  `legal.acceptances.read` (SUPER_ADMIN seul).
- `src/test/factories.ts` : fabriques des nouveaux modèles.
- `docs/v4/features/pages-legales-et-acceptation.md` : squelette, une section `##` par lot (« Informations légales et
  contact », « Publication », « Panel », « Pages publiques », « Acceptation », « Inscription »), chacune remplie
  par son lot.

### 8.3 Fichiers par lot (exclusifs)

- **socle** : `prisma/schema.prisma`, `prisma/migrations/*_legal_schema/**`, `src/lib/legal/registry.ts`,
  `src/lib/legal/variables.ts`, `src/lib/legal/render.ts`, `src/lib/legal/versions-read.ts`,
  `src/lib/legal/__tests__/{registry,variables,render,versions-read}.test.ts`, `src/lib/markdown/**`,
  `src/lib/page-docs/render.ts`, `src/lib/jobs/constants.ts`, `src/lib/jobs/enqueue-email.ts`,
  `src/lib/jobs/__tests__/enqueue-email.test.ts`, `src/lib/permissions/catalog.ts`,
  `src/lib/permissions/system-roles.ts`, `src/lib/permissions/__tests__/**`, `src/test/factories.ts`,
  `docs/v4/features/pages-legales-et-acceptation.md` (création du squelette seulement).
- **reglages** : `src/lib/legal/settings.ts`, `src/lib/legal/__tests__/settings.test.ts`,
  `src/app/api/platform/settings/legal/**`, `src/components/staff/LegalSettingsForm.tsx`,
  `src/app/platform/settings/page.tsx`, `src/components/marketing/PublicSiteFooter.tsx` (coordonnées **et** liens des
  cinq pages), `src/app/(marketing)/contact/**`, `src/lib/mail.ts`, `src/lib/__tests__/mail*.test.ts`,
  `src/content/page-docs/platform/settings.md`, section « Informations légales et contact » de la doc feature.
- **publication** : `src/lib/legal/drafts.ts`, `src/lib/legal/publish.ts`, `src/lib/legal/notify.ts`,
  `src/lib/legal/__tests__/{drafts,publish,notify}.test.ts`, `src/app/api/platform/legal/**`,
  `src/lib/jobs/email-kinds.ts`, `prisma/migrations/*_legal_initial_content/**`, section « Publication ».
- **panel** : `src/app/platform/pages/**`, `src/components/staff/site-pages/**`,
  `src/content/page-docs/platform/pages.md`, `src/content/page-docs/platform/pages/**`, section « Panel ».
- **pages-publiques** : `src/app/(marketing)/cgu/**`, `src/app/(marketing)/confidentialite/**`,
  `src/app/(marketing)/mentions-legales/**`, `src/app/(marketing)/cookies/**`,
  `src/app/(marketing)/conditions-de-service/**`, `src/components/marketing/LegalLayout.tsx`,
  `src/components/marketing/legal/**`, `src/lib/site-pages/registry.ts`, `src/lib/site-pages/__tests__/**`,
  `docs/v4/features/pages-publiques.md`, `e2e/**/pages-legales*`, section « Pages publiques ».
- **acceptation** : `src/lib/legal/acceptance.ts`, `src/lib/legal/__tests__/acceptance.test.ts`,
  `src/app/conditions/**`, `src/app/api/legal/accept/**`, `src/components/legal/**`, `src/app/account/layout.tsx`,
  `src/app/org/[orgId]/layout.tsx`, `src/app/event/[eventId]/layout.tsx`, `docs/v4/architecture.md`,
  `e2e/**/acceptation*`, section « Acceptation ».
- **inscription** : `src/app/register/**`, `src/app/api/auth/register/**`, `src/app/setup-password/**`,
  `src/app/api/auth/setup-password/**`, `src/components/auth/SetupPasswordForm.tsx`, `e2e/**/inscription-cgu*`,
  section « Inscription ».

Fichiers générés (`src/content/page-docs/*.generated.ts`) : régénérés par chaque lot qui touche une doc de page,
conflits résolus par `make generate` (fichier projet).

### 8.4 Table de contrôle

| Paire | Fichier ou interface | Producteur | Consommateur | Verdict |
|---|---|---|---|---|
| socle / tous | schéma, migration, fabriques | socle | tous | remonté dans le socle |
| socle / tous | `versions-read`, `variables`, `render`, registre | socle | publication, pages-publiques, acceptation, reglages | remonté dans le socle |
| reglages / publication | règle « champ utilisé par une version en vigueur ou à venir » | socle (`extractVariables`, `versions-read`) | reglages | interface socle, pas de partage de fichier |
| reglages / pages-publiques | `PublicSiteFooter.tsx` (liens des nouvelles pages) | reglages | — | attribué à reglages seul |
| pages-publiques / panel | `src/lib/site-pages/registry.ts` (`cookies`, `service-terms`) | pages-publiques | panel (liste des pages) | panel dépend de pages-publiques (arbitrage A6) |
| publication / panel | API `/api/platform/legal/**` | publication | panel | dépendance de lot |
| acceptation / inscription | `recordAcceptance`, `getPendingAcceptances` de `acceptance.ts` | acceptation | inscription | dépendance de lot |
| publication / acceptation | nombre d'acceptations par version (panel) | acceptation n'est pas requise : le compte se lit directement sur `LegalAcceptance` | publication | pas de partage |
| tous | `docs/v4/features/pages-legales-et-acceptation.md` | socle (squelette) | chaque lot sa section | sections attribuées |
| tous | `src/content/page-docs/*.generated.ts` | — | reglages, panel | fichiers générés, `make generate` |

### 8.5 Journal des arbitrages

- 2026-12-06 : lecture des versions (`versions-read`) remontée dans le socle pour que `acceptation` et
  `pages-publiques` démarrent sans attendre `publication`.

#### Relecture croisée des plans (2026-12-06)

Ces arbitrages priment sur les plans ; les plans sont amendés en conséquence.

- **A1 — Variables.** Forme du socle : `LEGAL_VARIABLES` = `{ key, field, group, label, kind, maxLength }` ;
  `LegalValues` indexé par `key` (`editeur.denomination`…). Les plans qui supposaient `name` utilisent `key`.
- **A2 — Unicité des acceptations.** `LegalAcceptance.scopeKey` (= `orgId ?? ""`), unique
  `(userId, versionId, scopeKey)` (MySQL tolère plusieurs NULL). `recordAcceptance` écrit `scopeKey` et s'appuie sur
  cette contrainte (plus de dédoublonnage par lecture).
- **A3 — Texte accepté.** Texte = Markdown aux variables résolues (`renderLegal(...).text` du socle), hash =
  `legalTextHash(text)` du socle. `acceptation` n'en recalcule pas sa propre version.
- **A4 — Contrat d'acceptation** (producteur : `acceptation`) : `recordAcceptance(db, { userId, versionId, orgId?,
  expectedHash?, meta? })` et `getPendingAcceptances(userId, now?, { includeInitial? })`. `recordAcceptance` écrit
  l'audit `LEGAL_TERMS_ACCEPTED` via `db.activityLog.create` dans la transaction (`logActivity` n'accepte pas de
  client transactionnel) : écart assumé. `inscription` adopte cet ordre d'arguments, passe `includeInitial: true` et
  ne journalise pas une seconde fois. À `/register`, la version vient de `getRequiredVersion("terms")` (le compte
  n'existe pas encore) ; `null` → aucune acceptation enregistrée, case toujours obligatoire.
- **A5 — `INITIAL`.** La garde n'exige jamais une version `INITIAL` (comptes existants non bloqués) ; l'inscription
  l'enregistre (`includeInitial: true`).
- **A6 — Panel et registre SEO.** `panel` dépend aussi de `pages-publiques` : il lit `SITE_PAGES` à dix pages, sans
  fusion avec le registre légal. Les compteurs de `e2e/platform/site-pages.spec.ts` (8 → 10) sont mis à jour par
  `panel` ; `src/app/api/platform/pages/__tests__/route.test.ts` (8 → 10) par `pages-publiques`.
- **A7 — Aperçu.** Une seule route d'aperçu : `POST /api/platform/legal/documents/[key]/preview` de `publication`.
  `panel` ne crée pas `src/app/platform/pages/[key]/apercu/route.ts` et consomme les routes de `publication`
  (tableau du plan 2).
- **A8 — Dates.** Fuseau `Africa/Porto-Novo` pour tout le chantier. Le socle ajoute `src/lib/legal/dates.ts` :
  `LEGAL_TIME_ZONE`, `formatLegalDate(date)` (`JJ/MM/AAAA`), `startOfLegalDay(date)`, `minEffectiveAt(now)` (minuit
  local du lendemain), `defaultEffectiveAt(now)` (minuit local à J+30). `publication` valide `effectiveAt >=
  minEffectiveAt(now)` (et non `now + 24 h`) ; `panel`, `pages-publiques` et `acceptation` formatent avec ces helpers.
- **A9 — Repli.** Le socle expose `LEGAL_FALLBACK_CONTACT_EMAIL` dans le registre ; `pages-publiques` l'utilise.
- **A10 — Variable vide à l'affichage.** Sur une base neuve, la version `INITIAL` peut citer des variables encore
  vides. `pages-publiques` affiche alors `[non renseigné]` à la place (jamais une erreur) ; `reglages` signale dans le
  formulaire les champs vides utilisés par une version en vigueur. La publication reste bloquée sur variable vide.
- **A11 — Fichiers ajoutés aux lots** (absents du § 8.3 initial) :
  - socle : `src/lib/legal/dates.ts` + test, `src/lib/legal/__tests__/schema.test.ts`, `src/test-setup.ts`,
    `src/lib/activity-labels.ts` et son test (libellés des 5 `ActivityType`), `docs/v4/features/roles-permissions.md` ;
  - reglages : `src/lib/platform-settings-tabs.ts`, `src/lib/__tests__/platform-settings-tabs.test.ts`,
    `src/components/marketing/__tests__/PublicSiteFooter.test.tsx`, `e2e/platform/settings-legal.spec.ts`,
    `e2e/public/contact-footer.spec.ts` ;
  - publication : `src/lib/jobs/__tests__/email-kinds.test.ts`, `src/app/api/platform/legal/**` (déjà),
    `src/lib/legal/__tests__/initial-content.test.ts` ;
  - panel : `e2e/platform/panel-contenu-legal.spec.ts` ;
  - pages-publiques : `src/app/api/platform/pages/__tests__/route.test.ts`, `e2e/platform/site-pages.spec.ts`, `e2e/helpers/pages-legales.ts` ;
  - inscription : `src/app/api/auth/__tests__/register.test.ts`, `src/lib/__tests__/api-auth-setup-password.test.ts`,
    `e2e/public/register.spec.ts`, `e2e/public/setup-password.spec.ts`, `e2e/public/recaptcha.spec.ts`,
    `e2e/public/event-register-newcomer.spec.ts`, `e2e/helpers/inscription-cgu.ts`.
  - Chaque lot liste aussi `docs/v4/features/pages-legales-et-acceptation.md` avec la mention « section <nom>
    seulement » ; le socle n'y crée que le squelette.
- **A12 — Permissions inutilisées.** Les trois clés restent dans `DYNAMIC_KEYS` jusqu'à la fin ; leur retrait est une
  issue d'intégration sur `feature/pages-legales` après fusion de tous les lots.
- **A13 — E-mails.** `publication` enfile par `job.createMany` (paquets de 500) dans la transaction de publication,
  priorité `low`, kind `legal.version-published` (`LEGAL_EMAIL_KIND`). Un `MAJOR` d'un document à accepter sans
  e-mail est refusé (422). Destinataires de `service-terms` : propriétaires hors staff, dédoublonnés par adresse.
  L'annulation n'envoie pas d'e-mail.
- **A14 — Acceptation et annulation.** `recordAcceptance` refuse une version annulée (`VERSION_NOT_FOUND`).
- **A15 — Description SEO de `privacy`.** `pages-publiques` la neutralise (« Comment Badge protège et traite les
  données personnelles. ») et met à jour le test qui la cite.

- **A12 (2026-12-06) — Seed de démo.** `prisma/seed/demo/notifications/activity.ts` entre dans le périmètre exclusif du socle (qui introduit les 5 `ActivityType`) : ajouter `PLATFORM_LEGAL_SETTINGS_UPDATED`, `LEGAL_DRAFT_UPDATED`, `LEGAL_VERSION_PUBLISHED`, `LEGAL_VERSION_CANCELLED`, `LEGAL_TERMS_ACCEPTED` à `ACTIVITY_NOT_SEEDED` (test `activity.test.ts`). Aucun autre lot n'y touche.

- **A16 (2026-12-06) — Réglages légaux vides à l'inscription.** `recordAcceptance` lève `TEXT_UNRESOLVED` si une variable de la version requise est vide : `POST /api/auth/register` et `POST /api/auth/setup-password` interceptent `LegalAcceptanceError` `TEXT_UNRESOLVED` et répondent 503 `{ code: "LEGAL_SETTINGS_INCOMPLETE" }` (jamais 500), sans créer de compte (transaction annulée) ; la page affiche « Inscription momentanément indisponible : les informations légales de la plateforme ne sont pas renseignées. » La preuve reste obligatoire.
- **A17 (2026-12-07) — `e2e/platform/site-pages.spec.ts`.** Le fichier appartient à `pages-publiques` (qui agrandit le registre SEO et met à jour les compteurs, 9 → 11 lignes, 8 → 10 liens, exigés par le e2e CI) ; `panel` ne le touche plus. Remplace la répartition de A6 sur ce seul fichier.
