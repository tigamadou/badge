# Acceptation des conditions (lib, garde des layouts, écran, bandeaux) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : un utilisateur qui n'a pas accepté la version exigée des CGU (ou, propriétaire d'une organisation, des
conditions de service de celle-ci) est renvoyé vers `/conditions/accepter` à l'entrée de `/account`, `/org/[orgId]` et
`/event/[eventId]`. Il y accepte, avec une preuve (texte rendu dédoublonné, hash, IP, agent, audit), puis revient où il
était. Les autres membres d'une organisation en attente ne sont pas bloqués (bandeau), une version à venir est
annoncée par un bandeau masquable pour la session. Jamais de blocage de `/e/[slug]`, du scan, de la vérification d'un
badge ni des routes API.

**Architecture** : `src/lib/legal/acceptance.ts` porte toute la logique testable avec la vraie base (statut d'acceptation
d'un utilisateur, `recordAcceptance` utilisable dans une transaction ; le texte rendu et son hash viennent du socle :
`renderLegal(...).text` et `legalTextHash`, A3). Une fonction mince
`requireLegalAcceptance` (`src/components/legal/`) lit le statut, redirige ou le rend aux layouts, qui l'affichent
dans des bandeaux. Pas de middleware (approche A de la spec) : la garde est un appel de Server Component dans les trois
layouts. Un seul calcul de statut par requête, partagé entre garde et bandeaux. La route `POST /api/legal/accept`
revalide tout côté serveur (version, organisation, propriété, hash) et ne fait confiance à rien du client.

**Stack** : TypeScript, Next.js 16 (App Router, Server Components), React 19, Tailwind 4, Prisma 6, MySQL 8,
NextAuth, Vitest 4, Playwright, GNU Make.

