# Pagination des badges d'une commande : e2e stable — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : établir la cause racine de l'instabilité de `e2e/event/print-request-detail.spec.ts:246` (« Voir les
badges (N) » : après le clic sur « Page suivante », `button[aria-current="page"]` du dialogue « Badges de la
commande » reste « 1 » au lieu de « 2 », le test passe au second essai), puis la corriger là où elle est : dans
l'app (correctif + test qui reproduit le défaut) ou dans l'attente du test (état observable, jamais un délai).

**Architecture** : `OrderBadgesDialog` (toujours monté par `OrderBadgesButton`, `open` bascule) garde `page`,
`pageSize`, `search` en état local ; l'effet de chargement refait un `fetch` à chaque changement et n'écrit `data`
qu'à la résolution ; `Pagination` reçoit `page={data.page}` (donc la valeur du **serveur**, pas l'état `page`).
Un effet de debounce de 300 ms remet `page` à 1 à chaque changement de `q`, y compris à la première exécution
(au montage).

**Stack** : Next.js 16, React 19, Vitest 4 (composants), Playwright.

**Spec** : `docs/v4/specs/2026-12-03-45-v4-migrations-prisma-et-e2e-stables.md` (section « Organisation du travail » ;
elle fait autorité). Plan de la mission `migrations-e2e`, lot 4 sur 7.

## Signalements au coordinateur

- Aucun test de composant n'existe pour `OrderBadgesDialog` : la spec l'inclut « s'il existe » ; le plan prévoit de
  le créer **seulement dans la branche « défaut de l'app »**, à `src/components/print/__tests__/OrderBadgesDialog.test.tsx`
  (glob ajouté aux fichiers exclusifs ci-dessous : à confirmer, la spec 9.2 ne le nomme pas explicitement).
- Dans la branche « attente du test », aucun fichier hors `e2e/event/print-request-detail.spec.ts` n'est touché.
- Aucun sous-ensemble indépendant : lot non scindable.

## Exécution

