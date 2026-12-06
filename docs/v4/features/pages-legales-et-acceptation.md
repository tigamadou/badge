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

_À rédiger par le lot `panel`._

## Pages publiques

_À rédiger par le lot `pages-publiques`._

## Acceptation

_À rédiger par le lot `acceptation`._

## Inscription

_À rédiger par le lot `inscription`._
