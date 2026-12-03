# Recadrage : cause et correctif de `images-badge.spec.ts:90` — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : établir pourquoi « Recadrer l'image existante leve le blocage sans renvoyer de fichier »
(`e2e/event/images-badge.spec.ts:90`) échoue en CI aux deux essais (le logo reste 1:1, `Math.abs(w/h - 3)` reçu 2) et
le corriger là où se trouve la cause : l'application, ou l'attente du test. Le correctif n'est pas décidé d'avance.

**Architecture** : tâche 1 = diagnostic (reproduction à froid en local avec trace, puis trace CI archivée par
`traces-ci`) qui tranche entre deux branches. Tâche 2 = branche A (défaut de l'app : test qui le reproduit, puis
correctif) ou branche B (le test attend un état observable). Tâche 3 = doc de page si l'UI change. Pistes non
confirmées : « Enregistrer » cliqué avant la fin de l'envoi de l'image recadrée. `confirmCrop` ne fait que cliquer
« Valider le cadrage » ; `cropToBlob` est asynchrone (`ImageCropper.tsx`), et `imageBusy` de `EventSettingsForm.tsx`
ne passe à vrai qu'au début de `send`, appelé par `onCropped` après la résolution de `cropToBlob`. Entre le clic et
ce moment, « Enregistrer » est actif et l'enregistrement part avec l'ancienne clé. Autre piste : échec de
`cropToBlob` ou de l'envoi (toast d'erreur).

**Stack** : Next.js 16 / React 19, Vitest 4 (composant `ImageCropper`), Playwright (e2e), Prisma/MySQL (base de test).

**Spec** : `docs/v4/specs/2026-12-03-45-v4-migrations-prisma-et-e2e-stables.md` (section « Organisation du travail » ;
elle fait autorité). Plan de la mission `migrations-e2e`, lot 3 sur 7.

## Signalements au coordinateur

- Les fichiers exclusifs sont ceux de la spec 9.2. Si le correctif de la branche A exige un autre fichier (route
  `src/app/api/**/images`, `src/lib/**`), il n'est pas inclus : s'arrêter et le signaler.
- Un seul sous-ensemble (pas de scission à proposer).
- `e2e/helpers/images-2a.ts` n'est pas lu par d'autres lots d'après la spec ; à confirmer au lancement.

## Exécution

- **Mission** : `migrations-e2e` · **Issue** : à renseigner par le superviseur
- **Branche** : `feature/migrations-e2e-recadrage` · **Base** : `feature/migrations-e2e` · **Profil** : complet
- **Dépendances** : `traces-ci` (lot 1 ; traces Playwright archivées en CI) (lots qui doivent être fusionnés dans la
  base avant de démarrer).
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 1

- [x] **Tâche 1** Diagnostic : reproduction à froid avec trace, puis trace CI · `feature/migrations-e2e-recadrage`
  - [x] Reproduire en local à froid (app redémarrée, pas de compilation préalable) avec trace
  - [x] Récupérer et lire la trace CI de `images-badge.spec.ts:90`
  - [x] Consigner la cause et la branche retenue (A ou B) dans `> Reprise :`
- [x] **Tâche 2** Correctif selon la branche retenue
  - [-] Branche A (défaut de l'app) : test qui reproduit, puis correctif (abandonnée : l app est correcte, le clic est perdu côté test)
  - [x] Branche B (attente du test) : attente d'un état observable
- [-] **Tâche 3** Documentation de la page Paramètres (si l'UI ou le comportement visible change) (sans objet : branche B, UI inchangée)
- [ ] **Tâche 4** Vérification du lot

> Reprise : cause (trace CI du run 47196269569, essai 1) : « Enregistrer » est actif sous la fenêtre de cadrage ; Playwright valide « visible, actif, stable » (t=269411) alors que la fenêtre est encore ouverte, puis la fenêtre se ferme et le formulaire passe en envoi (POST upload à t=269415, bouton inactif) avant le test de cible du clic (t=269421) : le clic tombe sur un bouton inactif, aucun PATCH de l évènement n est émis, le logo reste 1:1. L app est correcte (aucun clic utilisateur possible sous le calque). Branche B : confirmCrop attend la fermeture du dialogue ; la spec attend la fin de l envoi puis « Enregistrer » actif.

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `e2e/event/images-badge.spec.ts`
- `e2e/helpers/images-2a.ts`
- `src/components/event/EventSettingsForm.tsx`
- `src/components/ui/ImageCropper.tsx`
- `src/components/ui/__tests__/ImageCropper.test.tsx`
- `src/content/page-docs/event/settings.md`
- `docs/v4/plans/migrations-e2e/3-recadrage.md` (ce plan : Avancement)

## Fichiers en lecture seule

- `prisma/schema.prisma`, la spec, les plans des autres lots.
- `playwright.config.ts` et `.github/workflows/ci.yml` (lot `traces-ci`) ; leur modification, par exemple pour
  obtenir plus de traces, se demande au coordinateur.
- `src/content/page-docs/*.generated.ts` (régénérés par `make generate`, jamais édités).
- `src/app/api/**`, `src/lib/**` (route d'envoi d'image, `postImage`) : lus pour le diagnostic ; une cause là-bas se
  signale.
- Autres helpers et fabriques e2e (`e2e/helpers/db.ts`, `src/test/factories.ts`).

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de test de `.claude/devteam.projet.md` et `CLAUDE.md` : base `badge_recadrage_test` (jamais une base de dev) ;
aucun mock de la base ni de Prisma ; fabriques `src/test/factories.ts` ; ne jamais modifier le code de production pour
faire passer un test ; couverture 100 % de `src/lib/**` et `src/app/api/**` (non touchés ici) ; e2e avec fixtures
préfixées et nettoyées. Au minimum : couverture de 100 % du code modifié ; **pas de `retry`, de `waitForTimeout`, de
délai fixe ni de `toPass` élargi pour masquer l'instabilité** (le `toPass` existant sur la base ne devient pas un
correctif) ; toutes les commandes passent par `make`. Rien ne se déploie. Doc de page tenue à jour avec
`make generate PAGES="event/settings"` puis `make check-generated`. Français avec accents dans l'UI et la doc.

## Points de revue

1. La cause est démontrée (trace, capture, ou test rouge avant correctif), pas supposée ; elle est écrite dans le
   commit ou dans l'Avancement.
2. Branche A : le correctif tient dans l'app (« Enregistrer » inactif ou en attente pendant tout le recadrage
   et l'envoi, y compris entre le clic sur « Valider le cadrage » et le début de l'envoi) et un test le reproduit
   avant correctif.
