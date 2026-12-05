import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getFile } from "@/lib/storage";
import { isSitePageKey } from "@/lib/site-pages/registry";

// Image de partage d'une page publique : URL stable, la clé de stockage n'est jamais exposée.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const notFound = () => NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (!isSitePageKey(key)) return notFound();
  const row = await prisma.sitePage.findUnique({ where: { key }, select: { ogImageKey: true } });
  if (!row?.ogImageKey) return notFound();
  try {
    const { body, contentType } = await getFile(row.ogImageKey);
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    // La clé de stockage reste hors de la réponse ; seule l'erreur est journalisée.
    console.error("[site-pages] lecture de l'image de partage impossible", err);
    return notFound();
  }
}
