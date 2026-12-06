import { redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getApprovedPhotoUrl } from "@/lib/approved-photo";
import { AccountNav } from "@/components/public/AccountNav";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { MaintenanceBanner } from "@/components/maintenance/MaintenanceBanner";
import { ViewSiteLink } from "@/components/layout/ViewSiteLink";
import { UserAvatar } from "@/components/layout/UserAvatar";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { PageDocButton } from "@/components/page-docs/PageDocButton";
import { requireLegalAcceptance } from "@/components/legal/require-legal-acceptance";
import { LegalBanners } from "@/components/legal/LegalBanners";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/account");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id as string },
    select: { name: true, email: true, participantProfileCompletedAt: true },
  });
  if (!user) {
    redirect("/login?callbackUrl=/account");
  }

  const legalStatus = await requireLegalAcceptance({ userId: session.user.id as string, fallbackPath: "/account" });
  const photoUrl = await getApprovedPhotoUrl(session.user.id as string);

  return (
    <div className="min-h-screen bg-mist">
      <MaintenanceBanner />
      <header className="border-b-2 border-gold bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-6">
            <Link href="/account" className="flex-none">
              <Image src="/logo.png" alt="Badge" width={100} height={26} className="h-[22px] w-auto flex-none object-contain sm:h-[26px]" />
            </Link>
            <AccountNav />
          </div>
          <div className="flex flex-none items-center gap-2 text-sm sm:gap-3">
            <span className="hidden text-slate-600 sm:inline">{user.name}</span>
            <PageDocButton />
            <NotificationBell scope={{ kind: "participant" }} />
            <ViewSiteLink />
            <UserAvatar name={user.name} photoUrl={photoUrl} />
            <LogoutButton
              label="Se déconnecter"
              labelClassName="hidden sm:inline"
              className="flex items-center gap-1.5 text-slate-500 hover:text-navy"
            />
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 py-8 sm:px-6">
        <LegalBanners status={legalStatus} />
        {children}
      </main>
    </div>
  );
}