**Spec** : `docs/v4/specs/2026-12-06-47-v4-pages-legales-editables-et-acceptation.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `pages-legales`, lot 5 sur 7.

## Signalements au coordinateur

Contrats du socle confirmés par le plan 0 (les hypothèses de la première rédaction sont levées) :

- **Versions** : `getRequiredVersion`, `getUpcomingVersion` renvoient la ligne `LegalDocumentVersion` complète ou
  `null` ; `LegalAcceptance.version` existe. **Résolu.**
- **Rendu** : `renderLegal(body, values)` → `{ html, text, unknown, empty }` et `legalTextHash(text)` du socle ;
  `loadLegalValues()` renvoie des valeurs indexées par `key` (A1). Le lot n'implémente ni rendu ni hash propres (A3).
  **Résolu.**
- **Fabriques** : `makeLegalVersion(documentKey, data?)`, `makeLegalAcceptance({ userId, versionId, orgId?,
  renderedText? })`, `fillLegalSettings(overrides?)`. **Résolu.**
- **Unicité** : `LegalAcceptance.scopeKey` (= `orgId ?? ""`) du socle, unique `(userId, versionId, scopeKey)` ; plus de
  dédoublonnage par lecture (A2). **Résolu : A2.**
- **Colonnes `ipAddress` / `userAgent`** : `VarChar(45)` et `VarChar(512)` (schéma du socle) ; valeurs tronquées à ces
  longueurs.
- **`x-pathname`** : le middleware ne l'ajoute que pour `/org`, `/event`, `/platform`, `/profile` (pas `/account`).
  La garde lit l'en-tête s'il existe, sinon retombe sur le chemin racine de l'espace. `src/middleware.ts` n'est pas
  modifié (hors lot).
- **Contrat vers `inscription`** (A4, A5) : `recordAcceptance(db, { userId, versionId, orgId?, expectedHash?, meta? })`
  et `getPendingAcceptances(userId, now?, { includeInitial })` ; `recordAcceptance` écrit l'audit
  `LEGAL_TERMS_ACCEPTED` par `db.activityLog.create` dans la transaction (écart assumé avec `logActivity`) ;
  `inscription` ne journalise pas une seconde fois. **Résolu : A4, A5.**
- **Version annulée** : `recordAcceptance` la refuse (`VERSION_NOT_FOUND`). **Résolu : A14.**
- **Fichiers hors lot nécessaires** : aucun. Les bandeaux sont posés par les layouts autour de `children`.
- **Pas de scission** : tâches enchaînées (lib, garde, route, écran, bandeaux).

## Exécution

- **Mission** : `pages-legales` · **Issue** : à créer
- **Branche** : `feature/pages-legales-acceptation` · **Base** : `feature/pages-legales` · **Profil** : complet
- **Dépendances** : `socle` (lot 0), fusionné dans la base avant de démarrer.
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 3

- [x] **Tâche 1** Contrat amont, rendu du texte et `recordAcceptance` · `feature/pages-legales-acceptation`
  - [x] Vérifier les contrats du socle contre le code fusionné (schéma, `versions-read`, `variables`, `render`, fabriques)
  - [x] Critère de propriété, `computeRenderedText`, `recordAcceptance` (tests d'abord)
- [x] **Tâche 2** `getAcceptanceStatus` / `getPendingAcceptances`
- [ ] **Tâche 3** Garde `requireLegalAcceptance` et URL de retour
- [ ] **Tâche 4** Route `POST /api/legal/accept`
- [ ] **Tâche 5** Écran `/conditions/accepter`
- [ ] **Tâche 6** Bandeaux et câblage des trois layouts
- [ ] **Tâche 7** e2e et contrôle visuel 360 / 1024 / 1280
- [ ] **Tâche 8** Documentation : architecture et section « Acceptation »
- [ ] **Tâche 9** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/lib/legal/acceptance.ts` [nouveau]
- `src/lib/legal/__tests__/acceptance.test.ts` [nouveau]
- `src/app/conditions/**` [nouveau : `accepter/page.tsx`]
- `src/app/api/legal/accept/**` [nouveau : `route.ts` et `__tests__/route.test.ts`]
- `src/components/legal/**` [nouveau : garde, formulaire, bandeaux, leurs tests]
- `src/app/account/layout.tsx`
- `src/app/org/[orgId]/layout.tsx`
- `src/app/event/[eventId]/layout.tsx`
- `docs/v4/architecture.md`
- `e2e/**/acceptation*` [nouveau : `e2e/transverse/acceptation.spec.ts`, `e2e/transverse/acceptation-helpers.ts`]
- `docs/v4/features/pages-legales-et-acceptation.md` (section « Acceptation » seulement)
- `docs/v4/plans/pages-legales/5-acceptation.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `prisma/schema.prisma`, `prisma/migrations/**`, `src/lib/permissions/**`, `src/test/factories.ts`,
  `src/lib/jobs/**`, `src/lib/markdown/**`, `src/lib/page-docs/render.ts` (socle).
- `src/lib/legal/registry.ts`, `variables.ts`, `render.ts`, `versions-read.ts`, `dates.ts` (socle).
- `src/lib/auth-guards.ts` (critère de propriétaire de `assertNotLastOwner`, recopié ici, jamais modifié),
  `src/lib/user-context.ts`, `src/lib/activity-log.ts`, `src/lib/safe-path.ts`, `src/lib/rate-limit.ts`,
  `src/lib/prisma.ts`, `src/lib/auth.ts`, `src/middleware.ts`.
- `src/components/auth/LogoutButton.tsx`, `src/components/auth/AuthCard.tsx`, `src/components/maintenance/**`,
  `src/components/admin/OrgShell.tsx`, `src/components/admin/OrgAccessGate.tsx`, `src/components/event/EventShell.tsx`.
- `src/app/register/**`, `src/app/api/auth/**`, `src/app/setup-password/**` (lot `inscription`).
- `src/test-setup.ts`, `e2e/helpers/**` (aides existantes : `loginAs`, `loginAndEnter`, `db.ts`).
- `src/content/page-docs/**` : l'écran `/conditions/accepter` n'est dans aucun des quatre espaces documentés, aucune
  doc de page n'est créée. Les layouts modifiés ne changent ni page ni doc : si `make docs-check` signale une doc
  obsolète à cause d'eux, `make generate PAGES="<ids signalés>"` (re-tampon, sans changer le texte) fait partie du lot,
  y compris les fichiers `*.generated.ts`.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test (`CLAUDE.md`, « Règles de test », et `.claude/devteam.projet.md`) : Vitest sur une base `_test`
(`badge_acceptation_test` pour cet agent), **aucun mock de la base ni de Prisma** (vrai MySQL), données préparées avec
les fabriques (`@faker-js/faker`, graine fixée par fichier) ; seuls les services externes se remplacent (session
NextAuth, `next/headers` et `redirect` pour la garde). Ne jamais modifier le code de production pour faire passer un
test (s'arrêter et le signaler) ; couverture de 100 % du code modifié (`src/lib/**` et `src/app/api/**`) ; pas de
`retry` ni de contournement pour masquer une instabilité ; toutes les commandes passent par `make`. Aucune étape de
déploiement.

Contraintes propres au lot :

- **Jamais de blocage** de `/e/[slug]`, du scan, de la vérification d'un badge, ni d'aucune route `/api/**` (hors
  `POST /api/legal/accept` elle-même). La garde n'est appelée **que** par les trois layouts ; `src/middleware.ts`
  n'est pas touché.
- **Staff plateforme exempté** (`isStaff`) : statut vide, aucune redirection, aucun bandeau.
- **Pas de blocage avant l'entrée en vigueur** : seule une version `effectiveAt <= now` est bloquante ; une version à
  venir ne produit qu'un bandeau.
- **Version `INITIAL` jamais bloquante** pour la garde (comptes antérieurs sans acceptation) ; elle n'est exigée qu'à
  l'inscription, via l'option `includeInitial` (lot `inscription`).
- **Redirection de retour** : toujours un chemin relatif validé par `safeInternalPath`, et jamais `/conditions…`,
  `/api…` ni `/login…` (évite les boucles) ; repli `/select`.
- **Preuve** : le texte stocké est celui que l'utilisateur a vu ; la route refuse (409) un `renderedTextHash` qui ne
  correspond plus au rendu courant. Aucune écriture de `LegalAcceptance` hors `recordAcceptance`.
- **Aucune donnée sensible exposée** : la route renvoie uniquement `{ ok, redirectTo }` ; pas de corps de document, pas
  d'identifiant d'autrui.
- Fichiers exclusifs : ne rien faire dans `src/middleware.ts`, `src/lib/auth-guards.ts`, ni dans les shells.

## Points de revue

1. **Jamais bloquant** : `requireLegalAcceptance` n'est importé que par les trois layouts (recherche dans le dépôt) ;
   e2e : un utilisateur en attente atteint `/e/[slug]` et une route `/api/**` sans redirection.
2. **Critère de propriétaire** identique à `assertNotLastOwner` (`roleRef.systemKey = "OWNER"` ou `roleId = null` et
   `role = "OWNER"`) ; organisations archivées ignorées ; test qui couvre les deux formes d'appartenance.
3. **Acceptation au nom de l'organisation** : un seul propriétaire suffit pour tous ; un propriétaire ajouté ensuite
   n'est pas bloqué ; plusieurs organisations en attente = une case chacune.
4. **Version satisfaite par numéro supérieur ou égal** (correction mineure ne redemande rien ; acceptation anticipée
   d'une version à venir couvre son entrée en vigueur).
5. **Redirection ouverte** : `retour` hostile (`//evil`, `https://…`, `/\evil`, `/conditions/accepter`) retombe sur
   `/select` ; testé côté lib, route et e2e.
6. **Atomicité** : `recordAcceptance` écrit texte rendu, acceptation et audit dans la même transaction que l'appelant ;
   rollback = rien d'écrit.
7. Écran : session vérifiée par la page elle-même ; tous les contrôles ont une étiquette ; focus clavier et ordre de
   tabulation corrects ; aucun débordement horizontal à 360 px.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : contrat amont, rendu du texte et `recordAcceptance`

**Fichiers :**
- Créer : `src/lib/legal/acceptance.ts`
- Test : `src/lib/legal/__tests__/acceptance.test.ts`

**Interfaces :**
- Consomme (socle) : `LEGAL_DOCUMENTS` (registre), `getRequiredVersion`, `getUpcomingVersion`, `loadLegalValues`,
  `renderLegal` et `legalTextHash` (A3), `LegalValues`, schéma Prisma (dont `LegalAcceptance.scopeKey`, A2) (`LegalRenderedText`, `LegalAcceptance`, `ActivityType.LEGAL_TERMS_ACCEPTED`),
  fabriques. Existant : `prisma`, `extractClientIp` n'est pas réutilisé (valeur de repli `0.0.0.0` inadaptée à une
  preuve).
- Produit (signatures exactes, exportées) :

```ts
import type { Prisma, PrismaClient, LegalDocumentVersion } from "@prisma/client";

export type AcceptableKey = "terms" | "service-terms";

/** Sous-ensemble transactionnel ou client complet : même type que celui des routes existantes. */
export type Db = Prisma.TransactionClient | PrismaClient;

