"use client";

import "./globals.css";
import { ErrorScreen } from "@/components/errors/ErrorScreen";
import { RetryButton } from "@/components/errors/RetryButton";
import { btnSecondaryLg } from "@/components/marketing/styles";

// Remplace le layout racine : porte son propre html/body. Aucun detail d'erreur affiche.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="fr">
      <head>
        <title>Une erreur est survenue</title>
        <meta name="robots" content="noindex" />
      </head>
      <body>
        <ErrorScreen
          code="500"
          title="Une erreur est survenue"
          message="Nous n'avons pas pu afficher cette page. Réessayez, ou revenez à l'accueil."
        >
          <RetryButton onRetry={reset} />
          {/* Rechargement complet voulu : l'etat de l'application peut etre corrompu. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className={btnSecondaryLg}>
            Retour à l&apos;accueil
          </a>
        </ErrorScreen>
      </body>
    </html>
  );
}
