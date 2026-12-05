import type { Metadata } from "next";
import localFont from "next/font/local";
import { connection } from "next/server";
import "./globals.css";
import { isIndexingAllowed, siteBaseUrl } from "@/lib/site-pages/env";
import { AppToaster } from "@/components/ui/AppToaster";

// Polices versionnees (paquets @fontsource, licence OFL) : le build ne depend pas de Google Fonts.
const inter = localFont({
  variable: "--font-inter",
  src: [
    { path: "./fonts/inter-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/inter-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/inter-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/inter-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
});

const montserrat = localFont({
  variable: "--font-montserrat",
  src: [
    { path: "./fonts/montserrat-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/montserrat-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/montserrat-latin-700-normal.woff2", weight: "700", style: "normal" },
    { path: "./fonts/montserrat-latin-800-normal.woff2", weight: "800", style: "normal" },
  ],
});

// La favicon vient de la convention de fichier Next.js : src/app/icon.jpeg est
// detecte automatiquement et la balise <link rel="icon"> est generee, avec une
// URL versionnee par un hash. Ne pas la redeclarer dans `icons` : le chemin
// "/icon.jpeg" designerait public/icon.jpeg, qui n'existe pas.
// BADGE_ENV et NEXTAUTH_URL se lisent à l'exécution : connection() évite le figement au build.
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  return {
    metadataBase: new URL(siteBaseUrl()),
    title: "Badge Bénin",
    description: "Badge Bénin",
    ...(isIndexingAllowed() ? {} : { robots: { index: false, follow: false } }),
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${inter.variable} ${montserrat.variable}`}
      suppressHydrationWarning
    >
      <body suppressHydrationWarning>
        {children}
        <AppToaster />
      </body>
    </html>
  );
}
