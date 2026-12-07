import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth";
import { requirePlatformPage } from "../page-guard";
import { prisma } from "@/lib/prisma";
import { listAvailableTemplates, templateImageUrl } from "@/lib/badge-templates/resolve";
import { getOnsitePrintSettings } from "@/lib/settings";
import { pxToMm } from "@/lib/print-sheets/units";
import { parseRights } from "@/lib/subscription-rights";
import { resolveSettingsTab, visibleSettingsTabs } from "@/lib/platform-settings-tabs";
import { LEGAL_SETTINGS_GROUPS, findEmptyFieldsInUse, loadLegalSettings } from "@/lib/legal/settings";
import { LegalSettingsForm } from "@/components/staff/LegalSettingsForm";
import { PlatformSettingsForm } from "@/components/staff/PlatformSettingsForm";
import { TestSmtpForm } from "@/components/staff/TestSmtpForm";
import { RejectionReasonsManager } from "@/components/staff/RejectionReasonsManager";
import { MaintenanceSettingsForm } from "@/components/staff/MaintenanceSettingsForm";
import { OnsitePrintSettingsForm } from "@/components/staff/OnsitePrintSettingsForm";
import { SubscriptionRightsForm } from "@/components/staff/SubscriptionRightsForm";
import BadgeTemplatePicker from "@/components/admin/BadgeTemplatePicker";
import { Card, CardHead, CardBody } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Feedback";
import { Icon } from "@/components/ui/Icon";
import { TabLinks } from "@/components/ui/TabLinks";

export const dynamic = "force-dynamic";

