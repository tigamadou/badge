# Feature — Pages légales éditables et acceptation

> **Statut** : en construction (mission `pages-legales`)
> **Spec** : [47 — pages légales éditables et acceptation](../specs/2026-12-06-47-v4-pages-legales-editables-et-acceptation.md)

## Objectif

Les cinq documents légaux (mentions légales, confidentialité, cookies, CGU, conditions de service) deviennent des
contenus Markdown versionnés, éditables par le staff plateforme, avec des variables alimentées par les informations
légales et de contact de la plateforme.
Chaque version publiée est immuable ; les CGU et les conditions de service exigent une acceptation tracée, preuve du
texte exact accepté.

## Socle

Le socle pose ce que tous les autres lots partagent ; il n'expose ni route ni écran.

**Modèles** (`prisma/schema.prisma`) :
- `LegalDocumentDraft` : un brouillon par document (`documentKey`), qui survit aux publications.
- `LegalDocumentVersion` : version publiée et **immuable** (`number` unique par clé, `change` `INITIAL` | `MAJOR` |
  `MINOR`, `effectiveAt`, `cancelledAt`). Le code ne la modifie jamais, sauf pour l'annulation et le suivi des e-mails.
- `LegalRenderedText` : texte résolu, adressé par son empreinte sha256.
- `LegalAcceptance` : acceptation d'une version par un utilisateur (`scopeKey` vaut `""` ou l'identifiant de
  l'organisation au nom de laquelle on accepte ; il garantit l'unicité, MySQL acceptant plusieurs `NULL` dans un index
  unique). Une version ou un texte rendu référencé ne peut pas être supprimé.
- `PlatformSettings` gagne 17 champs d'informations légales et de contact (défaut `""`).
- Cinq `ActivityType` : `PLATFORM_LEGAL_SETTINGS_UPDATED`, `LEGAL_DRAFT_UPDATED`, `LEGAL_VERSION_PUBLISHED`,
  `LEGAL_VERSION_CANCELLED`, `LEGAL_TERMS_ACCEPTED`.

**Registre** (`src/lib/legal/registry.ts`) : cinq clés fixes (`legal-notice`, `privacy`, `cookies`, `terms`,
`service-terms`) avec chemin public, libellé et règle d'acceptation (`terms` par l'utilisateur, `service-terms` par un
propriétaire d'organisation). `LEGAL_FALLBACK_CONTACT_EMAIL` est l'adresse affichée quand la base est illisible.

**Variables** (`src/lib/legal/variables.ts`) : syntaxe `{{groupe.champ}}`, liste fermée de 17 variables
(`editeur.*`, `hebergeur.*`, `donnees.*`, `contact.*`). Une variable inconnue reste telle quelle et est signalée ; une
variable vide est remplacée par rien et signalée. Les valeurs sont échappées avant le rendu : une valeur ne peut ni
injecter du Markdown ni recréer une variable.

**Rendu** : `renderSafeMarkdown` (`src/lib/markdown/safe-render.ts`, partagé avec la documentation des pages) produit
un HTML sans HTML brut, sans image, aux liens filtrés. `renderLegal` résout les variables puis rend ; `legalTextHash`
donne l'empreinte du texte résolu.

**Dates** (`src/lib/legal/dates.ts`) : tout le chantier compte en `Africa/Porto-Novo`. Une entrée en vigueur se place à
minuit local ; le minimum est le lendemain, le défaut J+30.

**Version en vigueur et version exigée** (`src/lib/legal/versions-read.ts`) : la version en vigueur est celle de plus
grand numéro dont `effectiveAt <= maintenant`, hors annulées ; une version future est « à venir ». La version exigée
d'un document à accepter est la dernière `MAJOR` ou `INITIAL` en vigueur : une correction mineure ne redemande rien.

**E-mail** : la priorité `low` (`-10`) passe après `normal` et `high` dans la file des envois, pour les notifications en
masse.

**Permissions** (`SUPER_ADMIN` seul, aucun rôle système) : `settings.legal.update`, `legal.publish`,
`legal.acceptances.read`.

