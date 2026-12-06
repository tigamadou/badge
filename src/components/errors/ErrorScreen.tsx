import type { ReactNode } from "react";
import Image from "next/image";
import { displayFont } from "@/components/marketing/styles";

export function ErrorScreen({
  code,
  title,
  message,
  children,
}: {
  code: string;
  title: string;
  message: string;
  children?: ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-mist px-6 py-10 text-center">
      {/* <a> simple : rechargement complet voulu, ErrorScreen sert aussi global-error (hors layout racine). */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" aria-label="Badge, retour à l'accueil" className="rounded-md">
        <Image src="/logo.svg" alt="" width={118} height={36} className="h-9 w-auto" priority />
      </a>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 py-12">
        <p
          className="border-b-4 border-gold pb-2 text-7xl font-bold text-navy sm:text-8xl"
          style={displayFont}
          aria-hidden="true"
        >
          {code}
        </p>
        <h1 className="text-2xl font-semibold text-navy sm:text-3xl" style={displayFont}>
          {title}
        </h1>
        <p className="max-w-md text-base text-slate-600">{message}</p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3">{children}</div>
      </div>
    </main>
  );
}
