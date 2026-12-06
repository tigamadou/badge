# Pages légales — lot reglages — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : le super-admin saisit dans `/platform/settings` les informations légales de l'éditeur, de l'hébergeur,
des données personnelles et les coordonnées de contact de la plateforme ; elles alimentent le pied de page public, la
page `/contact` et le pied des e-mails plateforme, à la place des valeurs codées en dur. Un champ utilisé par une
version légale en vigueur ou à venir ne peut pas être vidé (409).

**Architecture** : lib `src/lib/legal/settings.ts` (lecture, validation zod, écriture, règle « champ utilisé »,
audit), route `PATCH`/`GET /api/platform/settings/legal` (`withStaffAuth`), formulaire client `LegalSettingsForm`
dans un nouvel onglet « Informations légales » de `/platform/settings`, `PublicSiteFooter` et `/contact` lus en base
(Server Components, repli sûr si la base est illisible), repli de `mail.ts` sur le contact plateforme. Les clés des
champs sont les variables du socle (`editeur.denomination`, …) ; la colonne `PlatformSettings` de chaque clé vient de
`LEGAL_VARIABLES` du socle, jamais d'un nom recopié.

**Stack** : Next.js 16 (App Router), React 19, Tailwind 4, TypeScript 5, Prisma 6 / MySQL 8, zod, Vitest 4,
Playwright.

**Spec** : `docs/v4/specs/2026-12-06-47-v4-pages-legales-editables-et-acceptation.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `pages-legales`, lot 1 sur 7.

## Exécution

- **Mission** : `pages-legales` · **Issue** : à créer
- **Branche** : `feature/pages-legales-reglages` · **Base** : `feature/pages-legales` · **Profil** : `complet`
- **Dépendances** : `socle` (lot qui doit être fusionné dans la base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 6

- [x] **Tâche 1** Lib `settings.ts` : champs, validation, lecture, écriture, règle « champ utilisé » · `feature/pages-legales-reglages`
  - [x] Tests de `src/lib/legal/__tests__/settings.test.ts` écrits et rouges
  - [x] `settings.ts` implémenté, tests verts
- [x] **Tâche 2** Route API `/api/platform/settings/legal`
  - [x] Tests de route écrits et rouges
  - [x] Route implémentée, tests verts
- [x] **Tâche 3** Onglet et formulaire `LegalSettingsForm`
  - [x] Onglet `legal` dans `platform-settings-tabs.ts` (test mis à jour)
  - [x] `LegalSettingsForm` + branchement dans `page.tsx`
- [x] **Tâche 4** Pied de page public et page `/contact`
  - [x] `PublicSiteFooter` (vue pure + Server Component) et son test
  - [x] Page `/contact` lue en base
- [x] **Tâche 5** Pied des e-mails plateforme (`mail.ts`)
- [ ] **Tâche 6** Documentation : doc de page `platform/settings.md` et section de la doc feature
- [ ] **Tâche 7** e2e et contrôle visuel 360/1024/1280
- [ ] **Tâche 8** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/lib/legal/settings.ts` [nouveau]
- `src/lib/legal/__tests__/settings.test.ts` [nouveau]
- `src/app/api/platform/settings/legal/**` [nouveau : route et `__tests__/`]
- `src/components/staff/LegalSettingsForm.tsx` [nouveau]
- `src/app/platform/settings/page.tsx`
- `src/lib/platform-settings-tabs.ts` (onglet `legal` ; A11)
- `src/lib/__tests__/platform-settings-tabs.test.ts` (cas de l'onglet `legal` ; A11)
- `src/components/marketing/PublicSiteFooter.tsx` (coordonnées **et** liens des cinq pages)
- `src/components/marketing/__tests__/PublicSiteFooter.test.tsx` (ce test existe et change avec le pied de page ; A11)
- `src/app/(marketing)/contact/**` (page ; `ContactForm.tsx` inchangé)
- `src/lib/mail.ts`
- `src/lib/__tests__/mail*.test.ts`
- `src/content/page-docs/platform/settings.md`
- `e2e/platform/settings-legal.spec.ts` [nouveau] (A11)
- `e2e/public/contact-footer.spec.ts` [nouveau] (A11)
- `docs/v4/plans/pages-legales/1-reglages.md` (ce plan : Avancement)

- `docs/v4/features/pages-legales-et-acceptation.md` (section « Informations légales et contact » seulement ; fichier
  créé par le socle, les autres sections appartiennent aux autres lots)

Fichiers générés `src/content/page-docs/*.generated.ts` : régénérés par `make generate`, jamais à la main.

## Fichiers en lecture seule

- Contrats du socle : `prisma/schema.prisma` (champs légaux de `PlatformSettings`, `ActivityType`),
  `src/lib/legal/registry.ts`, `src/lib/legal/variables.ts`, `src/lib/legal/render.ts`,
  `src/lib/legal/versions-read.ts`, `src/lib/permissions/catalog.ts`, `src/lib/permissions/system-roles.ts`,
  `src/test/factories.ts` (fabriques des modèles légaux).
- Existants imités ou consommés : `src/lib/with-staff-auth.ts`, `src/lib/activity-log.ts`,
  `src/lib/settings.ts` (`resolveSettings` : la cascade Event → Org reste inchangée, le repli plateforme se fait
  dans `mail.ts`), `src/components/staff/MaintenanceSettingsForm.tsx`, `src/components/staff/PlatformSettingsForm.tsx`,
  `src/app/api/platform/settings/maintenance/route.ts`, `src/app/(marketing)/layout.tsx`,
  `src/app/(marketing)/contact/ContactForm.tsx` (dans le glob mais non modifié), `src/lib/activity-labels.ts`,
  `e2e/helpers/**`.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot). `src/lib/activity-labels.ts` appartient au socle (A11) et porte déjà le libellé de
