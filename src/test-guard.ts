// Garde-fou des tests : Vitest ne tourne que sur une base dont le nom finit par
// `_test`, jamais sur une base de dev (que la remise a zero des tests viderait).
// Dans l'environnement d'un agent (AGENT_LOT), seule la base de test de son lot
// est acceptee : ni `badge_test`, ni la base d'un autre lot.
export function assertTestDatabase(
  url: string | undefined,
  lot: string | undefined = process.env.AGENT_LOT,
): void {
  let name = "";
  try {
    name = new URL(url ?? "").pathname.replace(/^\//, "");
  } catch {
    // URL absente ou invalide : refusee ci-dessous.
  }
  const shown = name || "(URL absente ou invalide)";
  if (lot) {
    const expected = `badge_${lot.replaceAll("-", "_")}_test`;
    if (name !== expected) {
      throw new Error(
        `Tests refusés : la base « ${shown} » n'est pas la base de test du lot « ${lot} » (base attendue : ${expected}). Lancez-les avec \`make test\`.`,
      );
    }
    return;
  }
  if (!name.endsWith("_test")) {
    throw new Error(
      `Tests refusés : la base « ${shown} » n'est pas une base de test (nom attendu en _test). Lancez-les avec \`make test\`.`,
    );
  }
}
