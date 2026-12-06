# Socle — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : poser, avant tous les autres lots, ce que les six autres se partagent : le schéma Prisma et sa migration
(modèles légaux, champs légaux et de contact de `PlatformSettings`, `ActivityType`), les trois permissions nouvelles,
le registre des cinq documents, les variables `{{groupe.champ}}` et le rendu légal, le rendu Markdown sûr partagé, la
lecture des versions, la priorité d'e-mail `low`, les fabriques de test et le squelette de la doc feature. **Aucune
route API, aucune UI.**

**Architecture** : changements additifs (aucun champ existant ne change). Une seule migration de schéma
`prisma/migrations/<horodatage>_legal_schema/`. Permissions au catalogue, attribuées à **aucun** rôle système
(`SUPER_ADMIN` seul, calculé). Le rendu Markdown sûr sort de `src/lib/page-docs/render.ts` vers
`src/lib/markdown/safe-render.ts` ; `renderDocHtml` devient un simple appel du module partagé (comportement et tests
existants inchangés). Le module `src/lib/legal/` ne lit la base que dans `versions-read.ts` et `loadLegalValues`.

**Stack** : Prisma 6 / MySQL 8, TypeScript 5, `markdown-it`, Vitest 4 (vrai MySQL de test, `badge_<lot>_test`).

