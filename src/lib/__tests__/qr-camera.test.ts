import { describe, it, expect } from "vitest";
import {
  CAMERA_ERROR_MESSAGES,
  CAMERA_STORAGE_KEY,
  classifyCameraError,
  labelCameras,
  readStoredCamera,
  writeStoredCamera,
  type CameraStorage,
} from "../qr-camera";

function memoryStorage(initial: Record<string, string> = {}): CameraStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

const throwing: CameraStorage = {
  getItem: () => {
    throw new Error("bloqué");
  },
  setItem: () => {
    throw new Error("bloqué");
  },
  removeItem: () => {
    throw new Error("bloqué");
  },
};

describe("classifyCameraError", () => {
  it("classe les erreurs par nom (DOMException)", () => {
    expect(classifyCameraError({ name: "NotAllowedError" })).toBe("denied");
    expect(classifyCameraError({ name: "PermissionDeniedError" })).toBe("denied");
    expect(classifyCameraError({ name: "SecurityError" })).toBe("denied");
    expect(classifyCameraError({ name: "NotFoundError" })).toBe("not-found");
    expect(classifyCameraError({ name: "DevicesNotFoundError" })).toBe("not-found");
    expect(classifyCameraError({ name: "OverconstrainedError" })).toBe("not-found");
    expect(classifyCameraError({ name: "NotReadableError" })).toBe("busy");
    expect(classifyCameraError({ name: "TrackStartError" })).toBe("busy");
    expect(classifyCameraError({ name: "AbortError" })).toBe("busy");
  });

  it("classe les erreurs texte de html5-qrcode", () => {
    expect(classifyCameraError("Error getting userMedia, error = NotAllowedError: Permission denied")).toBe("denied");
    expect(classifyCameraError(new Error("NotReadableError: Could not start video source"))).toBe("busy");
  });

  it("repli : erreur inconnue", () => {
    expect(classifyCameraError(new Error("boom"))).toBe("unknown");
    expect(classifyCameraError(null)).toBe("unknown");
    expect(classifyCameraError(42)).toBe("unknown");
    expect(classifyCameraError({ name: 7, message: null })).toBe("unknown");
  });

  it("objet sans nom : le message suffit", () => {
    expect(classifyCameraError({ message: "NotFoundError: Requested device not found" })).toBe("not-found");
  });

  it("chaque type d'erreur a un message ; seul « insecure » n'offre pas de nouvel essai", () => {
    for (const [kind, msg] of Object.entries(CAMERA_ERROR_MESSAGES)) {
      expect(msg.title.length).toBeGreaterThan(0);
      expect(msg.hint.length).toBeGreaterThan(0);
      expect(msg.retry).toBe(kind !== "insecure");
    }
  });
});

describe("labelCameras", () => {
  it("numérote les caméras arrière et avant quand il y en a plusieurs", () => {
    expect(
      labelCameras([
        { id: "a", label: "camera2 0, facing back" },
        { id: "b", label: "camera2 2, facing back" },
        { id: "c", label: "camera2 1, facing front" },
      ]),
    ).toEqual([
      { id: "a", label: "Caméra arrière 1" },
      { id: "b", label: "Caméra arrière 2" },
      { id: "c", label: "Caméra avant" },
    ]);
  });

  it("reconnaît les libellés français et « environment »", () => {
    expect(labelCameras([{ id: "a", label: "Caméra arrière" }, { id: "b", label: "Caméra frontale avant" }])).toEqual([
      { id: "a", label: "Caméra arrière" },
      { id: "b", label: "Caméra avant" },
    ]);
    expect(labelCameras([{ id: "a", label: "Rear camera" }])[0].label).toBe("Caméra arrière");
    expect(labelCameras([{ id: "a", label: "environment" }])[0].label).toBe("Caméra arrière");
  });

  it("caméras sans orientation connue ou sans libellé : « Caméra n »", () => {
    expect(labelCameras([{ id: "a", label: "" }, { id: "b", label: "HD Webcam" }])).toEqual([
      { id: "a", label: "Caméra 1" },
      { id: "b", label: "Caméra 2" },
    ]);
    expect(labelCameras([{ id: "a", label: "HD Webcam" }])).toEqual([{ id: "a", label: "Caméra" }]);
  });
});

describe("mémorisation de la caméra", () => {
  it("lit et écrit sous la clé dédiée", () => {
    const s = memoryStorage();
    expect(readStoredCamera(s)).toBeNull();
    writeStoredCamera(s, "cam-1");
    expect(s.data[CAMERA_STORAGE_KEY]).toBe("cam-1");
    expect(readStoredCamera(s)).toBe("cam-1");
    writeStoredCamera(s, null);
    expect(readStoredCamera(s)).toBeNull();
  });

  it("ignore une valeur vide", () => {
    expect(readStoredCamera(memoryStorage({ [CAMERA_STORAGE_KEY]: "" }))).toBeNull();
  });

  it("stockage absent ou bloqué : aucune erreur", () => {
    expect(readStoredCamera(null)).toBeNull();
    expect(readStoredCamera(throwing)).toBeNull();
    expect(() => writeStoredCamera(throwing, "x")).not.toThrow();
    expect(() => writeStoredCamera(null, "x")).not.toThrow();
  });
});
