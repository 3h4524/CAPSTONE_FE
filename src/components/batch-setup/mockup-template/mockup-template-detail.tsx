"use client";

import { useState } from "react";
import { useTranslation } from "react-i18next";

import { MockupTemplatePreview } from "@/components/batch-setup/mockup-template/mockup-template-preview";
import { GarmentColorSwatch } from "@/components/mockups/garment-color-picker";
import { MockupPhotoPreview } from "@/components/mockups/mockup-photo-preview";
import { MockupSidesStrip } from "@/components/mockups/mockup-sides-strip";
import { WrapPreview } from "@/components/mockups/wrap-preview";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { garmentColorName } from "@/helpers/garment-colors";
import { backgroundKeys, resolveBackground } from "@/helpers/mockup-backgrounds";
import { templateForView, viewOrder } from "@/helpers/mockup-sides";
import { mockupViewLabel, parsePrintArea, templateView, withViewTemplates } from "@/helpers/mockup-template";
import type { MockupTemplate, MockupView, TemplatePlacements, WrapItem } from "@/types/mockup-templates";
import { cn } from "@/utils/cn";

type MockupTemplateDetailProps = {
  template: MockupTemplate | null;
  /** The garment colors picked for this template; the preview can show each of them. */
  colors?: string[];
  /** The backgrounds picked for this template, by garment color; the preview shows the one of the color it is in. */
  backgrounds?: Record<string, string>;
  /** Where this workflow puts the design on a template's photos, by photo; one left out has it where the template does. */
  placements?: TemplatePlacements;
  /** How this workflow arranges the design on a round product's print. */
  wrap?: WrapItem[];
  /** A generated design to show inside the print area. */
  designUrl?: string | null;
  /** The garment color to show the template in; the first picked one when it is not among them. */
  shownColor?: string;
  onShowColor?: (hex: string) => void;
};

export const MockupTemplateDetail = ({ template, colors = [], backgrounds, placements, wrap, designUrl, shownColor, onShowColor }: MockupTemplateDetailProps) => {
  const { t } = useTranslation("common");
  const [view, setView] = useState<MockupView>("front");

  if (!template) {
    return (
      <div className="bg-ink-50 flex h-full flex-col justify-center gap-2 rounded-xl p-5 text-sm">
        <p className="text-ink-900 font-semibold">{t("batchSetup.mockup.noPreview")}</p>
        <p className="text-muted-foreground">{t("batchSetup.mockup.noPreviewHint")}</p>
      </div>
    );
  }

  // A template without the side last looked at is shown from its front.
  const photo = templateForView(template, view) ?? template;
  const sides = withViewTemplates([template]).sort((left, right) => viewOrder(templateView(left)) - viewOrder(templateView(right)));
  const placement = placements?.[photo.id];
  const area = placement ?? parsePrintArea(photo.printAreaConfig);
  const pickedColor = colors.find((hex) => hex.toLowerCase() === shownColor?.toLowerCase()) ?? colors[0];
  const previewColor = pickedColor ?? template.garmentColor;
  const background = resolveBackground(backgrounds, backgroundKeys(pickedColor ? [pickedColor] : [])[0]);

  return (
    <ScrollArea className="h-full [&>[data-radix-scroll-area-viewport]>div]:block!">
      <div className="bg-ink-50 flex flex-col gap-4 rounded-xl p-5" aria-live="polite">
        {wrap ? (
          <WrapPreview key={template.id} template={template} items={wrap} designUrl={designUrl} background={background} />
        ) : (
          <MockupTemplatePreview template={photo} color={previewColor} background={background} placement={placement} designUrl={designUrl} />
        )}
        {!wrap && sides.length > 1 && (
          <div className="flex justify-center">
            <MockupSidesStrip
              active={templateView(photo)}
              onSelect={setView}
              sides={sides.map((side) => ({
                view: templateView(side),
                thumbnail: side.baseImageUrl,
                preview: <MockupPhotoPreview photo={side} garmentColor={template.allowRecolor ? pickedColor : null} background={background} />,
                title: mockupViewLabel(templateView(side), side),
              }))}
            />
          </div>
        )}
        <div>
          <p className="text-ink-900 font-semibold">{template.name}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge variant="secondary">{template.productType}</Badge>
            <Badge variant="outline">{template.outputWidthPx} x {template.outputHeightPx}</Badge>
            {template.allowRecolor && <Badge variant="outline">{t("batchSetup.mockup.recolorable")}</Badge>}
          </div>
        </div>
        {template.allowRecolor && colors.length > 1 && (
          <div>
            <p className="text-ink-500 text-xs font-semibold tracking-wide uppercase">{t("batchSetup.mockup.previewColor")}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {colors.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={t("batchSetup.mockup.previewIn", { name: garmentColorName(hex) })}
                  aria-pressed={hex === pickedColor}
                  onClick={() => onShowColor?.(hex)}
                  className={cn("rounded-full p-0.5", hex === pickedColor && "ring-primary ring-2")}
                >
                  <GarmentColorSwatch hex={hex} className="size-5" />
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="text-muted-foreground space-y-1 text-xs">
          {wrap ? (
            <>
              <p>{t("mockups.wrap.previewNote")}</p>
              {!designUrl && <p>{t("batchSetup.mockup.generateFirst")}</p>}
            </>
          ) : (
            <>
              <p>
                {area
                  ? t("batchSetup.mockup.dashedBoxSize", { width: Math.round(area.width), height: Math.round(area.height) })
                  : t("batchSetup.mockup.dashedBox")}
              </p>
              <p>{designUrl ? t("batchSetup.mockup.shownWithDesign") : t("batchSetup.mockup.generateFirst")}</p>
            </>
          )}
        </div>
      </div>
    </ScrollArea>
  );
};
