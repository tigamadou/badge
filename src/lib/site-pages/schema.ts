import { z } from "zod";
import { DESCRIPTION_MAX, TITLE_MAX } from "./limits";

// Un champ vide est accepté : il rétablit la valeur par défaut du registre à la résolution.
export const sitePagePatchSchema = z
  .object({
    title: z.string().trim().max(TITLE_MAX).optional(),
    description: z.string().trim().max(DESCRIPTION_MAX).optional(),
    noindex: z.boolean().optional(),
  })
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, { message: "Au moins un champ est requis" });

export type SitePagePatch = z.infer<typeof sitePagePatchSchema>;
