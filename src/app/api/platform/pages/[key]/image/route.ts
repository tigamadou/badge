import { NextResponse } from "next/server";
import { withStaffAuth } from "@/lib/with-staff-auth";
import { removeSitePageImage, setSitePageImage, SitePageError } from "@/lib/site-pages/admin";
import { MAX_UPLOAD_BYTES } from "@/lib/storage";
import { sitePageErrorResponse } from "@/lib/site-pages/http";
import { isSitePageKey } from "@/lib/site-pages/registry";

type Params = { key: string };

export const POST = withStaffAuth<Params>(
  async (req, { session }, extra) => {
    const { key } = await extra.params;
    if (!isSitePageKey(key)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: "Fichier manquant", code: "NO_FILE" }, { status: 400 });
    }
    try {
      // Contrôle de taille avant toute lecture du fichier.
      if (file.size > MAX_UPLOAD_BYTES) throw new SitePageError("TOO_LARGE");
      const page = await setSitePageImage(
        key,
        { body: Buffer.from(await file.arrayBuffer()), mime: file.type },
        { userId: session.user.id, req },
      );
      return NextResponse.json({ page });
    } catch (err) {
      return sitePageErrorResponse(err);
    }
  },
  { permission: "site_pages.update" },
);

export const DELETE = withStaffAuth<Params>(
  async (req, { session }, extra) => {
    const { key } = await extra.params;
    try {
      return NextResponse.json({ page: await removeSitePageImage(key, { userId: session.user.id, req }) });
    } catch (err) {
      return sitePageErrorResponse(err);
    }
  },
  { permission: "site_pages.update" },
);
