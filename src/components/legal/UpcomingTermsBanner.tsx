"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { acceptanceUrl } from "@/lib/legal/acceptance";

export type UpcomingBannerItem = {
  versionId: string;
  orgId: string | null;
  orgName: string | null;
  effectiveLabel: string;
};

export const dismissKey = (item: Pick<UpcomingBannerItem, "versionId" | "orgId">) =>
  `legal-upcoming-dismissed:${item.versionId}:${item.orgId ?? ""}`;

export function bannerText(item: UpcomingBannerItem): string {
  const subject = item.orgName ? `Les conditions de service de ${item.orgName} changent` : "Les CGU changent";
  return `${subject} le ${item.effectiveLabel}`;
}

export function UpcomingTermsBanner({ items }: { items: UpcomingBannerItem[] }) {
  const pathname = usePathname();
  // Rendu initial vide (serveur et premier rendu client) : pas d'écart d'hydratation ni de clignotement.
  const [visible, setVisible] = useState<UpcomingBannerItem[]>([]);

  useEffect(() => {
    // Lecture de sessionStorage après montage : seule source possible, d'où l'état initial vide.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVisible(items.filter((item) => window.sessionStorage.getItem(dismissKey(item)) === null));
  }, [items]);

  function dismiss(item: UpcomingBannerItem) {
    window.sessionStorage.setItem(dismissKey(item), "1");
    setVisible((prev) => prev.filter((v) => v !== item));
  }

  return (
    <>
      {visible.map((item) => (
        <div
          key={dismissKey(item)}
          role="status"
          className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-gold px-4 py-1.5 text-xs font-medium text-navy sm:py-2"
        >
          <span className="min-w-0">
            {bannerText(item)}
            {" — "}
            <Link href={acceptanceUrl(pathname)} className="font-semibold underline">
              Consulter et accepter
            </Link>
          </span>
          <button
            type="button"
            onClick={() => dismiss(item)}
            aria-label="Masquer ce message"
            className="flex h-11 w-11 flex-none items-center justify-center text-base leading-none hover:opacity-70 sm:h-8 sm:w-8"
          >
            ×
          </button>
        </div>
      ))}
    </>
  );
}
