// Detecte une session NextAuth cote navigateur, sans jamais lever d'erreur.
export async function hasSession(fetchFn: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetchFn("/api/auth/session", { cache: "no-store" });
    if (!res.ok) return false;
    const data = (await res.json()) as { user?: unknown } | null;
    return Boolean(data && data.user);
  } catch {
    return false;
  }
}
