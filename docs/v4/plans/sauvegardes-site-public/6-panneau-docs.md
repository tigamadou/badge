# Panneau de documentation animé — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : le panneau du bouton « ? » (`PageDocPanel`) entre en glissant depuis la droite avec un fondu et sort en
glissant vers la droite avec un fondu (environ 200 ms, calque inclus) ; il n'est démonté qu'une fois la sortie
terminée ; sans animation si l'utilisateur demande `prefers-reduced-motion: reduce`. Focus piégé, Échap et fermeture
au changement de route restent ceux d'aujourd'hui. Contenu et fonctionnement du panneau inchangés.

**Architecture** : l'animation est en CSS pur (`@keyframes` et classes dans `src/app/globals.css`, durée pilotée par la
variable `--page-doc-duration`, 200 ms par défaut, coupée par `@media (prefers-reduced-motion: reduce)`). Le cadre
(`PanelFrame`) porte `data-state="open" | "closed"`. `PageDocButton` garde le panneau monté tant que la sortie n'est
pas finie : un état `present` (monté) distinct de `open` (voulu) ; le panneau reçoit `closing = present && !open` et
`onExited`. `PageDocPanel` appelle `onExited` à la fin de l'animation de sortie (`animationend`) ou, en secours, après
la durée calculée + 150 ms ; si l'animation est inexistante (`animation-name: none`, reduced motion) il démonte tout de
suite. Pendant la sortie, le panneau est inerte : pas de piège à focus, pas d'Échap, `pointer-events: none`,
`aria-hidden`. Le focus revient au bouton dès l'ordre de fermeture (comportement actuel de `close`).

**Stack** : React 19 / Next.js 16 (composants client), Tailwind CSS 4 + CSS dans `globals.css`, Vitest 4 (environnement
`node`, sans bibliothèque DOM : tests de rendu statique et de fonctions pures), Playwright (e2e et contrôle visuel).

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité ; conception en 5.3, première puce seulement : le retrait du lien « Documentation » des
menus est fait par `socle`). Plan de la mission `sauvegardes-site-public`, lot 6 sur 11.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : à créer
- **Branche** : `feature/sauvegardes-site-public-panneau-docs` · **Base** : `feature/sauvegardes-site-public` ·
  **Profil** : complet
- **Dépendances** : `socle` (lots qui doivent être fusionnés dans la base avant de démarrer : `socle` a retiré le lien
  « Documentation » des quatre menus et adapté `e2e/transverse/page-docs.spec.ts` ; ce lot repart de cette version).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ✅ terminé · Prochaine tâche : aucune

- [x] **Tâche 1** Constat des docs de page, CSS d'animation et cadre `data-state` · `feature/sauvegardes-site-public-panneau-docs`
  - [x] `make docs-check` : relever l'état avant toute modification
  - [x] Test rouge du cadre ouvert/fermé, puis `globals.css` et `PanelFrame`
- [x] **Tâche 2** Panneau : sortie, démontage, inertie pendant la sortie
  - [x] Tests rouges des fonctions pures (durée de secours, mouvement réduit) et du rendu `closing`
  - [x] Implémenter dans `PageDocPanel.tsx`
- [x] **Tâche 3** `PageDocButton` : garder le panneau monté pendant la sortie
  - [x] Test rouge du rendu, puis câblage `present` / `closing` / `onExited`
- [x] **Tâche 4** e2e du panneau et contrôle visuel
  - [x] Adapter les tests de mise en page existants à l'animation
  - [x] Nouveaux tests : entrée, sortie, mouvement réduit, focus, Échap, changement de route
  - [x] Contrôle visuel à 360, 1024 et 1280 px
