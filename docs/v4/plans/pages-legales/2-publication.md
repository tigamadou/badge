# Pages légales : publication (brouillon, versions, e-mails, contenu initial) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : permettre au staff plateforme d'enregistrer le brouillon d'un document légal, de le publier en version
figée (correction mineure ou modification substantielle), d'annuler une version à venir, et d'informer par e-mail
(un seul envoi, file `Job`, priorité basse) ; fournir le contenu initial (version 1 `INITIAL` + brouillon) des cinq
documents ; exposer le tout par les routes `/api/platform/legal/**` que consomme le lot `panel`.

**Architecture** : trois modules de lib (`drafts.ts`, `publish.ts`, `notify.ts`) au-dessus des contrats du socle
(`registry`, `variables`, `render`, `versions-read`) ; des routes `withStaffAuth` minces qui convertissent les erreurs
typées en JSON ; une migration de données SQL idempotente. La publication et l'enfilement des e-mails se font dans
**une seule transaction** (la version n'existe jamais sans ses jobs ni sans `emailsEnqueuedAt`).

**Stack** : Next.js 16 (route handlers), Prisma 6 / MySQL 8, Zod, Vitest 4 (base `_test`, sans mock de Prisma).

**Spec** : `docs/v4/specs/2026-12-06-47-v4-pages-legales-editables-et-acceptation.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `pages-legales`, lot 2 sur 7.

## Exécution

- **Mission** : `pages-legales` · **Issue** : à créer
- **Branche** : `feature/pages-legales-publication` · **Base** : `feature/pages-legales` · **Profil** : complet
- **Dépendances** : `socle` (doit être fusionné dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ✅ terminé · Prochaine tâche : aucune

- [x] **Tâche 1** Brouillon : lecture, enregistrement, audit `LEGAL_DRAFT_UPDATED` · `feature/pages-legales-publication`
  - [x] tests `drafts.test.ts` (rouge)
  - [x] `drafts.ts`
- [x] **Tâche 2** Destinataires et e-mail de publication (`notify.ts`, nouveau `kind`)
  - [x] tests `notify.test.ts` et `email-kinds` (rouge)
  - [x] `email-kinds.ts` et `notify.ts`
- [x] **Tâche 3** Publication, annulation, lecture d'administration (`publish.ts`)
  - [x] tests `publish.test.ts` (rouge)
  - [x] `publish.ts`
- [x] **Tâche 4** Routes `/api/platform/legal/**`
  - [x] tests de routes (rouge)
  - [x] routes et convertisseur d'erreurs
- [x] **Tâche 5** Migration de données `legal_initial_content`
  - [x] test de la migration (`initial-content.test.ts`)
  - [x] `migration.sql`
- [x] **Tâche 6** Section « Publication » de la doc feature
- [x] **Tâche 7** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/lib/legal/drafts.ts` [nouveau]
- `src/lib/legal/publish.ts` [nouveau]
- `src/lib/legal/notify.ts` [nouveau]
- `src/lib/legal/__tests__/{drafts,publish,notify}.test.ts` [nouveaux]
- `src/lib/legal/__tests__/initial-content.test.ts` [nouveau ; test de la migration de contenu initial ; A11]
- `src/app/api/platform/legal/**` [nouveau : routes, convertisseur d'erreurs `errors.ts`, tests `__tests__/`]
- `src/lib/jobs/email-kinds.ts` (nouveau `kind` d'e-mail légal)
- `src/lib/jobs/__tests__/email-kinds.test.ts` (A11)
- `prisma/migrations/*_legal_initial_content/**` [nouveau, migration de données seule]
- `docs/v4/features/pages-legales-et-acceptation.md` (section « Publication » seulement)
- `docs/v4/plans/pages-legales/2-publication.md` (ce plan : Avancement)

## Fichiers en lecture seule

Tout le reste, notamment les contrats du socle (§ 8.2) :
- `prisma/schema.prisma`, `prisma/migrations/*_legal_schema/**` : modèles `LegalDocumentDraft`,
  `LegalDocumentVersion` (dont `cancelledAt`, `emailsEnqueuedAt`), `LegalRenderedText`, `LegalAcceptance`, `ActivityType`
  `LEGAL_DRAFT_UPDATED`, `LEGAL_VERSION_PUBLISHED`, `LEGAL_VERSION_CANCELLED`.
- `src/lib/legal/registry.ts` (`LEGAL_DOCUMENTS`, `isLegalDocumentKey`), `variables.ts` (`LEGAL_VARIABLES`,
  `extractVariables`, `resolveVariables`, `loadLegalValues`), `render.ts` (`renderLegalHtml`), `versions-read.ts`
  (`getCurrentVersion`, `getUpcomingVersion`, `getRequiredVersion`, `getVersion`, `listVersions`).
- `src/lib/jobs/constants.ts` / `enqueue-email.ts` (`EmailPriority` « low », `EMAIL_PRIORITY_VALUE.low`, `EMAIL_KIND`).
- `src/lib/permissions/catalog.ts` (`site_pages.read`, `site_pages.update`, `legal.publish`, `legal.acceptances.read`).
- `src/test/factories.ts` (fabriques légales du socle), `src/test-setup.ts` (réinitialisation globale), `src/lib/mail.ts`
  (`resolveTransporter`, `buildEmail`), `src/lib/mail-helpers.ts` (`buildBaseUrl`, `formatFrenchDate`, `escapeHtml`),
  `src/lib/activity-log.ts`, `src/lib/with-staff-auth.ts`, `src/lib/auth-guards.ts`.
- Pages codées en dur `src/app/(marketing)/{cgu,confidentialite,mentions-legales}/page.tsx` : **lues** pour la
  conversion en Markdown, supprimées par le lot `pages-publiques`.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot). `src/test-setup.ts` (reset des tables légales) appartient au socle (A11) ; `publishedById` / `updatedById` sont
nullables dans le schéma du socle.

## Contraintes globales

Règles lues dans `.claude/devteam.projet.md` et `CLAUDE.md` : base de test `badge_<lot>_test` seule ; **aucun mock de la
base ni de Prisma** (vrai MySQL : unicité `(documentKey, number)`, transactions) ; données par fabriques
(`src/test/factories.ts`, `@faker-js/faker`, graine fixée par fichier : `seedFactories(n)`) ; seuls les services
externes se mockent (session NextAuth) ; le SMTP n'est jamais appelé, la file `Job` est vérifiée en base ; ne jamais
modifier le code de production pour faire passer un test (s'arrêter et signaler) ; couverture de 100 % du code modifié
(`src/lib/**` et `src/app/api/**`) ; pas de `retry` ni de contournement pour masquer une instabilité ; toutes les
commandes passent par `make` ; commentaires de code en français, identifiants en anglais, messages utilisateur en
français avec accents ; commits en français ASCII.

Règles propres au lot :
- Toute route : `withStaffAuth` avec la permission du § 5.7 ; toute action sensible : `logActivity`.
- Une version publiée est **immuable** : aucun `update` de `body`, `change`, `publishedAt`, `effectiveAt`,
  `notifyByEmail` ; seuls `emailsEnqueuedAt` (une fois) et `cancelledAt` (une fois) sont écrits après création ;
  **aucun `delete`** de version.
- Jamais d'adresse e-mail de destinataire dans une réponse API ni dans le détail d'audit (comptes seulement).

## Points de revue

1. Immuabilité : grep de `legalDocumentVersion.update|delete` dans le lot : uniquement les deux écritures prévues
   (`emailsEnqueuedAt`, `cancelledAt`), toutes deux conditionnées (`where … : null`) donc rejouables sans effet.
2. Idempotence de l'enfilement : `emailsEnqueuedAt` posé par un `updateMany where emailsEnqueuedAt: null` dans la
   transaction qui insère les `Job` ; un rejeu renvoie 0 et n'insère rien. Un échec d'insertion annule la version.
3. Priorité `low` : tous les `Job` légaux portent `EMAIL_PRIORITY_VALUE.low` (< 0) ; vérifié par un test qui range les
   jobs par `claimEmailJobs` derrière un job `normal`.
4. Aucun e-mail pour une correction mineure ; un e-mail obligatoire pour une modification substantielle d'un document à
   accepter ; case facultative (défaut non) pour un document informatif.
5. Conditions d'annulation : version non annulée, `effectiveAt > maintenant`, **zéro** `LegalAcceptance` sur la version ;
   condition posée dans le `where` de l'`updateMany` (pas de lecture puis écriture sans garde).
6. Variables : refus 422 si une variable est inconnue **ou** vide au moment de la publication ; le détail liste les
   noms ; corps vide refusé.
10. Dates (A8) : toute validation et tout défaut passent par `minEffectiveAt` / `defaultEffectiveAt` de
    `src/lib/legal/dates.ts` (socle) ; aucune constante `24 h` ni fuseau local au lot.
11. E-mails (A13) : `job.createMany` par paquets de 500 dans la transaction de publication ; un `MAJOR` d'un document à
    accepter sans e-mail est refusé (422) ; l'annulation n'envoie aucun e-mail.
7. Reset des tests : `src/test-setup.ts` (socle, A11) vide déjà les tables légales avant chaque test ; les tests du lot
   n'ont pas de nettoyage propre à ajouter.
8. Migration de données : colonnes `publishedById` et `updatedById` nulles pour le contenu initial (nullables dans le
   schéma du socle) ; relire le schéma avant d'écrire la migration.
9. Texte converti : variables `{{…}}` partout où le texte cite l'éditeur, l'hébergeur ou un contact ; chaque variable
   appartient à `LEGAL_VARIABLES` (test) ; aucun HTML brut, aucun lien `javascript:`.

---

### Tâche 1 : brouillon

**Fichiers :**
- Créer : `src/lib/legal/drafts.ts`
- Test : `src/lib/legal/__tests__/drafts.test.ts`

**Interfaces :**
- Consomme : `isLegalDocumentKey`, `LEGAL_DOCUMENTS` (registre) ; `resolveVariables`, `loadLegalValues` (variables) ;
  `logActivity` ; fabriques du socle ; `listVersions` ou lecture directe de la dernière version non annulée.
- Produit (noms choisis par ce plan, le socle ne les fixe pas) :
  ```ts
  export type LegalDraftErrorCode = "NOT_FOUND";               // clé hors registre
  export class LegalDraftError extends Error { constructor(readonly code: LegalDraftErrorCode) }
  export const LEGAL_BODY_MAX_LENGTH = 200_000;                // caractères
  export type LegalDraftDto = {
    key: LegalDocumentKey; body: string; updatedAt: string | null;
    updatedBy: { id: string; name: string } | null;
    hasUnpublishedChanges: boolean;                            // brouillon ≠ corps de la dernière version non annulée
    check: { unknown: string[]; empty: string[] };             // variables du brouillon, valeurs actuelles
  };
  export async function getDraft(key: string): Promise<LegalDraftDto>;
  export async function saveDraft(key: string, body: string, actor: { userId: string; req?: NextRequest }): Promise<LegalDraftDto>;
  ```
  `getDraft` : si la ligne est absente (base jamais migrée), repart du corps de la dernière version non annulée, sans
  rien écrire. `saveDraft` : `upsert` (`updatedById` = acteur), puis `logActivity({ type: "LEGAL_DRAFT_UPDATED",
  userId, targetId: key, details: { key, length, changed: boolean }, req })` ; **le corps n'est pas mis dans l'audit**.
  Un brouillon peut contenir des variables inconnues ou vides (seule la publication les refuse) : `check` les signale
  au panel.

- [ ] **Étape 1** : écrire `drafts.test.ts`, le voir échouer. Cas : lecture d'un brouillon existant (corps,
  `updatedBy`) ; repli sur la dernière version quand la ligne manque ; `hasUnpublishedChanges` faux puis vrai après
  `saveDraft` ; clé inconnue → `LegalDraftError("NOT_FOUND")` ; `saveDraft` persiste, écrit un `ActivityLog`
  `LEGAL_DRAFT_UPDATED` sans le corps, et conserve le brouillon après une publication de la même clé (le brouillon
  survit) ; `check.unknown` / `check.empty` sur `{{inconnue.x}}` et une variable dont la valeur `PlatformSettings` est
  vide. Aucun nettoyage propre : le reset global du socle (`src/test-setup.ts`) vide les tables légales.
- [ ] **Étape 2** : implémenter.
- [ ] **Étape 3** : `make test-cible T="src/lib/legal/__tests__/drafts.test.ts"` vert ; cocher l'Avancement ; commit
  `feat(legal): brouillon des documents legaux`.

---

### Tâche 2 : destinataires et e-mail de publication

**Fichiers :**
- Créer : `src/lib/legal/notify.ts`
- Modifier : `src/lib/jobs/email-kinds.ts`
- Test : `src/lib/legal/__tests__/notify.test.ts` ; `src/lib/jobs/__tests__/email-kinds.test.ts` (A11) reçoit
  le cas du `kind` légal.

**Interfaces :**
- Consomme : registre (`LEGAL_DOCUMENTS[key].requiresAcceptance / acceptedBy / label / path`) ; `EMAIL_PRIORITY_VALUE.low`
  (socle) ; `resolveTransporter`, `buildEmail` (`src/lib/mail.ts`), `buildBaseUrl`, `formatFrenchDate`, `escapeHtml`
  (`mail-helpers.ts`) ; `parseEmailPayload` ; `Prisma.TransactionClient`.
- Produit :
  ```ts
  // email-kinds.ts : EMAIL_KIND (enqueue-email.ts) appartient au socle, le kind légal est donc défini ici.
  export const LEGAL_EMAIL_KIND = { VERSION_PUBLISHED: "legal.version-published" } as const;

  export const NOTIFY_BATCH_SIZE = 500;   // lignes par createMany
  export async function selectRecipients(key: LegalDocumentKey, tx?: Prisma.TransactionClient): Promise<{ id: string; email: string }[]>;
  export async function enqueueVersionNotice(versionId: string, tx: Prisma.TransactionClient): Promise<{ enqueued: number }>;
  ```
- Sélection (`selectRecipients`, § 5.6), une adresse une seule fois (minuscules), lecture paginée par `id` (pages de
  1 000) :
  - `terms` et documents informatifs (`legal-notice`, `privacy`, `cookies`) : `User` avec `archived = false`,
    `blocked = false`, `emailVerifiedAt != null`, `isStaff = false` ;
  - `service-terms` : utilisateurs `OWNER` d'au moins une organisation **non archivée** (même critère que
    `assertNotLastOwner` : `roleRef.systemKey = "OWNER"` ou `roleId = null` et `role = "OWNER"`), `user.archived = false`,
    `blocked = false`, `isStaff = false` ; pas d'exigence d'e-mail vérifié (comptes invités).
- `enqueueVersionNotice(versionId, tx)` : (1) lit la version ; (2) **réclame** l'envoi par
  `tx.legalDocumentVersion.updateMany({ where: { id, emailsEnqueuedAt: null, cancelledAt: null, notifyByEmail: true },
  data: { emailsEnqueuedAt: now } })` ; si `count = 0` → `{ enqueued: 0 }` sans rien insérer (rejeu, ou version
  annulée) ; (3) construit **une seule fois** l'HTML (`resolveTransporter({})` puis `buildEmail`, salutation « Bonjour, »)
  ; (4) insère les `Job` par `tx.job.createMany` par paquets de `NOTIFY_BATCH_SIZE` (`type: "EMAIL"`, `kind:
  LEGAL_EMAIL_KIND.VERSION_PUBLISHED`, `recipient`, `priority: EMAIL_PRIORITY_VALUE.low`, `payload` de la même forme que
  `enqueueEmail` : `{ to, subject, html, kind, ctx: {} }`, relisible par `parseEmailPayload`).
  Aucun destinataire : la réclamation est posée quand même (`enqueued: 0`).
- Contenu de l'e-mail (français, vouvoiement) : sujet `« {label} : nouvelle version »` pour une modification
  substantielle ; corps : nom du document, « modification substantielle » ou « correction mineure » (cas informatif),
  **date d'entrée en vigueur** (`formatFrenchDate`) ou « en vigueur dès maintenant », lien
  `{baseUrl}{path}?version={n}`, et, si le document est à accepter, la phrase « Vous serez invité(e) à l'accepter à
  votre prochaine connexion après cette date. » ; pas de lien de désinscription (message de service). Libellé et date
  passés par `escapeHtml`.

- [ ] **Étape 1** : écrire `notify.test.ts`, le voir échouer. Cas : sélection `terms` (exclut archivé, bloqué,
  e-mail non vérifié, staff ; dédoublonne la casse) ; sélection `service-terms` (propriétaire d'une org active inclus ;
  propriétaire d'une org archivée, simple `MANAGER`, rôle hérité `OWNER` sans `roleId` : inclus ; staff exclu) ;
  `enqueueVersionNotice` : un job par destinataire, `kind`, priorité négative, `recipient`, payload relisible par
  `parseEmailPayload`, HTML contenant label, date et lien `?version=n` ; **idempotence** (deuxième appel : 0 job de plus,
  `emailsEnqueuedAt` inchangé) ; version `notifyByEmail = false` ou annulée : 0 job ; plus de 500 destinataires
  (créer par `createMany` direct sur `User` pour la vitesse, ou abaisser la taille de paquet via un paramètre interne
  testable) : tous insérés ; échec en cours d'insertion dans une transaction → rollback complet, `emailsEnqueuedAt`
  resté nul ; ordre de file : un job `normal` est réclamé par `claimEmailJobs` avant les jobs légaux.
- [ ] **Étape 2** : implémenter `email-kinds.ts` (constante) et `notify.ts`.
- [ ] **Étape 3** : `make test-cible T="src/lib/legal/__tests__/notify.test.ts"` vert ; cocher l'Avancement ; commit
  `feat(legal): destinataires et e-mail de publication`.

---

### Tâche 3 : publication, annulation, lecture d'administration

**Fichiers :**
- Créer : `src/lib/legal/publish.ts`
- Test : `src/lib/legal/__tests__/publish.test.ts`

**Interfaces :**
- Consomme : tâches 1 et 2 ; `resolveVariables`, `loadLegalValues` ; registre ; `logActivity` ; `LegalAcceptance` (compte).
- Produit :
  ```ts
  export type PublishInput = { change: "MAJOR" | "MINOR"; effectiveAt?: Date; notifyByEmail?: boolean };
  export type LegalPublishErrorCode =
    | "NOT_FOUND"            // clé ou numéro inconnu                              → 404
    | "EMPTY_BODY"           // brouillon vide                                     → 422
    | "VARIABLES"            // variables inconnues ou vides ; details {unknown, empty} → 422
    | "EFFECTIVE_DATE"       // date manquante/trop proche/inattendue              → 422
    | "UPCOMING_EXISTS"      // une version à venir non annulée existe ; details {number, effectiveAt} → 409
    | "CONCURRENT"           // collision sur (documentKey, number) (P2002)        → 409
    | "CANCEL_NOT_ALLOWED";  // details {reason: "ALREADY_CANCELLED"|"IN_FORCE"|"HAS_ACCEPTANCES"} → 409
  export class LegalPublishError extends Error { constructor(readonly code: LegalPublishErrorCode, readonly details?: Record<string, unknown>) }

  export type LegalVersionDto = {
    id: string; documentKey: LegalDocumentKey; number: number; change: "INITIAL" | "MAJOR" | "MINOR";
    publishedAt: string; effectiveAt: string; cancelledAt: string | null;
    notifyByEmail: boolean; emailsEnqueuedAt: string | null;
    publishedBy: { id: string; name: string } | null;
    status: "CURRENT" | "UPCOMING" | "PAST" | "CANCELLED";
  };
  export async function publishVersion(key: string, input: PublishInput, actor: Actor, now?: Date): Promise<{ version: LegalVersionDto; emailsEnqueued: number }>;
  export async function cancelVersion(key: string, number: number, actor: Actor, now?: Date): Promise<LegalVersionDto>;
  export async function listVersionDtos(key: string, now?: Date): Promise<LegalVersionDto[]>;          // numéro décroissant
  export async function getVersionDto(key: string, number: number, now?: Date): Promise<LegalVersionDto & { body: string }>;
  export async function listDocumentOverview(now?: Date): Promise<LegalDocumentOverview[]>;            // 5 documents, ordre du registre
  export async function countAcceptancesByVersion(key: string): Promise<{ versionId: string; number: number; count: number }[]>;
  ```
  `LegalDocumentOverview` = `{ key, label, path, requiresAcceptance, acceptedBy, current: LegalVersionDto | null,
  upcoming: LegalVersionDto | null, draftUpdatedAt: string | null, hasUnpublishedChanges: boolean }`.
- Règles de `publishVersion` (le corps publié est **celui du brouillon**, lu dans la transaction ; la requête ne
  transporte jamais de corps) :
  1. clé inconnue → `NOT_FOUND` ; corps vide (après `trim`) → `EMPTY_BODY` ;
  2. `resolveVariables(body, await loadLegalValues())` : `unknown` ou `empty` non vide → `VARIABLES` avec les listes ;
  3. type et dates, selon `LEGAL_DOCUMENTS[key].requiresAcceptance` :
     - à accepter + `MAJOR` : `effectiveAt >= minEffectiveAt(now)` (minuit local du lendemain, fuseau
       `Africa/Porto-Novo`, helper `src/lib/legal/dates.ts` du socle, A8) ; absente → `defaultEffectiveAt(now)` (minuit
       local à J+30) ; `notifyByEmail` **forcé à vrai** (une valeur `false` explicite est refusée en 422 par la
       validation Zod de la route, A13 : un `MAJOR` à accepter sans e-mail n'existe pas) ;
     - informatif + `MAJOR` : entrée en vigueur immédiate (`effectiveAt = now` ; une date fournie → `EFFECTIVE_DATE`),
       `notifyByEmail` = valeur fournie, défaut `false` ;
     - `MINOR` (tout document) : `effectiveAt = now`, `notifyByEmail = false` ; une date ou `notifyByEmail: true`
       fournis → refusés ;
  4. dans **une transaction** (`prisma.$transaction(fn, { timeout: 60_000 })`) : refus `UPCOMING_EXISTS` si une version
     non annulée de la clé a `effectiveAt > now` (même pour une correction mineure) ; `number` = max des numéros de la
     clé (annulées comprises) + 1 ; création (`publishedById` = acteur, `publishedAt = now`) ; si
     `notifyByEmail`, `enqueueVersionNotice(id, tx)` ; une violation d'unicité `P2002` sur `(documentKey, number)` →
     `CONCURRENT` ;
  5. **après** commit : `logActivity({ type: "LEGAL_VERSION_PUBLISHED", userId, targetId: version.id, details: { key,
     number, change, effectiveAt, notifyByEmail, recipients: emailsEnqueued }, req })`.
  `INITIAL` n'est jamais publiable par l'API (type absent du schéma Zod de la route).
- `cancelVersion` : version introuvable → `NOT_FOUND` ; dans une transaction, `count` des `LegalAcceptance` de la
  version > 0 → `CANCEL_NOT_ALLOWED/HAS_ACCEPTANCES` ; puis `updateMany({ where: { id, cancelledAt: null, effectiveAt:
  { gt: now } }, data: { cancelledAt: now } })` ; `count = 0` → relire pour distinguer `ALREADY_CANCELLED` de
  `IN_FORCE` ; audit `LEGAL_VERSION_CANCELLED` (`details: { key, number, change, effectiveAt }`). L'annulation
  n'envoie aucun e-mail et les e-mails déjà enfilés ne sont pas rappelés (A13).
- Statut d'une version (`LegalVersionDto.status`) : `CANCELLED` si `cancelledAt` ; sinon `UPCOMING` si
  `effectiveAt > now` ; sinon `CURRENT` pour le plus grand numéro de ce groupe, `PAST` pour les autres. Aligné sur
  `getCurrentVersion` / `getUpcomingVersion` du socle (test de cohérence).

- [ ] **Étape 1** : écrire `publish.test.ts`, le voir échouer. Cas : correction mineure d'un document informatif
  (numéro n+1, `effectiveAt = now`, aucun job, `emailsEnqueuedAt` nul) ; `MAJOR` informatif sans/avec e-mail ;
  `MAJOR` d'un document à accepter (date par défaut J+30, date fournie, date < `minEffectiveAt(now)` refusée (y compris à 23 h 59 locales), e-mail forcé, jobs créés,
  `emailsEnqueuedAt` posé) ; `MINOR` avec date ou e-mail refusé ; variable inconnue, variable vide (champ
  `PlatformSettings` vide), corps vide → erreurs et **aucune version créée** ; `UPCOMING_EXISTS` (y compris pour une
  mineure) ; republication après annulation (le numéro suit, l'annulée reste) ; collision de numéro simulée par deux
  publications concurrentes (`Promise.allSettled`, une seule réussit, l'autre `CONCURRENT` ou `UPCOMING_EXISTS`) ;
  rollback : si l'insertion des jobs échoue (mock du seul `enqueueVersionNotice` au niveau module autorisé : service
  interne, pas Prisma), aucune version ne subsiste ; audit `LEGAL_VERSION_PUBLISHED` (détails sans adresse) ;
  `cancelVersion` (ok avant l'entrée en vigueur ; refus `IN_FORCE`, `ALREADY_CANCELLED`, `HAS_ACCEPTANCES` avec une
  acceptation créée par fabrique ; audit) ; une version annulée n'est ni courante ni à venir, et la version précédente
  redevient la version exigée (`getRequiredVersion`) ; `status` pour chaque situation ; `listDocumentOverview` (5 clés,
  courante, à venir, `hasUnpublishedChanges`) ; `countAcceptancesByVersion` (0 sans acceptation, comptes par version,
  `service-terms` : une ligne par acceptation) ; jamais de `delete` ni de modification du corps d'une version publiée
  (la version relue après publication puis après `saveDraft` garde son corps).
- [ ] **Étape 2** : implémenter `publish.ts`.
- [ ] **Étape 3** : `make test-cible T="src/lib/legal/__tests__/publish.test.ts"` vert ; cocher l'Avancement ; commit
  `feat(legal): publication et annulation des versions`.

---

### Tâche 4 : routes `/api/platform/legal/**`

**Fichiers :**
- Créer : `src/app/api/platform/legal/errors.ts` (conversion `LegalDraftError` / `LegalPublishError` → JSON ; relance
  toute autre erreur, comme `sitePageErrorResponse`) ;
  `src/app/api/platform/legal/variables/route.ts` ;
  `src/app/api/platform/legal/documents/route.ts` ;
  `src/app/api/platform/legal/documents/[key]/draft/route.ts` ;
  `src/app/api/platform/legal/documents/[key]/preview/route.ts` ;
  `src/app/api/platform/legal/documents/[key]/versions/route.ts` ;
  `src/app/api/platform/legal/documents/[key]/versions/[number]/route.ts` ;
  `src/app/api/platform/legal/documents/[key]/versions/[number]/cancel/route.ts` ;
  `src/app/api/platform/legal/documents/[key]/publish/route.ts` ;
  `src/app/api/platform/legal/documents/[key]/acceptances/route.ts`
- Test : `src/app/api/platform/legal/__tests__/*.test.ts` (un fichier par groupe de routes, sur le modèle de
  `src/app/api/platform/pages/__tests__/route.test.ts` : `vi.mock("next-auth")`, `makeStaff("SUPER_ADMIN")`).

**Interfaces (contrat consommé par le lot `panel`)** : toutes les réponses sont du JSON ; dates en ISO 8601 ;
clé hors registre → `404 { "error": "NOT_FOUND", "code": "NOT_FOUND" }` ; non authentifié `401`, non staff ou
permission absente `403 { "error": "PERMISSION_DENIED" | "NOT_STAFF" }` (comportement de `withStaffAuth`) ;
corps illisible ou invalide → `422 { "error": "VALIDATION", "issues": [...] }` (Zod).

| Route | Permission | Corps | Réponse |
|---|---|---|---|
| `GET /api/platform/legal/documents` | `site_pages.read` | — | `200 { documents: LegalDocumentOverview[] }` |
| `GET /api/platform/legal/variables` | `site_pages.read` | — | `200 { variables: { key: string; group: string; field: string; label: string; value: string }[] }` (`LEGAL_VARIABLES` du socle, forme `key` de A1, + valeur actuelle) |
| `GET /api/platform/legal/documents/[key]/draft` | `site_pages.read` | — | `200 { draft: LegalDraftDto }` |
| `PUT /api/platform/legal/documents/[key]/draft` | `site_pages.update` | `{ body: string }` (≤ 200 000 car.) | `200 { draft: LegalDraftDto }` |
| `POST /api/platform/legal/documents/[key]/preview` | `site_pages.read` | `{ body: string }` | `200 { html: string; unknown: string[]; empty: string[] }` (`renderLegalHtml` avec les valeurs actuelles ; rien n'est écrit) |
| `GET /api/platform/legal/documents/[key]/versions` | `site_pages.read` | — | `200 { versions: LegalVersionDto[] }` (numéro décroissant, annulées comprises) |
| `GET /api/platform/legal/documents/[key]/versions/[number]` | `site_pages.read` | — | `200 { version: LegalVersionDto & { body: string } }` ; `404` si numéro inconnu |
| `POST /api/platform/legal/documents/[key]/publish` | `legal.publish` | `{ change: "MAJOR" \| "MINOR"; effectiveAt?: string (ISO); notifyByEmail?: boolean }` | `201 { version: LegalVersionDto; emailsEnqueued: number }` |
| `POST /api/platform/legal/documents/[key]/versions/[number]/cancel` | `legal.publish` | — | `200 { version: LegalVersionDto }` |
| `GET /api/platform/legal/documents/[key]/acceptances` | `legal.acceptances.read` | — | `200 { counts: { versionId: string; number: number; count: number }[] }` (clé non à accepter → `counts: []`) |

Erreurs métier : `422 { error: "VARIABLES", code: "VARIABLES", unknown: string[], empty: string[] }` ;
`422 { error: "EMPTY_BODY" }` ; `422 { error: "EFFECTIVE_DATE", code: "EFFECTIVE_DATE" }` ;
`409 { error: "UPCOMING_EXISTS", code: "UPCOMING_EXISTS", number: number, effectiveAt: string }` ;
`409 { error: "CONCURRENT" }` ; `409 { error: "CANCEL_NOT_ALLOWED", code: "CANCEL_NOT_ALLOWED", reason:
"ALREADY_CANCELLED" | "IN_FORCE" | "HAS_ACCEPTANCES" }`.
Schéma Zod de la publication (`.strict()`, `superRefine`) : `change` obligatoire ; `effectiveAt` chaîne ISO valide ;
`MINOR` interdit `effectiveAt` et `notifyByEmail: true` ; `notifyByEmail: false` interdit pour un `MAJOR` d'un document
à accepter. Un `{number}` non entier ≥ 1 → 404. Les routes ne renvoient **jamais** d'adresse e-mail de destinataire.

- [ ] **Étape 1** : écrire les tests de routes, les voir échouer. Pour chaque route : 200/201 nominal, 404 (clé), 422
  (corps invalide ou illisible), 401 sans session, 403 pour un staff sans la permission (rôle `STAFF_OBSERVER` ou
  équivalent : le test d'une permission par route, notamment `legal.publish` et `legal.acceptances.read` refusées à un
  rôle qui n'a que `site_pages.update`), chaque code d'erreur métier ci-dessus, relance d'une erreur inattendue
  (`vi.spyOn` sur la fonction du module de lib, comme dans les tests des pages), et publication de bout en bout (version
  créée, `Job` en file, audit).
- [ ] **Étape 2** : implémenter les routes (un seul `errors.ts` partagé).
- [ ] **Étape 3** : `make test-cible T="src/app/api/platform/legal"` vert ; cocher l'Avancement ; commit
  `feat(legal): routes de publication des documents legaux`.

---

### Tâche 5 : migration de données `legal_initial_content`

**Fichiers :**
- Créer : `prisma/migrations/<horodatage>_legal_initial_content/migration.sql` (horodatage **postérieur** à celui de
  `*_legal_schema` du socle, par exemple `20261207120000` ; en cas de collision d'ordre, renommer le dossier, jamais
  l'autre migration). Aucune modification de `schema.prisma` : `make migrations-check` doit rester vert.
- Test : `src/lib/legal/__tests__/initial-content.test.ts` (A11).

**Interfaces :**
- Consomme : tables du socle (noms et colonnes **lus dans `prisma/schema.prisma` et la migration `*_legal_schema` avant
  d'écrire ; les identifiants ci-dessous suivent la convention du dépôt, modèle = nom de table**) ;
  `isLegalDocumentKey`, `LEGAL_VARIABLES`, `extractVariables`, `resolveVariables` (test seulement).
- Produit : pour chacune des cinq clés (`legal-notice`, `privacy`, `cookies`, `terms`, `service-terms`) :
  - une ligne `LegalDocumentVersion` : `number = 1`, `change = 'INITIAL'`, `publishedAt = effectiveAt = NOW(3)`,
    `notifyByEmail = 0`, `emailsEnqueuedAt` et `cancelledAt` nuls, `publishedById` nul, `body` = Markdown ci-dessous ;
  - une ligne `LegalDocumentDraft` au même corps (`updatedById` nul).
- Forme (**10 instructions, une par ligne logique, chacune terminée par `;` en fin de ligne, et aucun `;` en fin de ligne
  à l'intérieur d'un texte**) :
  ```sql
  INSERT INTO `LegalDocumentVersion` (`id`, `documentKey`, `number`, `body`, `change`, `publishedAt`, `effectiveAt`, `notifyByEmail`)
  SELECT UUID(), 'terms', 1, '…texte, apostrophes doublées…', 'INITIAL', NOW(3), NOW(3), 0 FROM DUAL
  WHERE NOT EXISTS (SELECT 1 FROM `LegalDocumentVersion` WHERE `documentKey` = 'terms' AND `number` = 1);
  INSERT INTO `LegalDocumentDraft` (…) SELECT … WHERE NOT EXISTS (SELECT 1 FROM `LegalDocumentDraft` WHERE `documentKey` = 'terms');
  ```
  Idempotente (rejouable sans doublon, y compris sur une base déjà modifiée par le panel : le brouillon existant n'est
  jamais écrasé). Pas de barre oblique inverse dans les textes ; guillemets typographiques et accents tels quels
  (UTF-8). Colonnes obligatoires non listées ci-dessus (selon le schéma du socle) : les ajouter, ne rien supposer.
- Textes (conversion Markdown du texte actuel des pages ; **le juriste les réécrira** : première version `MAJOR`
  attendue). Variables utilisées, toutes de `LEGAL_VARIABLES` :

  `legal-notice` :
  ```md
  ## Éditeur du site

  Le présent site est édité par {{editeur.denomination}}, {{editeur.forme}} au capital de {{editeur.capital}}, immatriculée sous le numéro RCCM {{editeur.rccm}} (IFU {{editeur.ifu}}), dont le siège social est situé {{editeur.adresse}}.

  Directeur de la publication : {{editeur.directeur_publication}}. Contact : {{contact.email}}.

  ## Hébergement

  Le site et la plateforme sont hébergés par {{hebergeur.nom}}, {{hebergeur.adresse}} ({{hebergeur.pays}}).

  ## Propriété intellectuelle

  L'ensemble des éléments composant le site (marque, logo, textes, interfaces, structure) est protégé par le droit de la propriété intellectuelle. Toute reproduction ou représentation, totale ou partielle, sans autorisation écrite préalable est interdite.

  ## Responsabilité

  {{editeur.denomination}} s'efforce d'assurer l'exactitude des informations diffusées sur ce site. Toutefois, elle ne saurait être tenue responsable des omissions, inexactitudes ou carences dans la mise à jour, qu'elles soient de son fait ou du fait de tiers.

  ## Liens hypertextes

  Le site peut contenir des liens vers des sites tiers. {{editeur.denomination}} n'exerce aucun contrôle sur ces sites et décline toute responsabilité quant à leur contenu.

  ## Droit applicable

  Les présentes mentions légales sont soumises au droit français. Tout litige relatif à leur interprétation ou leur exécution relève de la compétence des tribunaux français.
  ```

  `privacy` :
  ```md
  {{editeur.denomination}} accorde une importance particulière à la protection des données personnelles. La présente politique décrit les traitements réalisés dans le cadre de l'utilisation de la plateforme, conformément au Règlement général sur la protection des données (RGPD).

  ## Responsable de traitement

  Le responsable de traitement des données du site est {{editeur.denomination}}. Dans le cadre des événements gérés par ses clients, {{editeur.denomination}} agit en qualité de sous-traitant pour le compte de l'organisation cliente, responsable de traitement.

  ## Données collectées

  - Données de compte : nom, adresse e-mail, organisation, rôle.
  - Données d'inscription des participants : identité, catégorie, champs définis par l'organisateur.
  - Données techniques : journaux de connexion et d'activité, à des fins de sécurité et d'audit.

  ## Finalités

  - Fournir et exploiter le service de gestion d'inscriptions, de badges et de contrôle d'accès.
  - Assurer la sécurité, prévenir la fraude et tracer les actions sensibles.
  - Communiquer avec les utilisateurs à propos de leur compte et du service.

  ## Hébergement et localisation

  Les données sont hébergées par {{hebergeur.nom}}, {{hebergeur.adresse}} ({{hebergeur.pays}}).

  ## Durée de conservation

  Les données sont conservées pour la durée nécessaire aux finalités décrites, puis archivées ou supprimées conformément aux obligations légales et aux instructions de l'organisation cliente.

  ## Vos droits

  Conformément à la réglementation applicable, vous disposez d'un droit d'accès, de rectification, d'effacement, de limitation, d'opposition et de portabilité. Pour exercer ces droits, écrivez à [{{donnees.contact_email}}](mailto:{{donnees.contact_email}}).

  ## Cookies

  Le site utilise des cookies strictement nécessaires à son fonctionnement. Vous pouvez configurer votre navigateur pour les refuser. Voir la page « Cookies ».

  ## Contact

  Pour toute question relative à cette politique, contactez-nous à [{{donnees.contact_email}}](mailto:{{donnees.contact_email}}).
  ```
  (La mention « mesure d'audience anonymisée » est retirée : la spec indique qu'aucun traceur non essentiel n'existe
  aujourd'hui. Les assertions « sous-traitant » et « droit français » restent telles quelles jusqu'à la réécriture
  juridique : le signaler dans le rapport.)

  `terms` : sections « 1. Objet » à « 9. Droit applicable » du fichier `cgu/page.tsx` converties à l'identique en
  titres `## 1. Objet`, paragraphes et liste à puces (§ 3), avec : « Badge » → `{{editeur.denomination}}` dans les
  sections 4, 5, 6, 7 et 8 ; en section 9 le texte actuel est conservé (« droit français » : à réécrire par le
  juriste), et une section finale `## 10. Contact` : « Pour toute question sur ces conditions : {{contact.email}}. ».

  `cookies` (texte minimal) :
  ```md
  ## Cookies utilisés

  Le site n'utilise que des cookies strictement nécessaires à son fonctionnement (session de connexion, sécurité). Aucun cookie publicitaire ni de mesure d'audience n'est déposé : aucun consentement n'est donc demandé.

  ## Gérer les cookies

  Vous pouvez configurer votre navigateur pour refuser ou supprimer les cookies ; certaines fonctions du service (connexion) ne seront alors plus disponibles.

  ## Contact

  Pour toute question : {{donnees.contact_email}}.
  ```

  `service-terms` (texte minimal, à réécrire) : `## 1. Objet` (conditions applicables aux organisations clientes qui
  utilisent la plateforme de {{editeur.denomination}}) ; `## 2. Compte de l'organisation` (acceptation par un
  propriétaire au nom de l'organisation) ; `## 3. Données des participants et responsabilités` (l'organisation est
  responsable des données qu'elle collecte, section réservée à l'accord de sous-traitance) ; `## 4. Disponibilité` ;
  `## 5. Contact` ({{contact.email}}).
- Test (`initial-content.test.ts`) : lire le fichier `migration.sql` (module
  `node:fs`), le découper sur `;\n` en 10 instructions (le test échoue si le nombre diffère), vider les tables légales,
  l'exécuter par `prisma.$executeRawUnsafe` ; vérifier : une version 1 `INITIAL` en vigueur par clé (`getCurrentVersion`
  du socle) et `getRequiredVersion` des documents à accepter ; brouillon identique au corps ; toutes les variables
  extraites (`extractVariables`) appartiennent à `LEGAL_VARIABLES` et `resolveVariables` avec toutes les valeurs
  renseignées ne renvoie ni inconnue ni vide ; aucun `<`, `javascript:` ni HTML brut dans les corps ; **second
  passage : aucune ligne ajoutée, un brouillon modifié entre-temps n'est pas écrasé** ; aucun `Job` créé.

- [ ] **Étape 1** : lire le schéma du socle (noms de colonnes, nullité de `publishedById` et `updatedById`, clé primaire
  du brouillon) ; écrire le test de migration, le voir échouer.
- [ ] **Étape 2** : écrire `migration.sql`.
- [ ] **Étape 3** : appliquer sur la base du lot (`make db-migrate`) puis `make migrations-check` vert (aucune
  dérive de schéma) ; test vert ; cocher l'Avancement ; commit `feat(legal): contenu initial des documents legaux`.

---

### Tâche 6 : section « Publication » de la doc feature

**Fichiers :**
- Modifier : `docs/v4/features/pages-legales-et-acceptation.md`, section `## Publication` **seulement** (le squelette
  vient du socle).

Contenu : brouillon (survit aux publications, variables inconnues tolérées en brouillon, refusées à la publication) ;
règles de publication (tableau type × document × entrée en vigueur × e-mail, § 5.2) ; une seule version à venir ;
annulation (conditions) ; e-mail unique (destinataires § 5.6, priorité basse, idempotence, rien pour une correction
mineure) ; contenu initial et sa nature provisoire ; tableau des routes `/api/platform/legal/**` avec permissions et
codes d'erreur ; audits `LEGAL_DRAFT_UPDATED`, `LEGAL_VERSION_PUBLISHED`, `LEGAL_VERSION_CANCELLED`. Français avec
accents, style du fichier.

- [ ] **Étape 1** : rédiger la section.
- [ ] **Étape 2** : cocher l'Avancement ; commit `docs(legal): section publication`.

---

### Tâche 7 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/legal/__tests__/drafts.test.ts src/lib/legal/__tests__/publish.test.ts src/lib/legal/__tests__/notify.test.ts src/lib/legal/__tests__/initial-content.test.ts src/lib/jobs/__tests__/email-kinds.test.ts src/app/api/platform/legal"`.
- [ ] `make coverage-diff BASE=feature/pages-legales` : 100 % du code modifié (`src/lib/legal/{drafts,publish,notify}.ts`,
  `src/lib/jobs/email-kinds.ts`, `src/app/api/platform/legal/**`).
- [ ] `make check-generated` (sans objet attendu : aucune doc de page touchée) et `make migrations-check` (migration de
  données seule : aucune dérive).
- [ ] e2e du lot : sans objet (aucune UI) ; l'e2e du flux complet relève du lot `panel`. Aucun jeton e2e requis.
- [ ] Périmètre : `make devteam-perimetre LOT=publication PLAN=docs/v4/plans/pages-legales/2-publication.md BASE=origin/feature/pages-legales` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire
  disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.

---

## Points à arbitrer / signalements

- ~~`src/test-setup.ts` hors lot~~ : **résolu : A11** (au socle).
- ~~Nullité de `publishedById` / `updatedById`~~ : **résolu** par le schéma du socle (nullables).
- ~~Date d'entrée en vigueur (`now + 24 h`)~~ : **résolu : A8** (`minEffectiveAt`, `defaultEffectiveAt`).
- ~~Rappel des e-mails à l'annulation~~ : **résolu : A13** (aucun e-mail, aucun rappel).
- ~~Forme de la liste de variables (`name`)~~ : **résolu : A1** (`key`).
- ~~Route d'aperçu~~ : **résolu : A7** (unique, ici ; `panel` la consomme).
