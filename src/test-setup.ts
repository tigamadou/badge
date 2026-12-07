import { beforeEach } from "vitest";
import { assertTestDatabase } from "@/test-guard";
import { prisma } from "@/lib/prisma";
import { overrideExporter } from "@/lib/renderer";
import { fakeExporter } from "@/lib/__tests__/helpers/fake-exporter";

// Avant toute requete (le client Prisma ne se connecte qu'a la premiere) : refuser
// une base qui n'est pas une base de test.
assertTestDatabase(process.env.DATABASE_URL);

// Reset global DB avant chaque test. L'ordre suit les contraintes FK :
// tout ce qui depend de Event/Organization/User est efface en premier,
// puis Event, Organization, User en dernier.
//
// Cet hook tourne AVANT le beforeEach de chaque fichier de tests (qui peut
// rester en place pour delete des entites supplementaires ou reset des mocks).
beforeEach(async () => {
  fakeExporter.reset();
  overrideExporter(fakeExporter);
  await prisma.payment.deleteMany();
  await prisma.printRequestMessage.deleteMany();
  await prisma.printRequestPrint.deleteMany();
  await prisma.orgPrintCredit.deleteMany();
  await prisma.printQuoteLine.deleteMany();
  await prisma.printRequestItem.deleteMany();
  // FK auto-referente : detacher les demandes enfants avant la suppression.
  await prisma.printRequest.updateMany({ data: { parentRequestId: null } });
  await prisma.printSheetGeneration.deleteMany();
  await prisma.printRequest.deleteMany();
  await prisma.printSheetLayout.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.job.deleteMany();
  await prisma.activityLog.deleteMany();
  await prisma.subscriptionReminder.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.plan.deleteMany();
  await prisma.profileSubmission.deleteMany();
  await prisma.registration.deleteMany();
  await prisma.rejectionReason.deleteMany();
  await prisma.blockedEmail.deleteMany();
  await prisma.blockedDocument.deleteMany();
  await prisma.category.deleteMany();
  await prisma.eventSettings.deleteMany();
  await prisma.eventMembership.deleteMany();
  await prisma.event.deleteMany();
  await prisma.categoryTemplate.deleteMany();
  await prisma.orgMembership.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.role.deleteMany();
  await prisma.printProduct.deleteMany();
  await prisma.userPermissionOverride.deleteMany();
  await prisma.backup.deleteMany();
  await prisma.backupSettings.deleteMany();
  await prisma.sitePage.deleteMany();
  // FK Restrict : acceptations, puis versions et textes rendus.
  await prisma.legalAcceptance.deleteMany();
  await prisma.legalDocumentVersion.deleteMany();
  await prisma.legalDocumentDraft.deleteMany();
  await prisma.legalRenderedText.deleteMany();
  await prisma.user.deleteMany();
});
