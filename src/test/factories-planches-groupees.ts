import type { PrintRequestStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { makeCategory, makePrintOrder, makeRegistration } from "@/test/factories";

// Commande à l'avance avec `itemCount` badges (inscriptions approuvées liées par des items).
export async function makeOrderWithItems(
  eventId: string,
  orgId: string,
  status: PrintRequestStatus = "PAID",
  itemCount = 1,
  data: Parameters<typeof makePrintOrder>[0]["data"] = {},
) {
  const order = await makePrintOrder({ eventId, orgId, status, data });
  if (itemCount > 0) {
    const category = (await prisma.category.findFirst({ where: { eventId } })) ?? (await makeCategory(eventId));
    const registrations = [];
    for (let i = 0; i < itemCount; i++) registrations.push(await makeRegistration(eventId, category.id));
    await prisma.printRequestItem.createMany({
      data: registrations.map((r, position) => ({ requestId: order.id, registrationId: r.id, position })),
    });
  }
  return order;
}
