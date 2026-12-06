"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHead } from "@/components/ui/Card";
import { Alert } from "@/components/ui/Feedback";
import { Switch } from "@/components/ui/FormControls";
import { useAsyncAction } from "@/hooks/useAsyncAction";
import { DESCRIPTION_HINT, DESCRIPTION_MAX, TITLE_HINT, TITLE_MAX } from "@/lib/site-pages/limits";
import { buildPatch, removeOgImage, resetPage, savePage, uploadOgImage } from "./actions";
import { CharCounter } from "./CharCounter";
import { OgImageField } from "./OgImageField";
import { SearchPreview } from "./SearchPreview";

export type SitePageFormProps = {
  pageKey: string;
  label: string;
  displayUrl: string;
  defaultTitle: string;
  defaultDescription: string;
  /** Surcharges enregistrées (chaîne vide = valeur par défaut). */
  initial: { title: string; description: string; noindex: boolean };
  ogImagePath: string | null;
  indexingClosed: boolean;
  canEdit: boolean;
};

const FIELD =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-navy disabled:bg-slate-50";

export function SitePageForm(props: SitePageFormProps) {
  const router = useRouter();
  const { pageKey, initial } = props;
  const [saved, setSaved] = useState(initial);
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description);
  const [noindex, setNoindex] = useState(initial.noindex);
  const [imageUrl, setImageUrl] = useState(props.ogImagePath);

  const patch = buildPatch(saved, { title, description, noindex });
  const dirty = Object.keys(patch).length > 0;

  const save = useAsyncAction(
    async () => {
      await savePage(pageKey, patch);
    },
    {
      success: "Page enregistrée.",
      error: "Échec de l'enregistrement de la page.",
      onSuccess: () => {
        setSaved({ title: title.trim(), description: description.trim(), noindex });
        router.refresh();
      },
    },
  );

  const reset = useAsyncAction(
    async () => resetPage(pageKey, (message) => window.confirm(message)),
    {
      success: "Valeurs par défaut rétablies.",
      error: "Échec du rétablissement.",
      onSuccess: (done) => {
        if (!done) return;
        const empty = { title: "", description: "", noindex: false };
        setSaved(empty);
        setTitle("");
        setDescription("");
        setNoindex(false);
        setImageUrl(null);
        router.refresh();
      },
    },
  );

  const upload = useAsyncAction(
    async (file: File) => {
      const res = await uploadOgImage(pageKey, file);
      return (await res.json()) as { page: { ogImagePath: string | null } };
    },
    {
      success: "Image de partage enregistrée.",
      error: "Échec du téléversement de l'image.",
      onSuccess: ({ page }) => {
        // Le paramètre contourne le cache de 5 minutes de l'URL stable pour l'aperçu.
        setImageUrl(page.ogImagePath ? `${page.ogImagePath}?v=${Date.now()}` : null);
        router.refresh();
      },
    },
  );

  const remove = useAsyncAction(async () => removeOgImage(pageKey), {
    success: "Image de partage retirée.",
    error: "Échec du retrait de l'image.",
    onSuccess: () => {
      setImageUrl(null);
      router.refresh();
    },
  });

  return (
    <fieldset disabled={!props.canEdit} className="m-0 min-w-0 max-w-3xl space-y-4 border-0 p-0">
      {!props.canEdit && (
        <Alert tone="info">Cette page est affichée en lecture seule : vous n&apos;avez pas le droit de la modifier.</Alert>
      )}
      {props.indexingClosed && (
        <Alert tone="warn">
          L&apos;indexation est fermée sur cet environnement : les moteurs de recherche n&apos;indexent rien, quels que
          soient ces réglages.
        </Alert>
      )}

      <SearchPreview
        title={title}
        description={description}
        defaultTitle={props.defaultTitle}
        defaultDescription={props.defaultDescription}
        url={props.displayUrl}
      />

      <Card>
        <CardHead title={props.label} subtitle="Texte affiché dans les résultats de recherche et lors du partage du lien." />
        <CardBody className="space-y-5">
          <div>
            <label htmlFor="site-page-title" className="mb-1 block text-sm font-medium text-slate-700">
              Titre
            </label>
            <input
              id="site-page-title"
              className={FIELD}
              value={title}
              maxLength={TITLE_MAX}
              placeholder={props.defaultTitle}
              onChange={(e) => setTitle(e.target.value)}
            />
            <CharCounter length={title.length} hint={TITLE_HINT} max={TITLE_MAX} />
          </div>
          <div>
            <label htmlFor="site-page-description" className="mb-1 block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="site-page-description"
              rows={3}
              className={FIELD}
              value={description}
              maxLength={DESCRIPTION_MAX}
              placeholder={props.defaultDescription}
              onChange={(e) => setDescription(e.target.value)}
            />
            <CharCounter length={description.length} hint={DESCRIPTION_HINT} max={DESCRIPTION_MAX} />
          </div>
          <OgImageField
            imageUrl={imageUrl}
            pending={upload.pending || remove.pending}
            onUpload={(file) => void upload.run(file)}
            onRemove={() => void remove.run()}
          />
          <Switch checked={noindex} onChange={setNoindex} label="Ne pas indexer cette page" />
        </CardBody>
      </Card>

      {props.canEdit && (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button type="button" variant="secondary" className="min-h-11" loading={reset.pending} onClick={() => void reset.run()}>
            Rétablir les valeurs par défaut
          </Button>
          <Button type="button" className="min-h-11" disabled={!dirty} loading={save.pending} onClick={() => void save.run()}>
            Enregistrer
          </Button>
        </div>
      )}
    </fieldset>
  );
}
