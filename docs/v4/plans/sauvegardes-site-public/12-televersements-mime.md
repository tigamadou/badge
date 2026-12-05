# Téléversements : détection du type par octets de tête (lot televersements-mime) — Plan d'implémentation

> **Pour les agents d'exécution** : exécuter tâche par tâche, tests d'abord. Les étapes utilisent la syntaxe à cases
> `- [ ]`.

**Objectif** : aucun téléversement n'est accepté ou stocké sous le type annoncé par le client (`file.type`). Le type
réel est détecté par les octets de tête (JPEG, PNG, WebP, PDF), sur les 6 routes d'upload et sur l'image de partage de
`pages-seo`. Mineurs de #98 inclus : contrôle des 5 Mo avant lecture du fichier, `nosniff` et journalisation sur
`og-image`.

**Architecture** : un helper pur `src/lib/upload-sniff.ts` (`sniffMime(buffer)` puis `resolveUploadMime(buffer, declared,
kind)`) ; il retourne le type détecté s'il est autorisé pour le `kind` (`isAllowedMime` de `storage.ts`) **et** égal au
type annoncé, sinon `null` (réponse `BAD_TYPE` 415 existante). Les routes lisent le fichier après le contrôle de taille
(`file.size`), détectent, puis stockent avec le type détecté. Aucun changement de contrat de réponse.