/** Texte rendu : Markdown avec variables résolues (A3 : `renderLegal(body, values).text` du socle) et son hash
 *  (`legalTextHash(text)` du socle). Aucun rendu ni hash propre à ce lot. */
export type RenderedLegalText = { content: string; sha256: string };

/** Lève `LegalAcceptanceError("TEXT_UNRESOLVED")` si une variable est inconnue ou vide. Mince enveloppe de `renderLegal`
 *  et `legalTextHash`. */
export function computeRenderedText(body: string, values: LegalValues): RenderedLegalText;

export type AcceptanceMeta = { ipAddress?: string | null; userAgent?: string | null };
/** IP (premier `x-forwarded-for`, sinon `x-real-ip`, sinon `null`) et agent, tronqués à la longueur des colonnes. */
export function acceptanceMetaFromRequest(req: Request): AcceptanceMeta;

export class LegalAcceptanceError extends Error {
  constructor(public code: "TEXT_UNRESOLVED" | "TEXT_CHANGED" | "VERSION_NOT_FOUND" | "NOT_ACCEPTABLE", message?: string);
}

export type RecordAcceptanceInput = {
  userId: string;
  versionId: string;
  /** Obligatoire pour `service-terms`, interdit pour `terms`. */
  orgId?: string | null;
  /** Hash vu par l'utilisateur ; si fourni et différent du rendu courant : `TEXT_CHANGED`. */
  expectedHash?: string;
  meta?: AcceptanceMeta;
};

export type RecordAcceptanceResult = {
  acceptanceId: string;
  renderedTextHash: string;
  /** `false` quand l'acceptation existait déjà (contrainte unique `(userId, versionId, scopeKey)`, A2 : idempotent,
   *  rien d'écrit, pas d'audit). */
  created: boolean;
};

/**
 * À appeler avec `prisma` ou, dans une transaction existante (`prisma.$transaction(async (tx) => …)`), avec `tx`.
 * Dans l'ordre : charge la version (VERSION_NOT_FOUND si absente ou annulée, A14 ; NOT_ACCEPTABLE si le document n'est pas à
 * accepter ou si `orgId` est incohérent avec `acceptedBy`), rend le texte (`renderLegal(...).text`) et son hash (`legalTextHash`), insère
 * `LegalRenderedText` s'il n'existe pas (`createMany` + `skipDuplicates`), crée `LegalAcceptance` (`scopeKey = orgId ?? ""`, IP, agent, hash) en s'appuyant sur la contrainte unique
 * (`createMany` + `skipDuplicates` : `count = 0` → `created: false`, aucun audit), puis l'audit `LEGAL_TERMS_ACCEPTED` (`details`: clé, numéro, orgId, hash) par `db.activityLog.create` : le journal
 * doit partir ou rester avec la transaction, ce que `logActivity` (client global) ne garantit pas.
 */