**Spec** : `docs/v4/specs/2026-12-06-47-v4-pages-legales-editables-et-acceptation.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `pages-legales`, lot 0 (`socle`) sur 7.

## Exécution

- **Mission** : `pages-legales` · **Issue** : à créer
- **Branche** : `feature/pages-legales-socle` · **Base** : `feature/pages-legales` · **Profil** : `complet`
- **Dépendances** : aucune (lots qui doivent être fusionnés dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 9

- [x] **Tâche 1** Schéma Prisma, migration, reset de test · `feature/pages-legales-socle`
  - [x] Test de contraintes du schéma (écrit d'abord, rouge)
  - [x] Modèles, enum, champs `PlatformSettings`, `ActivityType`
  - [x] `make migration NOM=legal_schema`, relecture, `make migrations-check`
  - [x] Reset des nouvelles tables dans `src/test-setup.ts`
- [x] **Tâche 2** Permissions (catalogue, rôles système, tests)
- [x] **Tâche 3** Priorité d'e-mail `low`
- [x] **Tâche 4** Rendu Markdown sûr partagé
- [x] **Tâche 5** Registre, variables, rendu légal, dates
- [x] **Tâche 6** Fabriques de test
- [x] **Tâche 7** Lecture des versions
- [x] **Tâche 8** Squelette de la doc feature
- [~] **Tâche 9** Vérification du lot

> Reprise : tâche 9 : lint, typecheck, couverture 100 % du lot, migrations-check et périmètre OK ; reste 1 test rouge hors périmètre (prisma/seed/demo/notifications/activity.ts : ajouter les 5 nouveaux ActivityType à ACTIVITY_NOT_SEEDED), à trancher par le lead.

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `prisma/schema.prisma`
- `prisma/migrations/*_legal_schema/**` [nouveau]
- `src/lib/legal/registry.ts` [nouveau]
- `src/lib/legal/variables.ts` [nouveau]
- `src/lib/legal/render.ts` [nouveau]
- `src/lib/legal/dates.ts` [nouveau]
- `src/lib/legal/versions-read.ts` [nouveau]
- `src/lib/legal/__tests__/registry.test.ts` [nouveau]
- `src/lib/legal/__tests__/variables.test.ts` [nouveau]
- `src/lib/legal/__tests__/render.test.ts` [nouveau]
- `src/lib/legal/__tests__/versions-read.test.ts` [nouveau]
- `src/lib/legal/__tests__/dates.test.ts` [nouveau]
- `src/lib/legal/__tests__/schema.test.ts` [nouveau] (contraintes du schéma ; A11)
- `src/lib/activity-labels.ts` (libellés des 5 `ActivityType`, A11)
- `src/lib/__tests__/activity-labels.test.ts` (A11)
- `prisma/seed/demo/notifications/activity.ts` (A12 : les 5 nouveaux types ajoutés à `ACTIVITY_NOT_SEEDED`)
- `src/lib/markdown/**` [nouveau]
- `src/lib/page-docs/render.ts`
- `src/lib/jobs/constants.ts`
- `src/lib/jobs/enqueue-email.ts`
- `src/lib/jobs/__tests__/enqueue-email.test.ts`
- `src/lib/permissions/catalog.ts`
- `src/lib/permissions/system-roles.ts`
- `src/lib/permissions/__tests__/**`
- `src/test/factories.ts`
- `src/test-setup.ts` (reset des tables légales ; A11)
- `docs/v4/features/roles-permissions.md` (les trois clés `legal.*`, A11)
- `docs/v4/features/pages-legales-et-acceptation.md` [nouveau] (squelette seulement ; chaque autre lot remplit sa section : « section <nom> seulement »)
- `docs/v4/plans/pages-legales/0-socle.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `src/lib/permissions/labels.ts` (aucun nouveau domaine : les clés `legal.*` utilisent le domaine existant
  `site_pages`, voir tâche 2), `src/lib/jobs/process-batch.ts`, `src/lib/jobs/email-kinds.ts` (le `kind` d'e-mail
  appartient à `publication`), `src/lib/activity-log.ts`, `src/lib/site-pages/registry.ts` (`pages-publiques`),
  `src/lib/mail.ts` (`reglages`), `src/components/page-docs/DocBody.tsx`, `src/lib/page-docs/__tests__/render.test.ts`
  (doit rester vert sans modification).
- `docs/v4/architecture.md` (liste de permissions : revient à `acceptation`).

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles lues dans `.claude/devteam.projet.md` et `CLAUDE.md` : tests sur la base `badge_<lot>_test` uniquement
(garde-fou `src/test-guard.ts`), **aucun mock de Prisma ni de la base**, données préparées par les fabriques de
`src/test/factories.ts` (faker, base de test), ne jamais modifier le code de production pour faire passer un test
(s'arrêter et le signaler), couverture **100 %** sur `src/lib/**`, soft delete partout (les versions légales ne sont
**jamais** supprimées ni modifiées par le code), commentaires en français, identifiants en anglais, messages et
libellés en français avec accents. Pas de `retry` ni de contournement pour masquer une instabilité ; toutes les
commandes passent par `make`. Aucun commit ne touche `.env`, compose ni Dockerfile.

## Points de revue

1. **Contrats du § 8.2 figés** : les signatures de la section « Contrats exposés » ci-dessous sont exactes ; six lots
   les consomment. Toute divergence (nom, type, valeur d'enum) est un défaut bloquant.
2. **Migration** : `make migrations-check` vert ; SQL relu (enum `ActivityType` étendu, 17 colonnes `PlatformSettings`
   avec défaut `''`, pas de perte de données, FK `SetNull`/`Cascade` comme décrit) ; une seule migration de schéma.
3. **Immuabilité** : aucun code du lot n'écrit dans `LegalDocumentVersion` hors fabriques de test.
4. **Sécurité du rendu** : `html: false`, liens filtrés, pas d'images ; les valeurs de variables sont échappées avant
   le rendu (une valeur ne peut ni injecter du Markdown ni recréer `{{…}}`).
5. **`DYNAMIC_KEYS`** : les trois clés ajoutées y sont avec une justification ; aucune autre exemption.
6. **Priorité `low`** : un job `low` est réservé après un job `normal` plus récent (test d'ordre en base).

Pas d'UI dans ce lot : aucun test e2e ni contrôle visuel.

## Contrats exposés (à reproduire à l'identique)

**Prisma** (`prisma/schema.prisma`)

```prisma
enum LegalChangeType { INITIAL MAJOR MINOR }

model LegalDocumentDraft {
  documentKey String   @id @db.VarChar(40)
  body        String   @db.Text
  updatedAt   DateTime @updatedAt
  updatedById String?
  updatedBy   User?    @relation("LegalDraftUpdatedBy", fields: [updatedById], references: [id], onDelete: SetNull)
}

model LegalDocumentVersion {
  id               String          @id @default(cuid())
  documentKey      String          @db.VarChar(40)
  number           Int
  body             String          @db.Text
  change           LegalChangeType
  publishedAt      DateTime        @default(now())
  effectiveAt      DateTime
  publishedById    String?
  publishedBy      User?           @relation("LegalVersionPublishedBy", fields: [publishedById], references: [id], onDelete: SetNull)
  notifyByEmail    Boolean         @default(false)
  emailsEnqueuedAt DateTime?
  cancelledAt      DateTime?
  acceptances      LegalAcceptance[]
  @@unique([documentKey, number])
  @@index([documentKey, effectiveAt])
}

model LegalRenderedText {
  sha256      String            @id @db.Char(64)
  content     String            @db.LongText
  createdAt   DateTime          @default(now())
  acceptances LegalAcceptance[]
}

model LegalAcceptance {
  id               String               @id @default(cuid())
  userId           String
  user             User                 @relation("LegalAcceptances", fields: [userId], references: [id], onDelete: Cascade)
  versionId        String
  version          LegalDocumentVersion @relation(fields: [versionId], references: [id], onDelete: Restrict)
  orgId            String?
  organization     Organization?        @relation("LegalAcceptances", fields: [orgId], references: [id], onDelete: SetNull)
  scopeKey         String               @default("") @db.VarChar(40)   // "" (utilisateur) ou orgId (au nom d'une organisation)
  renderedTextHash String               @db.Char(64)
  renderedText     LegalRenderedText    @relation(fields: [renderedTextHash], references: [sha256], onDelete: Restrict)
  acceptedAt       DateTime             @default(now())
  ipAddress        String?              @db.VarChar(45)
  userAgent        String?              @db.VarChar(512)
  @@unique([userId, versionId, scopeKey])
  @@index([versionId])
}
```

`scopeKey` existe parce que MySQL accepte plusieurs `NULL` dans un index unique : sans lui, l'unicité
`(userId, versionId, orgId)` de la spec ne tiendrait pas pour les acceptations sans organisation. Les producteurs
écrivent `scopeKey = orgId ?? ""`. Les relations inverses (`User.legalAcceptances`, `User.legalDraftsUpdated`,
`User.legalVersionsPublished`, `Organization.legalAcceptances`) sont déclarées sur `User` et `Organization`.

`PlatformSettings` : 17 champs `String @default("")` (`@db.VarChar(500)` pour les quatre adresses
`editeurAdresse`, `hebergeurAdresse`, `contactAdresse`, `donneesApdpReference` ; `@db.VarChar(255)` pour les autres ;
`@db.VarChar(50)` pour `contactTelephone`) : `editeurDenomination`, `editeurForme`, `editeurCapital`, `editeurRccm`,
`editeurIfu`, `editeurAdresse`, `editeurDirecteurPublication`, `hebergeurNom`, `hebergeurAdresse`, `hebergeurPays`,
`donneesContactEmail`, `donneesApdpReference`, `contactEmail`, `contactSupportEmail`, `contactTelephone`,
`contactAdresse`, `contactHoraires`.

`ActivityType` gagne : `PLATFORM_LEGAL_SETTINGS_UPDATED`, `LEGAL_DRAFT_UPDATED`, `LEGAL_VERSION_PUBLISHED`,
`LEGAL_VERSION_CANCELLED`, `LEGAL_TERMS_ACCEPTED`.

**`src/lib/legal/registry.ts`**

```ts
export const LEGAL_DOCUMENT_KEYS = ["legal-notice", "privacy", "cookies", "terms", "service-terms"] as const;
export type LegalDocumentKey = (typeof LEGAL_DOCUMENT_KEYS)[number];
export type LegalAcceptedBy = "user" | "org-owner";
export type LegalDocumentDef = {
  key: LegalDocumentKey;
  path: string;                       // "/mentions-legales", "/confidentialite", "/cookies", "/cgu", "/conditions-de-service"
  label: string;                      // « Mentions légales », « Politique de confidentialité », « Cookies », « Conditions générales d'utilisation », « Conditions de service »
  requiresAcceptance: boolean;        // true pour terms et service-terms
  acceptedBy: LegalAcceptedBy | null; // "user" (terms), "org-owner" (service-terms), null sinon
};
export const LEGAL_DOCUMENTS: readonly LegalDocumentDef[];   // ordre : legal-notice, privacy, cookies, terms, service-terms
export const LEGAL_FALLBACK_CONTACT_EMAIL: string;           // "contact@badge.app" (repli base illisible)
export function isLegalDocumentKey(value: unknown): value is LegalDocumentKey;
export function getLegalDocument(key: LegalDocumentKey): LegalDocumentDef;
```

**`src/lib/legal/variables.ts`**

```ts
export type LegalVariableKey =
  | "editeur.denomination" | "editeur.forme" | "editeur.capital" | "editeur.rccm" | "editeur.ifu"
  | "editeur.adresse" | "editeur.directeur_publication"
  | "hebergeur.nom" | "hebergeur.adresse" | "hebergeur.pays"
  | "donnees.contact_email" | "donnees.apdp_reference"
  | "contact.email" | "contact.support_email" | "contact.telephone" | "contact.adresse" | "contact.horaires";
export type LegalSettingsField =   // champ Prisma de PlatformSettings (liste des 17 noms ci-dessus)
  "editeurDenomination" | /* … */ "contactHoraires";
