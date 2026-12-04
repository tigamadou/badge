"use client";

import Link from "next/link";
import { ErrorScreen } from "@/components/errors/ErrorScreen";
import { MySpaceLink } from "@/components/errors/MySpaceLink";
import { RetryButton } from "@/components/errors/RetryButton";
import { btnSecondaryLg } from "@/components/marketing/styles";

// Aucun detail de l'erreur (message, digest) n'est affiche.
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <title>Une erreur est survenue</title>
      <meta name="robots" content="noindex" />
      <ErrorScreen
        code="500"
        title="Une erreur est survenue"
        message="Nous n'avons pas pu afficher cette page. Réessayez, ou revenez à l'accueil."
      >
        <RetryButton onRetry={reset} />
        <Link href="/" className={btnSecondaryLg}>
          Retour à l&apos;accueil
        </Link>
        <MySpaceLink />
      </ErrorScreen>
    </>
  );
}