export default async function StaffSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  // Un onglet visible suffit pour entrer ; sinon retour au tableau de bord.
  const { permissions } = await requirePlatformPage("platform.access", "/platform/settings");
  const tab = resolveSettingsTab((await searchParams).tab, permissions);
  if (tab === null) redirect("/platform");

  let s = await prisma.platformSettings.findUnique({
    where: { id: "singleton" },
  });
  if (!s) {
    s = await prisma.platformSettings.create({ data: { id: "singleton" } });
  }

  const session = await getServerSession(authOptions);
  // Garde-fou ADR 2026-06-01 : les secrets (smtpPassword, recaptchaSecretKey) relèvent de `settings.secrets.update`.
  const canEditSecrets = permissions.has("settings.secrets.update");
  const canEdit = permissions.has("settings.update");

  // Construction de la vue publique : on ne passe JAMAIS les valeurs secretes au
  // composant client. Les booleans *Set indiquent simplement leur presence.
  const safe = {
    smtpHost: s.smtpHost,
    smtpPort: s.smtpPort,
    smtpFrom: s.smtpFrom,
    smtpUser: s.smtpUser,
    smtpSecure: s.smtpSecure,
    smtpPasswordSet: !!s.smtpPassword,
    recaptchaEnabled: s.recaptchaEnabled,
    recaptchaSiteKey: s.recaptchaSiteKey,
    recaptchaSecretKeySet: !!s.recaptchaSecretKey,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-navy">Paramètres plateforme</h1>
        <p className="mt-0.5 text-sm text-slate-400">Configuration globale de la plateforme</p>
      </div>
      <Alert tone="info">
        <Icon name="shield" size={16} /> Ces paramètres s&apos;appliquent à toute la plateforme et sont réservés au
        staff.
      </Alert>

      <TabLinks
        label="Sections des paramètres"
        value={tab}
        tabs={visibleSettingsTabs(permissions).map((t) => ({
          value: t.value,
          label: t.label,
          href: `/platform/settings?tab=${t.value}`,
        }))}
      />

      {tab === "email" && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="col-span-1">
            <PlatformSettingsForm section="smtp" initial={safe} canEdit={canEdit} canEditSecrets={canEditSecrets} />
          </div>
          <div className="col-span-1">
            {permissions.has("settings.smtp.test") && (
              <TestSmtpForm defaultEmail={session?.user?.email ?? undefined} />
            )}
          </div>
        </div>
      )}

      {tab === "security" && (
        <PlatformSettingsForm section="recaptcha" initial={safe} canEdit={canEdit} canEditSecrets={canEditSecrets} />
      )}

      {tab === "subscriptions" && (
        <Card>
          <CardHead
            title="Droits selon l'abonnement"
            subtitle="Ce qu'une organisation peut faire selon que son abonnement est actif ou non. Les quotas du plan s'appliquent en plus."
          />
          <CardBody>
            <SubscriptionRightsForm initial={parseRights(s.subscriptionRights)} canManage={permissions.has("settings.subscription_rights.update")} />
          </CardBody>
        </Card>
      )}

      {tab === "legal" && (
        <Card>
          <CardHead
            title="Informations légales et de contact"
            subtitle="Éditeur, hébergeur, données personnelles et contact : elles alimentent les pages légales, le pied de page, la page Contact et le pied des e-mails de la plateforme."
          />
          <CardBody>
            {await (async () => {
              const values = await loadLegalSettings();
              return (
                <LegalSettingsForm
                  groups={LEGAL_SETTINGS_GROUPS}
                  initial={values}
                  canEdit={permissions.has("settings.legal.update")}
                  emptyInUse={await findEmptyFieldsInUse(values)}
                />
              );
            })()}
          </CardBody>
        </Card>
      )}

      {tab === "reasons" && (
        <Card>
          <CardHead
            title="Motifs de rejet"
            subtitle="Catalogue partagé par la validation des profils et le rejet des inscriptions"
          />
          <CardBody>
            <RejectionReasonsManager
              initial={await prisma.rejectionReason.findMany({
                where: { archived: false },
                orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
                select: { id: true, label: true, scope: true, sortOrder: true },
              })}
              canManage={permissions.has("rejection_reasons.manage")}
            />
          </CardBody>
        </Card>
      )}

      {tab === "badge" && (
        <Card>
          <CardHead
            title="Template de badge par défaut"
            subtitle="Racine de la cascade : les organisations et les événements peuvent surcharger ce choix."
          />
          <CardBody>
            <BadgeTemplatePicker
              templates={await listAvailableTemplates()}
              currentValue={s.badgeTemplateId}
              effectiveId={s.badgeTemplateId}
              effectiveLevel="platform"
              patchUrl="/api/platform/settings/badge"
              canClearToInherit={false}
            />
          </CardBody>
        </Card>
      )}

      {tab === "onsite-print" && (
        <Card>
          <CardHead
            title="Impression sur place"
            subtitle="Templates que les organisations peuvent choisir pour imprimer leurs badges pendant l'évènement, et réglages par défaut du poste d'impression."
          />
          <CardBody>
            <OnsitePrintSettingsForm
              templates={(
                await prisma.installedBadgeTemplate.findMany({
                  where: { archived: false },
                  orderBy: [{ family: "asc" }, { version: "desc" }],
                })
              ).map((t) => ({
                id: t.id,
                label: t.label,
                version: t.version,
                widthMm: Math.round(pxToMm(t.pageWidthPx)),
                heightMm: Math.round(pxToMm(t.pageHeightPx)),
                previewSrc: templateImageUrl(t, "preview"),
              }))}
              initial={await getOnsitePrintSettings()}
            />
          </CardBody>
        </Card>
      )}

      {tab === "maintenance" && (
        <Card>
          <CardHead
            title="Mode maintenance"
            subtitle="Ferme le site (pages et API) aux utilisateurs non-staff. Le staff plateforme garde l'accès."
          />
          <CardBody>
            <MaintenanceSettingsForm
              initial={{ enabled: s.maintenanceEnabled, message: s.maintenanceMessage?.trim() || null }}
              canEdit={permissions.has("settings.maintenance.update")}
            />
          </CardBody>
        </Card>
      )}
    </div>
  );
}