export type LegalVariableGroup = "editeur" | "hebergeur" | "donnees" | "contact";
export type LegalVariable = {
  key: LegalVariableKey;
  field: LegalSettingsField;
  group: LegalVariableGroup;
  label: string;                    // libellé français du formulaire et de l'éditeur
  kind: "text" | "email";
  maxLength: number;                // = longueur de colonne (500 adresses, 50 téléphone, 255 sinon)
};
export type LegalValues = Record<LegalVariableKey, string>;   // indexé par `key` (A1), jamais par `name`
export const LEGAL_VARIABLES: readonly LegalVariable[];      // 17 entrées, ordre du § 5.1
export const LEGAL_SETTINGS_FIELDS: readonly LegalSettingsField[];
export function isLegalVariableKey(value: string): value is LegalVariableKey;
export function extractVariables(body: string): string[];    // noms distincts, ordre d'apparition, inconnus compris ; syntaxe {{ nom }}, espaces tolérés
export function resolveVariables(
  body: string,
  values: Partial<Record<string, string>>,
): { text: string; unknown: string[]; empty: string[] };
export function toLegalValues(settings: Partial<Record<LegalSettingsField, string>> | null): LegalValues;
export function loadLegalValues(): Promise<LegalValues>;     // lit PlatformSettings "singleton" ; ligne absente : 17 chaînes vides
```

`resolveVariables` : une variable connue et non vide (après `trim`) est remplacée par sa valeur **échappée Markdown**
(retours à la ligne ramenés à une espace, caractères `\ \` * _ { } [ ] ( ) # + ! | < > ~` précédés d'un `\`) ; une
variable connue mais vide (ou blanche) est remplacée par `""` et listée dans `empty` ; une variable inconnue reste
telle quelle dans `text` et est listée dans `unknown`. Listes sans doublon, dans l'ordre d'apparition.

