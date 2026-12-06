# Mode maintenance

> Spec : `docs/v4/specs/2026-12-04-46-v4-sauvegardes-planches-groupees-site-public.md` (section 9.5 pour la répartition des fichiers). Plan : `docs/v4/plans/sauvegardes-site-public/7-maintenance.md`.

## Principe

Un interrupteur de l'onglet « Maintenance » des paramètres plateforme (`/platform/settings?tab=maintenance`, permission `settings.maintenance.update`, détenue par `SUPER_ADMIN` seul) ferme le site aux non-staff : les pages répondent **503** avec `Retry-After` et la page « Site en maintenance » (non indexée) ; les API répondent **503** `{ "error": "MAINTENANCE" }`. Le staff passe partout. Chaque réglage écrit un audit `MAINTENANCE_UPDATED` (`enabled`, `hasMessage`, jamais le texte). Données : `PlatformSettings.maintenanceEnabled` et `maintenanceMessage` (500 caractères au plus).

## Décision : route interne plutôt que `proxy.ts`

Dans Next 16.2, la convention `middleware` est dépréciée au profit de `proxy`, qui tourne en runtime Node.js, alors que `middleware.ts` garde le runtime edge. Le projet a `src/middleware.ts` : il ne lit pas Prisma. L'état vient de `GET /api/internal/maintenance` (runtime Node, `no-store`, publique : elle ne renvoie que `{ enabled, message }`, ce que la page de maintenance affiche déjà), appelée par `fetch` et mise en cache **10 s** dans la mémoire du processus. Une migration vers `proxy.ts` permettrait de supprimer cette route ; à décider hors de ce chantier.

La logique de décision vit dans `src/lib/maintenance-mode.ts`, sans import de Prisma ni de module Node.

## Schéma de décision (`src/middleware.ts`)

1. Chemin exempté : on laisse passer sans lire l'état.
2. État lu via le lecteur à cache (10 s ; requêtes simultanées regroupées).
3. Actif : le jeton est lu une fois ; `token.isStaff` passe, sinon fermeture (API : 503 JSON ; page : réécriture vers `/maintenance` avec statut 503, `Retry-After: 120`, `Cache-Control: no-store`). La réécriture honore bien le statut 503 (vérifié en e2e).
4. Sinon le comportement historique du middleware (redirection `/login`, 401/403, en-tête `x-pathname`).

Exceptions : `/login`, `/maintenance`, `/api/auth/**`, `/api/health`, `/api/internal/maintenance`, `/api/webhooks/**` (webhook FedaPay), `/org/<id>/subscription/return`, `/event/<id>/print/<id>/return` (retours de paiement), `/_next/**` et les fichiers statiques par extension. **`/verify/[badgeId]` et `/api/public/verify/**` sont fermés** (choix de la spec).

## Panne de lecture : site ouvert

Réponse non 2xx, JSON invalide, forme inattendue, délai de 2 s dépassé ou exception : le site reste **ouvert**. Une panne n'est mise en cache que 5 s. L'effet d'un changement est donc visible en 10 s au plus.

## Adresse interne

Le `fetch` du middleware vise `INTERNAL_APP_URL` si défini, sinon `http://127.0.0.1:<PORT>` (3000 par défaut), jamais l'hôte de la requête entrante (une adresse publique derrière Caddy n'est pas toujours joignable depuis le conteneur).

## Bandeau

`MaintenanceBanner` (composant serveur) s'affiche dans les quatre espaces connectés (plateforme, organisation, évènement, compte) : « Mode maintenance activé », avec le lien « Régler » pour qui détient la permission. Limite connue : les layouts ne sont pas re-rendus en navigation douce ; le bandeau apparaît ou disparaît au prochain chargement complet (le blocage, lui, est immédiat côté middleware).

## Rouvrir le site à la main

Se connecter avec un compte staff (il passe malgré la maintenance) et désactiver l'interrupteur. Si l'interface est inaccessible, remettre `maintenanceEnabled` à `false` dans la base de développement par une cible `make` existante (jamais un reset).

## Tests

Les e2e (`e2e/platform/maintenance.spec.ts`) restaurent l'état ouvert en `beforeAll` et `afterAll` et attendent la réouverture (cache de 10 s) : aucun test ne doit laisser le site fermé.
