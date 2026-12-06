# Inscription : cases d'acceptation des CGU et des conditions de service — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : exiger l'acceptation des CGU à la création d'un compte (`/register`, `/setup-password`), et celle des
conditions de service par organisation dont le nouveau compte est propriétaire, en enregistrant la preuve dans la
même transaction que la création ou l'activation du compte.

**Architecture** : les deux routes (`/api/auth/register`, `/api/auth/setup-password`) consomment `acceptance.ts` du
lot `acceptation` : `getPendingAcceptances(userId, now?, { includeInitial })` (ce qu'il reste à accepter) et `recordAcceptance(db, {...})`
(écriture et audit, utilisable dans une transaction Prisma ; A4). `/register` : le compte n'existe pas encore, la version exigée vient de
`getRequiredVersion("terms")` (socle). `/setup-password` : le compte existe, la page (Server Component) lit
`getPendingAcceptances(user.id, now, { includeInitial: true })` et passe la liste au formulaire, qui affiche une case par élément ; la route
recalcule la liste elle-même et refuse (422) si une case manque. Le serveur ne se fie jamais à la liste du client.

**Stack** : Next.js 16 (App Router), React 19, Zod, Prisma 6 (`$transaction`), Vitest 4 (base `_test`, fabriques),
Playwright.

**Spec** : `docs/v4/specs/2026-12-06-47-v4-pages-legales-editables-et-acceptation.md` (section « Organisation du
travail » ; elle fait autorité ; § 5.5 « À l'inscription »). Plan de la mission `pages-legales`, lot 6 sur 7.

## Exécution

- **Mission** : `pages-legales` · **Issue** : à créer
- **Branche** : `feature/pages-legales-inscription` · **Base** : `feature/pages-legales` · **Profil** : `complet`
- **Dépendances** : `acceptation` (qui dépend de `socle`) — lots qui doivent être fusionnés dans la base avant de
  démarrer.
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 2

- [x] **Tâche 1** `/api/auth/register` : refus sans acceptation, preuve dans la transaction · `feature/pages-legales-inscription`
  - [x] tests d'abord (422, transaction, IP / agent, aucune version publiée)
  - [x] route
  - [x] mise à jour de `src/app/api/auth/__tests__/register.test.ts`
- [ ] **Tâche 2** Page `/register` : case « J'accepte les CGU » + adaptation des e2e existants
  - [ ] helper e2e `inscription-cgu`
  - [ ] page
  - [ ] specs e2e existantes qui créent un compte via `/register`
- [ ] **Tâche 3** `/api/auth/setup-password` : CGU et conditions de service par organisation
  - [ ] tests d'abord
  - [ ] route
  - [ ] mise à jour de `src/lib/__tests__/api-auth-setup-password.test.ts`
- [ ] **Tâche 4** Page et formulaire `setup-password` : cases dynamiques + adaptation des e2e existants
- [ ] **Tâche 5** e2e `inscription-cgu`, section « Inscription » de la doc feature, contrôle visuel 360/1024/1280
- [ ] **Tâche 6** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/app/register/**`
- `src/app/api/auth/register/**`
- `src/app/setup-password/**`
- `src/app/api/auth/setup-password/**`
- `src/components/auth/SetupPasswordForm.tsx`
- `src/app/api/auth/__tests__/register.test.ts` (A11)
- `src/lib/__tests__/api-auth-setup-password.test.ts` (A11)
- `e2e/public/register.spec.ts` (A11)
- `e2e/public/setup-password.spec.ts` (A11)
- `e2e/public/recaptcha.spec.ts` (A11)
- `e2e/public/event-register-newcomer.spec.ts` (A11)
- `e2e/**/inscription-cgu*` [nouveau : `e2e/public/inscription-cgu.spec.ts` et helper `e2e/helpers/inscription-cgu.ts`, A11]
- `docs/v4/features/pages-legales-et-acceptation.md` (section « Inscription » seulement)
- `docs/v4/plans/pages-legales/6-inscription.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `prisma/schema.prisma`, migrations (socle) ; `src/lib/legal/{registry,variables,render,versions-read,dates}.ts` (socle).
- `src/lib/legal/acceptance.ts` (lot `acceptation`), `src/lib/auth-guards.ts`, `src/lib/activity-log.ts`,
  `src/lib/rate-limit.ts`, `src/lib/safe-path.ts`.
- `src/test/factories.ts` (fabriques des modèles légaux du socle ; si une fabrique manque : signaler, ne pas la
  créer ici), `e2e/helpers/db.ts` (aucune modification : le helper du lot vit dans `e2e/helpers/inscription-cgu.ts`).
- `src/components/ui/FormControls.tsx` (composant `Checkbox` réutilisé tel quel), `src/components/auth/AuthCard.tsx`.
- `src/app/(marketing)/cgu/**` et `/conditions-de-service` (pages publiques, lot `pages-publiques` : cibles des liens).
- `src/app/api/platform/users/route.ts` (crée les invitations ; rien à y changer).

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `_test` dédiée (`badge_inscription_test`), aucun
mock de la base ni de Prisma (seuls reCAPTCHA, SMTP et session se mockent, comme dans les tests existants), fabriques
de `src/test/factories.ts`, ne jamais modifier le code de production pour faire passer un test (s'arrêter et le
signaler), couverture de 100 % du code modifié de `src/lib/**` et `src/app/api/**`, pas de `retry` ni de
contournement pour masquer une instabilité, toutes les commandes passent par `make`. Au minimum : aucun mock de la
base ni de l'ORM ; fabriques pour les données.

Spécifique au lot :

- **Contrat de `acceptance.ts`** (lot `acceptation`, `src/lib/legal/acceptance.ts` ; A4, A5, A14), appelé tel quel :

  ```ts
  type Db = PrismaClient | Prisma.TransactionClient;
  type PendingAcceptance = {
    documentKey: "terms" | "service-terms"; versionId: string; versionNumber: number;
    change: "INITIAL" | "MAJOR" | "MINOR"; effectiveAt: Date;
    orgId: string | null;      // null pour "terms"
    orgName: string | null;    // null pour "terms"
  };
  getPendingAcceptances(userId: string, now?: Date, options?: { includeInitial?: boolean }): Promise<PendingAcceptance[]>;
  // [] pour un staff plateforme. `includeInitial: true` (inscription) compte une version INITIAL comme exigée ; la
  // garde des layouts ne l'exige jamais (A5).
  recordAcceptance(
    db: Db,
    input: { userId: string; versionId: string; orgId?: string | null; expectedHash?: string;
             meta?: { ipAddress?: string | null; userAgent?: string | null } },
  ): Promise<{ acceptanceId: string; renderedTextHash: string; created: boolean }>;
  // Écrit LegalRenderedText, LegalAcceptance (scopeKey = orgId ?? "", unique : idempotent, created: false) ET l'audit
  // LEGAL_TERMS_ACCEPTED par db.activityLog.create dans la transaction (écart assumé avec logActivity). Refuse une
  // version annulée (VERSION_NOT_FOUND, A14). Ce lot ne journalise donc PAS une seconde fois.
  acceptanceMetaFromRequest(req: Request): { ipAddress?: string | null; userAgent?: string | null };
  ```
- `getRequiredVersion("terms", now)` (socle) renvoie `null` si aucune version n'est publiée : la case reste
  **obligatoire** côté API (422) mais `recordAcceptance` n'est alors pas appelé (aucune preuve possible, inscription
  non bloquée ; A4). À `/register` la version vient de `getRequiredVersion("terms")` (le compte n'existe pas encore).
- Une seule valeur `now` par requête, pour le contrôle et l'enregistrement.
- Corps de requête (aucun secret) : `/register` gagne `acceptTerms: boolean` ; `/setup-password` gagne
  `acceptTerms?: boolean` et `acceptServiceTermsOrgIds?: string[]`. Réponse 422 :
  `{ code: "ACCEPTANCE_REQUIRED", error: "…", missing: [{ documentKey, orgId }] }`. L'ordre des contrôles ne change pas
  l'anti-énumération existante : sur `/setup-password`, un jeton invalide reste `400 INVALID_OR_EXPIRED_TOKEN` avant
  tout contrôle d'acceptation.
- Journal : `LEGAL_TERMS_ACCEPTED` est écrit par `recordAcceptance` dans la transaction (A4) ; ce lot ne l'appelle pas
  lui-même. Seuls `USER_REGISTERED` et `USER_PASSWORD_SET` restent journalisés par les routes, après le commit.
- Textes UI en français avec accents ; pas de doc de page `src/content/page-docs/` (`/register` et `/setup-password`
  ne sont pas dans un espace connecté).

## Points de revue

1. L'acceptation et la création du compte sont dans **une seule** transaction : si `recordAcceptance` échoue, aucun
   compte n'est créé ; aucun e-mail de vérification n'est envoyé avant le commit.
2. `/register` refuse (422) sans `acceptTerms === true`, y compris quand aucune version n'est publiée ; ordre des
   contrôles : rate limit, corps, reCAPTCHA, acceptation, e-mail déjà pris (un 422 ne révèle rien sur l'existence
   d'un compte).
3. `/setup-password` : les cases exigées sont recalculées côté serveur (`getPendingAcceptances`) ; une case
   `service-terms` envoyée pour une organisation dont l'utilisateur n'est pas propriétaire est ignorée ; staff =
   aucune case ; compte déjà à jour = aucune case et aucun 422.
4. Aucun test existant n'est affaibli : seuls des champs d'acceptation sont ajoutés aux corps et aux parcours ; les
   e2e qui créent un compte via `/register` ou activent une invitation passent tous.
5. Les liens « CGU » et « conditions de service » ouvrent `/cgu` et `/conditions-de-service` dans un nouvel onglet
   (`target="_blank"`, `rel="noopener noreferrer"`) : le formulaire saisi n'est pas perdu.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : `/api/auth/register` — refus sans acceptation, preuve dans la transaction

**Fichiers :**
- Modifier : `src/app/api/auth/register/route.ts`
- Test : `src/app/api/auth/__tests__/register.test.ts` (existant, à compléter)

**Interfaces :**
- Consomme : `getRequiredVersion` (socle) ; `recordAcceptance`, `acceptanceMetaFromRequest` (acceptation) ;
  fabrique de version légale du socle (`terms`, type `INITIAL` ou `MAJOR`, en vigueur).
- Produit : corps accepté `{ …, acceptTerms: boolean }` ; 422 `ACCEPTANCE_REQUIRED` ; une ligne `LegalAcceptance`
  (`orgId` null, IP, agent) créée dans la même transaction que le `User`.

- [ ] **Étape 1** : écrire les tests, les voir échouer. Dans `register.test.ts`, ajouter `acceptTerms: true` aux
  corps des cas existants de succès, puis ajouter : (a) `acceptTerms` absent ou `false` → 422
  `ACCEPTANCE_REQUIRED`, aucun `User` créé, e-mail de vérification non envoyé ; (b) succès avec une version `terms`
  en vigueur (fabrique) → une `LegalAcceptance` `(userId, versionId, scopeKey "")` avec `renderedTextHash` non vide,
  `ipAddress` et `userAgent` issus des en-têtes ; (c) une version `terms` `MAJOR` en vigueur et une `INITIAL`
  antérieure → l'acceptation vise la version exigée (`getRequiredVersion`), pas une version à venir ; (d) aucune
  version `terms` publiée → 201, aucune `LegalAcceptance`, 422 toujours renvoyé sans case ; (e) échec forcé de
  `recordAcceptance` (version supprimée entre-temps avec une contrainte réelle, ou `vi.spyOn` du seul module
  `acceptance`) → 500 et **aucun** `User` en base (rollback) ; (f) l'ordre : e-mail déjà pris avec `acceptTerms`
  absent → 422, pas 409 ; (g) `LEGAL_TERMS_ACCEPTED` journalisé **une seule fois** (par `recordAcceptance`, pas de doublon). Nettoyer `LegalAcceptance` en `beforeEach` avec le
  reste.
- [ ] **Étape 2** : implémenter. Ajouter `acceptTerms: z.boolean().optional()` au schéma ; après reCAPTCHA, 422 si
  `acceptTerms !== true` ; remplacer `prisma.user.create` par `prisma.$transaction(async (tx) => { user = tx.user.create(…);
  if (required) acceptance = recordAcceptance(tx, { userId, versionId: required.id, meta: acceptanceMetaFromRequest(req) }); })` ;
  envoi de l'e-mail et `logActivity` `USER_REGISTERED` après le commit (l'audit d'acceptation est déjà écrit dans la
  transaction).
- [ ] **Étape 3** : relancer `make test-cible T=src/app/api/auth/__tests__/register.test.ts`, tout vert ; cocher
  l'Avancement ; commit d'une ligne.

---

### Tâche 2 : page `/register` — case obligatoire et e2e existants

**Fichiers :**
- Créer : `e2e/helpers/inscription-cgu.ts`
- Modifier : `src/app/register/page.tsx` ; `e2e/public/register.spec.ts`, `e2e/public/recaptcha.spec.ts`,
  `e2e/public/event-register-newcomer.spec.ts`
- Test : e2e (voir tâche 5 pour la spec dédiée)

**Interfaces :**
- Consomme : API de la tâche 1 ; `Checkbox` de `src/components/ui/FormControls.tsx` ; `/cgu`.
- Produit : case « J'accepte les CGU » (le mot « CGU » est un lien vers `/cgu`, nouvel onglet) ; envoi de
  `acceptTerms` ; helper `acceptTermsOnRegister(page)` (coche la case par son libellé) réutilisé par les e2e.

- [ ] **Étape 1** : écrire le helper et adapter les trois specs existantes pour cocher la case avant « Créer mon
  compte » (le test de la case manquante est ajouté en tâche 5). Lancer `register.spec.ts` : il échoue tant que
  la page n'a pas la case (le libellé est introuvable).
- [ ] **Étape 2** : implémenter. État `acceptTerms` ; erreur de champ sous la case si non cochée au submit
  (« Vous devez accepter les CGU pour créer un compte. »), sans requête ; corps `acceptTerms` ; traiter la réponse
  `422 ACCEPTANCE_REQUIRED` par la même erreur de champ ; case désactivée pendant l'envoi ; lisible à 360 px
  (libellé qui passe à la ligne, zone de clic suffisante).
- [ ] **Étape 3** : `make e2e-cible BASE=feature/pages-legales` (ou `make test-e2e FILE="e2e/public/register.spec.ts
  e2e/public/recaptcha.spec.ts e2e/public/event-register-newcomer.spec.ts"`) avec le jeton e2e ; vert ; cocher ;
  commit d'une ligne.

---

### Tâche 3 : `/api/auth/setup-password` — CGU et conditions de service par organisation

**Fichiers :**
- Modifier : `src/app/api/auth/setup-password/route.ts`
- Test : `src/lib/__tests__/api-auth-setup-password.test.ts` (existant, à compléter ; son `cleanDb` vide aussi
  `LegalAcceptance` avant `user`)

**Interfaces :**
- Consomme : `getPendingAcceptances(userId, now, { includeInitial: true })`, `recordAcceptance`, `acceptanceMetaFromRequest` (acceptation) ; fabriques `makeUser`, `makeOrg`,
  `makeOrgMember` (rôle `OWNER` et autre), `makeStaff`, versions légales `terms` et `service-terms`.
- Produit : corps `{ token, password, recaptchaToken?, acceptTerms?, acceptServiceTermsOrgIds? }` ; 422
  `ACCEPTANCE_REQUIRED` avec `missing` ; mot de passe posé et acceptations enregistrées dans une même
  `$transaction`.

- [ ] **Étape 1** : écrire les tests, les voir échouer. Cas : (a) jeton invalide + aucune case → toujours 400
  `INVALID_OR_EXPIRED_TOKEN` ; (b) membre simple, version `terms` exigée, `acceptTerms` absent → 422, mot de passe et
  `inviteToken` inchangés ; (c) avec `acceptTerms: true` → 200, `LegalAcceptance` `terms` créée, mot de passe posé,
  `LEGAL_TERMS_ACCEPTED` journalisé une fois ; (d) propriétaire d'une organisation dont `service-terms` n'est pas accepté :
  sans l'id de l'organisation dans `acceptServiceTermsOrgIds` → 422 avec `missing` listant `service-terms` +
  `orgId` ; avec → 200 et acceptation `orgId` renseigné ; (e) propriétaire de deux organisations : une case
  manquante → 422, les deux → deux lignes ; (f) organisation dont un autre propriétaire a déjà accepté → pas de
  case, pas d'exigence ; organisation archivée ignorée ; (g) id d'une organisation dont il n'est pas propriétaire →
  ignoré, aucune ligne ; (h) staff plateforme → 200 sans case ni ligne ; (i) compte déjà à jour → 200 sans corps
  d'acceptation ; (j) aucune version publiée → 200 sans case ; (k) rollback : échec forcé de `recordAcceptance` →
  500 et mot de passe inchangé ; les tests existants restent verts avec leurs corps actuels (comptes sans version
  exigée ou staff) ou reçoivent `acceptTerms: true`.
- [ ] **Étape 2** : implémenter. Après la validation du jeton : `pending = await getPendingAcceptances(user.id, now, { includeInitial: true })` ;
  `missing` = éléments `terms` sans `acceptTerms === true` et `service-terms` dont l'`orgId` est absent de
  `acceptServiceTermsOrgIds` ; 422 si `missing` non vide ; sinon `$transaction` : `user.update` (inchangé) +
  `recordAcceptance(tx, { userId, versionId, orgId, meta: acceptanceMetaFromRequest(req) })` pour chaque élément de
  `pending` (l'audit `LEGAL_TERMS_ACCEPTED` est écrit par `recordAcceptance`) ; journal `USER_PASSWORD_SET` après le commit.
- [ ] **Étape 3** : `make test-cible T="src/lib/__tests__/api-auth-setup-password.test.ts"` vert ; cocher ; commit d'une
  ligne.

---

### Tâche 4 : page et formulaire `setup-password` — cases dynamiques

**Fichiers :**
- Modifier : `src/app/setup-password/page.tsx`, `src/components/auth/SetupPasswordForm.tsx`,
  `e2e/public/setup-password.spec.ts`, `e2e/public/recaptcha.spec.ts` (cas `setup_password`)
- Test : e2e

**Interfaces :**
- Consomme : API de la tâche 3 ; `getPendingAcceptances(user.id, now, { includeInitial: true })` appelé dans le Server Component, après validation
  du jeton.
- Produit : prop `pending: { documentKey: "terms" | "service-terms"; orgId: string | null; orgName: string | null }[]`
  (sérialisable, sans `versionId`) ; une case « J'accepte les CGU » si `terms` est en attente ; une case
  « J'accepte les conditions de service pour <nom de l'organisation> » (lien `/conditions-de-service`) par
  organisation ; aucune case si la liste est vide (formulaire inchangé).

- [ ] **Étape 1** : écrire les e2e dans `setup-password.spec.ts` : le parcours doré coche « J'accepte les CGU » ;
  ajouter les cas de la tâche 5 en attente de la page. Voir échouer.
- [ ] **Étape 2** : implémenter. Page : charger `pending` après le contrôle du jeton, le passer au formulaire.
  Formulaire : états `acceptTerms` et `acceptedOrgIds` ; au submit, erreur de champ sous chaque case non cochée
  (« Vous devez accepter … »), sans requête ; corps `acceptTerms`, `acceptServiceTermsOrgIds` ; gérer le 422 par la
  même erreur ; cases désactivées pendant l'envoi ; adaptation de `recaptcha.spec.ts` (cas `setup_password`).
- [ ] **Étape 3** : `make test-e2e FILE="e2e/public/setup-password.spec.ts e2e/public/recaptcha.spec.ts"` avec le jeton
  e2e ; vert ; cocher ; commit d'une ligne.

---

### Tâche 5 : e2e `inscription-cgu`, doc feature, contrôle visuel

**Fichiers :**
- Créer : `e2e/public/inscription-cgu.spec.ts`
- Modifier : `docs/v4/features/pages-legales-et-acceptation.md` (section « Inscription » seulement)

**Interfaces :**
- Consomme : helpers `e2e/helpers/db.ts` existants (`createTestUser`, `createTestOrgWithOwner`, `getDb`,
  `cleanupE2ETestData`), le contenu initial des versions (migration du lot `publication`) ; fixtures préfixées
  `e2e-` et nettoyées en `afterAll`. Si `cleanupE2ETestData` ne purge pas `LegalAcceptance`, supprimer les lignes du
  lot dans la spec (`getDb().legalAcceptance.deleteMany` sur les utilisateurs créés) ; signaler si c'est
  insuffisant (suppression en cascade).
- Produit : spec e2e ; doc : section « Inscription ».

- [ ] **Étape 1** : écrire la spec : (a) `/register` : bouton sans case → message d'erreur sous la case, aucune
  requête `POST /api/auth/register` (`page.route`/`waitForRequest` négatif) ; (b) avec la case → « Compte créé », et
  en base une `LegalAcceptance` du compte pour la version `terms` exigée ; (c) l'appel API direct sans
  `acceptTerms` renvoie 422 (`request.post`) ; (d) `/setup-password` pour un membre simple : une seule case ;
  (e) pour un propriétaire de deux organisations dont les conditions de service ne sont pas acceptées : trois cases
  (CGU + une par organisation), bouton bloqué à l'erreur tant qu'une manque, puis acceptations en base ; (f) staff
  invité : aucune case ; (g) lien « CGU » : ouvre `/cgu` dans un nouvel onglet. Le cas (d)/(e) suppose une version
  `service-terms` exigée : la créer par la base de test (`getDb()`), préfixée e2e, et la retirer ensuite.
- [ ] **Étape 2** : exécuter ; corriger l'UI (jamais les tests pour les faire passer) ; **contrôle visuel** de
  `/register` et de `/setup-password` (cas à trois cases) à 360, 1024 et 1280 px : pas de débordement horizontal,
  libellés lisibles, case cliquable au doigt, message d'erreur visible ; captures vérifiées.
- [ ] **Étape 3** : rédiger la section « Inscription » : cases exigées par écran, version enregistrée (celle exigée à
  l'instant de l'inscription), comptes antérieurs non concernés, propriétaire invité et case par organisation,
  réponse 422 `ACCEPTANCE_REQUIRED`, inégalité de preuve assumée (§ 5.5). Cocher ; commit d'une ligne.

---

### Tâche 6 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/app/api/auth/__tests__ src/lib/__tests__/api-auth-setup-password.test.ts"`.
- [ ] `make coverage-diff BASE=feature/pages-legales` : 100 % du code modifié.
- [ ] `make check-generated` (aucune doc de page touchée : doit rester vert) et `make migrations-check` (sans objet :
  aucun changement de schéma).
- [ ] e2e du lot (`make e2e-fixtures` puis `make e2e-cible BASE=feature/pages-legales`, ou `make test-e2e` ciblé sur
  `register`, `setup-password`, `recaptcha`, `event-register-newcomer`, `inscription-cgu`), avec le jeton e2e du
  superviseur.
- [ ] Périmètre : `make devteam-perimetre LOT=inscription PLAN=docs/v4/plans/pages-legales/6-inscription.md BASE=origin/feature/pages-legales` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la
  faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.

---

## Points à arbitrer / signalements

- ~~Fichiers existants (tests, e2e) absents du § 8.3~~ : **résolu : A11**.
- ~~Contrat supposé de `acceptance.ts`~~ : **résolu : A4** (`recordAcceptance(db, {...})`, `getPendingAcceptances(userId, now?, { includeInitial })`).
- ~~Double audit `LEGAL_TERMS_ACCEPTED`~~ : **résolu : A4** (écrit par `recordAcceptance`, jamais par ce lot).
- ~~Version `INITIAL` à l'inscription~~ : **résolu : A5** (`includeInitial: true`).
- ~~Version annulée~~ : **résolu : A14** (refusée par `recordAcceptance`, exclue par `getRequiredVersion`).