**`src/lib/markdown/safe-render.ts`**

```ts
export function renderSafeMarkdown(markdown: string): string;  // markdown-it html:false, liens filtrés, images désactivées
```

`src/lib/page-docs/render.ts` conserve `export function renderDocHtml(markdown: string): string` (délègue à
`renderSafeMarkdown`).

**`src/lib/legal/render.ts`**

```ts
export type RenderedLegal = { html: string; text: string; unknown: string[]; empty: string[] };
export function renderLegal(body: string, values: Partial<Record<string, string>>): RenderedLegal; // text = résolu, html = rendu sûr du text
export function renderLegalHtml(body: string, values: Partial<Record<string, string>>): string;      // = renderLegal(...).html
export function legalTextHash(text: string): string;  // sha256 hex (64 caractères) du texte résolu (Markdown), UTF-8
```

**`src/lib/legal/dates.ts`** (fuseau `Africa/Porto-Novo` pour tout le chantier, A8 ; fonctions pures, `now` toujours
passé par l'appelant)

```ts
export const LEGAL_TIME_ZONE: "Africa/Porto-Novo";
export function formatLegalDate(date: Date): string;       // "JJ/MM/AAAA" dans LEGAL_TIME_ZONE
export function startOfLegalDay(date: Date): Date;         // minuit local du jour de `date`
export function minEffectiveAt(now: Date): Date;           // minuit local du lendemain de `now`
export function defaultEffectiveAt(now: Date): Date;       // minuit local à J+30
```

Les lots `publication` (validation `effectiveAt >= minEffectiveAt(now)`), `panel`, `pages-publiques` et `acceptation`
utilisent ces helpers et ne définissent aucune constante de fuseau ni de formatage de date locale.

**`src/lib/legal/versions-read.ts`** (lecture seule ; `now` par défaut `new Date()` ; une version annulée
(`cancelledAt != null`) n'est jamais « en vigueur » ni « à venir » ; les erreurs de base sont propagées, le repli est
l'affaire des pages)

```ts
import type { LegalDocumentVersion } from "@prisma/client";
export function getCurrentVersion(key: LegalDocumentKey, now?: Date): Promise<LegalDocumentVersion | null>;   // plus grand number, effectiveAt <= now
export function getUpcomingVersion(key: LegalDocumentKey, now?: Date): Promise<LegalDocumentVersion | null>; // plus grand number, effectiveAt > now
export function getRequiredVersion(key: LegalDocumentKey, now?: Date): Promise<LegalDocumentVersion | null>; // dernière MAJOR/INITIAL en vigueur ; null si le document n'exige pas d'acceptation
export function getVersion(key: LegalDocumentKey, number: number): Promise<LegalDocumentVersion | null>;     // annulées comprises
export function listVersions(key: LegalDocumentKey): Promise<LegalDocumentVersion[]>;                        // number décroissant, annulées comprises
```

**`src/lib/jobs`** : `type EmailPriority = "high" | "normal" | "low"` ; `EMAIL_PRIORITY_VALUE = { high: 10, normal: 0,
low: -10 }`.

**Permissions** (catalogue PLATFORM, `SUPER_ADMIN` seul, `GRANTS` à `[]`) : `settings.legal.update` (domaine
`settings`), `legal.publish` et `legal.acceptances.read` (domaine `site_pages`).

**`src/test/factories.ts`**

```ts
makeLegalDraft(documentKey: LegalDocumentKey, data?: Partial<Prisma.LegalDocumentDraftUncheckedCreateInput>)
makeLegalVersion(documentKey: LegalDocumentKey, data?: Partial<Prisma.LegalDocumentVersionUncheckedCreateInput>)
  // defaults : number = max(number de la clé)+1, change "MAJOR", body faker, publishedAt = effectiveAt = il y a 1 minute
makeLegalRenderedText(content?: string)          // upsert par legalTextHash(content) ; renvoie la ligne
makeLegalAcceptance(input: { userId: string; versionId: string; orgId?: string | null; renderedText?: string })
  // crée le texte rendu au besoin ; scopeKey = orgId ?? "" ; renderedText défaut = body de la version
fillLegalSettings(overrides?: Partial<Record<LegalSettingsField, string>>)  // upsert PlatformSettings "singleton", 17 champs faker
```

---

### Tâche 1 : schéma Prisma, migration, reset de test

**Fichiers :**
- Modifier : `prisma/schema.prisma`, `src/test-setup.ts`, `src/lib/activity-labels.ts`,
  `src/lib/__tests__/activity-labels.test.ts`
- Créer : `prisma/migrations/<horodatage>_legal_schema/migration.sql` (générée), `src/lib/legal/__tests__/schema.test.ts`

**Interfaces :**
- Consomme : modèles `User`, `Organization`, `PlatformSettings`, enum `ActivityType` existants.
- Produit : les modèles, l'enum et les champs de « Contrats exposés » ; client Prisma régénéré.

- [ ] **Étape 1** : écrire `schema.test.ts` (vrai MySQL, `makeUser`/`makeOrg`, `prisma.legal*` directement, sans fabriques
  légales qui n'existent pas encore) et le voir échouer : unicité `(documentKey, number)` ; unicité d'une acceptation
  `(userId, versionId, scopeKey)` (une seconde acceptation sans organisation échoue, une acceptation pour une autre
  organisation passe) ; suppression d'un utilisateur : ses acceptations disparaissent, `publishedById` /
  `updatedById` passent à `null` ; suppression d'une organisation : `orgId` de l'acceptation passe à `null` ; suppression
  d'une version avec acceptation refusée (`Restrict`) ; suppression d'un texte rendu référencé refusée ;
  `PlatformSettings` : les 17 champs valent `""` par défaut (upsert du singleton sans valeur).
- [ ] **Étape 2** : modifier `prisma/schema.prisma` (modèles, enum, relations inverses sur `User` et `Organization`, 17
  champs `PlatformSettings` avec un commentaire de rattachement à la spec 47, 5 valeurs `ActivityType` dans un bloc
  commenté « v4 : pages légales »).
- [ ] **Étape 3** : `make migration NOM=legal_schema`, relire le SQL (additif seulement), `make db-generate` si besoin du
  client, `make migrations-check` vert. Aucune donnée n'est insérée par cette migration (le contenu initial appartient au
  lot `publication`).
- [ ] **Étape 4** : dans `src/test-setup.ts`, avant `prisma.user.deleteMany()`, ajouter
  `legalAcceptance.deleteMany()`, `legalDocumentVersion.deleteMany()`, `legalDocumentDraft.deleteMany()`,
  `legalRenderedText.deleteMany()` (dans cet ordre, FK `Restrict`).
- [ ] **Étape 5** (A11) : `src/lib/activity-labels.ts` : libellés français des cinq nouveaux `ActivityType`
  (`PLATFORM_LEGAL_SETTINGS_UPDATED`, `LEGAL_DRAFT_UPDATED`, `LEGAL_VERSION_PUBLISHED`, `LEGAL_VERSION_CANCELLED`,
  `LEGAL_TERMS_ACCEPTED`), test écrit d'abord dans `src/lib/__tests__/activity-labels.test.ts` (chaque valeur de
  l'enum a un libellé).
- [ ] **Étape 6** : `make test-cible T="src/lib/legal/__tests__/schema.test.ts src/lib/__tests__/activity-labels.test.ts"` vert ; cocher l'Avancement ; commit
  `feat(legal): schema et migration des pages legales`.

---

### Tâche 2 : permissions

**Fichiers :**
- Modifier : `src/lib/permissions/catalog.ts`, `src/lib/permissions/system-roles.ts`,
  `src/lib/permissions/__tests__/catalog.test.ts`, `…/system-roles.test.ts`, `…/catalog-usage.test.ts`
  (et `labels.test.ts` si une assertion énumère les clés), `docs/v4/features/roles-permissions.md` (A11 : lister les trois
  clés `legal.*`, attribuées à `SUPER_ADMIN` seul)

**Interfaces :**
- Consomme : `PERMISSION_CATALOG`, `GRANTS` typé `Record<Permission, …>`.
- Produit : `settings.legal.update`, `legal.publish`, `legal.acceptances.read` dans le type `Permission`.

- [ ] **Étape 1** : tests d'abord, rouges : la liste PLATFORM de `catalog.test.ts` contient les trois clés ; un bloc
  `permissions de la mission pages-legales` dans `system-roles.test.ts` (calqué sur celui de
  `sauvegardes-site-public`) vérifie que chaque clé n'est portée que par `SUPER_ADMIN` ; la liste `missing` du test
  « STAFF_ADMIN » reçoit les trois clés.
- [ ] **Étape 2** : ajouter au catalogue (scope `PLATFORM`) : `settings.legal.update` (domaine `settings`, « Modifier les
  informations légales et de contact »), `legal.publish` (domaine `site_pages`, « Publier ou annuler une version d'un
  document légal »), `legal.acceptances.read` (domaine `site_pages`, « Consulter les acceptations des documents
  légaux »). Aucun nouveau domaine : `labels.ts` n'est pas dans le périmètre du lot. Ajouter les trois clés à `GRANTS`
  avec `[]`, sous « SUPER_ADMIN seul ».
- [ ] **Étape 3** : `catalog-usage.test.ts` exige qu'une clé non `reserved` soit citée littéralement hors déclarations ;
  les trois clés ne seront citées que par les lots `reglages`, `publication` et `panel`. Les ajouter à `DYNAMIC_KEYS`
  avec le commentaire : « citées par les lots reglages / publication / panel de la mission pages-legales ; à retirer
  à la fusion finale ». Ne pas utiliser `reserved: true` (sens différent).
- [ ] **Étape 4** : mettre à jour `docs/v4/features/roles-permissions.md` (A11) : les trois clés, leur domaine, `SUPER_ADMIN`
  seul. Aucune section de `docs/v4/architecture.md` (revient à `acceptation`).
- [ ] **Étape 5** : `make test-cible T="src/lib/permissions"` vert ; cocher ; commit
  `feat(permissions): cles des pages legales`.

---

### Tâche 3 : priorité d'e-mail `low`

**Fichiers :**
- Modifier : `src/lib/jobs/constants.ts`, `src/lib/jobs/enqueue-email.ts`, `src/lib/jobs/__tests__/enqueue-email.test.ts`

**Interfaces :**
- Consomme : `claimEmailJobs` (lecture seule, `ORDER BY priority DESC, runAt ASC`).
- Produit : `EmailPriority` = `"high" | "normal" | "low"` ; `EMAIL_PRIORITY_VALUE.low = -10`.

- [ ] **Étape 1** : dans `enqueue-email.test.ts`, deux tests rouges : `priority: "low"` enregistre `-10` ; un job `low`
  créé en premier est réservé **après** un job `normal` créé ensuite (appel de `claimEmailJobs` avec `limit: 1`, puis 2,
  sur la vraie base).
- [ ] **Étape 2** : `constants.ts` : `EMAIL_PRIORITY_VALUE: Record<"high" | "normal" | "low", number> = { high: 10,
  normal: 0, low: -10 }` ; `enqueue-email.ts` : `export type EmailPriority = "high" | "normal" | "low"` (ou dérivé de
  `keyof typeof EMAIL_PRIORITY_VALUE`). Aucun autre fichier ne consomme ces symboles.
- [ ] **Étape 3** : `make test-cible T="src/lib/jobs"` vert ; cocher ; commit `feat(jobs): priorite d'email basse`.

---

### Tâche 4 : rendu Markdown sûr partagé

**Fichiers :**
- Créer : `src/lib/markdown/safe-render.ts`, `src/lib/markdown/__tests__/safe-render.test.ts`
- Modifier : `src/lib/page-docs/render.ts`

**Interfaces :**
- Consomme : la configuration `markdown-it` actuelle de `page-docs/render.ts`.
- Produit : `renderSafeMarkdown(markdown)` ; `renderDocHtml` inchangé de l'extérieur.

- [ ] **Étape 1** : `safe-render.test.ts` rouge : reprendre les quatre cas de `page-docs/__tests__/render.test.ts`
  (titres/listes/tableaux/liens, HTML brut échappé, `javascript:` / `data:` neutralisés, `//hôte` et images refusés)
  contre `renderSafeMarkdown`, plus : ouverture dans un nouvel onglet avec `rel="noopener noreferrer"` pour les liens
  `http(s)`, pas pour `mailto:` ni les liens relatifs.
- [ ] **Étape 2** : déplacer **tel quel** (même config, même `validateLink`, même règle `link_open`, `image`
  désactivé) vers `safe-render.ts` ; `page-docs/render.ts` ne garde que
  `export function renderDocHtml(markdown) { return renderSafeMarkdown(markdown); }` et son commentaire.
- [ ] **Étape 3** : `make test-cible T="src/lib/markdown src/lib/page-docs"` vert (le test `render.test.ts` existant
  passe sans modification) ; cocher ; commit `refactor(markdown): rendu markdown sur partage`.

---

### Tâche 5 : registre, variables, rendu légal, dates

**Fichiers :**
- Créer : `src/lib/legal/registry.ts`, `variables.ts`, `render.ts`, `dates.ts` et leurs tests `registry.test.ts`,
  `variables.test.ts`, `render.test.ts`, `dates.test.ts` (dans `src/lib/legal/__tests__/`)

**Interfaces :**
- Consomme : `renderSafeMarkdown` (tâche 4), colonnes `PlatformSettings` (tâche 1), `prisma`.
- Produit : tout `registry.ts`, `variables.ts`, `render.ts`, `dates.ts` de « Contrats exposés » (`LEGAL_VARIABLES` au
  format `{ key, field, group, label, kind, maxLength }`, A1 ; `LEGAL_FALLBACK_CONTACT_EMAIL`, A9).

- [ ] **Étape 1** : tests rouges. `registry` : cinq clés dans l'ordre, chemins, `requiresAcceptance`/`acceptedBy`
  (`terms` → `"user"`, `service-terms` → `"org-owner"`, autres `null`), `isLegalDocumentKey` (valeurs valides,
  inconnues, non-chaînes), `getLegalDocument`. `variables` : 17 entrées, clés et champs uniques, `maxLength` égal à la
  colonne, `extractVariables` (doublons, espaces `{{ a.b }}`, inconnus, aucun, ordre), `resolveVariables` (remplacement,
  vide et blanc listés dans `empty`, inconnu laissé en place et listé dans `unknown`, valeur échappée, valeur contenant
  `{{editeur.nom}}` non réévaluée, retours à la ligne ramenés à une espace, aucun doublon), `toLegalValues` (`null` →
  17 chaînes vides), `loadLegalValues` (avec `fillLegalSettings` **si la tâche 6 est faite**, sinon `upsert` direct :
  ordonner en écrivant ce test dans la tâche 6). `render` : variables résolues puis rendu sûr, HTML brut échappé même
  venant d'une valeur, `legalTextHash` stable, 64 caractères hexadécimaux, sensible à un caractère.
- [ ] **Étape 1 bis** (A8) : `dates.test.ts` rouge, `now` fixé : `formatLegalDate` (`JJ/MM/AAAA` en `Africa/Porto-Novo`,
  y compris un instant UTC proche de minuit) ; `startOfLegalDay` ; `minEffectiveAt` = minuit local du lendemain (même
  résultat à 23 h 59 et à 00 h 00 locales) ; `defaultEffectiveAt` = minuit local à J+30 ; constante `LEGAL_TIME_ZONE`.
- [ ] **Étape 2** : implémenter les quatre modules. `loadLegalValues` fait un `findUnique({ where: { id: "singleton" } })`
  et passe par `toLegalValues`.
- [ ] **Étape 3** : `make test-cible T="src/lib/legal"` vert (hors `versions-read`) ; cocher ; commit
  `feat(legal): registre, variables, rendu et dates des documents`.

---

### Tâche 6 : fabriques de test

**Fichiers :**
- Modifier : `src/test/factories.ts`
- Test : ajouter `loadLegalValues` à `variables.test.ts` (utilise `fillLegalSettings`) ; les fabriques `makeLegal*` sont
  exercées par `versions-read.test.ts` (tâche 7) et `schema.test.ts` (qui peut être réécrit avec elles)

**Interfaces :**
- Consomme : `legalTextHash`, `LegalDocumentKey`, `LegalSettingsField`, `LEGAL_VARIABLES`.
- Produit : les cinq fabriques de « Contrats exposés ».

- [ ] **Étape 1** : test rouge de `loadLegalValues` avec `fillLegalSettings({ "editeurDenomination": "X" })` : renvoie
  `editeur.denomination = "X"` et 16 autres valeurs non vides.
- [ ] **Étape 2** : écrire les fabriques (faker, mêmes conventions que les existantes : surcharges partielles, base de
  test réelle, aucun mock). `fillLegalSettings` génère des valeurs plausibles et valides (e-mails valides pour les
  champs `kind: "email"`, longueurs sous `maxLength`).
- [ ] **Étape 3** : `make test-cible T="src/lib/legal"` vert ; cocher ; commit `test(legal): fabriques des pages legales`.

---

### Tâche 7 : lecture des versions

**Fichiers :**
- Créer : `src/lib/legal/versions-read.ts`, `src/lib/legal/__tests__/versions-read.test.ts`

**Interfaces :**
- Consomme : `prisma.legalDocumentVersion`, `getLegalDocument`, fabriques (tâche 6).
- Produit : les cinq fonctions de « Contrats exposés ».

- [ ] **Étape 1** : tests rouges, vraie base, fabriques, `now` fixé : aucune version → `null`/`[]` ; en vigueur = plus grand
  numéro avec `effectiveAt <= now` (et non la plus récente par date) ; une version à venir n'est pas « en vigueur »
  mais « à venir » ; une version **annulée** n'est ni l'une ni l'autre (le numéro inférieur reste en vigueur) ;
  `getRequiredVersion` : ignore `MINOR`, retient la dernière `MAJOR`/`INITIAL` en vigueur, `null` pour `privacy`
  (document sans acceptation), ignore une `MAJOR` à venir ; `getVersion` trouve une version annulée et renvoie `null`
  pour un numéro absent ou une autre clé ; `listVersions` ordre décroissant, annulées comprises, isolée par clé ;
  `now` par défaut (une version `effectiveAt` passée est en vigueur sans argument). Cas limite `effectiveAt === now`
  : en vigueur.
- [ ] **Étape 2** : implémenter (`findFirst` avec `orderBy: { number: "desc" }`, filtres `cancelledAt: null`,
  `effectiveAt` `lte`/`gt`, `change: { in: ["INITIAL", "MAJOR"] }`).
- [ ] **Étape 3** : `make test-cible T="src/lib/legal"` vert ; cocher ; commit `feat(legal): lecture des versions`.

---

### Tâche 8 : squelette de la doc feature

**Fichiers :**
- Créer : `docs/v4/features/pages-legales-et-acceptation.md`

**Interfaces :**
- Consomme : la spec 47.
- Produit : les six sections `##` que les lots remplissent.

- [ ] **Étape 1** : écrire le squelette : en-tête « Feature — Pages légales éditables et acceptation », statut
  « en construction (mission `pages-legales`) », lien vers la spec, « Objectif » (3 lignes), puis une section « Socle »
  (modèles, registre, variables `{{groupe.champ}}`, version en vigueur / exigée, priorité `low`, permissions : contenu
  réel du lot), puis **dans cet ordre, titres exacts** : `## Informations légales et contact`, `## Publication`,
  `## Panel`, `## Pages publiques`, `## Acceptation`, `## Inscription`, chacune avec une seule ligne
  « _À rédiger par le lot `<lot>`._ ». Style des autres docs de `docs/v4/features/`, français avec accents.
- [ ] **Étape 2** : cocher ; commit `docs(legal): squelette de la doc feature`.

---

### Tâche 9 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/legal src/lib/markdown src/lib/page-docs src/lib/jobs src/lib/permissions src/lib/__tests__/activity-labels.test.ts"`.
- [ ] `make coverage-diff BASE=feature/pages-legales` : 100 % du code modifié (le changement de `src/test-setup.ts` et de
  `prisma/schema.prisma` peut déclencher la suite complète `make test-coverage` : la laisser aller au bout).
- [ ] `make check-generated` (sans objet attendu : aucune doc de page touchée) et `make migrations-check` (vert).
- [ ] e2e : sans objet (aucune page, aucune route).
- [ ] Périmètre : `make devteam-perimetre LOT=socle PLAN=docs/v4/plans/pages-legales/0-socle.md BASE=origin/feature/pages-legales` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire
  disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.

---

## Points à arbitrer (pour le lead, hors tâches)

1. ~~Deux fichiers hors § 8.3 (`src/test-setup.ts`, `schema.test.ts`)~~ : **résolu : A11** (ajoutés au lot, avec
   `dates.ts`, `activity-labels.ts` et son test, `roles-permissions.md`).
2. ~~`scopeKey` ajouté à `LegalAcceptance`~~ : **résolu : A2** (unicité `(userId, versionId, scopeKey)`, écrite par
   `recordAcceptance`).
3. **`legal.*` dans le domaine `site_pages`** : un domaine `legal` exigerait `labels.ts`, hors périmètre.
4. ~~`DYNAMIC_KEYS`~~ : **résolu : A12** (les trois clés y restent ; retrait en issue d'intégration après fusion de tous
   les lots).
5. ~~`roles-permissions.md` sans propriétaire~~ : **résolu : A11** (au socle) ; `architecture.md` revient à `acceptation`.
6. **Échappement Markdown des valeurs de variables** (choix du plan, absent de la spec).
7. Dates : **résolu : A8** (`dates.ts` au socle) ; repli de contact : **résolu : A9** (`LEGAL_FALLBACK_CONTACT_EMAIL`).
