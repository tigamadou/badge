import type { Metadata } from "next";
import Link from "next/link";
import { ErrorScreen } from "@/components/errors/ErrorScreen";
import { MySpaceLink } from "@/components/errors/MySpaceLink";
import { btnPrimaryLg } from "@/components/marketing/styles";

export const metadata: Metadata = {
  title: "Page introuvable",
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <ErrorScreen
      code="404"
      title="Page introuvable"
      message="La page que vous cherchez n'existe pas ou a été déplacée."
    >
      <Link href="/" className={btnPrimaryLg}>
        Retour à l&apos;accueil
      </Link>
      <MySpaceLink />
    </ErrorScreen>
  );
}
