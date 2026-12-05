export const TRIGGER_LABELS = { AUTO: "Automatique", MANUAL: "Manuelle" } as const;

const UNITS = ["Ko", "Mo", "Go", "To"];
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

// Unites binaires (1 Ko = 1024 o) affichees Ko / Mo / Go, virgule francaise.
export function formatSize(bytes: number | null): string {
  if (bytes === null) return "—";
  if (bytes < 1024) return `${bytes} o`;
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${nf.format(value)} ${UNITS[unit]}`;
}

export function formatDuration(ms: number | null): string {
  if (ms === null) return "—";
  const total = Math.floor(ms / 1000);
  if (total < 60) return `${total} s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes} min ${String(total % 60).padStart(2, "0")} s`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}
