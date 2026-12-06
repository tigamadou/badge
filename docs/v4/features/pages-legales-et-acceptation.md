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

_À rédiger par le lot `acceptation`._

## Inscription

_À rédiger par le lot `inscription`._
