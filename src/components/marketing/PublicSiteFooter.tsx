import Link from "next/link";
import Image from "next/image";
import { LEGAL_DOCUMENTS } from "@/lib/legal/registry";
import { getPlatformContact, loadLegalSettingsSafe } from "@/lib/legal/settings";

type PlatformContact = ReturnType<typeof getPlatformContact>;

const COLUMNS = [
  {
    title: "Produit",
    links: [
      { label: "Fonctionnalités", href: "/fonctionnalites" },
      { label: "Tarifs", href: "/tarifs" },
      { label: "Se connecter", href: "/login" },
    ],
  },
  {
    title: "Entreprise",
    links: [
      { label: "À propos", href: "/a-propos" },
      { label: "Contact", href: "/contact" },
    ],
  },
  {
    title: "Légal",
    links: LEGAL_DOCUMENTS.map((d) => ({ label: d.label, href: d.path })),
  },
];

// Vue pure : chaque ligne de coordonnées n'apparaît que si elle est renseignée.
export function PublicSiteFooterView({
  contact,
  denomination = "",
  year = new Date().getFullYear(),
}: {
  contact: PlatformContact;
  denomination?: string;
  year?: number;
}) {
  const hasContact = [contact.email, contact.phone, contact.address, contact.hours].some((x) => x.trim() !== "");
  return (
    <footer className="bg-navy text-white/70">
      <div className="mx-auto max-w-[1160px] px-7 pb-8 pt-14">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-[1.5fr_1fr_1fr_1fr] md:gap-10">
          <div className="col-span-2 md:col-span-1">
            <Image src="/logo-light.svg" alt="Badge" width={92} height={28} className="mb-4 h-7 w-auto" />
            <p className="max-w-[260px] text-sm leading-relaxed text-white/60">
              La plateforme de gestion des inscriptions, badges et contrôle d&apos;accès pour vos événements
              professionnels et institutionnels.
            </p>
            {hasContact && (
              <address className="mt-4 space-y-1 text-sm not-italic text-white/60">
                {contact.email && (
                  <p>
                    <a href={`mailto:${contact.email}`} className="break-all hover:text-white">
                      {contact.email}
                    </a>
                  </p>
                )}
                {contact.phone && <p>{contact.phone}</p>}
                {contact.address && <p>{contact.address}</p>}
                {contact.hours && <p>{contact.hours}</p>}
              </address>
            )}
          </div>
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h4 className="mb-4 text-xs font-semibold uppercase tracking-wider text-white/50">{col.title}</h4>
              {col.links.map((l) => (
                <Link key={l.href} href={l.href} className="mb-2.5 block text-sm text-white/70 hover:text-white">
                  {l.label}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="mx-auto flex max-w-[1160px] flex-wrap items-center justify-between gap-4 border-t border-white/10 px-7 py-5 text-[13px] text-white/55">
        <span>
          © {year} {denomination.trim() || "Badge"} · Plateforme multi-organisation et multi-rôles.
        </span>
      </div>
    </footer>
  );
}

export async function PublicSiteFooter() {
  const values = await loadLegalSettingsSafe();
  return <PublicSiteFooterView contact={getPlatformContact(values)} denomination={values["editeur.denomination"]} />;
}
