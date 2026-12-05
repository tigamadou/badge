"use client";

import { useRef } from "react";
import { Button } from "@/components/ui/Button";

/** Image de partage : aperçu, téléversement et retrait (JPEG, PNG ou WebP, 5 Mo max). */
export function OgImageField({
  imageUrl,
  pending,
  onUpload,
  onRemove,
}: {
  imageUrl: string | null;
  pending: boolean;
  onUpload: (file: File) => void;
  onRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-slate-700">Image de partage</span>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt="Image de partage actuelle" className="mb-2 aspect-[1200/630] w-full max-w-md rounded-lg border border-slate-200 object-cover" />
      ) : (
        <p className="mb-2 text-sm text-slate-500">Aucune image : les réseaux sociaux afficheront un partage sans visuel.</p>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Choisir une image de partage"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onUpload(file);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" className="min-h-11" loading={pending} onClick={() => inputRef.current?.click()}>
          {imageUrl ? "Remplacer l'image" : "Téléverser une image"}
        </Button>
        {imageUrl && (
          <Button type="button" variant="secondary" className="min-h-11" disabled={pending} onClick={onRemove}>
            Retirer l&apos;image
          </Button>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-500">JPEG, PNG ou WebP, 5 Mo maximum. Format conseillé : 1200 × 630 px.</p>
    </div>
  );
}
