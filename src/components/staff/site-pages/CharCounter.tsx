export type CounterState = "normal" | "over-hint" | "at-max";

export function counterState(length: number, hint: number, max: number): CounterState {
  if (length >= max) return "at-max";
  if (length > hint) return "over-hint";
  return "normal";
}

const TONE: Record<CounterState, string> = {
  normal: "text-slate-500",
  "over-hint": "text-warn",
  "at-max": "text-rose-600",
};

const BAR: Record<CounterState, string> = {
  normal: "bg-turquoise",
  "over-hint": "bg-warn",
  "at-max": "bg-rose-600",
};

/** Compteur de caractères avec repère conseillé (marque sur la jauge) et maximum. */
export function CharCounter({ length, hint, max }: { length: number; hint: number; max: number }) {
  const state = counterState(length, hint, max);
  return (
    <div className="mt-1">
      <div className="relative h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div className={`h-full ${BAR[state]}`} style={{ width: `${Math.min(100, (length / max) * 100)}%` }} />
        <div className="absolute inset-y-0 w-0.5 bg-slate-400" style={{ left: `${(hint / max) * 100}%` }} />
      </div>
      <p aria-live="polite" className={`mt-1 text-xs ${TONE[state]}`}>
        {length} / {hint} caractères conseillés (maximum {max})
        {state === "over-hint" && " : au-delà du repère, le texte risque d'être tronqué dans les résultats."}
        {state === "at-max" && " : maximum atteint."}
      </p>
    </div>
  );
}