- **Mission** : `migrations-e2e` · **Issue** : à renseigner par le superviseur
- **Branche** : `feature/migrations-e2e-pagination` · **Base** : `feature/migrations-e2e` · **Profil** : complet
- **Dépendances** : `traces-ci` (lots qui doivent être fusionnés dans la base avant de démarrer : sans l'archivage de
  `test-results/`, la trace CI du diagnostic n'existe pas).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⏳ en attente de la décision du lead dev sur l'écart au critère 5.2 (2/7 échecs à froid en local, 404 du serveur de dev Turbopack, absent en CI build+start) · Prochaine tâche : aucune

- [x] **Tâche 1** Diagnostic : reproduction locale à froid et trace CI · `feature/migrations-e2e-pagination`
  - [x] Reproduire localement (1 échec à froid capturé : `toBeVisible` « 45 résultats », dialogue sur « La liste n'a pas pu être chargée. »)
  - [x] Lire la trace : l'API des badges (`…/registrations?scope=items&page=1&pageSize=10`) et `…/messages` répondent 404 au premier chargement du serveur de dev à froid (route Turbopack pas encore servie) ; la CI exécute `yarn build` + `yarn start`, donc non concernée
  - [x] Conclure : aucun défaut de l'app (branche A écartée, aucun test qui échoue) ; l'échec `aria-current` « 1 » au lieu de « 2 » n'a jamais été reproduit sans casse volontaire, aucune trace CI ne le montre
- [x] **Tâche 2** Correctif : branche B abandonnée (l'attente `waitForResponse` n'apportait rien, `toHaveText` s'auto-attend) ; test inchangé
  - [x] Assertion non vide prouvée : `onPageChange` cassé temporairement, échec `aria-current` reçu « 1 » attendu « 2 » ; casse annulée, non commitée
- [x] **Tâche 3** Doc de la page : sans objet (aucun changement visible)
- [x] **Tâche 4** Vérification du lot : périmètre limité au plan ; 7 passages à froid `--retries 0` sur la version d'origine : 5 verts, 2 échecs `toBeVisible` dont un capturé (404 serveur de dev ci-dessus) ; série précédente de 3 verts avec l'attente de réponse

> Reprise : plan non déclaré terminé tant que le lead dev n'a pas accepté (ou refusé) l'écart au critère 5.2 ; aucun contournement ajouté (ni retry, ni délai fixe).

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `e2e/event/print-request-detail.spec.ts`
- `src/components/print/OrderBadgesDialog.tsx`
- `src/components/print/__tests__/OrderBadgesDialog.test.tsx` [nouveau, branche A seulement]
- `src/content/page-docs/platform/print/orders/detail.md`
- `docs/v4/plans/migrations-e2e/4-pagination.md` (ce plan : Avancement)

## Fichiers en lecture seule

`src/components/ui/Pagination.tsx`, `src/components/print/OrderModal.tsx`,
`src/components/staff/print/order/OrderBadgesButton.tsx`, `src/lib/list-query.ts`, la route API qui sert
`fetchUrl` (`src/app/api/**`), `e2e/helpers/**`, `playwright.config.ts` et `.github/workflows/ci.yml` (lot
`traces-ci`), `prisma/schema.prisma`, `src/content/page-docs/*.generated.ts` (régénérés seulement par `make generate`),
la spec, les plans des autres lots.

Besoin d'y toucher (notamment `Pagination.tsx` si la cause y est) → **s'arrêter et le signaler dans l'issue** (jamais
de modification de ces fichiers depuis ce lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base de test dédiée `_test` (`badge_<lot>_test` pour
l'agent), aucun mock de la base ni de Prisma, fabriques `src/test/factories.ts`, ne jamais modifier le code de
production pour faire passer un test (le correctif de la branche A n'est licite que si le défaut est réel et
reproduit par un test qui échoue d'abord ; sinon c'est la branche B), 100 % de couverture du code modifié, **aucun
`retry`, délai fixe, `waitForTimeout` ni timeout allongé** pour masquer l'instabilité (`retries: 1` de
`playwright.config.ts` reste tel quel), toutes les commandes par `make`, un seul e2e à la fois (jeton e2e du
superviseur), jamais d'e2e complet : `make e2e FILE=e2e/event/print-request-detail.spec.ts`.

## Points de revue

1. La cause racine est démontrée (trace CI ou échec local à froid), pas supposée ; la branche A/B est justifiée par
   elle dans l'issue.
2. Aucune attente fixe, aucun `expect.poll` à délai étendu, aucun retry ajouté ; l'attente du test porte sur un état
   observable (ex. la réponse de la requête de la page 2, ou la ligne attendue de la page 2).
3. Branche A : le test de composant échoue avant le correctif et passe après ; le comportement de la recherche
   (debounce, retour page 1) et du changement de taille de page est conservé.
4. Le diff ne contient aucune modification des fichiers en lecture seule.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px (branche A : le dialogue « Badges de la
commande » aux trois largeurs, sans débordement horizontal ; branche B : sans objet, aucun changement visuel).

---

### Tâche 1 : diagnostic

**Fichiers :** aucun (le résultat va dans l'issue ; aucune modification de code dans cette tâche, hors sonde
temporaire non commitée).

**Interfaces :**
- Consomme : artefact de traces CI du lot `traces-ci` (`test-results/**/trace.zip`, `error-context.md`).
- Produit : une conclusion écrite « défaut de l'app » ou « attente du test », avec la preuve.

Hypothèses à confirmer ou écarter (dans cet ordre) :

- **H1, course sur `data.page`** : `Pagination` affiche `data.page` (réponse serveur) ; entre le clic et la
  résolution du `fetch` de la page 2, `aria-current` reste « 1 ». L'attente `toHaveText("2")` couvre ce cas par
  auto-attente : si l'échec persiste jusqu'au timeout, la requête de la page 2 n'a pas abouti ou son résultat a été
  écarté.
- **H2, réponse écartée** : `cancelled` passe à `true` si l'effet est relancé (changement de `pageSize`, `search`,
  `fetchUrl`) entre l'envoi et la réponse : la réponse de la page 2 est jetée et l'affichage reste sur la page 1.
- **H3, retour page 1 par le debounce** : l'effet `[q]` fait `setPage(1)` 300 ms après chaque exécution, **y compris
  au montage** ; un clic sur « Page suivante » dans cette fenêtre est annulé (page 2 puis 1). Vérifier si le
  composant est remonté (navigation, rechargement de la page de commande) peu avant le clic.
- **H4, état de la liste** : le clic part pendant que la liste à 20 lignes n'est pas la dernière réponse reçue
  (la réponse à 20 arrive après une réponse à 10 tardive).
- **H5, instabilité côté test** : `toHaveCount(21)` est satisfait par un état intermédiaire avant la stabilisation
  de la pagination.

- [ ] **Étape 1** : reproduction locale à froid. Redémarrer le conteneur `app` (`make dev` si besoin, puis relancer
  le conteneur app : l'app doit être recompilée à froid, cf. mémoire « Dev 404 = Turbopack lost the route »), lancer
  un seul passage avec trace forcée :
  `make e2e FILE="e2e/event/print-request-detail.spec.ts -g 'Voir les badges' --trace on --retries 0"`.
  Répéter 3 fois à froid ; noter le résultat de chaque passage. Si l'échec ne se reproduit pas, passer à l'étape 2
  (ne pas conclure « stable » sur une absence d'échec local).
- [ ] **Étape 2** : trace CI. Récupérer le dernier artefact `test-results` d'un échec du job `e2e` de la CI
  (`gh run list`, `gh run download` dans le dossier de travail de l'agent). Ouvrir la trace : ordre des requêtes
  `…?page=2&pageSize=20`, statut et corps des réponses, moment du clic, valeur de `data.page`, captures.
  Si la CI n'a pas encore d'échec archivé, déclencher la CI de la PR du lot et attendre un échec ; sinon le signaler
  dans l'issue (jamais de conclusion sans trace ou échec local).
- [ ] **Étape 3** : conclure.
  - requête de la page 2 jamais envoyée, annulée ou réponse écartée, ou `page` revenu à 1 : **branche A**
    (défaut de l'app) ;
  - requête envoyée, réponse correcte, mais assertion évaluée trop tôt ou sur un état intermédiaire (H4/H5) :
    **branche B** (attente du test) ;
  - cause dans `Pagination.tsx` ou la route API (fichiers en lecture seule) : **s'arrêter et signaler** dans
    l'issue (`etat:bloque`).
  Documenter la cause dans l'issue ; cocher l'Avancement ; pas de commit (aucun fichier modifié).

---

### Tâche 2 : correctif (une seule des deux branches)

**Fichiers :**
- Branche A, créer : `src/components/print/__tests__/OrderBadgesDialog.test.tsx` ; modifier :
  `src/components/print/OrderBadgesDialog.tsx`.
- Branche B, modifier : `e2e/event/print-request-detail.spec.ts` (le seul test « Voir les badges (N) »).

**Interfaces :**
- Consomme : la conclusion de la tâche 1.
- Produit : A, `OrderBadgesDialog` avec les mêmes props (`open`, `onClose`, `fetchUrl`) et le même DOM (« Page
  suivante », `aria-current="page"`, « Rechercher un badge », « Nombre de résultats par page ») ; B, un test dont
  l'assertion dépend d'un état observable.

**Branche A : défaut de l'app**

- [ ] **Étape 1** : écrire `OrderBadgesDialog.test.tsx` (Vitest, `@testing-library/react`, `fetch` simulé : seul
  service externe du composant ; pas de Prisma) qui reproduit le défaut de la cause établie, par exemple : clic sur
  « Page suivante » dans les 300 ms qui suivent l'ouverture/montage avec horloge simulée (`vi.useFakeTimers`) : le
  bouton `aria-current="page"` doit valoir « 2 » et la dernière requête porter `page=2` ; ou réponse de la page 2
  jetée par un changement d'état concurrent. Le voir échouer pour la bonne raison.
- [ ] **Étape 2** : corriger `OrderBadgesDialog.tsx` au plus près de la cause (ex. ne réinitialiser `page` à 1 que
  lorsque la recherche change réellement, pas à l'exécution initiale ; ou ne pas annuler une réponse encore
  pertinente). Pas de refactor autre. Commentaire en français uniquement s'il explique un pourquoi non évident.
- [ ] **Étape 3** : tests de non-régression dans le même fichier : la recherche remet bien à la page 1 après le
  debounce ; le changement de taille de page remet à la page 1 ; échec de chargement affiche « La liste n'a pas pu
  être chargée. ».
- [ ] **Étape 4** : `make test-cible T=src/components/print/__tests__/OrderBadgesDialog.test.tsx` vert, puis
  `make e2e FILE=e2e/event/print-request-detail.spec.ts` (le test e2e reste inchangé : il doit passer **au premier
  essai**, vérifié avec `--retries 0` 3 fois à froid) ; cocher l'Avancement ; commit d'une ligne
  (`fix(print): ...`).

**Branche B : attente du test**

- [ ] **Étape 1** : montrer l'instabilité sous la forme du test actuel (trace de la tâche 1), puis réécrire
  l'enchaînement du test autour d'un état observable : attendre la réponse de la requête avant le clic de
  changement de taille de page puis celle de la page 2 (`page.waitForResponse` sur
  `…page=2&pageSize=20`, lancée **avant** le clic, ou attente d'une ligne propre à la page 2) ; asserter ensuite
  `aria-current` = « 2 » et la présence des lignes de la page 2. Aucune attente de durée, aucun `retry`.
- [ ] **Étape 2** : vérifier que le test échoue réellement si la pagination est cassée (modification temporaire
  non commitée de `onPageChange`, puis retour arrière) : l'assertion n'est pas devenue vide.
- [ ] **Étape 3** : 3 passages à froid avec `--retries 0` verts ; cocher l'Avancement ; commit d'une ligne
  (`test(e2e): ...`).

---

### Tâche 3 : doc de la page

**Fichiers :**
- Modifier : `src/content/page-docs/platform/print/orders/detail.md` seulement si le comportement visible du dialogue
  change (branche A avec effet visible) ; sinon **sans objet** (refactor sans effet visible : ne pas changer le
  texte). La doc cite `OrderBadgesDialog.tsx` dans ses `sources` : si le fichier est modifié, la doc est « obsolète »
  au sens de `make docs-check` et doit être re-tamponnée.

- [ ] **Étape 1** : `make docs-check` ; si `platform/print/orders/detail` est obsolète, relire le paragraphe « Voir les
  badges (N) » (ligne 68) ; corriger si le comportement documenté a changé, sinon ne pas toucher au texte.
- [ ] **Étape 2** : `make generate PAGES="platform/print/orders/detail"` (jamais `all`), puis `make check-generated`.
  Ne jamais éditer à la main `sources`, `sourceHash`, `updatedAt`, ni les `*.generated.ts` (fichiers générés :
  conflit éventuel réglé par régénération).
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne (`docs(print): ...`).

---

### Tâche 4 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T=src/components/print/__tests__/OrderBadgesDialog.test.tsx` (branche A ;
  « sans objet » en branche B).
- [ ] `make coverage-diff BASE=feature/migrations-e2e` : 100 % du code modifié.
- [ ] `make check-generated` et `make migrations-check` (ce dernier : « sans objet », aucun changement de schéma).
- [ ] e2e du lot, avec le jeton e2e du superviseur : `make e2e FILE=e2e/event/print-request-detail.spec.ts`, puis le
  critère de la spec 5.2 : le test « Voir les badges (N) » ni « failed » ni « flaky » sur 3 passages à froid locaux
  (`--retries 0`) et un passage CI (la PR du lot ; 3 passages CI consécutifs si possible).
- [ ] Contrôle visuel du dialogue à 360, 1024 et 1280 px (branche A).
- [ ] Périmètre : `make devteam-perimetre LOT=pagination PLAN=docs/v4/plans/migrations-e2e/4-pagination.md BASE=origin/feature/migrations-e2e` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, cause racine (trace/échec à l'appui), branche retenue, tâches,
  commits, commandes et résultats, points à signaler.
