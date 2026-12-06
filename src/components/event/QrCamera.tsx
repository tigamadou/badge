"use client";

import { useEffect, useRef, useState } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import { ScannerFrame } from "./ScannerFrame";
import { Icon } from "../ui/Icon";
import {
  CAMERA_ERROR_MESSAGES,
  classifyCameraError,
  labelCameras,
  readStoredCamera,
  writeStoredCamera,
  type CameraErrorKind,
  type CameraOption,
} from "@/lib/qr-camera";

type CameraState = { kind: "starting" } | { kind: "running" } | { kind: "error"; error: CameraErrorKind };

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

async function stopScanner(scanner: Html5Qrcode): Promise<void> {
  try {
    if (scanner.isScanning) await scanner.stop();
    scanner.clear();
  } catch {
    /* déjà arrêté */
  }
}

// Caméra de lecture de QR (html5-qrcode, mode sans interface) : démarre seule sur la caméra
// mémorisée ou, à défaut, sur la caméra arrière ; affiche ses propres messages d'état et, quand
// l'appareil en a plusieurs, la liste « Caméra ». `onDecode` peut changer sans relancer la caméra.
export function QrCamera({ elementId, onDecode }: { elementId: string; onDecode: (text: string) => void }) {
  const onDecodeRef = useRef(onDecode);
  // Un démarrage attend la fin de l'arrêt précédent (changement de caméra, double montage) :
  // deux flux ne s'ouvrent jamais en même temps sur le même élément.
  const stoppingRef = useRef<Promise<void>>(Promise.resolve());
  const [state, setState] = useState<CameraState>({ kind: "starting" });
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [activeId, setActiveId] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onDecodeRef.current = onDecode;
  });

  useEffect(() => {
    let cancelled = false;
    let scanner: Html5Qrcode | null = null;
    let started: Promise<unknown> = Promise.resolve();

    const decode = (text: string) => onDecodeRef.current(text);
    const run = async () => {
      await stoppingRef.current;
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) setState({ kind: "error", error: "insecure" });
        return;
      }
      const { Html5Qrcode } = await import("html5-qrcode");
      if (cancelled) return;
      const instance = new Html5Qrcode(elementId, { verbose: false });
      scanner = instance;
      const storage = browserStorage();
      const preferred = selected ?? readStoredCamera(storage);
      const startOn = (source: string | MediaTrackConstraints) => {
        started = instance.start(source, { fps: 10 }, decode, () => {});
        return started;
      };
      try {
        try {
          await startOn(preferred ?? { facingMode: "environment" });
        } catch (err) {
          // Caméra mémorisée disparue (autre appareil, caméra débranchée) : retour à la caméra arrière.
          if (!preferred || classifyCameraError(err) !== "not-found") throw err;
          writeStoredCamera(storage, null);
          await startOn({ facingMode: "environment" });
        }
      } catch (err) {
        // Le message affiché est générique : l'erreur brute du navigateur sert au diagnostic.
        console.warn("Caméra : démarrage impossible.", err);
        if (!cancelled) setState({ kind: "error", error: classifyCameraError(err) });
        return;
      }
      if (cancelled) return;
      setState({ kind: "running" });
      try {
        setActiveId(instance.getRunningTrackSettings().deviceId ?? "");
      } catch {
        setActiveId("");
      }
      const devices = await Html5Qrcode.getCameras().catch(() => []);
      if (!cancelled) setCameras(labelCameras(devices));
    };
    void run();

    return () => {
      cancelled = true;
      stoppingRef.current = (async () => {
        await started.catch(() => {});
        if (scanner) await stopScanner(scanner);
      })();
    };
  }, [elementId, selected, attempt]);

  function chooseCamera(id: string) {
    writeStoredCamera(browserStorage(), id);
    setState({ kind: "starting" });
    setSelected(id);
  }

  function retry() {
    setState({ kind: "starting" });
    setAttempt((n) => n + 1);
  }

  const error = state.kind === "error" ? CAMERA_ERROR_MESSAGES[state.error] : null;

  return (
    <div className="space-y-2">
      <ScannerFrame>
        {/* html5-qrcode impose `position: relative` en style en ligne sur son conteneur : le
            positionnement dans le cadre est porté par l'enveloppe. */}
        <div className="absolute inset-0">
          <div
            id={elementId}
            className="h-full w-full [&_video]:!h-full [&_video]:!w-full [&_video]:object-cover"
          />
        </div>
        {state.kind === "running" ? (
          <span className="absolute bottom-2 left-2 z-10 inline-flex items-center gap-1.5 rounded-md bg-slate-900/70 px-2 py-0.5 text-xs text-slate-100">
            <span className="h-1.5 w-1.5 rounded-full bg-turquoise" /> En direct
          </span>
        ) : (
          <div
            role={error ? "alert" : "status"}
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-slate-900 px-6 text-center text-sm text-slate-100"
          >
            {error ? (
              <>
                <Icon name="alert-triangle" size={24} className="text-gold" />
                <p className="font-medium">{error.title}</p>
                <p className="text-slate-400">{error.hint}</p>
                {error.retry ? (
                  <button
                    type="button"
                    onClick={retry}
                    className="mt-2 rounded-lg bg-turquoise px-4 py-1.5 text-sm font-medium text-navy hover:bg-turquoise-strong hover:text-white"
                  >
                    Réessayer
                  </button>
                ) : null}
              </>
            ) : (
              <>
                <span className="h-6 w-6 animate-spin rounded-full border-2 border-turquoise border-t-transparent" />
                <p className="font-medium">Activation de la caméra…</p>
                <p className="text-slate-400">Autorisez l&apos;accès si le navigateur le demande.</p>
              </>
            )}
          </div>
        )}
      </ScannerFrame>
      {state.kind === "running" && cameras.length > 1 ? (
        <label className="mx-auto flex max-w-[360px] items-center gap-2 text-sm text-slate-600">
          <span className="shrink-0">Caméra</span>
          <select
            value={selected ?? activeId}
            onChange={(e) => chooseCamera(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-navy focus:border-transparent focus:outline-none focus:ring-2 focus:ring-navy"
          >
            {cameras.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}
