// Appels réseau et logique pure du formulaire d'une page publique (testables sans DOM).
import { DESCRIPTION_MAX, TITLE_MAX } from "@/lib/site-pages/limits";

export type EditableFields = { title: string; description: string; noindex: boolean };
export type FetchFn = typeof fetch;

/** Seuls les champs modifiés partent dans le PATCH ; vide = rétablit la valeur par défaut. */
export function buildPatch(initial: EditableFields, current: EditableFields): Partial<EditableFields> {
  const patch: Partial<EditableFields> = {};
  const title = current.title.trim();
  const description = current.description.trim();
  if (title !== initial.title.trim()) patch.title = title.slice(0, TITLE_MAX);
  if (description !== initial.description.trim()) patch.description = description.slice(0, DESCRIPTION_MAX);
  if (current.noindex !== initial.noindex) patch.noindex = current.noindex;
  return patch;
}

const url = (key: string) => `/api/platform/pages/${encodeURIComponent(key)}`;

async function ensureOk(res: Response): Promise<Response> {
  if (!res.ok) throw res;
  return res;
}

export async function savePage(key: string, patch: Partial<EditableFields>, fetchFn: FetchFn = fetch) {
  return ensureOk(
    await fetchFn(url(key), {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    }),
  );
}

/** Demande confirmation puis rétablit les valeurs par défaut ; `false` si l'utilisateur renonce. */
export async function resetPage(key: string, confirmFn: (message: string) => boolean, fetchFn: FetchFn = fetch) {
  if (!confirmFn("Rétablir les valeurs par défaut ? Le titre, la description, l'image de partage et l'indexation de cette page seront réinitialisés.")) {
    return false;
  }
  await ensureOk(await fetchFn(url(key), { method: "DELETE" }));
  return true;
}

export async function uploadOgImage(key: string, file: File, fetchFn: FetchFn = fetch) {
  const form = new FormData();
  form.set("file", file);
  return ensureOk(await fetchFn(`${url(key)}/image`, { method: "POST", body: form }));
}

export async function removeOgImage(key: string, fetchFn: FetchFn = fetch) {
  return ensureOk(await fetchFn(`${url(key)}/image`, { method: "DELETE" }));
}