**Stack** : Next.js 16 (route handlers), TypeScript 5, Vitest 4, MySQL 8 (tests d'intégration, base `_test`).

**Spec** : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section « Organisation du
travail » ; elle fait autorité). Plan de la mission `sauvegardes-site-public`, lot 12 (correctif, issue #106).

## Signalements au coordinateur

- **Chemin de l'issue** : #106 cite `src/lib/site-public/admin.ts:81` ; le fichier réel est
  `src/lib/site-pages/admin.ts` (lot `pages-seo`, `setSitePageImage`). Il n'existe pas sur la branche de mission tant
  que `pages-seo` (#98) n'est pas fusionné : **ce lot démarre après cette fusion**.
- **Défaut antérieur à la mission** pour les 6 routes ; les fichiers de `pages-seo` sont repris ici car ce lot les
  possède une fois `pages-seo` fusionné (aucun autre lot actif ne les touche).
- **Pas de scission** : helper → routes → `pages-seo` forment une chaîne ; les routes sont en miroir mais partagent le
  helper et la même vérification.
- Aucune dépendance npm ajoutée (signatures lues à la main : `FF D8 FF`, `89 50 4E 47 0D 0A 1A 0A`, `RIFF....WEBP`,
  `%PDF-`).
- Les tests existants qui téléversent des octets factices avec `image/png` devront utiliser de vrais octets de tête
  (helper de test nouveau) ; ce n'est pas une modification du code de production.

## Exécution

- **Mission** : `sauvegardes-site-public` · **Issue** : #106
- **Branche** : `feature/sauvegardes-site-public-televersements-mime` · **Base** : `feature/sauvegardes-site-public` ·
  **Profil** : complet
- **Dépendances** : `pages-seo` (#98 : `src/lib/site-pages/**`, routes `api/platform/pages/**` et
  `api/public/site-pages/**`), fusionné dans la base avant de démarrer.
- Toutes les commandes `make` se lancent dans le worktree du lot.
- En exécution automatisée, un commit par tâche est autorisé sur la branche du lot ; message d'une ligne, au format
  Conventional Commits de la convention du projet, sans numéro d'issue, sans trailer, **jamais de mention de
  co-auteur IA**. Sinon, aucun commit sans demande explicite. Jamais de commit sur la branche d'intégration ni sur une
  branche protégée, jamais de `--force`, jamais de `--no-verify`.

## Avancement

Statut : ⬜ à faire · Prochaine tâche : 4

- [x] **Tâche 1** Helper de détection par octets de tête · `feature/sauvegardes-site-public-televersements-mime`
  - [x] Test du helper, puis `src/lib/upload-sniff.ts`
  - [x] Helper de test `src/test/upload-bytes.ts` (vrais octets de tête par type)
- [x] **Tâche 2** Routes d'upload publique, compte et plateforme
  - [x] `api/upload`, `api/account/upload`, `api/platform/upload`
- [x] **Tâche 3** Routes d'upload organisation, évènement et demandes d'impression
  - [x] `org/[orgId]/upload`, `org/[orgId]/events/[eventId]/upload`, `print-requests/upload`
- [ ] **Tâche 4** Image de partage `pages-seo` et mineurs de #98
  - [ ] `setSitePageImage`, route `image`, route publique `og-image`
- [ ] **Tâche 5** Vérification du lot

> Reprise : (vide)

Statuts : ⬜ à faire · 🟡 en cours · ✅ terminé. Cocher une case **seulement après tests verts**. Interruption en cours
de tâche : cocher ce qui est fini et noter ici `> Reprise :` l'étape en cours, les fichiers touchés et la prochaine
étape.

## Fichiers du lot (exclusifs)

- `src/lib/upload-sniff.ts` [nouveau]
- `src/lib/__tests__/upload-sniff.test.ts` [nouveau]
- `src/test/upload-bytes.ts` [nouveau]
- `src/app/api/upload/route.ts`
- `src/app/api/account/upload/route.ts`
- `src/app/api/platform/upload/route.ts`
- `src/app/api/org/[orgId]/upload/route.ts`
- `src/app/api/org/[orgId]/events/[eventId]/upload/route.ts`
- `src/app/api/org/[orgId]/events/[eventId]/print-requests/upload/route.ts`
- `src/app/api/__tests__/upload.test.ts`
- `src/app/api/account/upload/__tests__/**`
- `src/app/api/platform/upload/__tests__/**`
- `src/app/api/org/[orgId]/upload/__tests__/**`
- `src/app/api/org/[orgId]/events/[eventId]/upload/__tests__/**`
- `src/app/api/org/[orgId]/events/[eventId]/print-requests/upload/__tests__/**`
- `src/lib/site-pages/admin.ts` (`setSitePageImage`)
- `src/lib/site-pages/__tests__/admin.test.ts`
- `src/app/api/platform/pages/[key]/image/route.ts`
- `src/app/api/platform/pages/__tests__/route.test.ts`
- `src/app/api/public/site-pages/[key]/og-image/route.ts`
- `src/app/api/public/site-pages/__tests__/og-image.test.ts`
- `docs/v4/plans/sauvegardes-site-public/12-televersements-mime.md` (ce plan : Avancement)

## Fichiers en lecture seule

`src/lib/storage.ts` (`isAllowedMime`, `MAX_UPLOAD_BYTES`, `uploadFile`), `src/lib/activity-log.ts`,
`src/test/factories.ts`, `src/test-setup.ts`, `src/lib/site-pages/http.ts`, `src/lib/with-staff-auth.ts`, e2e existants
(`e2e/**`). Un e2e qui téléverse des octets factices et casse : le signaler dans l'issue, ne pas le modifier.

Besoin d'y toucher → **s'arrêter et le signaler dans l'issue** (jamais de modification de ces fichiers depuis ce
lot).

## Contraintes globales

Règles de `.claude/devteam.projet.md` et `CLAUDE.md` (« Règles de test ») : base de test `_test` uniquement ; aucun mock
de la base ni de Prisma (seuls session NextAuth, SMTP, renderer, S3 externe se mockent) ; données par fabriques
(`src/test/factories.ts`) ; ne jamais modifier le code de production pour faire passer un test (s'arrêter et le
signaler) ; couverture de 100 % du code modifié (`src/lib/**`, `src/app/api/**`) ; pas de `retry` ni de contournement ;
toutes les commandes passent par `make`. Commentaires en français, identifiants en anglais, commits ASCII.

## Points de revue

1. Le type stocké et renvoyé est toujours le type **détecté**, jamais `file.type` ; un type annoncé différent du type
   détecté est refusé en `BAD_TYPE` 415 (cas : PNG annoncé `image/jpeg`, HTML annoncé `image/png`, octets vides).
2. WebP : signature complète `RIFF` (0-3) + `WEBP` (8-11), pas seulement `RIFF` (un WAV/AVI ne passe pas).
3. Photo (`kind: "photo"`) n'accepte jamais le PDF ; document accepte PDF + images (mêmes ensembles que `storage.ts`).
4. Contrôle des 5 Mo sur `file.size` **avant** `arrayBuffer()` partout (413 `TOO_LARGE`), plus le contrôle sur le tampon
   dans `setSitePageImage` (défense en profondeur).
5. `og-image` : `X-Content-Type-Options: nosniff` et type servi cohérent avec le type détecté/stocké ; erreur de lecture
   du stockage journalisée (`console.error` ou helper de log du projet, sans la clé de stockage dans la réponse).
6. Aucun changement de forme des réponses existantes (codes `BAD_TYPE`, `TOO_LARGE`, `NO_FILE`).

---

### Tâche 1 : helper de détection par octets de tête

**Fichiers :**
- Créer : `src/lib/upload-sniff.ts`, `src/lib/__tests__/upload-sniff.test.ts`, `src/test/upload-bytes.ts`

**Interfaces :**
- Consomme : `isAllowedMime(mime, kind)` et `UploadKind` de `src/lib/storage.ts`.
- Produit : `sniffMime(buf: Buffer): "image/jpeg" | "image/png" | "image/webp" | "application/pdf" | null` ;
  `resolveUploadMime(buf: Buffer, declared: string, kind: UploadKind): string | null` ; côté tests
  `sampleBytes(mime)` (vrais octets de tête minimaux valides pour chaque type) dans `src/test/upload-bytes.ts`.

- [ ] **Étape 1** : écrire le test (chaque type, tampon vide ou trop court, HTML déguisé, RIFF non WebP, PDF refusé en
  `photo`, type annoncé différent), le voir échouer.
- [ ] **Étape 2** : implémenter le helper et `sampleBytes`.
- [ ] **Étape 3** : relancer (`make test-cible T=src/lib/__tests__/upload-sniff.test.ts`), tout vert ; cocher
  l'Avancement ; commit d'une ligne.

---

### Tâche 2 : routes d'upload publique, compte et plateforme

**Fichiers :**
- Modifier : `src/app/api/upload/route.ts`, `src/app/api/account/upload/route.ts`, `src/app/api/platform/upload/route.ts`
- Test : `src/app/api/__tests__/upload.test.ts`, `src/app/api/account/upload/__tests__/route.test.ts`,
  `src/app/api/platform/upload/__tests__/route.test.ts`

**Interfaces :**
- Consomme : `resolveUploadMime`, `sampleBytes` (tâche 1).
- Produit : routes qui stockent et répondent avec le type détecté ; 415 `BAD_TYPE` si détection nulle.

- [ ] **Étape 1** : adapter les tests existants à de vrais octets (`sampleBytes`) et ajouter, par route, un test « type
  annoncé `image/png`, contenu HTML » → 415 et rien stocké, et « type annoncé ≠ type réel » → 415 ; les voir échouer.
- [ ] **Étape 2** : sur chaque route, contrôle `file.size` avant lecture, lecture du tampon, `resolveUploadMime`, puis
  extension et `uploadFile` à partir du type détecté (supprimer l'usage de `file.type` pour décider).
- [ ] **Étape 3** : relancer les trois fichiers de test, tout vert ; cocher ; commit d'une ligne.

---

### Tâche 3 : routes d'upload organisation, évènement et demandes d'impression

**Fichiers :**
- Modifier : `src/app/api/org/[orgId]/upload/route.ts`, `src/app/api/org/[orgId]/events/[eventId]/upload/route.ts`,
  `src/app/api/org/[orgId]/events/[eventId]/print-requests/upload/route.ts`
- Test : les `__tests__` correspondants (créer celui de `print-requests/upload` s'il n'existe pas)

**Interfaces :**
- Consomme : tâche 1 ; schéma d'application identique à la tâche 2.
- Produit : mêmes garanties ; `print-requests/upload` utilise `kind: "document"` (PDF accepté).

- [ ] **Étape 1** : tests (octets réels acceptés, HTML déguisé refusé, type annoncé incohérent refusé, PDF accepté pour
  document et refusé pour photo, trop gros refusé avant lecture) ; les voir échouer.
- [ ] **Étape 2** : implémenter comme en tâche 2.
- [ ] **Étape 3** : relancer, tout vert ; cocher ; commit d'une ligne.

---

### Tâche 4 : image de partage `pages-seo` et mineurs de #98

**Fichiers :**
- Modifier : `src/lib/site-pages/admin.ts`, `src/app/api/platform/pages/[key]/image/route.ts`,
  `src/app/api/public/site-pages/[key]/og-image/route.ts`
- Test : `src/lib/site-pages/__tests__/admin.test.ts`, `src/app/api/platform/pages/__tests__/route.test.ts`,
  `src/app/api/public/site-pages/__tests__/og-image.test.ts`

**Interfaces :**
- Consomme : `resolveUploadMime` ; `SitePageError("BAD_TYPE" | "TOO_LARGE")` existants.
- Produit : `setSitePageImage` ignore `file.mime` comme source de vérité (détecte, stocke avec le type détecté, extension
  `EXT` dérivée) ; la route `image` refuse sur `file.size` avant `arrayBuffer()` ; `og-image` ajoute `nosniff` et journalise
  l'erreur de lecture.

- [ ] **Étape 1** : tests (HTML annoncé `image/png` → `BAD_TYPE`, octets WebP annoncés PNG → refusé, 6 Mo → 413 sans
  lecture, en-tête `nosniff` présent, erreur de stockage → 404 et log émis) ; les voir échouer.
- [ ] **Étape 2** : implémenter.
- [ ] **Étape 3** : relancer, tout vert ; cocher ; commit d'une ligne.

---

### Tâche 5 : vérification du lot

**Fichiers :** aucun nouveau (corrections éventuelles dans les fichiers du lot).

- [ ] `make lint` et `make typecheck` verts.
- [ ] Tests ciblés du lot : `make test-cible T="src/lib/__tests__/upload-sniff.test.ts src/app/api/__tests__/upload.test.ts src/app/api/account/upload src/app/api/platform/upload src/app/api/org src/lib/site-pages src/app/api/platform/pages src/app/api/public/site-pages"`.
- [ ] `make coverage-diff BASE=feature/sauvegardes-site-public` : 100 % du code modifié.
- [ ] `make check-generated` et `make migrations-check` : sans objet (aucune page ni schéma modifié).
- [ ] e2e : `make e2e-cible BASE=feature/sauvegardes-site-public` avec le jeton e2e du superviseur ; un e2e qui
  téléverse des octets factices échoue maintenant : le signaler dans l'issue (fichiers en lecture seule).
- [ ] Périmètre : `make devteam-perimetre LOT=televersements-mime PLAN=docs/v4/plans/sauvegardes-site-public/12-televersements-mime.md BASE=origin/feature/sauvegardes-site-public` ;
  attendu : « Périmètre OK » (une ligne `HORS PÉRIMÈTRE` est corrigée ou signalée, jamais le plan modifié pour la faire disparaître).
- [ ] Rapport final : `Statut: DONE|PARTIAL|BLOCKED`, tâches, commits, commandes et résultats, points à signaler.
