import { z } from "zod";
import { LEGAL_BODY_MAX_LENGTH } from "@/lib/legal/drafts";
import { getLegalDocument, type LegalDocumentKey } from "@/lib/legal/registry";

export const bodySchema = z.object({ body: z.string().max(LEGAL_BODY_MAX_LENGTH) }).strict();

export function publishSchema(key: LegalDocumentKey) {
  const requiresAcceptance = getLegalDocument(key).requiresAcceptance;
  return z
    .object({
      change: z.enum(["MAJOR", "MINOR"]),
      effectiveAt: z.iso.datetime({ offset: true }).transform((v) => new Date(v)).optional(),
      notifyByEmail: z.boolean().optional(),
    })
    .strict()
    .superRefine((input, ctx) => {
      if (input.change === "MINOR") {
        if (input.effectiveAt) ctx.addIssue({ code: "custom", path: ["effectiveAt"], message: "Interdit pour une correction mineure" });
        if (input.notifyByEmail) ctx.addIssue({ code: "custom", path: ["notifyByEmail"], message: "Aucun e-mail pour une correction mineure" });
      } else if (requiresAcceptance && input.notifyByEmail === false) {
        ctx.addIssue({ code: "custom", path: ["notifyByEmail"], message: "L'e-mail est obligatoire pour ce document" });
      }
    });
}