## Informations légales et contact

Le super-admin saisit ces informations dans `/platform/settings`, onglet « Informations légales ». Les clés sont les
variables du socle (`LEGAL_VARIABLES`) ; chaque clé est stockée dans la colonne de `PlatformSettings` qui lui est liée.

| Variable | Usage |
| --- | --- |
| `editeur.*` (dénomination, forme, capital, RCCM, IFU, adresse, directeur de la publication) | Pages légales ; la dénomination suit « © année » dans le pied de page public |
| `hebergeur.*` (nom, adresse, pays) | Pages légales |
| `donnees.contact_email`, `donnees.apdp_reference` | Pages légales ; le contact figure aussi sur `/contact` (« Données personnelles ») |
| `contact.email`, `contact.support_email`, `contact.telephone`, `contact.adresse`, `contact.horaires` | Pied de page public, page `/contact` ; `contact.email` et `contact.telephone` servent aussi de repli au pied des e-mails de la plateforme |

- **Route** : `GET` (permission `settings.read`) et `PATCH` (permission `settings.legal.update`) sur
  `/api/platform/settings/legal`. Le corps du `PATCH` ne contient que les champs modifiés (schéma strict, e-mails valides
  ou vides, longueurs bornées) ; réponses `200 { values, changed }`, `400 INVALID_BODY`, `409 LEGAL_FIELD_IN_USE`.
- **Règle du 409** : un champ effectivement vidé (non vide avant, vide après `trim`) et cité par la version en vigueur
  ou à venir d'une des cinq pages est refusé avec la liste des pages ; l'écriture est tout ou rien. Les versions annulées
  et les brouillons sont ignorés ; vider un champ déjà vide n'est jamais un conflit.
- **Signalement** : le formulaire avertit des champs vides cités par une version en vigueur ou à venir ; la page publique
  affiche `[non renseigné]` en attendant.
- **Audit** : `PLATFORM_LEGAL_SETTINGS_UPDATED`, avec les seuls champs modifiés et leurs nouvelles valeurs ; aucune
  écriture ni audit si rien ne change.
- **Repli** : champ vide = ligne absente du pied de page et de `/contact` ; base illisible = valeurs vides
  (`loadLegalSettingsSafe`), jamais d'erreur 500.
- **E-mails** : le contact Événement puis Organisation garde la priorité ; le contact plateforme ne sert que de repli, et
  une lecture plateforme en échec n'empêche jamais l'envoi.

## Publication

**Brouillon** (`src/lib/legal/drafts.ts`) : un brouillon par document, enregistré par `PUT .../draft`. Il survit aux
publications et peut contenir des variables inconnues ou vides : seule la publication les refuse, le contrôle (`check`)
les signale au panneau. Si la ligne manque, la lecture repart du corps de la dernière version non annulée sans rien
écrire. L'audit `LEGAL_DRAFT_UPDATED` ne contient jamais le corps (clé, longueur, changement ou non).

**Règles de publication** (`src/lib/legal/publish.ts`) : le corps publié est celui du brouillon, relu dans la
transaction ; la requête ne transporte jamais de corps. Corps vide, variable inconnue ou variable vide : refus, aucune
version créée.

| Document | Type | Entrée en vigueur | E-mail |
|---|---|---|---|
| À accepter (`terms`, `service-terms`) | Modification substantielle (`MAJOR`) | Minuit local du lendemain au plus tôt, défaut J+30 | Obligatoire |
| Informatif (`legal-notice`, `privacy`, `cookies`) | Modification substantielle (`MAJOR`) | Immédiate | Facultatif, défaut non |
| Tous | Correction mineure (`MINOR`) | Immédiate | Jamais |

Une seule version à venir par document : tant qu'une version non annulée n'est pas entrée en vigueur, toute nouvelle
publication (même mineure) est refusée. Deux publications simultanées ne peuvent pas prendre le même numéro. Le type
`INITIAL` n'est jamais publiable par l'API.