export function recordAcceptance(db: Db, input: RecordAcceptanceInput): Promise<RecordAcceptanceResult>;
```

- [ ] **Étape 1** : confirmer par lecture du code fusionné les contrats de « Signalements » ; en cas d'écart,
  ajuster ce plan et le noter dans `> Reprise :`. Écrire les tests, les voir échouer : `computeRenderedText` (variable
  inconnue, variable vide, hash stable pour un même texte, hash différent après changement d'une valeur) ;
  `recordAcceptance` (écrit une ligne `LegalRenderedText` unique pour deux utilisateurs qui acceptent le même texte ;
  `created: false` au second appel du même utilisateur (contrainte unique `scopeKey`, A2, y compris sans organisation) ;
  `scopeKey` écrit (`""` pour `terms`, `orgId` pour `service-terms`) ; hash égal à `legalTextHash(renderLegal(...).text)` ; `service-terms` sans `orgId` refusé ; `terms` avec `orgId`
  refusé ; version annulée refusée ; document non acceptable (`privacy`) refusé ; `expectedHash` faux = `TEXT_CHANGED` ;
  audit présent avec `ipAddress`, `userAgent`, `orgId` ; rollback d'une transaction englobante n'écrit ni acceptation,
  ni texte, ni audit). `acceptanceMetaFromRequest` : en-têtes absents = `null`, troncature.
- [ ] **Étape 2** : implémenter (aucun `node:crypto` ni rendu propre : `renderLegal` et `legalTextHash` du socle, A3).
- [ ] **Étape 3** : `make test-cible T=src/lib/legal/__tests__/acceptance.test.ts` vert ; cocher l'Avancement ; commit
  d'une ligne.

---

### Tâche 2 : `getAcceptanceStatus` et `getPendingAcceptances`

**Fichiers :**
- Modifier : `src/lib/legal/acceptance.ts`, `src/lib/legal/__tests__/acceptance.test.ts`

**Interfaces :**
- Consomme : tâche 1 ; socle `getRequiredVersion(key, now)`, `getUpcomingVersion(key, now)` ; Prisma (`user`,
  `orgMembership`, `legalAcceptance`).
- Produit (signatures exactes, exportées) :

```ts
export type PendingAcceptance = {
  documentKey: AcceptableKey;
  versionId: string;
  versionNumber: number;
  change: "INITIAL" | "MAJOR" | "MINOR";
  effectiveAt: Date;
  /** `null` pour `terms` ; l'organisation pour `service-terms`. */
  orgId: string | null;
  orgName: string | null;
};

export type WaitingOrg = { orgId: string; orgName: string };

export type AcceptanceStatus = {
  /** À accepter maintenant (version exigée en vigueur, non satisfaite). Non vide = la garde redirige. */
  blocking: PendingAcceptance[];
  /** Version `MAJOR` à venir (entrée en vigueur future) non encore acceptée : bandeau, jamais bloquant. */
  upcoming: PendingAcceptance[];
  /** Organisations non archivées dont l'utilisateur est membre non propriétaire et dont les conditions de service
   *  exigées ne sont acceptées par aucun propriétaire : bandeau « un propriétaire doit accepter ». */
  waitingOrgs: WaitingOrg[];
};

export type StatusOptions = {
  /** Compte l'exigence d'une version `INITIAL` (inscription). Défaut `false` : la garde ne l'exige pas. */
  includeInitial?: boolean;
};

export const EMPTY_STATUS: AcceptanceStatus; // { blocking: [], upcoming: [], waitingOrgs: [] }

/** Statut complet. Staff plateforme (`isStaff`) ou utilisateur introuvable : `EMPTY_STATUS`. */
export function getAcceptanceStatus(userId: string, now?: Date, options?: StatusOptions): Promise<AcceptanceStatus>;

