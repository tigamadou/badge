// Caracteres de controle (retires par les navigateurs : `/\t/evil.com` devient `//evil.com`) et backslash.
const UNSAFE_CHARS = /[\u0000-\u001f\u007f\\]/;

// Valide une destination de redirection fournie par l'utilisateur (parametre `next`).
// Seul un chemin interne est accepte : ni URL absolue, ni protocol-relative (`//host`),
// ni backslash (que certains navigateurs normalisent en `/`). Renvoie null si invalide,
// a charge de l'appelant de retomber sur sa destination par defaut -- jamais d'erreur
// exposant la valeur recue.
export function safeInternalPath(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith("/")) return null;
  if (value.startsWith("//")) return null;
  if (UNSAFE_CHARS.test(value)) return null;
  return value;
}
