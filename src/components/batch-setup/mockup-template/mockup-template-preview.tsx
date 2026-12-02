"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslation } from "react-i18next";

import { parsePrintArea } from "@/helpers/mockup-template";
import { previewFallbackFor } from "@/helpers/preview-fallback";
import { parsePlace } from "@/helpers/wrap-places";
import type { MockupTemplate, MockupTemplatePlacement } from "@/types/mockup-templates";
import { cn } from "@/utils/cn";

type MockupTemplatePreviewProps = {
  template: MockupTemplate;
  /** The garment color to show; ignored for templates that cannot be recolored. */
  color?: string | null;
  /** The background to show the garment on; needs the template's garment mask. */
  background?: string | null;
  /** Where this workflow puts the design, when it is not where the template has it. */
  placement?: MockupTemplatePlacement;
  /** A generated design to place in the print area; without one the area is only outlined. */
  designUrl?: string | null;
  className?: string;
};

const percent = (value: number, total: number) => `${(value / total) * 100}%`;

// The template's own photo with its print area outlined and, when known, a real design placed in it,
// so a seller can see what the garment looks like and where the artwork would land.
export const MockupTemplatePreview = ({ template, color, background, placement, designUrl, className }: MockupTemplatePreviewProps) => {
  // Kept per photo: the panel reuses this preview for every template pointed at, and one broken photo
  // must not leave the fallback over the next template's working one.
  const { t } = useTranslation("common");
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
  const photoFailed = failedPhotoUrl === template.baseImageUrl;
  // A design goes anywhere on a mug's print: no box on its photo says where.
  const area = parsePlace(template.printAreaConfig) ? null : (placement ?? parsePrintArea(template.printAreaConfig));
  const width = template.outputWidthPx || 1;
  const height = template.outputHeightPx || 1;
  const tint = color && template.allowRecolor && template.garmentMaskUrl ? { color, maskUrl: template.garmentMaskUrl } : null;
  // An approximation of the finished mock-up: the photo is shown through the garment mask, over the chosen color.
  const cutOut =
    background && template.garmentMaskUrl
      ? { maskImage: `url(${template.garmentMaskUrl})`, WebkitMaskImage: `url(${template.garmentMaskUrl})`, maskSize: "100% 100%", WebkitMaskSize: "100% 100%" }
      : undefined;

  return (
    <div
      className={cn("bg-ink-100 relative w-full overflow-hidden rounded-lg", className)}
      style={{ aspectRatio: `${width} / ${height}`, backgroundColor: cutOut ? (background ?? undefined) : undefined }}
      data-testid="mockup-preview"
    >
      {photoFailed ? (
        // Without the photo, a chosen background is still shown (behind the garment's tinted shape).
        !cutOut && <span aria-hidden="true" className={cn("absolute inset-0 bg-linear-to-br", previewFallbackFor(template.id))} />
      ) : (
        <Image
          src={template.baseImageUrl}
          alt={template.name}
          fill
          unoptimized
          sizes="320px"
          className="object-cover"
          style={cutOut}
          onError={() => setFailedPhotoUrl(template.baseImageUrl)}
        />
      )}
      {tint && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 mix-blend-multiply"
          style={{
            backgroundColor: tint.color,
            maskImage: `url(${tint.maskUrl})`,
            WebkitMaskImage: `url(${tint.maskUrl})`,
            maskSize: "100% 100%",
            WebkitMaskSize: "100% 100%",
          }}
        />
      )}
      {area && (
        // A white dashed line with a thin dark outline, so the frame shows on a white shirt and on a black one.
        <div
          className={cn(
            "absolute overflow-hidden border-2 border-dashed border-white/90 shadow-[0_0_0_1px_rgb(0_0_0/0.4),inset_0_0_0_1px_rgb(0_0_0/0.25)]",
            !designUrl && "bg-white/10"
          )}
          style={{
            left: percent(area.x, width),
            top: percent(area.y, height),
            width: percent(area.width, width),
            height: percent(area.height, height),
            transform: placement?.rotation ? `rotate(${placement.rotation}deg)` : undefined,
          }}
          data-testid="print-area"
        >
          {designUrl && (
            // object-contain mirrors how the design is fitted into the print area when mock-ups are made.
            <Image src={designUrl} alt={t("batchSetup.mockup.designInArea")} fill unoptimized sizes="200px" className="object-contain" />
          )}
        </div>
      )}
    </div>
  );
};