**Annulation** : possible si la version n'est pas annulée, pas encore en vigueur et sans aucune acceptation (conditions
posées dans le `where` de l'écriture). Elle n'envoie aucun e-mail et ne rappelle pas ceux déjà enfilés ; la version
précédente redevient la version exigée. Une version annulée garde son numéro, le suivant est toujours max + 1.

**E-mail unique** (`src/lib/legal/notify.ts`) : la publication et l'enfilement des `Job` se font dans une même
transaction, par paquets de 500, avec la priorité basse et le `kind` `legal.version-published`. La réclamation
(`emailsEnqueuedAt` nul vers posé) rend l'opération rejouable sans effet. Destinataires : pour `terms` et les documents
informatifs, utilisateurs non archivés, non bloqués, non staff, à e-mail vérifié ; pour `service-terms`, propriétaires
d'au moins une organisation non archivée (sans exigence d'e-mail vérifié). Une adresse n'apparaît jamais dans une
réponse d'API ni dans l'audit.

**Contenu initial** (migration `legal_initial_content`) : version 1 `INITIAL` en vigueur et brouillon identique pour
chacun des cinq documents, rejouable sans doublon et sans écraser un brouillon existant. Les textes sont **provisoires**
(conversion des pages codées en dur, variables `{{…}}` pour l'éditeur, l'hébergeur et les contacts) : le juriste les
réécrira, la première publication réelle sera une modification substantielle.

**Routes** (`/api/platform/legal/**`, staff plateforme) :

