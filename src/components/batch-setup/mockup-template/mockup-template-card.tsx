"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslation } from "react-i18next";

import { GarmentColorSwatch } from "@/components/mockups/garment-color-picker";
import { MockupKindBadge } from "@/components/mockups/mockup-kind-badge";
import { Checkbox } from "@/components/ui/checkbox";
import { previewFallbackFor } from "@/helpers/preview-fallback";
import { coverPhoto, wrapPhotos } from "@/helpers/wrap-places";
import type { MockupTemplate } from "@/types/mockup-templates";
import { cn } from "@/utils/cn";

type MockupTemplateCardProps = {
  template: MockupTemplate;
  selected: boolean;
  onToggle: (id: string) => void;
  /** Called when the pointer or keyboard focus reaches the card, so a preview can follow it. */
  onFocusTemplate?: (id: string) => void;
  /** The garment colors picked for this template. */
  colors?: string[];
};

// The template's own photo, cropped square; the stored preview is used when there is one.
const TemplateThumbnail = ({ template }: { template: MockupTemplate }) => {
  const [failed, setFailed] = useState(false);
  const photo = coverPhoto(template);
  const source = photo.previewImageUrl ?? photo.baseImageUrl;

  return failed || !source ? (
    <span aria-hidden="true" className={cn("size-14 shrink-0 rounded-lg bg-linear-to-br", previewFallbackFor(template.id))} />
  ) : (
    <Image
      src={source}
      alt=""
      width={56}
      height={56}
      unoptimized
      onError={() => setFailed(true)}
      className="size-14 shrink-0 rounded-lg object-cover"
    />
  );
};

export const MockupTemplateCard = ({ template, selected, onToggle, onFocusTemplate, colors = [] }: MockupTemplateCardProps) => {
  const { t } = useTranslation("common");
  return (
  <label
    onPointerEnter={() => onFocusTemplate?.(template.id)}
    onFocusCapture={() => onFocusTemplate?.(template.id)}
    className={cn(
      "bg-card flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
      selected ? "border-primary ring-primary/20 ring-2" : "border-ink-200 hover:border-ink-300"
    )}
  >
    <Checkbox checked={selected} onCheckedChange={() => onToggle(template.id)} aria-label={template.name} className="mt-1" />
    <TemplateThumbnail template={template} />
    <span className="min-w-0 flex-1">
      <span className="text-ink-900 block truncate text-sm font-semibold">{template.name}</span>
      <span className="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="line-clamp-2">{template.productType}</span>
        {template.allowRecolor && <span>· {t("batchSetup.mockup.recolorableLower")}</span>}
        {template.views && template.views.length > 0 && (
          <span>· {t(wrapPhotos(template).length > 0 ? "mockups.wrap.placeCount" : "batchSetup.mockup.sides", { count: template.views.length + 1 })}</span>
        )}
        {(selected && colors.length > 0 ? colors : template.garmentColor ? [template.garmentColor] : []).map((hex) => (
          <GarmentColorSwatch key={hex} hex={hex} />
        ))}
      </span>
      <MockupKindBadge template={template} className="mt-1 max-w-full truncate" />
    </span>
  </label>
  );
};