/** Raccourci : `(await getAcceptanceStatus(userId, now, options)).blocking`. Consommé par le lot `inscription`. */
export function getPendingAcceptances(userId: string, now?: Date, options?: StatusOptions): Promise<PendingAcceptance[]>;
```

Règles (à encoder dans les tests) :
- `now` par défaut : `new Date()`.
- **Exigée** : `getRequiredVersion(key, now)`. Si `null` ou, sans `includeInitial`, si son `change` est `INITIAL` :
  rien d'exigé pour cette clé.
- **CGU (`terms`)** : bloquant si aucune `LegalAcceptance` de `(userId, orgId = null)` n'existe sur une version de la
  clé de numéro `>=` à la version exigée.
- **Conditions de service** : pour chaque organisation **non archivée** dont l'utilisateur est propriétaire (critère
  recopié de `assertNotLastOwner`, constante `OWNER_MEMBERSHIP_WHERE` : `roleRef.systemKey = "OWNER"` **ou**
  `roleId = null` et `role = "OWNER"`), bloquant si **aucune** `LegalAcceptance` de n'importe quel utilisateur n'existe
  pour `(orgId, version de numéro >=)`. Une entrée par organisation.
- **`waitingOrgs`** : organisations non archivées où l'utilisateur est membre sans être propriétaire, avec la même
  condition d'acceptation manquante ; vide sans exigence ; uniquement hors `includeInitial`.
- **`upcoming`** : `getUpcomingVersion(key, now)` dont `change` est `MAJOR` et qui n'est satisfaite (numéro `>=`) par
  aucune acceptation, mêmes règles de portée (utilisateur pour `terms`, organisation propriétaire pour
  `service-terms`) ; jamais pour un staff.
- Ordre stable : `terms` d'abord, puis organisations par nom.

- [ ] **Étape 1** : tests d'abord (fabriques, vraie base) : staff exempté ; aucune version exigée ; exigée `INITIAL`
  ignorée, comptée avec `includeInitial` ; exigée `MAJOR` non acceptée = bloquante ; acceptée = rien ;
  version supérieure acceptée en avance satisfait ; correction `MINOR` publiée après un `MAJOR` accepté ne redemande
  rien ; version à venir non encore en vigueur = `upcoming` et pas `blocking` ; passe en `blocking` quand `now` dépasse
  `effectiveAt` ; propriétaire de deux organisations = deux entrées ; acceptation par un autre propriétaire lève
  l'exigence pour tous ; propriétaire ajouté après acceptation non bloqué ; organisation archivée ignorée ; membre non
  propriétaire = `waitingOrgs` et rien en `blocking` ; propriétaire sous forme `roleRef` et sous forme héritée
  (`roleId` nul, `role = OWNER`) ; version annulée ignorée (via le socle) ; utilisateur introuvable.
- [ ] **Étape 2** : implémenter avec des requêtes groupées (pas de requête par organisation en boucle : une lecture des
  appartenances, une lecture des acceptations).
- [ ] **Étape 3** : `make test-cible T=src/lib/legal/__tests__/acceptance.test.ts` vert, couverture 100 % du fichier ;
  cocher l'Avancement ; commit.

---

### Tâche 3 : garde `requireLegalAcceptance` et URL de retour

**Fichiers :**
- Créer : `src/components/legal/require-legal-acceptance.ts`, `src/components/legal/__tests__/require-legal-acceptance.test.ts`
- Modifier : `src/lib/legal/acceptance.ts` (fonction pure d'URL), `src/lib/legal/__tests__/acceptance.test.ts`

**Interfaces :**
- Consomme : `getAcceptanceStatus`, `safeInternalPath`, `redirect` (`next/navigation`), `headers` (`next/headers`).
- Produit :

```ts
// src/lib/legal/acceptance.ts
export const ACCEPTANCE_PATH = "/conditions/accepter";
export const ACCEPTANCE_FALLBACK = "/select";
/** Chemin relatif sûr à reprendre après acceptation ; `ACCEPTANCE_FALLBACK` si invalide ou si cible interdite
 *  (`/conditions…`, `/api…`, `/login…`). */
export function sanitizeReturnPath(value: string | null | undefined): string;
/** `/conditions/accepter?retour=<encodeURIComponent(sanitizeReturnPath(retour))>` */
export function acceptanceUrl(retour: string | null | undefined): string;

// src/components/legal/require-legal-acceptance.ts (Server)
/**
 * Appelée par les layouts `/account`, `/org/[orgId]`, `/event/[eventId]`, une fois la session et l'accès vérifiés.
 * `fallbackPath` : racine de l'espace, utilisée si l'en-tête `x-pathname` est absent (ex. `/account`).
 * Redirige vers `acceptanceUrl(pathname)` si `status.blocking` est non vide ; sinon renvoie le statut (pour les
 * bandeaux). Staff : statut vide.
 */
export function requireLegalAcceptance(input: { userId: string; fallbackPath: string }): Promise<AcceptanceStatus>;
```

- [ ] **Étape 1** : tests d'abord. `sanitizeReturnPath` : `//evil.com`, `https://evil.com`, `/\evil`, `javascript:…`,
  vide, `null`, `/conditions/accepter?retour=…`, `/api/x`, `/login` → `/select` ; `/org/abc/events?page=2` conservé.
  `acceptanceUrl` encode `?` et `&`. Garde : redirige (NEXT_REDIRECT) quand une CGU majeure est en attente, vers l'URL
  attendue construite avec `x-pathname` ; avec `fallbackPath` sans en-tête ; ne redirige pas pour un staff, pour un
  membre non propriétaire, pour une version à venir seulement ; renvoie le statut sinon. `next/headers` et la session
  sont les seules doublures ; la base est réelle.
- [ ] **Étape 2** : implémenter.
- [ ] **Étape 3** : `make test-cible T="src/lib/legal src/components/legal"` vert ; cocher ; commit.

---

### Tâche 4 : route `POST /api/legal/accept`

**Fichiers :**
- Créer : `src/app/api/legal/accept/route.ts`, `src/app/api/legal/accept/__tests__/route.test.ts`

