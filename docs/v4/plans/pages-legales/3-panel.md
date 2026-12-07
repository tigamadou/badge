# Panel : onglet « Contenu » des pages légales (lot panel) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : dans `/platform/pages/[key]`, les cinq documents légaux (`legal-notice`, `privacy`, `cookies`, `terms`,
`service-terms`) gagnent un onglet « Contenu » : éditeur Markdown du brouillon, aperçu rendu avec les valeurs actuelles,
liste des variables, enregistrement du brouillon, formulaire de publication (type, date d'entrée en vigueur, e-mail),
annulation d'une version à venir, historique avec lecture de chaque version et nombre d'acceptations. La visibilité des
blocs suit les permissions `site_pages.read` / `site_pages.update` / `legal.publish` / `legal.acceptances.read`. Les
docs de page sont mises à jour.

**Architecture** : la page serveur `[key]/page.tsx` charge les données (brouillon, versions, valeurs légales, comptes
d'acceptation) par un chargeur serveur `legal-data.ts` qui lit les libs du socle et de `publication`, puis passe des
props sérialisables à un composant client `LegalContentTab`. Le client n'appelle que les routes
`/api/platform/legal/**` du lot `publication` (enregistrer, publier, annuler, lire une version, **aperçu** : A7, le panel
ne crée aucune route d'aperçu ; le rendu reste côté serveur, aucune dépendance Prisma ni `markdown-it` dans le bundle
client). Après chaque action réussie : `router.refresh()`. Onglets
pilotés par l'URL (`?onglet=contenu|referencement`, `TabLinks`). La logique pure (statuts, dates, regroupement des
variables, corps de requêtes, lecture des erreurs) vit dans des fichiers sans JSX, testables sans DOM. Les cinq clés légales
sont toutes dans `SITE_PAGES` (dix pages, `pages-publiques` fusionné avant ce lot, A6) : aucune fusion avec le registre
légal, `[key]/page.tsx` et la liste lisent `SITE_PAGES` seul.

**Stack** : Next.js 16 (App Router, Server Components, route handler), React 19, Tailwind 4, TypeScript 5, Vitest 4
(base `_test`, `renderToStaticMarkup` pour les composants comme dans `SitePageForm.test.tsx`), Playwright.

**Spec** : `docs/v4/specs/2026-12-06-47-v4-pages-legales-editables-et-acceptation.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `pages-legales`, lot 3 sur 7.

## Exécution

- **Mission** : `pages-legales` · **Issue** : à créer
- **Branche** : `feature/pages-legales-panel` · **Base** : `feature/pages-legales` · **Profil** : complet
- **Dépendances** : `publication`, `pages-publiques` (A6 ; tous deux dépendants de `socle`) — lots qui doivent être
  fusionnés dans la base avant de démarrer.
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Contrats consommés (figés par le socle et `publication`)

À relire dans le code fusionné à la tâche 1 ; tout écart se règle dans les helpers du panel (`legal-form.ts`,
`legal-actions.ts`) et un écart qui change le sens d'une fonctionnalité est signalé dans l'issue (jamais de modification
des fichiers amont).

**Socle (lecture seule)**
- `LEGAL_DOCUMENTS` (`{ key, path, label, requiresAcceptance, acceptedBy }`), `getLegalDocument(key)`.
- `LEGAL_VARIABLES` : `{ key, field, group, label, kind, maxLength }` (A1, `key` et non `name`) ; `loadLegalValues()` →
  `Record<LegalVariableKey, string>` indexé par `key`.
- `src/lib/legal/dates.ts` (A8) : `LEGAL_TIME_ZONE`, `formatLegalDate`, `startOfLegalDay`, `minEffectiveAt(now)`,
  `defaultEffectiveAt(now)` ; le panel ne définit aucune constante de fuseau ni de formatage de date locale.
- Fabriques de `src/test/factories.ts` (`makeLegalDraft`, `makeLegalVersion`, `makeLegalAcceptance`, `fillLegalSettings`).

**Publication (lecture seule)** : libs `src/lib/legal/drafts.ts` (`getDraft`, `LEGAL_BODY_MAX_LENGTH`, `LegalDraftDto`) et
`publish.ts` (`listVersionDtos`, `listDocumentOverview`, `countAcceptancesByVersion`, `LegalVersionDto` avec
`status: "CURRENT" | "UPCOMING" | "PAST" | "CANCELLED"`), et routes (A7, tableau du plan 2 reporté) ; dates en ISO 8601,
clé hors registre → `404 { error: "NOT_FOUND", code: "NOT_FOUND" }`, `401`, `403`, corps invalide → `422 { error:
"VALIDATION", issues }`. **Les erreurs métier ne portent pas de `message`** : le panel les traduit en français
(`legal-actions.ts`).

| Route | Permission | Corps | Réponse |
|---|---|---|---|
| `GET /api/platform/legal/documents` | `site_pages.read` | — | `200 { documents: LegalDocumentOverview[] }` |
| `GET /api/platform/legal/variables` | `site_pages.read` | — | `200 { variables: { key, group, field, label, value }[] }` |
| `GET /api/platform/legal/documents/[key]/draft` | `site_pages.read` | — | `200 { draft: LegalDraftDto }` |
| `PUT /api/platform/legal/documents/[key]/draft` | `site_pages.update` | `{ body }` (≤ 200 000 car.) | `200 { draft: LegalDraftDto }` |
| `POST /api/platform/legal/documents/[key]/preview` | `site_pages.read` | `{ body }` | `200 { html, unknown, empty }` (rien n'est écrit) |
| `GET /api/platform/legal/documents/[key]/versions` | `site_pages.read` | — | `200 { versions: LegalVersionDto[] }` |
| `GET /api/platform/legal/documents/[key]/versions/[number]` | `site_pages.read` | — | `200 { version: LegalVersionDto & { body } }` ; `404` |
| `POST /api/platform/legal/documents/[key]/publish` | `legal.publish` | `{ change: "MAJOR" \| "MINOR"; effectiveAt?; notifyByEmail? }` | `201 { version, emailsEnqueued }` |
| `POST /api/platform/legal/documents/[key]/versions/[number]/cancel` | `legal.publish` | — | `200 { version }` |
| `GET /api/platform/legal/documents/[key]/acceptances` | `legal.acceptances.read` | — | `200 { counts: { versionId, number, count }[] }` |

Erreurs métier : `422 VARIABLES { unknown, empty }` ; `422 EMPTY_BODY` ; `422 EFFECTIVE_DATE` ; `409 UPCOMING_EXISTS
{ number, effectiveAt }` ; `409 CONCURRENT` ; `409 CANCEL_NOT_ALLOWED { reason: "ALREADY_CANCELLED" | "IN_FORCE" |
"HAS_ACCEPTANCES" }`. Le serveur publie **le brouillon enregistré** ; un `MAJOR` d'un document à accepter exige une date
`>= minEffectiveAt(now)` et force l'e-mail.

- Le brouillon, les versions et les comptes d'acceptation sont **lus côté serveur** par le chargeur (`getDraft`,
  `listVersionDtos`, `countAcceptancesByVersion` de `publication`, seulement si `requiresAcceptance` et
  `legal.acceptances.read`) ; l'interface n'appelle que les routes d'écriture, d'aperçu et de lecture d'une version.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 3

- [x] **Tâche 1** Contrat confronté au code, helpers purs et appels réseau · `feature/pages-legales-panel`
  - [x] Relever le code réel (socle, publication) et noter les écarts
  - [x] `legal-form.ts` (pur) et `legal-actions.ts` (fetch injecté) avec leurs tests
- [x] **Tâche 2** Chargeur serveur
  - [x] `legal-data.ts` (intégration, vraie base)
- [ ] **Tâche 3** Éditeur du brouillon : zone Markdown, aperçu, variables, enregistrement
- [ ] **Tâche 4** Publication : formulaire, confirmation, erreurs 409/422, annulation d'une version à venir
- [ ] **Tâche 5** Historique : statuts, lecture d'une version, nombre d'acceptations
- [ ] **Tâche 6** Assemblage des pages : onglets, liste des cinq documents, colonne « Contenu »
- [ ] **Tâche 7** Docs de page, section « Panel » de la doc feature, `make generate`
- [ ] **Tâche 8** e2e et contrôle visuel 360 / 1024 / 1280
- [ ] **Tâche 9** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/app/platform/pages/**` (liste, détail `[key]`, chargeur serveur, leurs tests)
- `src/components/staff/site-pages/**` (composants du panel et leurs tests, `LegalContentTab*`, `legal-form.ts`,
  `legal-actions.ts`, `SitePagesTable.tsx`)
- `src/content/page-docs/platform/pages.md`
- `src/content/page-docs/platform/pages/**`
- `docs/v4/features/pages-legales-et-acceptation.md` (section « Panel » seulement)
- `e2e/platform/panel-contenu-legal.spec.ts` [nouveau ; A11 : le nom évite le glob `e2e/**/pages-legales*` de
  `pages-publiques`]
- ~~`e2e/platform/site-pages.spec.ts`~~ : retiré du périmètre (A17) ; compteurs déjà mis à jour par `pages-publiques`
- `src/content/page-docs/index.generated.ts` et `src/content/page-docs/manifest.generated.ts` (fichiers générés,
  `make generate PAGES="…"`, jamais à la main)
- `docs/v4/plans/pages-legales/3-panel.md` (ce plan : Avancement)

## Fichiers en lecture seule

- Socle : `prisma/schema.prisma`, `src/lib/legal/{registry,variables,render,versions-read,dates}.ts`, `src/lib/markdown/**`,
  `src/lib/permissions/**`, `src/test/factories.ts`.
- Publication : `src/lib/legal/{drafts,publish,notify}.ts`, `src/app/api/platform/legal/**`.
- Existant non attribué à un autre lot : `src/lib/site-pages/{registry,resolve,env,limits,admin}.ts` (le registre est
  modifié par `pages-publiques`, fusionné avant ce lot : A6), `src/app/platform/page-guard.ts`, `src/components/ui/**`, `src/hooks/useAsyncAction.ts`,
  `src/lib/toast.ts`, `src/lib/auth-guards.ts`, `e2e/helpers/**`, `src/components/page-docs/**`.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test lues dans `.claude/devteam.projet.md` et `CLAUDE.md` : base de test dédiée `badge_panel_test` (jamais
une base de dev) ; aucun mock de la base ni de Prisma, seule la session NextAuth se mocke ; données par les fabriques
(`src/test/factories.ts`, `@faker-js/faker`) ; ne jamais modifier le code de production pour faire passer un test
(s'arrêter et le signaler) ; couverture de 100 % du code modifié de `src/lib/**` et `src/app/api/**` ; e2e (Playwright)
avec fixtures préfixées et nettoyées ; pas de `retry` ni de contournement pour masquer une instabilité ; toutes les
commandes passent par `make`.

Contraintes propres au lot :
- Règles d'écriture : composants client seulement pour l'interactivité ; textes d'interface en français avec accents ;
  commentaires en français, seulement pour le *pourquoi*.
- Aucun HTML brut : l'aperçu n'injecte que la sortie de `renderLegalHtml` (HTML désactivé, liens filtrés), jamais le
  Markdown de l'utilisateur tel quel ; même rendu et même classe que `src/components/page-docs/DocBody.tsx`.
- Tout bloc d'action (enregistrer, publier, annuler) est absent du DOM sans la permission correspondante ; les routes
  restent l'autorité, l'interface n'est qu'un confort.
- La logique (statuts, dates, regroupements, corps de requête) est dans des fichiers purs testés sans DOM : `src/components`
  n'est pas soumis à la barrière 100 %, mais le code modifié est testé.
- Dates : uniquement les helpers de `src/lib/legal/dates.ts` du socle (A8) ; aucune constante de fuseau locale
  (`SitePagesTable` garde son propre formatage existant, inchangé).
- Doc de page : `docs/…` jamais à la main sur `sources`, `sourceHash`, `updatedAt` ; `make generate PAGES="<ids>"`,
  jamais `all`.

## Points de revue

1. Chaque bloc suit sa permission : sans `site_pages.update` l'éditeur est en lecture seule et sans bouton ; sans
   `legal.publish` ni formulaire ni bouton « Annuler » ; sans `legal.acceptances.read` ni colonne ni nombre
   d'acceptations (et aucune requête de comptage).
2. Publier est impossible tant que le brouillon a des modifications non enregistrées (le serveur publie le brouillon
   enregistré) ; la confirmation rappelle type, date et envoi d'e-mails.
3. Les erreurs 409 (version à venir) et 422 (variables inconnues ou vides, date refusée) sont affichées dans le
   formulaire, en français, avec la liste des variables en cause ; aucune erreur n'est avalée.
4. Aperçu et lecture d'une version passent par le rendu sûr du socle (aucun `javascript:`, aucun HTML brut).
5. Les cinq clés légales sont dans `SITE_PAGES` (A6) : aucune fusion avec le registre légal, aucun doublon ; la liste
   affiche dix lignes.
6. Les compteurs d'acceptation viennent de la vraie table et ne comptent que les versions de la clé affichée.
7. Doc de page fidèle à l'écran (libellés exacts), blocs `:::permission` seulement là où l'écran masque réellement la
   section.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : contrat confronté au code, helpers purs et appels réseau

**Fichiers :**
- Créer : `src/components/staff/site-pages/legal-form.ts`, `src/components/staff/site-pages/legal-actions.ts`
- Test : `src/components/staff/site-pages/__tests__/legal-form.test.ts`,
  `src/components/staff/site-pages/__tests__/legal-actions.test.ts`

**Interfaces :**
- Consomme : socle (`LEGAL_DOCUMENTS`, `LEGAL_VARIABLES`, types de version) ; routes de `publication`.
- Produit (types sérialisables passés du serveur au client) :
  - `LegalVersionRow` = `LegalVersionDto` de `publication` (dates ISO, `status`) + `acceptanceCount: number|null` ;
  - `STATUS_LABEL` indexé par `LegalVersionDto.status` (`CURRENT` « En vigueur », `UPCOMING` « À venir », `CANCELLED`
    « Annulée », `PAST` « Remplacée »), `CHANGE_LABEL` (« Version initiale », « Correction mineure », « Modification substantielle ») ; le statut vient du DTO, le panel ne le recalcule pas ;
  - `canCancel(row, canPublish)` : `status === "UPCOMING"` ; `acceptanceCount` nul ou `null` inconnu → autorisé, l'API tranche ;
  - `groupVariables(variables, values)` → groupes (Éditeur, Hébergeur, Données personnelles, Contact ; ordre du § 5.1, champ `group` de `LEGAL_VARIABLES`) avec `{ key, label, value, empty }` (A1) ;
  - `insertAtCursor(text, selectionStart, selectionEnd, insertion)` → `{ text, caret }` (insertion de `{{variable}}`) ;
  - dates (A8, construites sur `src/lib/legal/dates.ts`, sans constante de fuseau) : `minDay(now)` et `defaultDay(now)`
    (valeurs `YYYY-MM-DD` d'`<input type="date">` tirées de `minEffectiveAt(now)` / `defaultEffectiveAt(now)`),
    `effectiveAtFromDay(day)` (jour saisi → `startOfLegalDay`, ISO) ; affichage : `formatLegalDate` ;
  - `buildPublishBody({ change, day, notifyByEmail, requiresAcceptance })` → corps de `POST publish` : `MINOR` → `{ change }` seul ; `MAJOR` document à accepter → `effectiveAt` + `notifyByEmail: true` forcé ; `MAJOR` informatif → `notifyByEmail` de la case, pas de date ;
  - `legal-actions.ts` (routes du plan 2 ; le message français est construit ici à partir du `code`) : `saveDraft(key, body, fetchFn)`, `publishVersion(key, payload, fetchFn)` → `{ ok: true, version } | { ok: false, status, code, message, unknown, empty }` (jamais d'exception pour 409/422 : le formulaire affiche), `cancelVersion(key, n, fetchFn)` (lève la `Response` si `!ok`, comme `actions.ts`), `fetchVersion(key, n, fetchFn)`, `fetchPreview(key, body, fetchFn)` → `{ html, unknown, empty }`.

- [ ] **Étape 1** : relever le code réellement fusionné (noms et formes des exports du socle et de `publication`, forme
  exacte des erreurs 409/422, noms des fabriques) ; noter chaque écart avec la section « Contrats consommés » en tête
  de l'issue ; ajuster les types ci-dessus à la réalité.
- [ ] **Étape 2** : écrire les tests (cas : statut d'une version courante, à venir, annulée, remplacée ; MINOR sans date ;
  MAJOR à accepter avec date et e-mail forcé ; MAJOR informatif avec et sans e-mail ; minimum `minEffectiveAt` et défaut J+30
  autour d'un changement de jour et de mois ; passage minuit local ; regroupement avec variable vide ; insertion au
  curseur et sur sélection ; `publishVersion` sur 201, 409, 422 avec listes, 500 non JSON), les voir échouer.
- [ ] **Étape 3** : implémenter.
- [ ] **Étape 4** : relancer `make test-cible T="src/components/staff/site-pages/__tests__/legal-form.test.ts src/components/staff/site-pages/__tests__/legal-actions.test.ts"`,
  tout vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 2 : chargeur serveur

**Fichiers :**
- Créer : `src/app/platform/pages/[key]/legal-data.ts`
- Test : `src/app/platform/pages/[key]/__tests__/legal-data.test.ts`

**Interfaces :**
- Consomme : tâche 1 (types) ; `getDraft`, `listVersionDtos`, `countAcceptancesByVersion` (publication),
  `loadLegalValues`, `LEGAL_VARIABLES` (socle).
- Produit :
  - `loadLegalContent(key, { includeAcceptances })` → `{ draft: { body, updatedAt: string|null }, values, versions: LegalVersionRow[], currentNumber: number|null, upcomingNumber: number|null }` ; `acceptanceCount` = `null` si `includeAcceptances` faux, sinon le décompte par version via `countAcceptancesByVersion` (0 si aucune ; une requête, jamais une par version) ; versions annulées incluses ; dates en ISO. Aucune route d'aperçu au lot (A7) : l'aperçu appelle `POST /api/platform/legal/documents/[key]/preview` de `publication`.

- [ ] **Étape 1** : écrire les tests d'intégration (vraie base, fabriques, graine fixée) : version courante / à venir /
  annulée avec acceptations de plusieurs versions et d'une **autre clé** (non comptée) ; `includeAcceptances: false`
  → aucun compte ; clé sans brouillon. Les voir échouer.
- [ ] **Étape 2** : implémenter (lecture pure : aucune écriture, aucun `logActivity`).
- [ ] **Étape 3** : relancer le fichier de test ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 3 : éditeur du brouillon

**Fichiers :**
- Créer : `src/components/staff/site-pages/LegalContentTab.tsx` (composant client, racine de l'onglet),
  `src/components/staff/site-pages/LegalEditor.tsx`, `src/components/staff/site-pages/LegalVariables.tsx`,
  `src/components/staff/site-pages/LegalPreview.tsx`
- Test : `src/components/staff/site-pages/__tests__/LegalContentTab.test.tsx`

**Interfaces :**
- Consomme : tâches 1 et 2 ; `Card`, `Alert`, `Button`, `useAsyncAction`.
- Produit : `LegalContentTab` avec les props `{ documentKey, label, requiresAcceptance, content (sortie de
  loadLegalContent), variables (groupes), canEdit, canPublish, canReadAcceptances }`. Cette tâche rend : en-tête du
  document (version en vigueur, version à venir éventuelle) ; zone de texte Markdown (`id="legal-body"`, police
  monospace, `maxLength`) ; aperçu rendu (HTML de `fetchPreview`, route de `publication`, anti-rebond de 400 ms, plusieurs requêtes en vol :
  seule la dernière compte) avec, sous l'aperçu, liste « Variables à renseigner » (inconnues) et « Variables vides »
  si la route les renvoie ; liste des variables avec valeur actuelle, valeur vide marquée « vide — bloque la
  publication », bouton « Insérer » (désactivé en lecture seule) qui insère `{{variable}}` au curseur ; bouton
  « Enregistrer le brouillon » (actif seulement si le texte diffère du dernier enregistré ; message « Brouillon
  enregistré. » ; indicateur « Modifications non enregistrées ») ; lecture seule sans `site_pages.update` (même Alert
  que `SitePageForm`, zone de texte désactivée, aucun bouton). Disposition : éditeur puis aperçu en une colonne, deux
  colonnes dès `xl` ; liste des variables repliable (`<details>`) en dessous de 1280 px.

- [ ] **Étape 1** : tests de rendu statique (éditeur avec et sans `canEdit`, valeur vide signalée, groupes de variables
  dans l'ordre, texte initial dans la zone) et tests des fonctions pures extraites (anti-rebond, « dernière réponse
  gagne », état « modifié »), les voir échouer.
- [ ] **Étape 2** : implémenter ; `Enregistrer` appelle `saveDraft`, puis `router.refresh()`.
- [ ] **Étape 3** : relancer, tout vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 4 : publication et annulation

**Fichiers :**
- Créer : `src/components/staff/site-pages/LegalPublishForm.tsx`
- Modifier : `src/components/staff/site-pages/LegalContentTab.tsx`
- Test : `src/components/staff/site-pages/__tests__/LegalPublishForm.test.tsx`

**Interfaces :**
- Consomme : tâche 1 (`buildPublishBody`, `publishVersion`, `cancelVersion`, dates), `Dialog`, `Switch`,
  `RadioCards`, `Alert`, état « modifié » de l'éditeur.
- Produit : carte « Publier une version » visible seulement avec `canPublish` :
  - choix du type : « Correction mineure » (aucune nouvelle acceptation, entrée en vigueur immédiate, pas d'e-mail) ou
    « Modification substantielle » ;
  - document à accepter + substantielle : champ date (`<input type="date">`, `min` = `minDay(now)`, défaut `defaultDay(now)`), texte « Un
    e-mail sera envoyé aux personnes concernées. L'acceptation sera redemandée à la connexion à partir de cette date. » ;
    e-mail non décochable ;
  - document informatif + substantielle : entrée en vigueur immédiate, case « Informer par e-mail » décochée par
    défaut ;
  - bouton « Publier » désactivé tant que le brouillon est modifié (message « Enregistrez le brouillon avant de
    publier. »), tant que la date est vide ou antérieure au minimum, ou si une version à venir existe (message
    « Une version à venir existe : annulez-la avant d'en publier une nouvelle. ») ; le serveur reste l'autorité (409
    toujours affichable) ;
  - confirmation par `Dialog` (« Publier la version n ») rappelant document, type, date d'entrée en vigueur et envoi
    d'e-mails, boutons « Confirmer la publication » et « Annuler » ;
  - réponse : succès → toast « Version n publiée. », `router.refresh()`, formulaire réinitialisé ; 409 et 422 →
    `Alert tone="err"` persistante dans la carte avec le message de l'API et, pour 422, la liste des variables
    inconnues et vides (« Variables inconnues : … », « Variables vides : … ») ; autre erreur → toast générique.
  - annulation d'une version à venir : bouton « Annuler la version n » dans le bloc « Version à venir » de l'en-tête
    (visible avec `canPublish` et `canCancel`), confirmation `window.confirm`, `cancelVersion`, message « Version
    annulée. », `router.refresh()` ; 409 → message de l'API.

- [ ] **Étape 1** : tests de rendu statique et de la logique (cartes selon type et document, bouton désactivé selon
  brouillon modifié / date / version à venir, formulaire absent sans `canPublish`, message 422 avec listes, 409 affiché,
  corps envoyé conforme à `buildPublishBody`) ; les voir échouer.
- [ ] **Étape 2** : implémenter et brancher dans `LegalContentTab`.
- [ ] **Étape 3** : relancer, tout vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 5 : historique et lecture des versions

**Fichiers :**
- Créer : `src/components/staff/site-pages/LegalHistory.tsx`
- Modifier : `src/components/staff/site-pages/LegalContentTab.tsx`
- Test : `src/components/staff/site-pages/__tests__/LegalHistory.test.tsx`

**Interfaces :**
- Consomme : tâche 1 (`versionStatus`, libellés), tâche 2 (`fetchVersion`, `fetchPreview`), `Dialog`.
- Produit : bloc « Historique des versions » : tableau dès `xl`, cartes en dessous (même patron que `SitePagesTable`) ;
  colonnes Version, Type, Publiée le, En vigueur le, État (version annulée marquée « Annulée », jamais « En vigueur »),
  Acceptations (colonne et valeur **uniquement** si `requiresAcceptance` et `canReadAcceptances`, sinon absentes du
  DOM), action « Lire la version n » : `Dialog` qui charge le corps (`fetchVersion`), l'affiche en HTML rendu (via
  `fetchPreview` ; mention « Variables affichées avec leurs valeurs actuelles ») avec un état de chargement et un
  message d'erreur en cas d'échec ; liste vide : `EmptyState` « Aucune version publiée ».

- [ ] **Étape 1** : tests de rendu statique (tableau et cartes, statut de chaque ligne, colonne Acceptations présente /
  absente selon la permission et le type de document, versions annulées marquées, vide) ; les voir échouer.
- [ ] **Étape 2** : implémenter et brancher.
- [ ] **Étape 3** : relancer, tout vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 6 : assemblage des pages

**Fichiers :**
- Modifier : `src/app/platform/pages/[key]/page.tsx`, `src/app/platform/pages/page.tsx`,
  `src/components/staff/site-pages/SitePagesTable.tsx`
- Test : `src/components/staff/site-pages/__tests__/SitePageForm.test.tsx` (tableau : colonne et lignes),
  `src/app/platform/pages/[key]/__tests__/page.test.tsx` (nouveau : sélection de l'onglet, `notFound`)

**Interfaces :**
- Consomme : tâches 2 à 5, `isLegalDocumentKey` (socle), `listDocumentOverview` (publication), `resolveSitePage`, `TabLinks`.
- Produit :
  - `[key]/page.tsx` : clé de `SITE_PAGES` (`notFound()` sinon) ; `requirePlatformPage("site_pages.read")` inchangé ;
    pour une clé légale (`isLegalDocumentKey`) : `TabLinks` « Référencement » (`?onglet=referencement`, défaut) et
    « Contenu » (`?onglet=contenu`) ; `searchParams` lu côté serveur ; le chargement des données légales ne se fait que
    pour l'onglet « Contenu » ; `canEdit`, `canPublish`, `canReadAcceptances` dérivés de `permissions` ; clés non
    légales : page inchangée (sans onglets). Aucune fusion avec le registre légal (A6).
  - `page.tsx` (liste) : `listSitePages()` seul (dix pages) ; sous-titre « Référencement, partage et contenu des
    pages du site public » (le nombre de pages n'est plus écrit en dur) ; `listDocumentOverview()` (publication) fournit
    `legal?: { currentNumber, upcomingNumber }` des lignes légales ; nouvelle colonne « Contenu » : « Version n » et
    « Version m à venir » pour un document légal, « — » sinon ; lien « Modifier » inchangé.

- [ ] **Étape 1** : tests (tableau : colonne « Contenu », dix lignes sans doublon, cartes étroites ; page : clé inconnue
  → `notFound`, onglet par défaut « Référencement » pour une clé légale, `?onglet=contenu`
  respecté, permissions transmises), les voir échouer.
- [ ] **Étape 2** : implémenter.
- [ ] **Étape 3** : relancer les tests du dossier (`make test-cible T="src/app/platform/pages src/components/staff/site-pages"`),
  tout vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 7 : docs de page et doc feature

**Fichiers :**
- Modifier : `src/content/page-docs/platform/pages.md`, `src/content/page-docs/platform/pages/detail.md`,
  `docs/v4/features/pages-legales-et-acceptation.md` (section « Panel » seulement), fichiers générés par
  `make generate`.

- [ ] **Étape 1** : `make docs-check` : relever les docs signalées obsolètes et leurs sources.
- [ ] **Étape 2** : `pages.md` : dix pages au lieu de huit (Cookies et Conditions de service ajoutées), colonne
  « Contenu » (version en vigueur, version à venir), précision que le lien « Modifier » ouvre le détail, où les cinq
  documents légaux ont un onglet « Contenu ».
- [ ] **Étape 3** : `pages/detail.md` (libellés exacts de l'interface) : onglets « Référencement » et « Contenu » ;
  « À quoi sert cet écran » mis à jour ; sections : Brouillon et zone Markdown (pas de HTML, liens `http`, `https`,
  `mailto`), Aperçu (rendu avec les valeurs actuelles, anti-rebond), Variables (syntaxe `{{groupe.champ}}`, valeur vide
  qui bloque la publication, « Insérer »), Enregistrer le brouillon, Publier une version (types, date d'entrée en
  vigueur défaut J+30 et minimum le lendemain, e-mail obligatoire pour une substantielle à accepter, case « Informer par
  e-mail » pour un document informatif, une seule version à venir, erreurs affichées), Annuler une version à venir
  (conditions), Historique (statuts, lecture d'une version). Les sections « Publier une version » et « Annuler une
  version à venir » se placent entre `:::permission legal.publish` et `:::`, la section « Nombre d'acceptations » entre
  `:::permission legal.acceptances.read` et `:::` — **seulement après avoir vérifié** que l'écran masque ces blocs sans
  la permission (c'est le cas par construction des tâches 4 et 5) ; l'éditeur en lecture seule est décrit en texte.
  Frontmatter conservé (`access: site_pages.read`) ; ni exemple réel de donnée personnelle ni secret.
- [ ] **Étape 4** : section « Panel » de `docs/v4/features/pages-legales-et-acceptation.md` : parcours, permissions par
  bloc, aperçu par la route de `publication` (A7), pas de contrat de données ajouté.
- [ ] **Étape 5** : `make generate PAGES="platform/pages platform/pages/detail"` (ids vérifiés par `make docs-check`,
  **jamais `all`**) puis `make check-generated` vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 8 : e2e et contrôle visuel

**Fichiers :**
- Créer : `e2e/platform/panel-contenu-legal.spec.ts`
- Note (A17) : `e2e/platform/site-pages.spec.ts` n'est plus touché par ce lot ; compteurs (11 lignes, 10 liens)
  déjà mis à jour par `pages-publiques`

**Interfaces :**
- Consomme : `loginAndEnter`, `createTestStaff` (SUPER_ADMIN), `expectLastActivity`, `getDb()` ; contenus initiaux
  (version 1 `INITIAL` de chaque clé, migration de `publication`).

Le spec est autonome : fixtures préfixées, nettoyage dans `afterAll` (versions de numéro > 1 des cinq clés, leurs
acceptations, brouillons remis au texte de la version 1, champs légaux de `PlatformSettings` remis à leur valeur
initiale, jobs d'e-mail créés), `disconnectDb()`. Attendre l'hydratation avant de saisir (même technique que
`waitFormHydrated`, sur `#legal-body`).

- [ ] **Étape 1** : parcours `terms` : ouvrir `/platform/pages/terms?onglet=contenu` ; saisie dans la zone, l'aperçu
  change ; « Enregistrer le brouillon » → « Brouillon enregistré. » + audit `LEGAL_DRAFT_UPDATED` ; liste des variables
  avec valeur actuelle.
- [ ] **Étape 2** : 422 : brouillon contenant une variable dont le champ est vide → publication refusée, liste
  « Variables vides » affichée ; renseigner le champ en base, republier → succès, version suivante dans l'historique,
  statut « En vigueur » (type mineur), audit `LEGAL_VERSION_PUBLISHED`.
- [ ] **Étape 3** : `service-terms` (peu de destinataires : propriétaires) : substantielle avec date J+30 → version à
  venir, jobs d'e-mail enfilés en base (priorité basse) ; second essai de publication → bouton désactivé, puis 409 si
  forcé via l'API ; « Annuler la version n » → statut « Annulée », audit `LEGAL_VERSION_CANCELLED` ; republier possible.
  Le test de substantielle sur `terms` n'est **pas** fait en e2e (envoi à tous les comptes de la base e2e).
- [ ] **Étape 4** : historique : lecture d'une version (Dialog, texte rendu), colonne « Acceptations » avec le compte
  d'une acceptation créée par la base ; document informatif (`privacy`) : pas de colonne Acceptations, case « Informer par
  e-mail » décochée.
- [ ] **Étape 5** : permissions : si un helper de rôle personnalisé existe dans `e2e/helpers/db.ts`, un staff avec
  `site_pages.read` seul voit l'éditeur en lecture seule sans bouton de publication ni d'acceptations ; sinon ce cas
  reste couvert par les tests de rendu (tâches 3 à 5) et le signaler dans le rapport.
- [ ] **Étape 6** : `/platform/pages` : dix lignes (cookies et conditions de service comprises), colonne « Contenu » ;
  `site-pages.spec.ts` (mis à jour par `pages-publiques`, A17) vert.
- [ ] **Étape 7** : contrôle visuel à 360, 1024 et 1280 px (boucle de largeurs comme dans `site-pages.spec.ts`) sur la
  liste, l'onglet « Contenu » (éditeur, aperçu, variables), le formulaire de publication, la boîte de confirmation,
  l'historique (tableau dès 1280, cartes dessous) : aucun défilement horizontal, contrôles visibles, utilisables et
  dans la fenêtre, cibles tactiles d'au moins 44 px (`min-h-11`) ; captures jointes (`testInfo.attach`).
- [ ] **Étape 8** : `make e2e-fixtures` puis `make e2e-cible BASE=feature/pages-legales` (jeton e2e du superviseur) ;
  vert ; cocher l'Avancement ; commit d'une ligne.

---

### Tâche 9 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/app/platform/pages src/components/staff/site-pages"`.
- [ ] `make coverage-diff BASE=feature/pages-legales` : 100 % du code modifié.
- [ ] `make check-generated` (docs de page) et `make migrations-check` (sans objet : aucun changement de schéma).
- [ ] e2e du lot (`make e2e-fixtures` et `make e2e-cible BASE=feature/pages-legales`), avec le jeton e2e du
  superviseur.
- [ ] Périmètre : `make devteam-perimetre LOT=panel PLAN=docs/v4/plans/pages-legales/3-panel.md BASE=origin/feature/pages-legales` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.

---

## Points à arbitrer / signalements

- ~~Dépendance à `pages-publiques` et fusion `SITE_PAGES` + registre légal~~ : **résolu : A6**.
- ~~Route d'aperçu propre au lot~~ : **résolu : A7** (supprimée ; route de `publication`).
- ~~Contrat des routes supposé~~ : **résolu : A7** (tableau du plan 2 reporté ci-dessus).
- ~~Dates (`minEffectiveDate`, `defaultEffectiveDate`, `formatDay`, fuseau local)~~ : **résolu : A8** (helpers du socle).
- ~~Fichiers e2e hors § 8.3~~ : **résolu : A11**.
- ~~`name` des variables~~ : **résolu : A1** (`key`).