| Route | Permission | Réponse |
|---|---|---|
| `GET /documents` | `site_pages.read` | `{ documents }` |
| `GET /variables` | `site_pages.read` | `{ variables }` (valeurs actuelles) |
| `GET /documents/[key]/draft` | `site_pages.read` | `{ draft }` |
| `PUT /documents/[key]/draft` | `site_pages.update` | `{ draft }` |
| `POST /documents/[key]/preview` | `site_pages.read` | `{ html, unknown, empty }` (rien n'est écrit) |
| `GET /documents/[key]/versions` | `site_pages.read` | `{ versions }` |
| `GET /documents/[key]/versions/[number]` | `site_pages.read` | `{ version }` (avec le corps) |
| `POST /documents/[key]/publish` | `legal.publish` | `201 { version, emailsEnqueued }` |
| `POST /documents/[key]/versions/[number]/cancel` | `legal.publish` | `{ version }` |
| `GET /documents/[key]/acceptances` | `legal.acceptances.read` | `{ counts }` (`[]` pour un document informatif) |

Codes d'erreur : `404 NOT_FOUND` (clé ou numéro inconnu), `422 VALIDATION` (corps invalide), `422 VARIABLES`
(`unknown`, `empty`), `422 EMPTY_BODY`, `422 EFFECTIVE_DATE`, `409 UPCOMING_EXISTS` (`number`, `effectiveAt`),
`409 CONCURRENT`, `409 CANCEL_NOT_ALLOWED` (`reason` : `ALREADY_CANCELLED`, `IN_FORCE` ou `HAS_ACCEPTANCES`).

**Audits** : `LEGAL_DRAFT_UPDATED`, `LEGAL_VERSION_PUBLISHED` (clé, numéro, type, entrée en vigueur, e-mail, nombre de
destinataires), `LEGAL_VERSION_CANCELLED`.

## Panel

Dans `/platform/pages/[key]`, les cinq documents légaux ont deux onglets pilotés par l'URL : « Référencement »
(`?onglet=referencement`, défaut) et « Contenu » (`?onglet=contenu`). Les autres pages restent sans onglets. La liste
`/platform/pages` affiche les dix pages de `SITE_PAGES` (sans fusion avec le registre légal) et une colonne
« Contenu » (« Version n », « Version m à venir »).

**Parcours** : la page serveur charge le brouillon, les valeurs des variables, les versions et, si utile, les comptes
d'acceptation (`legal-data.ts`, lecture seule, une requête de comptage) ; le client (`LegalContentTab`) n'appelle que
les routes `/api/platform/legal/**` : enregistrement du brouillon, publication, annulation, lecture d'une version et
**aperçu** (route de `publication`, rien n'est écrit ; aucun HTML brut ni Prisma côté client). Après chaque action
réussie : `router.refresh()`. La logique pure (statuts, dates via `src/lib/legal/dates.ts`, regroupement des
variables, corps de requête, messages d'erreur en français) est dans `legal-form.ts` et `legal-actions.ts`.

**Permissions par bloc** (les routes restent l'autorité) :

| Bloc | Visible / actif avec |
|---|---|
| Éditeur, aperçu, variables, historique | `site_pages.read` ; sans `site_pages.update`, zone désactivée et aucun bouton |
| Formulaire « Publier une version », bouton « Annuler la version n » | `legal.publish` (absents du DOM sinon) |
| Colonne et nombre d'acceptations | `legal.acceptances.read` et document à accepter (aucune requête de comptage sinon) |

« Publier » est désactivé tant que le brouillon a des modifications non enregistrées (le serveur publie le brouillon
enregistré), si la date d'une substantielle à accepter est vide ou antérieure au lendemain, ou si une version à venir
existe ; une confirmation rappelle type, date et envoi d'e-mails. Les erreurs `409` et `422` (avec les listes de
variables inconnues et vides) s'affichent dans le formulaire. Aucun contrat de données n'est ajouté.

## Pages publiques

Cinq pages publiques, une par document légal (`LegalDocumentPage`, `src/components/marketing/legal/`) :

| URL | Clé légale |
|-----|-----------|
| `/mentions-legales` | `legal-notice` |
| `/confidentialite` | `privacy` |
| `/cookies` | `cookies` |
| `/cgu` | `terms` |
| `/conditions-de-service` | `service-terms` |

Chaque `page.tsx` est dynamique (`force-dynamic`), garde `generateMetadata` (registre SEO, voir
`pages-publiques.md`) et rend `LegalDocumentPage`. Aucun texte juridique n'est codé en dur ; les titres h1 sont fixes
(`TITLES`) pour rester valides sans version en base.

**Chargement** : `loadLegalPage(key, ?version, now?)` lit uniquement via le socle (`versions-read`, `loadLegalValues`,
`renderLegal`), jamais Prisma directement. Chaîne de rendu : variables résolues, puis Markdown sûr (aucun HTML brut, liens
filtrés), HTML injecté dans le conteneur `legal-prose`. Résultat : `document`, `unavailable` ou `not-found`.

**Affichage** :
- version en vigueur (`getCurrentVersion`, annulées exclues par le socle) : « Version n — en vigueur depuis le
  JJ/MM/AAAA » ;
- version à venir plus récente que celle affichée : encart « Une nouvelle version entre en vigueur le … » avec lien
  `?version=n` ;
- `?version=n` (entier strict positif) : une version inexistante ou mal formée répond 404 ; une version annulée est
  affichée, marquée « jamais entrée en vigueur » ; une ancienne version porte un bandeau « n'est plus en vigueur » ; une
  version à venir est affichée avec sa date ;
- « Historique des versions » : numéro (lien), type, publiée le, en vigueur le, statut ; la version affichée est repérée.

**Variable vide** : remplacée par `[non renseigné]` (jamais d'erreur ni de ligne vide). Une variable **inconnue** bascule
sur le repli.

**Repli** : base illisible, aucune version en vigueur, variable inconnue ou rendu en erreur → « Document momentanément
indisponible » avec l'adresse de secours (`LEGAL_FALLBACK_CONTACT_EMAIL`), statut 200, h1 conservé ; l'erreur est
journalisée (clé, jamais le corps).

**Dates** : `formatLegalDate` du socle (`JJ/MM/AAAA`, fuseau `Africa/Porto-Novo`) ; `now` est injectable.

## Acceptation

**Qui doit accepter quoi.** Les CGU (`terms`) sont acceptées par chaque utilisateur ; les conditions de service
(`service-terms`) par un propriétaire de chaque organisation, au nom de celle-ci. Un propriétaire d'une organisation en
attente est redirigé ; les autres membres voient un bandeau « Les conditions de service doivent être acceptées par un
propriétaire de … ». Un seul propriétaire suffit pour tous, et un propriétaire ajouté ensuite n'est pas bloqué. Un
propriétaire de plusieurs organisations coche une case par organisation. Les organisations archivées sont ignorées.

**Version exigée.** C'est la dernière version `MAJOR` en vigueur (`getRequiredVersion`). Elle est satisfaite par une
acceptation de numéro supérieur ou égal : une correction `MINOR` ne redemande rien, et accepter en avance une version à
venir couvre son entrée en vigueur. La version `INITIAL` ne bloque jamais la garde (comptes antérieurs sans
acceptation) ; elle n'est exigée qu'à l'inscription.

**Garde.** `requireLegalAcceptance` est appelée par les layouts `/account`, `/org/[orgId]` et `/event/[eventId]` et
redirige vers `/conditions/accepter?retour=<chemin>`. Ne sont jamais bloqués : `/e/[slug]`, le scan, la vérification
d'un badge, les routes API. Le staff plateforme est exempté.

**Écran `/conditions/accepter`.** Un bloc par document et par organisation : texte rendu dans une zone défilante, case
« J'ai lu et j'accepte… » non cochée par défaut ; « Accepter et continuer » reste désactivé tant que toutes les cases
bloquantes ne sont pas cochées. Une version à venir apparaît avec « Entre en vigueur le JJ/MM/AAAA » et une case
facultative. Liens : « Se déconnecter » et « Demander la fermeture de mon compte » (`mailto:` vers
`donnees.contact_email`, sinon `contact.email`, sinon masqué). Si le texte est irrésoluble ou la base illisible, l'écran
affiche « Document momentanément indisponible » et l'adresse de secours, sans formulaire. Après acceptation, retour
sur la page d'origine, ou `/select` si le chemin de retour est invalide.

**Bandeaux.** Une version `MAJOR` à venir non acceptée affiche « Les CGU changent le JJ/MM/AAAA — Consulter et
accepter » (ou la variante conditions de service d'une organisation) ; masquable, mémorisé pour la session du
navigateur (`sessionStorage`, par version et organisation).

**Preuve conservée.** Le texte rendu exact (dédoublonné par son sha256 dans `LegalRenderedText`), son hash, l'adresse IP,
l'agent utilisateur, la version, l'utilisateur et l'organisation éventuelle, plus l'audit `LEGAL_TERMS_ACCEPTED`. La
route refuse (409 `TEXT_CHANGED`) un hash qui ne correspond plus au rendu courant.

**API** : `POST /api/legal/accept`, corps `{ items: [{ versionId, orgId?, renderedTextHash }], retour? }`, réponse
`{ ok, redirectTo }`. Codes : 400 `INVALID_BODY`, 401 `NOT_AUTHENTICATED`, 409 `TEXT_CHANGED`, 422 `NOTHING_TO_ACCEPT` |
`INVALID_ITEM` | `MISSING_ITEMS`, 429 `RATE_LIMITED` (20 par minute et par utilisateur). Le statut est recalculé côté
serveur : aucune confiance dans `orgId` ni dans les versions envoyées. Un rejeu identique répond 200 sans doublon.

**Contrat pour le lot `inscription`** (`src/lib/legal/acceptance.ts`) :
- `getPendingAcceptances(userId, now?, { includeInitial })` : acceptations bloquantes (`PendingAcceptance[]`) ;
  `includeInitial: true` compte aussi la version `INITIAL`.
- `recordAcceptance(db, { userId, versionId, orgId?, expectedHash?, meta? })` : utilisable avec `prisma` ou le `tx`
  d'une transaction ; écrit texte rendu, acceptation et audit `LEGAL_TERMS_ACCEPTED` (par `db.activityLog.create`, donc
  dans la transaction) ; idempotent (`created: false`, rien d'écrit) ; refuse une version annulée
  (`VERSION_NOT_FOUND`). L'appelant ne journalise pas une seconde fois. `acceptanceMetaFromRequest(req)` fournit
  `meta`.

**Hors périmètre volontaire** : aucun blocage des routes API, du scan, de `/e/[slug]` ni de la vérification de badge ;
pas de middleware ; pas de nouvelle permission (l'acceptation est l'acte de l'utilisateur sur son compte).

## Inscription

**Cases exigées par écran.**
- `/register` : une case « J'accepte les CGU » (le mot « CGU » ouvre `/cgu` dans un nouvel onglet, la saisie n'est pas
  perdue). Sans case cochée, le formulaire affiche « Vous devez accepter les CGU pour créer un compte. » sous la case et
  n'envoie rien.
- `/setup-password` (activation d'une invitation) : le serveur calcule ce qu'il reste à accepter pour le compte invité
  (`getPendingAcceptances` avec `includeInitial: true`). Une case « J'accepte les CGU » si elles ne sont pas acceptées,
  et une case « J'accepte les conditions de service pour <organisation> » par organisation dont le compte est
  propriétaire et dont les conditions ne sont pas déjà acceptées (lien vers `/conditions-de-service`). Un membre simple
  n'a que la case CGU ; un staff plateforme n'en a aucune ; un compte déjà à jour garde le formulaire inchangé.

**Version enregistrée.** À `/register`, la version exigée à l'instant de l'inscription (`getRequiredVersion("terms")`,
version `INITIAL` comprise), jamais une version à venir. Le compte et la preuve (texte rendu, hash, IP, agent, audit
`LEGAL_TERMS_ACCEPTED`) sont écrits dans **une seule transaction** : si la preuve échoue, aucun compte n'est créé et
aucun e-mail de vérification n'est envoyé. À `/setup-password`, mot de passe et preuves sont de même dans une seule
transaction. Les comptes antérieurs ne sont pas concernés à l'inscription : ils sont traités par la garde des layouts.

**API.** `POST /api/auth/register` gagne `acceptTerms: boolean` ; `POST /api/auth/setup-password` gagne
`acceptTerms?: boolean` et `acceptServiceTermsOrgIds?: string[]`. Réponse 422
`{ code: "ACCEPTANCE_REQUIRED", error, missing: [{ documentKey, orgId }] }` quand une case manque. Ordre des contrôles :
à `/register`, limitation de débit, corps, reCAPTCHA, acceptation, puis e-mail déjà pris (un 422 ne révèle rien sur
l'existence d'un compte) ; à `/setup-password`, un jeton invalide reste `400 INVALID_OR_EXPIRED_TOKEN` avant tout
contrôle d'acceptation. Le serveur ignore la liste du client : une organisation dont l'utilisateur n'est pas
propriétaire est ignorée. La case reste obligatoire à `/register` même si aucune version des CGU n'est publiée ; aucune
preuve n'est alors écrite.

**Inégalité de preuve assumée (§ 5.5).** À l'inscription, la preuve des conditions de service n'est pas exigée d'un
compte qui crée seul son organisation plus tard : cette acceptation passe par la garde des layouts. Seul un propriétaire
invité accepte les conditions de service à l'activation, case par organisation.

**Limite connue.** `recordAcceptance` refuse un texte dont les variables légales ne sont pas résolues
(`TEXT_UNRESOLVED`). Tant que les réglages légaux de la plateforme (éditeur, contact) ne sont pas renseignés, une
version publiée qui les utilise ne peut pas être acceptée : `/api/auth/register` et `/api/auth/setup-password`
répondent alors `503 LEGAL_SETTINGS_INCOMPLETE` (arbitrage A16), sans créer de compte ni modifier l'invitation, et
`/register` comme l'écran d'activation affichent « Inscription momentanément indisponible : les informations légales de
la plateforme ne sont pas renseignées. ». Les parcours e2e qui créent un compte posent une version sans variable.