**Interfaces :**
- Consomme : `getServerSession(authOptions)`, `getAcceptanceStatus`, `recordAcceptance`, `acceptanceMetaFromRequest`,
  `sanitizeReturnPath`, `checkRateLimit` (clé `legal-accept`, par utilisateur, 20 par minute), `zod`.
- Produit :

```
POST /api/legal/accept
Corps  : { items: { versionId: string; orgId?: string | null; renderedTextHash: string }[]; retour?: string | null }
200    : { ok: true, redirectTo: string }          // sanitizeReturnPath(retour)
400    : { code: "INVALID_BODY" }
401    : { code: "NOT_AUTHENTICATED" }
409    : { code: "TEXT_CHANGED" }                   // le texte a changé depuis l'affichage : recharger l'écran
422    : { code: "NOTHING_TO_ACCEPT" | "INVALID_ITEM" | "MISSING_ITEMS" }
429    : { code: "RATE_LIMITED" }
```

Règles : session obligatoire (pas de permission du catalogue : l'acceptation est l'acte de l'utilisateur sur son propre
compte, ce que le lot signale au revue). L'ensemble autorisé est `blocking ∪ upcoming` du statut **calculé côté
serveur** ; chaque élément doit y correspondre exactement (`versionId` et `orgId`) sinon `INVALID_ITEM` (aucune confiance
dans `orgId`) ; tous les éléments `blocking` doivent être présents sinon `MISSING_ITEMS` ; liste vide ou statut vide =
`NOTHING_TO_ACCEPT`. Tous les `recordAcceptance` partent dans **une seule** `prisma.$transaction` (`expectedHash` =
`renderedTextHash`) ; `TEXT_CHANGED` annule tout. Staff : `NOTHING_TO_ACCEPT`. Aucune lecture ni écriture du jeton :
la session suit sans rafraîchissement.

- [ ] **Étape 1** : tests d'abord (vraie base ; session simulée) : 401 sans session ; 400 corps invalide ; 200 et lignes
  écrites pour CGU seules ; CGU + deux organisations en une requête ; `orgId` d'une organisation dont l'utilisateur n'est
  pas propriétaire = 422 `INVALID_ITEM` et rien d'écrit ; `versionId` d'un autre document ; élément manquant = 422
  `MISSING_ITEMS` et rien d'écrit ; hash périmé (valeur légale modifiée entre-temps) = 409 et rien d'écrit ;
  acceptation anticipée d'une version à venir = 200 et bloquant levé à son entrée en vigueur ; rejeu = 200 sans
  doublon ; `retour` hostile = `redirectTo: "/select"` ; staff = 422 ; 429 au-delà du seuil ; réponse sans corps de
  document ni identifiant tiers.
- [ ] **Étape 2** : implémenter.
- [ ] **Étape 3** : `make test-cible T=src/app/api/legal/accept` vert, 100 % ; cocher ; commit.

---

### Tâche 5 : écran `/conditions/accepter`

**Fichiers :**
- Créer : `src/app/conditions/accepter/page.tsx`, `src/components/legal/AcceptanceForm.tsx` (client)
- Test : `src/components/legal/__tests__/AcceptanceForm.test.tsx`

**Interfaces :**
- Consomme : `getServerSession`, `getAcceptanceStatus`, `getRequiredVersion`/`getUpcomingVersion` (pour le corps),
  `loadLegalValues`, `computeRenderedText`, `renderLegalHtml`, `sanitizeReturnPath`, `LogoutButton`, `AuthCard` ou un
  cadre de même style (carte plus large que `max-w-[400px]`), `useAsyncAction`, `Button`.
- Produit : page serveur + formulaire client `AcceptanceForm` recevant des éléments
  `{ key, versionId, versionNumber, orgId, orgName, title, html, renderedTextHash, blocking }[]`, `retour`,
  `closeAccountMailto: string | null`.

