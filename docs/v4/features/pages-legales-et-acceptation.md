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

_À rédiger par le lot `reglages`._

## Publication

_À rédiger par le lot `publication`._

## Panel

_À rédiger par le lot `panel`._

## Pages publiques

_À rédiger par le lot `pages-publiques`._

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

_À rédiger par le lot `inscription`._
