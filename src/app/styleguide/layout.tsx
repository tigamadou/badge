import { notFound } from "next/navigation";

// Galerie de composants reservee au developpement : introuvable en production
// et en preproduction (les deux sont construites avec NODE_ENV=production).
export default function StyleguideLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