- [x] **Tâche 5** Documentation (`documentation-pages.md`) et docs de page
- [x] **Tâche 6** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/components/page-docs/PageDocPanel.tsx`
- `src/components/page-docs/PageDocButton.tsx`
- `src/components/page-docs/__tests__/**`
- `src/app/globals.css`
- `e2e/transverse/page-docs.spec.ts`
- `docs/v4/features/documentation-pages.md`
- `docs/v4/plans/sauvegardes-site-public/6-panneau-docs.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `prisma/schema.prisma`, `prisma/migrations/**`, `src/lib/permissions/**` (règle commune de la mission).
- La spec et les plans des autres lots.
- `src/components/staff/StaffShell.tsx`, `src/components/admin/OrgShell.tsx`, `src/components/event/EventShell.tsx`,
  `src/app/account/layout.tsx` (rendent `PageDocButton` ; `socle` puis `maintenance` les modifient).
- `src/components/page-docs/DocBody.tsx`, `DocArticle.tsx`, `DocsIndex.tsx`, `docs-session.ts`, `src/lib/page-docs/**`
  (dont `__tests__/fixtures`), `scripts/page-docs/**`.
- `src/content/page-docs/**` : les docs de page et les fichiers `*.generated.ts` (régénérés par `make generate`,
  jamais édités à la main). Aucune doc de page n'est attendue dans ce lot (voir tâche 1) ; si le constat de la tâche 1
  en désigne une, la signaler dans l'issue plutôt que de la modifier hors périmètre.
- `src/test/factories.ts`, `e2e/helpers/db.ts`, `e2e/helpers/auth.ts`.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `badge_panneau_docs_test` (jamais une base de dev) ;
aucun mock de la base ni de Prisma ; fabriques `src/test/factories.ts` pour les données e2e (`createTestOrgWithOwner`…) ;
ne jamais modifier le code de production pour faire passer un test (s'arrêter et le signaler) ; couverture 100 % sur
`src/lib/**` et `src/app/api/**` (non touchés ici ; le code de ce lot est du composant client, couvert par les tests de
rendu et l'e2e) ; e2e avec fixtures préfixées et nettoyées. Au minimum : pas de `retry`, de `waitForTimeout`, de délai
fixe ni de `toPass` élargi pour masquer une instabilité (l'e2e stabilise l'animation par la variable CSS et attend
`getAnimations()`, jamais un délai) ; toutes les commandes passent par `make`. Rien ne se déploie. Vitest tourne en
environnement `node` sans bibliothèque DOM : ne pas ajouter de dépendance ; la logique à tester isolément est extraite en
fonctions pures exportées. Français avec accents dans l'UI et la doc ; commentaires de code en français, seulement pour
le *pourquoi*.

## Points de revue

1. Entrée et sortie : glissement horizontal depuis / vers la droite **et** fondu, panneau **et** calque (`bg-black/30`),
   environ 200 ms ; le panneau n'est retiré du DOM qu'après la sortie.
2. `prefers-reduced-motion: reduce` : aucune animation (CSS `animation: none`) et démontage immédiat, sans attendre un
   `animationend` qui ne viendra pas.
3. Pendant la sortie : Échap sans effet, le piège à focus ne ramène pas le focus dans le panneau (le focus est déjà
   sur le bouton), le calque ne capte plus les clics, `aria-hidden="true"`. Rouvrir pendant la sortie annule le
   démontage et refocalise le bouton de fermeture.
4. Fermeture au changement de route : le panneau se ferme (avec sa sortie) quand le chemin change ; la logique
   `openPath` / `gonePath` de `PageDocButton` est inchangée, de même que le focus rendu au bouton par `close`.
5. Aucune modification du contenu, du chargement (`fetch /api/page-docs`), des états chargement / erreur / prêt, ni de
   la largeur du panneau (plein écran sous `sm`, `sm:max-w-md`, `lg:max-w-lg`).
6. Docs de page : voir la tâche 1 et la tâche 5 (aucune doc de page ne dépend de `PageDocPanel` ; ne jamais
   `PAGES=all`).

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px.

---

### Tâche 1 : constat des docs de page, CSS d'animation et cadre `data-state`

**Fichiers :**
- Modifier : `src/app/globals.css`, `src/components/page-docs/PageDocPanel.tsx` (`PanelFrame` seulement).
- Test : `src/components/page-docs/__tests__/PageDocButton.test.tsx` (bloc « panneau », à côté du test du cadre).

**Interfaces :**
- Consomme : `PanelFrame({ title, onClose, children, panelRef?, closeRef? })` actuel.
- Produit : `PanelFrame` accepte `closing?: boolean` (défaut `false`). Le conteneur racine porte
  `data-state="open"` ou `"closed"`, et `aria-hidden="true"` + `pointer-events-none` quand `closing` ; le calque
  porte la classe `page-doc-overlay`, la boîte `page-doc-drawer`. `globals.css` définit :
  - `:root { --page-doc-duration: 200ms; }` (durée unique, surchargée seulement par l'e2e) ;
  - `@keyframes page-doc-overlay-in` / `-out` (opacité 0↔1) et `page-doc-drawer-in` / `-out`
    (`translateX(100%)` + opacité 0 ↔ `translateX(0)` + opacité 1) ;
  - `[data-state="open"] > .page-doc-overlay` et `> .page-doc-drawer` : animation d'entrée, durée
    `var(--page-doc-duration)`, `ease-out` ; `[data-state="closed"] …` : animation de sortie, `ease-in`,
    `animation-fill-mode: forwards` (le panneau ne réapparaît pas entre la fin de l'animation et le démontage) ;
  - `@media (prefers-reduced-motion: reduce) { .page-doc-overlay, .page-doc-drawer { animation: none !important; } }`.

- [ ] **Étape 1** : relever l'état des docs de page. `make docs-check` ; noter dans `> Reprise :` la liste exacte des
  docs « obsolètes » **avant** toute modification (référence : elle ne doit pas changer par la suite, hors effets
  de `socle` déjà fusionné). Constat fait au moment de la rédaction du plan, à reconfirmer : aucune doc de
  `src/content/page-docs/**` ne liste `src/components/page-docs/PageDocPanel.tsx` ni `PageDocButton.tsx` dans ses
  `sources` (`grep -rl` sans résultat). Raison : `scripts/page-docs/sources.ts` ne remonte que la page et ses
  imports (3 niveaux, `.ts`/`.tsx` sous `src/app` et `src/components`) ; `PageDocButton` n'est importé que par les
  quatre gabarits d'espace (`StaffShell`, `OrgShell`, `EventShell`, `src/app/account/layout.tsx`), eux-mêmes importés
  par des `layout.tsx` et non par des `page.tsx`, et les pages `…/docs/**` sont exclues de la découverte. De plus
  `src/app/globals.css` n'est pas un `.ts`/`.tsx` : jamais haché. Conclusion attendue : **aucune doc ne devient
  obsolète** ; la confirmation est le diff vide de `make docs-check` à la tâche 5 et à la tâche 6.
- [ ] **Étape 2** : écrire le test, le voir échouer. Dans `PageDocButton.test.tsx`, étendre le test du cadre (rendu
  statique de `PanelFrame`) : par défaut `data-state="open"`, classes `page-doc-overlay` et `page-doc-drawer`, pas de
  `aria-hidden` sur la racine ; avec `closing` : `data-state="closed"`, `aria-hidden="true"`, `pointer-events-none`.
  Les assertions existantes (rôle `dialog`, `aria-modal`, `w-full`, `sm:max-w-md`, « Fermer l'aide ») restent
  inchangées. `make test-cible T="src/components/page-docs/__tests__/PageDocButton.test.tsx"` : rouge.
- [ ] **Étape 3** : implémenter `globals.css` (bloc dédié et commenté « Panneau de documentation », placé après les
  tokens) et la prop `closing` de `PanelFrame`.
- [ ] **Étape 4** : relancer le test (vert) ; cocher l'Avancement ; commit d'une ligne
  (`feat(page-docs): animations du panneau de documentation et etat ouvert/ferme`).

---

### Tâche 2 : panneau, sortie, démontage, inertie pendant la sortie

**Fichiers :**
- Modifier : `src/components/page-docs/PageDocPanel.tsx`.
- Test : `src/components/page-docs/__tests__/PageDocButton.test.tsx` (ou un fichier voisin
  `PageDocPanel.test.tsx` dans le même dossier).

**Interfaces :**
- Consomme : `PanelFrame` avec `closing` (tâche 1).
- Produit :
  - `PageDocPanel` accepte `closing?: boolean` et `onExited?: () => void` en plus de ses props actuelles
    (`title`, `state`, `onClose`, `onRetry`) ; sans ces props le comportement est celui d'aujourd'hui.
  - `exitDelayMs(animationName: string, animationDuration: string): number | null` exportée et pure : `null` si
    `animationName` est `"none"` ou vide (pas d'animation : démonter tout de suite), sinon la plus grande durée de la
    liste `animationDuration` (valeurs `s` ou `ms`, séparées par des virgules) + 150 ms de marge ; durée illisible →
    300 ms.
  - Comportement : (a) l'effet qui focalise `closeRef` dépend de `closing` et ne focalise que si `!closing`
    (monte avec le panneau ; rouvrir pendant la sortie refocalise) ; (b) l'effet clavier (`Escape` et piège de `Tab`)
    ne s'attache pas quand `closing` ; (c) un effet sur `closing` lit `getComputedStyle` de la boîte
    (`panelRef`), appelle `exitDelayMs` : `null` → `onExited()` aussitôt ; sinon `setTimeout(onExited, délai)` de
    secours, nettoyé au retour d'`closing` à `false` ou au démontage ; (d) `onAnimationEnd` de la boîte, quand
    `closing` et `event.target === event.currentTarget`, appelle `onExited()` ; `onExited` est idempotent côté parent.

- [ ] **Étape 1** : écrire les tests, les voir échouer. Fonction pure `exitDelayMs` : `("none", "0s")` → `null` ;
  `("page-doc-drawer-out", "0.2s")` → 350 ; `("a, b", "200ms, 0.3s")` → 450 ; `("x", "abc")` → 300. Rendu statique de
  `PageDocPanel` : le module garde son garde-fou `typeof document === "undefined"` → rendu vide côté serveur, donc
  tester `PanelFrame` + `PageDocPanelContent` comme aujourd'hui et couvrir le reste par l'e2e (tâche 4). `make
  test-cible T="src/components/page-docs/__tests__"` : rouge.
- [ ] **Étape 2** : implémenter les points (a) à (d) et `exitDelayMs`. Ne pas toucher au contenu
  (`PageDocPanelContent`), à `FOCUSABLE`, ni à la logique de piège (inchangée quand `!closing`).
- [ ] **Étape 3** : tests verts ; `make typecheck` ; cocher l'Avancement ; commit d'une ligne
  (`feat(page-docs): sortie animee du panneau, demontage a la fin, inertie pendant la sortie`).

---

### Tâche 3 : `PageDocButton` garde le panneau monté pendant la sortie

**Fichiers :**
- Modifier : `src/components/page-docs/PageDocButton.tsx`.
- Test : `src/components/page-docs/__tests__/PageDocButton.test.tsx`.

**Interfaces :**
- Consomme : `PageDocPanel` avec `closing` et `onExited` (tâche 2).
- Produit : état local `present` (booléen). Pendant le rendu, `if (open && !present) setPresent(true)` (état dérivé,
  sans effet) ; `closing = present && !open` ; `onExited = useCallback(() => setPresent(false), [])`. Le panneau est
  rendu quand `present` (ou `open`) au lieu de `open` seul ; il reçoit `closing` et `onExited`. Inchangés :
  `openPath`, `gonePath`, `matchDocRoute`, le `fetch`, `close` (qui rend le focus au bouton tout de suite), `retry`,
  `aria-expanded={open}` (le bouton annonce « fermé » dès l'ordre de fermeture), titre du panneau, `null` quand la
  page n'a pas de doc. `onExited` ne doit pas démonter si le panneau a été rouvert entre-temps : `PageDocPanel` ne
  l'appelle que quand `closing` est vrai, et un `setPresent(false)` tardif après réouverture est évité par le
  nettoyage du `setTimeout` (tâche 2, point c) et par le contrôle `closing` du `onAnimationEnd`.

- [ ] **Étape 1** : écrire le test, le voir échouer. Rendu statique : bouton fermé → pas de `role="dialog"` ;
  l'export du bouton garde `aria-expanded="false"` et `aria-haspopup="dialog"` ; la page sans doc rend toujours `""`
  (tests existants verts). Si un rendu avec `present` initial est exposé par l'implémentation, vérifier
  `data-state="closed"` ; sinon l'e2e de la tâche 4 couvre le cycle complet.
- [ ] **Étape 2** : implémenter le câblage.
- [ ] **Étape 3** : `make test-cible T="src/components/page-docs/__tests__ src/components/layout/__tests__/space-shells.test.tsx src/components/event/__tests__/EventShell.test.tsx"`
  (les gabarits rendent `PageDocButton`) ; `make typecheck` ; cocher l'Avancement ; commit d'une ligne
  (`feat(page-docs): le bouton garde le panneau monte pendant l'animation de sortie`).

---

### Tâche 4 : e2e du panneau et contrôle visuel

**Fichiers :**
- Modifier : `e2e/transverse/page-docs.spec.ts` (version déjà adaptée par `socle` : relire la base avant d'éditer ;
  les tests de liste et de sections Documentation ne bougent pas).

**Interfaces :**
- Consomme : l'UI des tâches 1 à 3 ; fabriques `createTestOrgWithOwner`, `loginAs` ; sélecteurs `button « Aide sur
  cette page »`, `role=dialog`, `data-state`.
- Produit : tests stables, sans `waitForTimeout`. Aide du fichier : `slowPanel(page)` =
  `page.addStyleTag({ content: ":root{--page-doc-duration:1500ms}" })` appelée après `page.goto`, pour que les états
  intermédiaires durent assez pour être observés sans course ; `animationsDone(panel)` =
  `panel.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)))`.

- [ ] **Étape 1** : écrire les tests, les voir échouer (avant les tâches 1 à 3 ils échoueraient ; ici vérifier la
  rougeur en lançant d'abord la spec sur le code de base du lot si l'ordre le permet, sinon la preuve est le test
  de rendu statique des tâches précédentes).
  - **Adapter les tests existants** : « mise en page du panneau à N px » lit `boundingBox()` juste après le clic ;
    pendant l'entrée la boîte est décalée. Ajouter `await animationsDone(panel)` avant la mesure. Le test
    « OWNER … Échap le ferme » garde ses assertions (`toBeHidden`, `toBeFocused`) : l'attente web-first couvre la
    sortie.
  - **Entrée** : après le clic (avec `slowPanel`), le dialogue a `data-state="open"` et
    `getAnimations().map(a => a.animationName)` contient `page-doc-drawer-in` ; le calque (`.page-doc-overlay`)
    porte `page-doc-overlay-in`.
  - **Sortie et démontage** : après Échap, le bouton « ? » a le focus aussitôt ; le dialogue est encore dans le DOM
    avec `data-state="closed"`, `aria-hidden="true"`, animations `page-doc-drawer-out` et `page-doc-overlay-out` ; il
    disparaît ensuite (`toHaveCount(0)`). Pendant la sortie, `Tab` ne ramène pas le focus dans le panneau
    (`panel.locator(":focus")` à 0) et un second Échap est sans effet ; un clic sur le calque ne fait rien.
  - **Fermeture par la croix et par le calque** : même cycle (sortie puis démontage).
  - **Rouvrir pendant la sortie** : clic sur le bouton « ? » pendant la sortie → `data-state="open"`, le bouton
    « Fermer l'aide » a le focus, le panneau reste.
  - **Mouvement réduit** : `page.emulateMedia({ reducedMotion: "reduce" })` avant `goto` ; après le clic, le
    dialogue est visible et son `getComputedStyle(...).animationName` vaut `none` ; Échap → le dialogue est démonté
    sans délai observable (`toHaveCount(0)`), même avec `slowPanel`.
  - **Focus piégé** (inchangé) : `Tab` / `Maj+Tab` bouclent dans le panneau ouvert, panneau entièrement entré.
  - **Changement de route** : depuis une page documentée, naviguer côté client vers une autre page de l'espace par
    un lien du menu, ouvrir le panneau, puis `page.goBack()` : le panneau se ferme (sortie puis démontage) et ne
    reste pas ouvert sur la page précédente. (Un `goto` complet ne prouve rien : il recharge la page.)
  - **Contrôle visuel** (étape 3) : un test par largeur 360, 1024, 1280 qui, avec `slowPanel`, joint à
    `testInfo` des captures (`page.screenshot` en pièce jointe) : milieu d'entrée, ouvert, milieu de sortie.
- [ ] **Étape 2** : ajuster le code des tâches 1 à 3 seulement si un test révèle un vrai défaut de comportement
  (jamais d'assouplissement du test pour le faire passer).
- [ ] **Étape 3** : `make e2e-fixtures` puis `make e2e FILE="e2e/transverse/page-docs.spec.ts"` (jeton e2e du
  superviseur), plusieurs fois, dont une à froid ; tout vert sans `retry`. Lire les captures jointes (outil de
  lecture d'images) : glissement et fondu visibles à mi-parcours, plein écran à 360 px, panneau calé à droite à 1024
  et 1280 px, aucun défilement horizontal. Noter le constat dans `> Reprise :`.
- [ ] **Étape 4** : cocher l'Avancement ; commit d'une ligne (`test(page-docs): e2e de l'animation du panneau`).

---

### Tâche 5 : documentation

**Fichiers :**
- Modifier : `docs/v4/features/documentation-pages.md` (section « Interface », puce « Bouton « ? » ») ;
  régénérés éventuels : `src/content/page-docs/index.generated.ts`, `manifest.generated.ts` par la commande, jamais à
  la main.

**Interfaces :**
- Consomme : le comportement final. Produit : doc de fonctionnalité à jour.

- [ ] **Étape 1** : mettre à jour la puce du panneau : ouverture en glissement depuis la droite avec fondu, sortie
  symétrique d'environ 200 ms (calque compris), démontage à la fin de la sortie, sans animation sous
  `prefers-reduced-motion`, focus rendu au bouton dès la fermeture ; indiquer que le lien « Documentation » des menus
  n'existe plus (fait par `socle`) et que l'accès à `…/docs` passe par « Toute la documentation ». Ne pas réécrire le
  reste du fichier.
- [ ] **Étape 2** : docs de page. `make docs-check` ; comparer à la liste de référence de la tâche 1. **Résultat
  attendu : aucune doc nouvellement obsolète** (aucune doc de page n'a `PageDocPanel`, `PageDocButton` ni
  `globals.css` dans ses `sources`). Si une doc apparaît nouvellement obsolète à cause de ce lot : lire sa page et le
  nouveau panneau, vérifier que le texte reste exact (le panneau n'est pas décrit par les docs de page, qui
  décrivent leur écran), puis re-tamponner **ses seuls identifiants** : `make generate PAGES="<id1> <id2>"`, puis
  `make check-generated`. **Jamais `PAGES=all`**, et ne pas tamponner une doc déjà obsolète dans la liste de
  référence (elle n'est pas de ce lot) ; ces fichiers étant hors de la liste exclusive, le signaler dans l'issue
  avant de les modifier.
- [ ] **Étape 3** : cocher l'Avancement ; commit d'une ligne
  (`docs(page-docs): animation du panneau de documentation`).

---

### Tâche 6 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` (inclut `docs-check`) et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/components/page-docs/__tests__ src/components/layout/__tests__/space-shells.test.tsx src/components/event/__tests__/EventShell.test.tsx"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié de `src/lib/**` et
  `src/app/api/**` (aucun fichier concerné : sortie sans objet attendue pour la couverture ; les tests sélectionnés
  passent).
- [ ] `make check-generated` : vert, **sans** `PAGES=all` ; `make migrations-check` : sans objet (pas de schéma).
- [ ] e2e du lot : `make e2e-fixtures` puis `make e2e FILE="e2e/transverse/page-docs.spec.ts"` plusieurs fois, dont à
  froid, avec le jeton e2e du superviseur ; vert sans retry. `make e2e-cible BASE=feature/sauvegardes-site-public` pour
  la sélection de la CI.
- [ ] Contrôle visuel à 360, 1024 et 1280 px fait et consigné (tâche 4, étape 3).
- [ ] Périmètre : `make devteam-perimetre LOT=panneau-docs PLAN=docs/v4/plans/sauvegardes-site-public/6-panneau-docs.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire
  disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats (dont l'état de
  `make docs-check` avant / après), points à signaler.
