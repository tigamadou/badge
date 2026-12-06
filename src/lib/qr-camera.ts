// Logique pure de la caméra de lecture de QR (scanner de badges, poste d'impression sur place) :
// classement des erreurs du navigateur, libellés lisibles des caméras, caméra mémorisée sur l'appareil.

export type CameraErrorKind = "insecure" | "denied" | "not-found" | "busy" | "unknown";

export const CAMERA_ERROR_MESSAGES: Record<CameraErrorKind, { title: string; hint: string; retry: boolean }> = {
  insecure: {
    title: "Caméra indisponible sur une connexion non sécurisée.",
    hint: "Ouvrez la page en https.",
    retry: false,
  },
  denied: {
    title: "Accès à la caméra refusé.",
    hint: "Autorisez la caméra dans les réglages du navigateur, puis réessayez.",
    retry: true,
  },
  "not-found": {
    title: "Aucune caméra détectée.",
    hint: "Branchez ou activez une caméra, puis réessayez.",
    retry: true,
  },
  busy: {
    title: "La caméra est utilisée par une autre application.",
    hint: "Fermez-la, puis réessayez.",
    retry: true,
  },
  unknown: {
    title: "Impossible de démarrer la caméra.",
    hint: "Réessayez, ou utilisez la saisie manuelle.",
    retry: true,
  },
};

const ERROR_NAMES: [CameraErrorKind, string[]][] = [
  ["denied", ["NotAllowedError", "PermissionDeniedError", "SecurityError"]],
  ["not-found", ["NotFoundError", "DevicesNotFoundError", "OverconstrainedError"]],
  ["busy", ["NotReadableError", "TrackStartError", "AbortError"]],
];

// html5-qrcode rejette tantôt une DOMException, tantôt une chaîne qui en reprend le nom.
export function classifyCameraError(err: unknown): CameraErrorKind {
  let text = "";
  if (typeof err === "string") text = err;
  else if (err && typeof err === "object") {
    const { name, message } = err as { name?: unknown; message?: unknown };
    text = `${typeof name === "string" ? name : ""} ${typeof message === "string" ? message : ""}`;
  }
  for (const [kind, names] of ERROR_NAMES) {
    if (names.some((n) => text.includes(n))) return kind;
  }
  return "unknown";
}

export type CameraOption = { id: string; label: string };

const BACK = /back|rear|arri[eè]re|environment/i;
const FRONT = /front|avant|user|facing front/i;

// Les libellés bruts (« camera2 0, facing back ») sont remplacés par « Caméra arrière 1 », « Caméra avant »… :
// numéro seulement quand le groupe compte plusieurs caméras.
export function labelCameras(devices: { id: string; label: string }[]): CameraOption[] {
  const groups = devices.map((d) => (BACK.test(d.label) ? "Caméra arrière" : FRONT.test(d.label) ? "Caméra avant" : "Caméra"));
  const totals = new Map<string, number>();
  for (const g of groups) totals.set(g, (totals.get(g) ?? 0) + 1);
  const seen = new Map<string, number>();
  return devices.map((d, i) => {
    const group = groups[i];
    const n = (seen.get(group) ?? 0) + 1;
    seen.set(group, n);
    return { id: d.id, label: totals.get(group)! > 1 ? `${group} ${n}` : group };
  });
}

export const CAMERA_STORAGE_KEY = "badge.qr-camera.deviceId";

export type CameraStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

// Stockage absent (navigation privée, données bloquées) : on retombe sur la caméra arrière par défaut.
export function readStoredCamera(storage: CameraStorage | null): string | null {
  try {
    return storage?.getItem(CAMERA_STORAGE_KEY) || null;
  } catch {
    return null;
  }
}

export function writeStoredCamera(storage: CameraStorage | null, id: string | null): void {
  try {
    if (id) storage?.setItem(CAMERA_STORAGE_KEY, id);
    else storage?.removeItem(CAMERA_STORAGE_KEY);
  } catch {
    /* préférence de confort : perdue sans conséquence */
  }
}
