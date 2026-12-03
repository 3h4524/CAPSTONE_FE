"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { MockupPhotoPreview } from "@/components/mockups/mockup-photo-preview";
import { patternCopies, placesOfWrap } from "@/helpers/wrap-layout";
import { leadOf, wrapAspect, wrapPhotos, wrapPlaceLabel } from "@/helpers/wrap-places";
import { parseWrapView, wrapColumns } from "@/helpers/wrap-view";
import type { MockupTemplate, WrapItem, WrapPlace } from "@/types/mockup-templates";
import { cn } from "@/utils/cn";

type WrapPreviewProps = {
  template: MockupTemplate;
  items: WrapItem[];
  /** The design shown on the product; plain boxes stand for it otherwise. */
  designUrl?: string | null;
  /** The product lifted onto this color, when its photo has a mask. */
  background?: string | null;
};

const PREVIEW_WIDTH = 640;
const PRINT_WIDTH = 1600;
const PLAIN_BOX = "rgba(16, 185, 129, 0.35)";

const useLoadedImage = (url: string | null | undefined) => {
  const [loaded, setLoaded] = useState<{ url: string; image: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!url) return;
    let current = true;
    const image = new window.Image();
    image.onload = () => {
      if (current) setLoaded({ url, image });
    };
    image.src = url;
    return () => {
      current = false;
    };
  }, [url]);
  return loaded && loaded.url === url ? loaded.image : null;
};

// The print laid flat, as the editor shows it.
const drawPrint = (items: WrapItem[], aspect: number, design: HTMLImageElement | null) => {
  const canvas = document.createElement("canvas");
  canvas.width = PRINT_WIDTH;
  canvas.height = Math.round(PRINT_WIDTH / aspect);
  const context = canvas.getContext("2d");
  if (!context) return null;
  for (const item of items) {
    for (const box of [...patternCopies(item, aspect), item]) {
      const [width, height] = [box.width * canvas.width, box.height * canvas.height];
      const ratio = design ? Math.min(width / design.naturalWidth, height / design.naturalHeight) : 0;
      const [drawnWidth, drawnHeight] = design ? [design.naturalWidth * ratio, design.naturalHeight * ratio] : [width, height];
      context.save();
      context.translate((box.x + box.width / 2) * canvas.width, (box.y + box.height / 2) * canvas.height);
      context.rotate((item.rotation * Math.PI) / 180);
      if (design) context.drawImage(design, -drawnWidth / 2, -drawnHeight / 2, drawnWidth, drawnHeight);
      else {
        context.fillStyle = PLAIN_BOX;
        context.fillRect(-drawnWidth / 2, -drawnHeight / 2, drawnWidth, drawnHeight);
      }
      context.restore();
    }
  }
  return canvas;
};

// Bends the print around the product, one column of the photo at a time.
const drawOnPhoto = (canvas: HTMLCanvasElement, photo: MockupTemplate, print: HTMLCanvasElement) => {
  const context = canvas.getContext("2d");
  const view = parseWrapView(photo.printAreaConfig);
  if (!context || !view) return;
  const scale = canvas.width / photo.outputWidthPx;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = "high";
  const columnAt = wrapColumns(view);
  for (let x = 0; x < canvas.width; x++) {
    const column = columnAt((x + 0.5) / scale);
    if (!column) continue;
    // As much of the print as the column is wide: more of it the nearer it is to the product's edge.
    const next = columnAt((x + 1.5) / scale) ?? columnAt((x - 0.5) / scale);
    const width = Math.max(1, next ? Math.abs(next.share - column.share) * print.width : 1);
    const from = Math.min(Math.max(column.share * print.width - width / 2, 0), print.width - width);
    context.drawImage(print, from, 0, width, print.height, x, column.top * scale, 1, (column.bottom - column.top) * scale);
  }
};

/** The photos of a round product with the design bent around it as it is arranged, as its mock-ups will show it. */
export const WrapPreview = ({ template, items, designUrl, background }: WrapPreviewProps) => {
  const { t } = useTranslation("common");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [chosen, setChosen] = useState<WrapPlace | null>(null);
  const design = useLoadedImage(designUrl);
  const photos = wrapPhotos(template);
  const aspect = wrapAspect(template);
  const made = placesOfWrap(items, photos);
  const place = chosen && photos.some((photo) => photo.place === chosen) ? chosen : (leadOf(photos.filter((photo) => made.includes(photo.place))) ?? leadOf(photos))?.place;
  const photo = photos.find((item) => item.place === place)?.template ?? null;
  const print = useMemo(() => (aspect ? drawPrint(items, aspect, design) : null), [items, aspect, design]);
  const photoId = photo?.id;

  useEffect(() => {
    if (canvas.current && photo && print) drawOnPhoto(canvas.current, photo, print);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the photo is the same while its id is
  }, [photoId, print]);

  if (!photo || !aspect) return null;
  return (
    <div className="space-y-2">
      <div
        className="bg-card relative isolate w-full overflow-hidden rounded-lg"
        style={{ aspectRatio: `${photo.outputWidthPx || 1} / ${photo.outputHeightPx || 1}` }}
        role="img"
        aria-label={t("mockups.wrap.previewOf", { place: wrapPlaceLabel(photos.find((item) => item.place === place)!.place) })}
      >
        <MockupPhotoPreview photo={photo} background={background} />
        <canvas
          key={photo.id}
          ref={canvas}
          width={PREVIEW_WIDTH}
          height={Math.round((PREVIEW_WIDTH * (photo.outputHeightPx || 1)) / (photo.outputWidthPx || 1))}
          className="pointer-events-none absolute inset-0 size-full mix-blend-multiply"
          data-testid="wrap-preview"
        />
      </div>
      <div className="flex justify-center gap-1.5" role="radiogroup" aria-label={t("mockups.wrap.previewPlaces")}>
        {photos.map((item) => (
          <button
            key={item.place}
            type="button"
            role="radio"
            aria-checked={item.place === place}
            onClick={() => setChosen(item.place)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs",
              item.place === place ? "border-primary text-ink-900 font-medium" : "border-ink-200 text-ink-600 hover:border-ink-300",
              !made.includes(item.place) && "opacity-60"
            )}
            title={made.includes(item.place) ? undefined : t("mockups.wrap.noMockup")}
          >
            {wrapPlaceLabel(item.place)}
          </button>
        ))}
      </div>
    </div>
  );
};
