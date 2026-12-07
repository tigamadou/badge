import { describe, it, expect } from "vitest";
import { EMAIL_KIND } from "@/lib/jobs/enqueue-email";
import { SENSITIVE_EMAIL_KINDS, LEGAL_EMAIL_KIND, isSensitiveEmailKind } from "@/lib/jobs/email-kinds";

describe("email kinds", () => {
  it("flags every security kind as sensitive", () => {
    for (const k of SENSITIVE_EMAIL_KINDS) expect(isSensitiveEmailKind(k)).toBe(true);
    expect(SENSITIVE_EMAIL_KINDS).toHaveLength(4);
  });

  it("does not flag a business kind", () =>
    expect(isSensitiveEmailKind(EMAIL_KIND.REGISTRATION_APPROVED)).toBe(false));
});

describe("legal email kind", () => {
  it("est distinct des kinds existants et non sensible", () => {
    expect(LEGAL_EMAIL_KIND.VERSION_PUBLISHED).toBe("legal.version-published");
    expect(Object.values(EMAIL_KIND)).not.toContain(LEGAL_EMAIL_KIND.VERSION_PUBLISHED);
    expect(isSensitiveEmailKind(LEGAL_EMAIL_KIND.VERSION_PUBLISHED)).toBe(false);
  });
});