Comportement :
- La page **vérifie elle-même la session** (`/conditions` n'est pas un préfixe protégé) : sans session,
  `redirect("/login?callbackUrl=" + encodeURIComponent(acceptanceUrl(retour)))`.
- Staff, ou statut sans `blocking` ni `upcoming` : `redirect(sanitizeReturnPath(retour))` (écran inutile).
- Sinon, un bloc par élément : titre (« Conditions générales d'utilisation, version n » ou « Conditions de service,
  version n, pour l'organisation <nom> »), texte rendu (zone défilante, HTML du rendu sûr), **une case par document et
  par organisation** (« J'ai lu et j'accepte … »), non cochée par défaut. Bouton « Accepter et continuer » désactivé
  tant que toutes les cases des éléments bloquants ne sont pas cochées. Éléments seulement à venir : présentés comme
  « Entre en vigueur le JJ/MM/AAAA » (`formatLegalDate`, A8), case facultative (accepter en avance).
- Liens : « Se déconnecter » (`LogoutButton`), « Demander la fermeture de mon compte » (`mailto:` vers
  `donnees.contact_email`, sinon `contact.email`, sinon lien masqué ; sujet encodé).
- Envoi : `POST /api/legal/accept` avec `renderedTextHash` de chaque bloc ; succès = `router.replace(redirectTo)` ;
  409 `TEXT_CHANGED` = message « Le texte a changé, la page va être rechargée » puis rafraîchissement ; autres erreurs
  par le mécanisme de toast/erreur du projet (`ActionError`).
- Texte non résoluble (`TEXT_UNRESOLVED`) ou base illisible : message « Document momentanément indisponible » avec
  l'adresse de contact de secours du registre (`LEGAL_FALLBACK_CONTACT_EMAIL`, A9), sans formulaire ni 500 (cohérent avec le repli de la spec 5.2) ; le
  bouton « Se déconnecter » reste disponible.
- Libellés français avec accents ; titre de page, `lang`, ordre de tabulation et étiquettes accessibles.

- [ ] **Étape 1** : tests du composant d'abord (Vitest/Testing Library, comme les composants voisins) : bouton
  désactivé jusqu'à toutes les cases bloquantes cochées ; une case par organisation ; case facultative pour une version
  à venir ; envoi du corps attendu ; affichage du message `TEXT_CHANGED` ; lien `mailto` présent / masqué ; aucun HTML
  injecté hors du bloc de rendu.
- [ ] **Étape 2** : implémenter la page et le composant.
- [ ] **Étape 3** : `make test-cible T=src/components/legal` vert ; cocher ; commit.

---

### Tâche 6 : bandeaux et câblage des trois layouts

**Fichiers :**
- Créer : `src/components/legal/LegalBanners.tsx` (serveur), `src/components/legal/UpcomingTermsBanner.tsx` (client),
  `src/components/legal/__tests__/UpcomingTermsBanner.test.tsx`, `src/components/legal/__tests__/LegalBanners.test.tsx`
- Modifier : `src/app/account/layout.tsx`, `src/app/org/[orgId]/layout.tsx`, `src/app/event/[eventId]/layout.tsx`

**Interfaces :**
- Consomme : `requireLegalAcceptance`, `AcceptanceStatus`, `acceptanceUrl`.
- Produit :

```ts
// LegalBanners (Server) : rend, dans l'ordre, le bandeau d'organisation en attente puis le bandeau de version à venir.
export function LegalBanners(props: { status: AcceptanceStatus; orgId?: string }): React.ReactElement | null;
```

- Bandeau « organisation en attente » (serveur, sans interaction) : pour chaque organisation de `waitingOrgs` (filtrée
  sur `orgId` dans `/org` et `/event`, aucune dans `/account`) : « Les conditions de service doivent être acceptées par
  un propriétaire de <organisation>. » ; style `role="status"` aligné sur `MaintenanceBanner` (même gabarit, palette
  existante).
- Bandeau « version à venir » : « Les CGU changent le JJ/MM/AAAA — Consulter et accepter » (lien vers
  `acceptanceUrl(chemin courant)` via le chemin de retour), bouton de fermeture ; masqué pour la session du navigateur
  par `sessionStorage` (clé par `versionId` et `orgId`). Rendu initial **masqué** puis affiché après montage si non
  fermé (pas de clignotement ni d'écart d'hydratation). Une ligne par élément de `upcoming` (`terms` : « Les CGU
  changent » ; `service-terms` : « Les conditions de service de <organisation> changent »).
- **Câblage** : dans chaque layout, juste après le contrôle de session et d'accès existant (account : après la lecture
  de l'utilisateur ; org : après le test `isMember` ; event : après `permissions.size === 0`), appeler
  `const status = await requireLegalAcceptance({ userId, fallbackPath })` (`/account`, `/org/${orgId}`,
  `/event/${eventId}`), puis poser `<LegalBanners status={status} orgId=… />` **au-dessus de `children`** (account :
  dans `<main>` ; org : dans `OrgAccessGate` avant `children` ; event : avant `children` dans `EventShell`). Aucun autre
  changement de ces layouts. Les layouts ne sont ni découpés ni réorganisés.

- [ ] **Étape 1** : tests d'abord : bandeau d'organisation (filtre par `orgId`, vide sans organisation) ; bandeau à venir
  (masqué avant montage, visible ensuite, fermeture mémorisée dans `sessionStorage`, réapparition dans une autre
  session / pour une autre version, libellé avec la date par `formatLegalDate` de `src/lib/legal/dates.ts`, A8 ; aucune constante de fuseau locale).
- [ ] **Étape 2** : implémenter les bandeaux puis modifier les trois layouts.
- [ ] **Étape 3** : `make test-cible T=src/components/legal` vert ; `make typecheck` ; cocher ; commit. Vérifier par
  recherche que `requireLegalAcceptance` n'est importé que par ces trois layouts.

---

### Tâche 7 : e2e et contrôle visuel

**Fichiers :**
- Créer : `e2e/transverse/acceptation.spec.ts`, `e2e/transverse/acceptation-helpers.ts`

**Interfaces :**
- Consomme : `loginAs`, `loginAndEnter`, helpers `db.ts` (`createTestOrgMember`, `makeEventAdminUser`, `getDb`, …) ;
  les fabriques du socle ne sont pas importables d'un e2e : le helper du lot crée directement via `getDb()` des
  versions (clés fixes, numéros élevés pour ne pas heurter des versions existantes), les valeurs légales nécessaires et
  nettoie **seulement ses propres lignes** (préfixe de portée) dans `afterAll`.
- Produit : scénarios (contrat « test UI » de `e2e/README.md` : aucun `page.request.*`, interactions réelles) :
  1. Participant avec CGU `MAJOR` en vigueur non acceptée : `/account` → `/conditions/accepter?retour=%2Faccount` ;
     bouton désactivé, case cochée, « Accepter et continuer » → retour sur `/account` ; acceptation lue en base avec
     hash, IP, agent ; audit `LEGAL_TERMS_ACCEPTED`.
  2. Propriétaire de deux organisations : deux cases, plus une pour les CGU ; un autre propriétaire de l'une d'elles
     n'a plus rien à accepter après acceptation.
  3. Membre non propriétaire d'une organisation en attente : pas de redirection, bandeau visible dans `/org/[orgId]`.
  4. Version à venir : aucune redirection, bandeau, fermeture, rechargement dans la même session sans bandeau.
  5. Correction `MINOR` après acceptation : aucune redemande.
  6. **Jamais bloquant** : utilisateur en attente ouvre `/e/[slug]` (page publique) sans redirection, et la vérification
     d'un badge publique ; une route `/api/**` sans effet de la garde (pas de redirection vers `/conditions`).
  7. `retour` hostile (`//evil.com`) → retour sur `/select` après acceptation ; sans session, `/conditions/accepter`
     redirige vers `/login`.
  8. Staff plateforme sur `/platform` : aucun écran, aucun bandeau.
  9. Lien « Se déconnecter » et `mailto:` de fermeture de compte présents.
- **Contrôle visuel** : captures de `/conditions/accepter` (cas : une case ; trois cases ; document indisponible) et
  d'un layout avec bandeau à 360, 1024 et 1280 px ; vérifier absence de débordement horizontal, lisibilité de la zone
  de texte défilante, cibles tactiles de 44 px minimum à 360 px, focus visible.

- [ ] **Étape 1** : écrire les specs, les voir échouer (écran absent avant tâche 5 : à lancer après les tâches 5 et 6 ;
  l'ordre d'écriture reste tests d'abord pour chaque scénario).
- [ ] **Étape 2** : corriger jusqu'au vert ; `make e2e-fixtures` puis `make e2e-cible BASE=feature/pages-legales`
  (jeton e2e du superviseur).
- [ ] **Étape 3** : captures aux trois largeurs ; noter les constats dans l'issue ; cocher ; commit.

---

### Tâche 8 : documentation

**Fichiers :**
- Modifier : `docs/v4/architecture.md`, `docs/v4/features/pages-legales-et-acceptation.md` (section « Acceptation »
  seulement)

- [ ] **Étape 1** : `docs/v4/architecture.md` : nouvelle section « Garde d'acceptation des conditions » : appel dans
  les layouts `/account`, `/org/[orgId]`, `/event/[eventId]` (pas de middleware, pourquoi), statut calculé une fois par
  requête, exemptions (staff, `/e/[slug]`, scan, vérification de badge, routes API), critère de propriétaire, acceptation
  au nom de l'organisation, `/conditions/accepter` (session vérifiée par la page), les quatre permissions de la spec si le
  socle ne les a pas déjà décrites (relire d'abord), lien vers la doc feature.
- [ ] **Étape 2** : section « Acceptation » de la doc feature (français avec accents, style du fichier) : règles
  « Version exigée », comptes antérieurs et `INITIAL`, écran et ses liens, bandeaux, preuve conservée (texte rendu
  dédoublonné, hash, IP, agent, audit), signatures de `getPendingAcceptances(userId, now?, { includeInitial })` et `recordAcceptance(db, {...})` pour le lot
  `inscription` (A4, A5 ; l'audit est écrit par `recordAcceptance`), hors périmètre volontaire.
- [ ] **Étape 3** : `make docs-check` ; en cas de doc de page obsolète due aux layouts, `make generate PAGES="<ids>"`
  puis `make check-generated`. Cocher ; commit.

---

### Tâche 9 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/legal/__tests__/acceptance.test.ts src/app/api/legal/accept src/components/legal"`.
- [ ] `make coverage-diff BASE=feature/pages-legales` : 100 % du code modifié.
- [ ] `make check-generated` et `make migrations-check` (sans objet pour les migrations : le lot ne touche pas le schéma).
- [ ] e2e du lot (`make e2e-fixtures` et `make e2e-cible BASE=feature/pages-legales`), avec le jeton e2e du superviseur.
- [ ] Périmètre : `make devteam-perimetre LOT=acceptation PLAN=docs/v4/plans/pages-legales/5-acceptation.md BASE=origin/feature/pages-legales` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.

---

## Points à arbitrer / signalements

- ~~Unicité `(userId, versionId, orgId)` et dédoublonnage par lecture~~ : **résolu : A2** (`scopeKey`, contrainte unique).
- ~~Hash et rendu propres au lot~~ : **résolu : A3** (`renderLegal(...).text`, `legalTextHash` du socle).
- ~~Signatures vers `inscription`, audit~~ : **résolu : A4, A5**.
- ~~Version annulée~~ : **résolu : A14** (`VERSION_NOT_FOUND`).
- ~~Format des dates, adresse de secours~~ : **résolu : A8, A9** (`dates.ts`, `LEGAL_FALLBACK_CONTACT_EMAIL`).