3. Branche B : le test attend un état observable (bouton « Enregistrer » à nouveau actif après disparition du
   dialogue, image affichée remplacée, requête d'envoi terminée), jamais un délai ; l'app n'est pas touchée.
4. Le helper `confirmCrop` ne devient pas un contournement : si son attente change, elle bénéficie aux autres specs qui
   l'utilisent (vérifier par recherche).
5. Aucune modification du comportement visible non documentée.

Pour toute UI : un test e2e **et** un contrôle visuel à 360, 1024 et 1280 px (le dialogue de cadrage est déjà couvert à
375, 1024 et 1280 par le dernier test du fichier ; le contrôle visuel est requis seulement si l'UI change).

---

### Tâche 1 : Diagnostic (reproduction à froid avec trace, puis trace CI)

**Fichiers :**
- Créer : aucun (notes dans `> Reprise :` de ce plan).
- Modifier : aucun (instrumentation temporaire non commitée tolérée, annulée avant la fin de la tâche).
- Test : `e2e/event/images-badge.spec.ts` (test « Recadrer l'image existante… », ligne 90).

**Interfaces :**
- Consomme : traces Playwright archivées en CI par `traces-ci` (artefact du job `e2e` ; `trace: "retain-on-failure"`,
  `retries: 1` dans `playwright.config.ts`) ; `gh run download` ou l'artefact de la PR du lot.
- Produit : une cause nommée et la branche A ou B, consignées dans le plan.

- [ ] **Étape 1** : reproduction à froid. Redémarrer le conteneur `app` du worktree (`make dev-down` puis `make dev`
  équivalent agent, ou redémarrage du seul service) pour avoir un serveur non compilé, puis
  `make e2e FILE="e2e/event/images-badge.spec.ts"` plusieurs fois à froid ; garder la trace du premier échec
  (`test-results/`). Noter combien d'essais échouent à froid et à chaud (constat connu : 4/4 verts à chaud, un échec
  une fois à froid).
- [ ] **Étape 2** : lire la trace locale : ordre des événements après le clic sur « Valider le cadrage » (rendu du
  bouton « Enregistrer » encore actif ? requêtes `POST …/images` ; requête d'enregistrement de l'évènement avec
  quelle clé de logo ? toast d'erreur éventuel ; erreur console de `cropToBlob`).
- [ ] **Étape 3** : lire la trace CI du même test (artefact des deux essais). Comparer : « Enregistrer » parti avant
  la fin de l'envoi, ou envoi échoué (statut, toast), ou recadrage échoué (`cropToBlob`).
- [ ] **Étape 4** : conclure par écrit : branche A (l'app laisse « Enregistrer » partir avant l'envoi, ou échoue
  réellement) ou B (comportement correct, le test n'attend pas la fin). Si les traces ne suffisent pas, s'arrêter et
  le signaler (pas de correctif à l'aveugle, pas de retry).
- [ ] **Étape 5** : cocher l'Avancement ; commit d'une ligne seulement s'il y a un changement à garder (sinon rien).

---

### Tâche 2 : Correctif selon la branche

**Fichiers :**
- Modifier (A) : `src/components/event/EventSettingsForm.tsx`, `src/components/ui/ImageCropper.tsx`.
- Modifier (B) : `e2e/event/images-badge.spec.ts`, `e2e/helpers/images-2a.ts`.
- Test : (A) `src/components/ui/__tests__/ImageCropper.test.tsx` et `e2e/event/images-badge.spec.ts` ; (B) la spec.

**Interfaces :**
- Consomme : la cause de la tâche 1 ; `onConfirm(blob)` de `ImageCropper`, `onBusyChange` / `imageBusy` de
  `EventSettingsForm`.
- Produit : (A) « Enregistrer » inactif dès la validation du cadrage jusqu'à la fin de l'envoi (par exemple le
  cropper signale son occupation au parent via `onBusyChange` pendant `cropToBlob`, ou le parent passe en occupé avant
  l'appel asynchrone), signature des composants inchangée hors ajout facultatif d'une prop ; (B) `confirmCrop`
  (ou l'étape du test) attend l'état observable de fin d'envoi avant « Enregistrer ».

**Branche A : défaut de l'app**
- [ ] **Étape A1** : écrire le test qui reproduit le défaut et le voir échouer. Test de composant dans
  `ImageCropper.test.tsx` (le cropper signale l'occupation avant et pendant `cropToBlob`) et/ou e2e qui ralentit
  l'envoi d'image de façon déterministe (interception de requête `page.route` retardant la réponse, sans délai fixe
  de test) puis clique « Enregistrer » directement après « Valider le cadrage » : doit échouer avant correctif.
- [ ] **Étape A2** : corriger dans `EventSettingsForm.tsx` / `ImageCropper.tsx` (sans mock de la base, sans
  changement de route d'API).
- [ ] **Étape A3** : relancer le test de A1 (vert), puis `make test-cible T="src/components/ui/__tests__/ImageCropper.test.tsx"`
  et `make e2e FILE="e2e/event/images-badge.spec.ts"` ; cocher l'Avancement ; commit d'une ligne.

**Branche B : attente du test**
- [ ] **Étape B1** : prouver que le test, tel qu'écrit, est instable : rejouer à froid, ou avec la même
  interception de requête retardée, et voir le test échouer avant correction.
- [ ] **Étape B2** : dans la spec ou `confirmCrop`, après « Valider le cadrage », attendre un état observable
  (dialogue fermé, puis « Enregistrer » actif, ou réponse de l'envoi d'image), puis cliquer « Enregistrer ». Aucune
  attente fixe.
- [ ] **Étape B3** : relancer le test (vert, y compris avec l'interception retardée), les autres specs utilisant
  `confirmCrop` (`rg confirmCrop e2e`) ; cocher l'Avancement ; commit d'une ligne.

*(Ne garder qu'une branche ; l'autre est marquée abandonnée `[-]` dans l'Avancement avec la raison.)*

---

### Tâche 3 : Documentation de la page Paramètres

**Fichiers :**
- Modifier : `src/content/page-docs/event/settings.md` (seulement si le comportement visible change : branche A, par
  exemple « Enregistrer » inactif pendant le recadrage et l'envoi ; branche B : sans objet, ne pas re-tamponner pour
  rien).
- Régénérés : `src/content/page-docs/index.generated.ts`, `manifest.generated.ts` par la commande, jamais à la main.

**Interfaces :**
- Consomme : l'UI de la tâche 2. Produit : doc à jour avec les libellés exacts (« Recadrer », « Valider le cadrage »,
  « Enregistrer »).

- [ ] **Étape 1** : `make docs-check` : relever l'état de la doc.
- [ ] **Étape 2** : (branche A) corriger le corps de la doc, sans toucher `sources`, `sourceHash`, `updatedAt`.
- [ ] **Étape 3** : `make generate PAGES="event/settings"` (jamais `all`), puis `make check-generated` vert ; cocher
  l'Avancement ; commit d'une ligne.

---

### Tâche 4 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/components/ui/__tests__/ImageCropper.test.tsx"`.
- [ ] `make coverage-diff BASE=feature/migrations-e2e` : 100 % du code modifié.
- [ ] `make check-generated` et `make migrations-check`.
- [ ] e2e du lot : `make e2e-fixtures` puis `make e2e FILE="e2e/event/images-badge.spec.ts"` plusieurs fois, dont à
  froid (serveur redémarré), avec le jeton e2e du superviseur ; tous verts sans retry.
- [ ] Contrôle visuel du dialogue de cadrage à 360, 1024 et 1280 px si l'UI a changé.
- [ ] Périmètre : `make devteam-perimetre LOT=recadrage PLAN=docs/v4/plans/migrations-e2e/3-recadrage.md BASE=origin/feature/migrations-e2e` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire
  disparaître).
- [ ] Après fusion, la CI de la PR du lot : le test passe sans l'essai de reprise (consulter `retries` dans le
  rapport).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, cause établie, branche retenue, tâches, commits, commandes et
  résultats, points à signaler.