`PLATFORM_LEGAL_SETTINGS_UPDATED`.

## Contraintes globales

Règles de `.claude/devteam.projet.md` et de `CLAUDE.md` (« Règles de test », « Documentation des pages »,
conventions de langue) :
- base `_test` du lot uniquement (`badge_reglages_test`) ; **aucun mock de la base ni de Prisma** (pas de
  `vi.spyOn` sur `prisma.*`) ; seule la session NextAuth se mocke, comme dans les tests de route existants ;
- données par les fabriques de `src/test/factories.ts` (`makeStaff`, fabriques légales du socle) ; pas de
  `prisma.*.create` dupliqué pour les modèles qui ont une fabrique ; seule la ligne `PlatformSettings` `singleton`
  se prépare par `upsert` (aucune fabrique n'existe pour elle) ;
- ne jamais modifier le code de production pour faire passer un test : s'arrêter et le signaler ;
- couverture 100 % du code modifié de `src/lib/**` et `src/app/api/**` ; pas de `retry` ni de contournement ;
- toutes les commandes passent par `make` ; jamais `make docs-stamp PAGES="all"` ;
- UI en français avec accents, code en anglais, commentaires en français, commits ASCII ;
- aucune valeur légale ou de contact codée en dur ne subsiste dans les fichiers du lot (`contact@badge.app`,
  `privacy@badge.app`, adresse de Paris, téléphone `+33…`).

## Points de revue

1. Les clés de champs viennent de `LEGAL_VARIABLES` ; un test échoue si `LEGAL_SETTINGS_GROUPS` (libellés du
   formulaire) et `LEGAL_VARIABLES` divergent (clé ajoutée ou retirée d'un côté seulement).
2. La règle 409 lit la version **en vigueur** et la version **à venir** de chacune des cinq clés (annulées exclues,
   brouillon ignoré) et ne bloque que le champ **effectivement vidé** (valeur d'avant non vide, valeur d'après vide
   après `trim`) utilisé par au moins une de ces versions. Vider un champ déjà vide n'est jamais un conflit.
3. Une mise à jour sans changement réel ne journalise rien ; sinon l'audit porte les seuls champs modifiés avec leurs
   nouvelles valeurs (aucun secret n'existe dans ces champs).
4. Le pied de page et `/contact` ne produisent jamais de ligne vide ni d'erreur 500 : champ vide = ligne absente,
   base illisible = valeurs vides (repli), liens légaux toujours présents.
5. `mail.ts` : le contact Événement/Organisation garde la priorité ; le contact plateforme ne sert que de repli, et
   une lecture plateforme en échec n'empêche jamais l'envoi d'un e-mail.
6. Sans `settings.legal.update`, l'onglet est en lecture seule (`settings.read`) ; la route refuse l'écriture (403).
7. Les fichiers ajoutés par A11 (onglet, test du pied de page, e2e) sont strictement liés à ce lot ;
   aucun autre fichier hors liste n'est modifié.
8. A10 : le formulaire signale les champs **vides** utilisés par une version en vigueur ou à venir (la publication,
   elle, reste bloquée sur variable vide) ; les pages publiques affichent `[non renseigné]` en attendant.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : lib `settings.ts`

**Fichiers :**
- Créer : `src/lib/legal/settings.ts`
- Test : `src/lib/legal/__tests__/settings.test.ts`

**Interfaces :**
- Consomme (socle, § 8.2) : `LEGAL_VARIABLES` (liste fermée ; chaque entrée donne la clé `groupe.champ` et le champ
  `PlatformSettings` lié), `extractVariables(body)`, `loadLegalValues()` (lecture `PlatformSettings`),
  `LEGAL_DOCUMENTS` (clé, chemin, libellé), `getCurrentVersion(key, now?)`, `getUpcomingVersion(key, now?)`,
  `logActivity` (existant), type `ActivityType` `PLATFORM_LEGAL_SETTINGS_UPDATED`.
- Produit (noms choisis par ce plan) :
  - `LEGAL_SETTINGS_GROUPS` : `{ id, title, fields: { key, label, kind: "text" | "email" | "tel" | "textarea", maxLength }[] }[]`,
    quatre groupes (Éditeur, Hébergeur, Données personnelles, Contact) dans l'ordre du § 5.1 ;
  - `LegalSettingsValues` = `Record<LegalVariableKey, string>` (clé = variable) ;
  - `legalSettingsPatchSchema` (zod, `.strict()`, tous champs optionnels, au moins une clé, chaînes `trim`,
    e-mails (`donnees.contact_email`, `contact.email`, `contact.support_email`) valides ou vides, longueurs maximales
    par champ) ;
  - `loadLegalSettings(): Promise<LegalSettingsValues>` (alias de `loadLegalValues`) ;
  - `loadLegalSettingsSafe(read = loadLegalSettings): Promise<LegalSettingsValues>` : valeurs vides si `read` lève
    (le paramètre `read` permet de tester le repli sans mock de Prisma) ;
  - `findFieldsInUse(keys): Promise<{ key; pages: { documentKey; label; path; state: "current" | "upcoming" }[] }[]>`
    (variables de `extractVariables(body)` des versions en vigueur et à venir des cinq clés) ;
  - `findEmptyFieldsInUse(values): ReturnType<typeof findFieldsInUse>` (A10) : champs de `values` vides (après `trim`)
    cités par une version en vigueur ou à venir ; sert au signalement du formulaire ;
  - `updateLegalSettings(patch, { userId, req? }): Promise<{ ok: true; values; changed: string[] } | { ok: false; conflicts: …findFieldsInUse }>` ;
  - `getPlatformContact(values)` → `{ email, supportEmail, phone, address, hours, privacyEmail }` (chaînes, `""` si
    vide), utilisé par le pied de page, `/contact` et `mail.ts`.

- [ ] **Étape 1** : écrire les tests (base `_test`, vraie base, fabriques légales du socle pour créer les versions) :
  - schéma : chaîne vide acceptée, e-mail invalide refusé, dépassement de longueur refusé, clé inconnue refusée,
    patch vide refusé, espaces rognés ;
  - cohérence : l'ensemble des clés de `LEGAL_SETTINGS_GROUPS` est égal à celui de `LEGAL_VARIABLES` ;
  - `updateLegalSettings` : écrit les colonnes liées (lecture directe de `PlatformSettings`), crée la ligne
    `singleton` si absente, renvoie `changed` limité aux champs réellement modifiés, aucune écriture ni audit si
    rien ne change ;
  - audit : une ligne `PLATFORM_LEGAL_SETTINGS_UPDATED` (userId, `details` = champs modifiés → nouvelles valeurs) ;
  - 409 logique : vider un champ cité par une version en vigueur → `ok:false` avec la page et l'état `current` ;
    idem version à venir (`upcoming`) ; version annulée, brouillon seul, ou champ non cité → pas de conflit ; vider
    un champ déjà vide → pas de conflit ; remplacer par une autre valeur non vide → pas de conflit ; aucun champ
    n'est écrit quand un conflit existe (écriture tout ou rien, même si le patch contient aussi un champ valide) ;
  - `findEmptyFieldsInUse` (A10) : champ vide cité par une version en vigueur ou à venir → listé avec sa page ;
    champ vide non cité, champ rempli ou version annulée → non listé ;
  - `loadLegalSettingsSafe` : repli sur des valeurs toutes vides quand `read` lève ; valeurs lues sinon ;
  - `getPlatformContact` : champs vides → chaînes vides.
  Les voir échouer.
- [ ] **Étape 2** : implémenter `settings.ts` (écriture en une transaction : lecture des anciennes valeurs, calcul de
  `changed`, contrôle des conflits sur les champs vidés, `update`/`upsert`, audit après réussite).
- [ ] **Étape 3** : `make test-cible T=src/lib/legal/__tests__/settings.test.ts` vert ; cocher l'Avancement ; commit
  d'une ligne (`feat: lib des informations legales et de contact`).

*(Les tâches de ce plan sont dépendantes par construction : 2 consomme la lib de 1, 3 consomme la route de 2.)*

---

### Tâche 2 : route `/api/platform/settings/legal`

**Fichiers :**
- Créer : `src/app/api/platform/settings/legal/route.ts`
- Test : `src/app/api/platform/settings/legal/__tests__/route.test.ts`

**Interfaces :**
- Consomme : `withStaffAuth` (option `permission`), `legalSettingsPatchSchema`, `loadLegalSettings`,
  `updateLegalSettings` (tâche 1).
- Produit :
  - `GET` (permission `settings.read`) → `200 { values: LegalSettingsValues }` ;
  - `PATCH` (permission `settings.legal.update`) : `200 { values, changed }` ; `400 { error: "INVALID_BODY", issues }`
    (JSON illisible ou schéma refusé) ; `409 { error: "LEGAL_FIELD_IN_USE", message, conflicts }` où `message` liste
    les pages concernées en français (« … utilisé par : Mentions légales (en vigueur), … ») ; `401`/`403` par le
    wrapper. Aucun secret dans les réponses.

- [ ] **Étape 1** : tests de route calqués sur `maintenance/__tests__/route.test.ts` (session NextAuth mockée,
  `makeStaff`) : 401 sans session ; 403 sans permission (`STAFF_ADMIN`) en `PATCH` ; `GET` permis avec `settings.read`
  seulement ; 400 corps non JSON, e-mail invalide, clé inconnue ; 200 écriture + audit ; 409 avec message listant
  les pages et colonne inchangée en base ; 200 sans changement (`changed: []`, aucun journal). Les voir échouer.
- [ ] **Étape 2** : implémenter la route.
- [ ] **Étape 3** : `make test-cible T=src/app/api/platform/settings/legal` vert ; cocher ; commit d'une ligne.

---

### Tâche 3 : onglet et formulaire `LegalSettingsForm`

**Fichiers :**
- Créer : `src/components/staff/LegalSettingsForm.tsx`
- Modifier : `src/lib/platform-settings-tabs.ts`, `src/app/platform/settings/page.tsx`
- Test : `src/lib/__tests__/platform-settings-tabs.test.ts` (cas de l'onglet `legal`)

**Interfaces :**
- Consomme : `LEGAL_SETTINGS_GROUPS`, `LegalSettingsValues`, `loadLegalSettings`, `findEmptyFieldsInUse` (tâche 1) ; route de la tâche 2 ;
  composants `Card`, `Input`, `Button`, `Alert`, `useAsyncAction` (modèle : `MaintenanceSettingsForm`).
- Produit : onglet `{ value: "legal", label: "Informations légales", permission: "settings.read" }` (placé après
  « Abonnements »), composant `LegalSettingsForm({ initial: LegalSettingsValues, canEdit: boolean, emptyInUse })` ;
  `page.tsx` charge `loadLegalSettings()` et `findEmptyFieldsInUse()` pour l'onglet `legal` et passe
  `canEdit={permissions.has("settings.legal.update")}`.

Comportement du formulaire (A10 : les champs vides cités par une version en vigueur ou à venir sont signalés dans une
`Alert` d'avertissement et marqués dans leur bloc, avec la page qui les cite) : quatre blocs (un par groupe), un champ par variable avec son libellé, compteur ou
limite de longueur, e-mails contrôlés côté client (même règle que le schéma) ; champs inactifs et mention « lecture
seule » sans `canEdit` ; `Enregistrer` envoie **uniquement** les champs modifiés par `PATCH` ; succès « Informations
enregistrées. » puis `router.refresh()` ; erreur 409 : le message de la route est affiché dans une `Alert`
(« Ce champ est utilisé par … ») et les champs concernés sont signalés ; autre erreur : message générique. Aucun
champ ne propose de valeur par défaut codée en dur. Présentation à une colonne sous 768 px, deux colonnes au-delà.

- [ ] **Étape 1** : mettre à jour `platform-settings-tabs.test.ts` (onglet visible avec `settings.read`, ordre,
  `resolveSettingsTab`) ; écrire les tests des fonctions pures du formulaire (extraites et exportées comme
  `needsConfirmation`/`isMessageValid` de `MaintenanceSettingsForm` : calcul du patch des champs modifiés, validité
  des e-mails) ; les voir échouer.
- [ ] **Étape 2** : ajouter l'onglet, le formulaire, brancher `page.tsx` (le secret n'est jamais passé au client :
  seules les valeurs légales le sont).
- [ ] **Étape 3** : tests verts ; `make lint` et `make typecheck` verts ; cocher ; commit d'une ligne.

---

### Tâche 4 : pied de page public et page `/contact`

**Fichiers :**
- Modifier : `src/components/marketing/PublicSiteFooter.tsx`, `src/app/(marketing)/contact/page.tsx`
- Test : `src/components/marketing/__tests__/PublicSiteFooter.test.tsx`

**Interfaces :**
- Consomme : `loadLegalSettingsSafe`, `getPlatformContact` (tâche 1) ; `LEGAL_DOCUMENTS` du socle (libellés et
  chemins des cinq pages : `/mentions-legales`, `/confidentialite`, `/cookies`, `/cgu`, `/conditions-de-service`).
- Produit :
  - `PublicSiteFooterView({ contact })` : composant pur (testable par `renderToStaticMarkup`), colonne « Légal »
    avec les **cinq** liens, bloc de coordonnées (e-mail, téléphone, adresse, horaires : chaque ligne seulement si
    renseignée ; e-mail en `mailto:`), mention « © année » suivie de la dénomination de l'éditeur si elle est
    renseignée (sinon « Badge ») ;
  - `PublicSiteFooter()` : Server Component asynchrone qui appelle `loadLegalSettingsSafe()` puis rend la vue
    (le layout `(marketing)/layout.tsx` l'utilise sans changement) ;
  - page `/contact` : `export const dynamic = "force-dynamic"`, lignes E-mail (`contact.email`), Support
    (`contact.support_email`), Téléphone (`contact.telephone`, horaires en complément si présents), Adresse
    (`contact.adresse`), « Données personnelles » (`donnees.contact_email`) ; ligne absente si valeur vide ; si tout
    est vide, un texte invitant à utiliser le formulaire ; `ContactForm` inchangé.

- [ ] **Étape 1** : adapter `PublicSiteFooter.test.tsx` (rendre `PublicSiteFooterView`) : les cinq liens légaux
  présents ; anciens liens inchangés (`/fonctionnalites`, `/tarifs`, `/login`, `/a-propos`, `/contact`) ; absence de
  `/verify` et `/styleguide` ; coordonnées affichées quand fournies et lignes absentes quand vides ; aucun
  `badge.app` codé en dur. Voir échouer.
- [ ] **Étape 2** : implémenter le pied de page et la page `/contact` ; supprimer les valeurs codées en dur.
- [ ] **Étape 3** : tests verts ; `make typecheck` vert ; cocher ; commit d'une ligne.

---

### Tâche 5 : pied des e-mails plateforme

**Fichiers :**
- Modifier : `src/lib/mail.ts`
- Test : `src/lib/__tests__/mail.test.ts` (ou `mail-helpers.test.ts` selon l'emplacement des cas existants de
  `resolveTransporter`/`buildEmail`)

**Interfaces :**
- Consomme : `loadLegalSettingsSafe`, `getPlatformContact` (tâche 1) ; `resolveSettings` (inchangé).
- Produit : dans `resolveTransporterImpl`, `contactEmail` = contact Événement/Organisation, sinon `contact.email`
  plateforme ; `contactPhone` = idem avec `contact.telephone`. `settings` (le `ResolvedSettings` renvoyé) reste le
  résultat brut de `resolveSettings`. `buildEmail` inchangé : sa ligne de repli (libellé seul) ne s'applique plus que
  si le contact plateforme est lui aussi vide.

- [ ] **Étape 1** : tests (vraie base) : e-mail sans évènement ni organisation avec contact plateforme → pied avec
  l'adresse et le téléphone plateforme ; évènement avec contact → ce contact prime ; évènement sans contact et
  organisation sans contact → repli plateforme ; plateforme vide → repli sur le libellé comme aujourd'hui ; les
  tests existants du pied restent verts. Voir échouer.
- [ ] **Étape 2** : implémenter le repli (la lecture plateforme passe par `loadLegalSettingsSafe`, donc ne lève
  jamais).
- [ ] **Étape 3** : `make test-cible T="src/lib/__tests__/mail.test.ts src/lib/__tests__/mail-helpers.test.ts src/lib/__tests__/mail-enqueue.test.ts"`
  vert ; cocher ; commit d'une ligne.

---

### Tâche 6 : documentation

**Fichiers :**
- Modifier : `src/content/page-docs/platform/settings.md`, `docs/v4/features/pages-legales-et-acceptation.md`
  (section « Informations légales et contact » uniquement)

**Interfaces :**
- Consomme : l'écran et les libellés exacts de `LegalSettingsForm` (tâche 3).
- Produit : doc de page à jour et tamponnée ; section de la doc feature remplie.

- [ ] **Étape 1** : dans `platform/settings.md`, ajouter, dans un bloc `:::permission settings.read`, la section
  « Onglet Informations légales » : à quoi servent ces informations (pages légales, pied de page, page Contact,
  pied des e-mails plateforme) ; chaque groupe et chaque champ avec son libellé exact, ses contraintes (e-mail
  valide ou vide, longueurs) ; **Enregistrer** et son message ; lecture seule sans le droit de modification (droit
  décrit en texte : l'onglet reste visible, donc pas de bloc `settings.legal.update`) ; le signalement des champs vides utilisés par une page en vigueur ; le refus quand un champ
  est utilisé par une version légale en vigueur ou à venir (message, comment le résoudre). Français avec accents,
  vouvoiement, libellés de l'interface, exemples fictifs seulement. Mettre à jour le paragraphe d'introduction si
  la liste des onglets y figure.
- [ ] **Étape 2** : remplir la section « Informations légales et contact » de la doc feature : tableau des
  variables et de leur usage (pages légales, pied, contact, e-mails), règle du 409, route et permissions
  (`settings.read` / `settings.legal.update`), audit `PLATFORM_LEGAL_SETTINGS_UPDATED`, repli (champ vide, base
  illisible), priorité du contact Événement/Organisation sur le contact plateforme dans les e-mails.
- [ ] **Étape 3** : `make generate PAGES="/platform/settings"` (équivaut à `make docs-stamp PAGES=…`, jamais
  `all`), puis `make check-generated` vert ; cocher ; commit d'une ligne (`docs:`).

---

### Tâche 7 : e2e et contrôle visuel

**Fichiers :**
- Créer : `e2e/platform/settings-legal.spec.ts`, `e2e/public/contact-footer.spec.ts`

**Interfaces :**
- Consomme : `e2e/helpers/**` (`getDb`, `expectLastActivity`, connexion staff), fabriques/fixtures existantes ;
  l'app du lot.
- Produit : deux specs qui rendent aux champs légaux leur valeur d'origine en fin de test (lecture avant, écriture
  après via `getDb()`), sans toucher aux autres données.

- [ ] **Étape 1** : `settings-legal.spec.ts` : le super-admin ouvre `/platform/settings?tab=legal`, remplit des
  valeurs fictives, enregistre (message de succès, valeurs conservées au rechargement, ligne d'audit
  `PLATFORM_LEGAL_SETTINGS_UPDATED`) ; e-mail invalide : enregistrement refusé ; champ cité par une version légale
  en vigueur (créée en base par la fabrique du socle, supprimée ensuite) vidé : message 409 affiché, valeur
  conservée ; un compte staff sans `settings.legal.update` voit l'onglet en lecture seule.
- [ ] **Étape 2** : `contact-footer.spec.ts` : avec des valeurs fournies, `/contact` et le pied de page
  (`getByRole("contentinfo")`) affichent les coordonnées et les cinq liens légaux ; champs vidés : lignes absentes,
  pas d'erreur ; un e-mail plateforme envoyé (flux existant lisible par Mailpit) porte l'adresse de contact dans son
  pied.
- [ ] **Étape 3** : contrôle visuel à **360, 1024 et 1280 px** de `/platform/settings?tab=legal`, `/contact` et du
  pied de page (aucun débordement horizontal, champs lisibles, liens du pied de page non tronqués) ; consigner le
  constat dans le rapport. `make e2e-cible BASE=feature/pages-legales` avec le jeton e2e du superviseur ; cocher ;
  commit d'une ligne.

---

### Tâche 8 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/legal/__tests__/settings.test.ts src/app/api/platform/settings/legal src/lib/__tests__/platform-settings-tabs.test.ts src/components/marketing/__tests__/PublicSiteFooter.test.tsx src/lib/__tests__/mail.test.ts src/lib/__tests__/mail-helpers.test.ts src/lib/__tests__/mail-enqueue.test.ts"`.
- [ ] `make coverage-diff BASE=feature/pages-legales` : 100 % du code modifié.
- [ ] `make check-generated` (doc de page tamponnée) ; `make migrations-check` : sans objet (aucun changement de
  schéma dans ce lot).
- [ ] e2e du lot (`make e2e-fixtures`, puis `make e2e-cible BASE=feature/pages-legales`), avec le jeton e2e du
  superviseur ; contrôle visuel 360/1024/1280 fait.
- [ ] Périmètre : `make devteam-perimetre LOT=reglages PLAN=docs/v4/plans/pages-legales/1-reglages.md BASE=origin/feature/pages-legales` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la
  faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.

---

## Points à arbitrer / signalements

- ~~Fichiers hors § 8.3 (onglet, tests, e2e)~~ : **résolu : A11**.
- ~~Glob de la doc feature à confirmer~~ : **résolu : A11** (section « Informations légales et contact » seulement).
- ~~Variable vide dans une version en vigueur sur base neuve~~ : **résolu : A10** (signalement dans le formulaire).
- Clés indexées par `key` (`editeur.denomination`…) et non `name` : **résolu : A1**.
