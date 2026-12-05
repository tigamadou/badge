import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { logActivity } from "@/lib/activity-log";
import { MAINTENANCE_MESSAGE_MAX, readMaintenanceState } from "@/lib/maintenance-mode";

const bodySchema = z.object({
  enabled: z.boolean(),
  message: z.string().max(MAINTENANCE_MESSAGE_MAX).nullable(),
});

export const PATCH = withStaffAuth(
  async (req, { session }) => {
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "INVALID_BODY" }, { status: 400 });
    }
    const message = parsed.data.message?.trim() || null;
    const data = { maintenanceEnabled: parsed.data.enabled, maintenanceMessage: message };
    await prisma.platformSettings.upsert({
      where: { id: "singleton" },
      update: data,
      create: { id: "singleton", ...data },
    });

    await logActivity({
      type: "MAINTENANCE_UPDATED",
      userId: session.user.id,
      details: { enabled: parsed.data.enabled, hasMessage: message !== null },
      req,
    });

    return NextResponse.json({ maintenance: await readMaintenanceState(prisma) });
  },
  { permission: "settings.maintenance.update" },
);
