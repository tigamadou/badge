import { NextRequest } from "next/server";
import { vi } from "vitest";
import { getServerSession } from "next-auth";
import { makeCustomRole, makeStaff, makeUser } from "@/test/factories";
import type { Permission } from "@/lib/permissions";

// Les gestionnaires typent leurs segments d'URL ; le test fournit simplement ceux de la route visée.
export const ctx = (params: Record<string, string>) => ({ params: Promise.resolve(params) }) as never;

export const req = (method: string, body?: unknown, raw?: string) =>
  new NextRequest("http://localhost/api/platform/legal/x", {
    method,
    ...(raw !== undefined
      ? { body: raw }
      : body !== undefined
        ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } }
        : {}),
  });

export async function signInAs(kind: "SUPER_ADMIN" | "STAFF_OBSERVER" | Permission[]) {
  let user;
  if (Array.isArray(kind)) {
    const role = await makeCustomRole({ scope: "PLATFORM", permissions: kind });
    user = await makeUser({ isStaff: true, platformRoleId: role.id });
  } else {
    user = await makeStaff(kind);
  }
  vi.mocked(getServerSession).mockResolvedValue({ user: { id: user.id, isStaff: true } } as never);
  return user;
}

export function signedOut() {
  vi.mocked(getServerSession).mockResolvedValue(null as never);
}

export function signedInAsNonStaff() {
  return makeUser({}).then((user) => {
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: user.id, isStaff: false } } as never);
  });
}
