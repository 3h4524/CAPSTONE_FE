"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";

import { GarmentColorPicker, GarmentColorSwatch } from "@/components/mockups/garment-color-picker";
import { MockupBackgroundPicker, MockupBackgroundSwatch } from "@/components/mockups/mockup-background-picker";
import { MockupKindBadge } from "@/components/mockups/mockup-kind-badge";
import { MockupPhotoPreview } from "@/components/mockups/mockup-photo-preview";
import { MockupSidesStrip } from "@/components/mockups/mockup-sides-strip";
import { PrintAreaEditor } from "@/components/mockups/print-area-editor";
import { WrapEditor } from "@/components/mockups/wrap-editor";
import { WrapPreview } from "@/components/mockups/wrap-preview";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { garmentColorName, MAX_GARMENT_COLORS } from "@/helpers/garment-colors";
import { backgroundKeys, backgroundsFor, resolveBackground } from "@/helpers/mockup-backgrounds";
import { templateForView, viewOrder } from "@/helpers/mockup-sides";
import { mockupViewLabel, parsePrintifyFrame, samePlacement, templatePlacementOf, templateView, withViewTemplates } from "@/helpers/mockup-template";
import { defaultWrap } from "@/helpers/wrap-layout";
import { wrapPhotos } from "@/helpers/wrap-places";
import type { MockupTemplate, MockupTemplatePlacement, MockupView, TemplatePlacements, WrapItem } from "@/types/mockup-templates";

/** What the form keeps for a template in this workflow. */
export type MockupPlacementChoice = {
  /** Where the design goes on each of the template's photos that it was moved on, keyed by the id of the photo's template. */
  placements: TemplatePlacements;
  /** How the design is arranged on a round product's print. */
  wrap?: WrapItem[];
  colors: string[];
  /** The background of each garment color. */
  backgrounds: Record<string, string>;
  shownColor: string | null;
};

type MockupPlacementDialogProps = {
  template: MockupTemplate;
  /** The positions this workflow has for the template and its other sides; one left out uses the template's own. */
  placements: TemplatePlacements;
  /** The garment colors the form starts from. */
  colors: string[];
  /** The garment color the template is shown in. */
  shownColor?: string;
  /** The backgrounds picked for the template so far, by garment color. */
  backgrounds?: Record<string, string>;
  /** How this workflow arranges the design on a round product's print; the usual way unless given. */
  wrap?: WrapItem[];
  /** A generated design shown in the print area while it is moved. */
  designUrl?: string | null;
  onSave: (choice: MockupPlacementChoice) => void;
  onClose: () => void;
};

const sameColor = (left: string | null | undefined, right: string | null | undefined) =>
  (left ?? "").toLowerCase() === (right ?? "").toLowerCase();

// Sets up a template for this workflow alone, laid out like the form that edits a finished mock-up: the photo with its
// print area on one side, the garment colors and backgrounds on the other. A system template is shared, so it is never
// changed here, and nothing is kept until the form is saved. The design is placed on each side apart; the colors and
// backgrounds go to all of them.
export const MockupPlacementDialog = ({
  template,
  placements,
  colors: startColors,
  shownColor: startShownColor,
  backgrounds: startBackgrounds,
  wrap: startWrap,
  designUrl,
  onSave,
  onClose,
}: MockupPlacementDialogProps) => {
  const { t } = useTranslation("common");
  // A round product's design is arranged on its print laid flat, not on one of its photos.
  const photos = wrapPhotos(template);
  const round = photos.length > 0;
  const [items, setItems] = useState<WrapItem[]>(startWrap ?? defaultWrap(photos));
  // The template's own photo and one of each other side the design can be placed on.
  const sides = withViewTemplates([template])
    .filter((side) => templatePlacementOf(side) !== null)
    .sort((left, right) => viewOrder(templateView(left)) - viewOrder(templateView(right)));
  const [activeView, setActiveView] = useState<MockupView>("front");
  const [drafts, setDrafts] = useState<TemplatePlacements>(placements);
  const photo = templateForView(template, activeView) ?? template;
  const own = templatePlacementOf(photo);
  const draft = drafts[photo.id] ?? own;
  const setDraft = (next: MockupTemplatePlacement) => setDrafts((current) => ({ ...current, [photo.id]: next }));
  const [colors, setColors] = useState(startColors);
  const [shownColor, setShownColor] = useState<string | null>(startShownColor ?? null);
  const [backgrounds, setBackgrounds] = useState<Record<string, string>>(startBackgrounds ?? {});
  // On a Printify template the design stays inside what Printify can print, which each side has its own of.
  const frame = template.printify ? (parsePrintifyFrame(photo.printAreaConfig) ?? undefined) : undefined;
  const moved = Boolean(draft && own && !samePlacement(draft, own));
  const showSides = !round && sides.length > 1;
  const sideLabel = mockupViewLabel(activeView, photo);
  const palette = template.printify?.colors;
  const previewColor = template.allowRecolor ? (colors.find((hex) => sameColor(hex, shownColor)) ?? colors[0] ?? null) : null;
  const shownKey = backgroundKeys(previewColor ? [previewColor] : [])[0];
  const shownBackground = template.allowBackground ? resolveBackground(backgrounds, shownKey) : null;

  const toggleColor = (hex: string) => {
    const has = colors.some((item) => sameColor(item, hex));
    setColors((current) => (has ? current.filter((item) => !sameColor(item, hex)) : [...current, hex]));
    // A color just ticked is the one shown.
    if (!has) setShownColor(hex);
  };

  // The other colors are written out first, so changing one never changes what the rest were showing.
  const chooseBackground = (hex: string | null) =>
    setBackgrounds((current) => {
      const { [shownKey]: _replaced, ...others } = backgroundsFor(current, backgroundKeys(colors));
      return hex ? { ...others, [shownKey]: hex } : others;
    });

  // Only the sides the design was moved on: the others follow the template, also when it is changed later.
  const movedPlacements = () =>
    Object.fromEntries(
      sides.flatMap((side): [string, MockupTemplatePlacement][] => {
        const placed = drafts[side.id];
        const start = templatePlacementOf(side);
        return placed && start && !samePlacement(placed, start) ? [[side.id, placed]] : [];
      })
    );

  const save = () =>
    onSave({
      placements: round ? {} : movedPlacements(),
      wrap: round ? items : undefined,
      colors,
      backgrounds: template.allowBackground ? backgroundsFor(backgrounds, backgroundKeys(colors)) : {},
      shownColor: previewColor,
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[min(88dvh,780px)] w-[calc(100%-2rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl">
        <DialogHeader className="border-b px-5 py-3.5 pr-12 text-left">
          <DialogTitle>{t("batchSetup.mockup.placementTitle", { name: template.name })}</DialogTitle>
          <DialogDescription>{t(round ? "mockups.wrap.arrangeDescription" : "batchSetup.mockup.placementDescription")}</DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_22rem] md:overflow-hidden">
          <section
            aria-label={t("batchJobs.editMockup.sidePhoto", { side: sideLabel })}
            className="bg-ink-50 flex flex-col gap-3 px-4 py-4 md:min-h-0 md:overflow-y-auto"
          >
            <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
              <p className="text-ink-900 text-sm font-semibold">{round ? t("mockups.wrap.title") : sideLabel}</p>
              {moved && own && !round && (
                <Button type="button" variant="outline" size="sm" className="bg-card h-8 gap-1.5 px-2.5 text-xs" onClick={() => setDraft(own)}>
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  {t("batchJobs.editMockup.templatePosition")}
                </Button>
              )}
            </div>
            <div className="flex flex-1 flex-col items-center">
              {round && (
                <div className="my-auto w-full">
                  <WrapEditor template={template} items={items} onChange={setItems} designUrl={designUrl} />
                </div>
              )}
              {draft && !round && (
                <div className="my-auto max-w-full">
                  <PrintAreaEditor
                    key={photo.id}
                    imageUrl={photo.baseImageUrl}
                    imageClassName={
                      showSides ? "max-h-[max(10rem,calc(min(88dvh,780px)-23rem))]" : "max-h-[max(10rem,calc(min(88dvh,780px)-19rem))]"
                    }
                    overlayImageUrl={designUrl ?? undefined}
                    garmentMaskUrl={photo.garmentMaskUrl ?? undefined}
                    garmentTint={previewColor && photo.garmentMaskUrl ? { color: previewColor, maskUrl: photo.garmentMaskUrl } : undefined}
                    background={shownBackground}
                    value={draft}
                    onChange={(next) => setDraft({ ...draft, ...next })}
                    rotation={draft.rotation}
                    onRotationChange={(rotation) => setDraft({ ...draft, rotation })}
                    frame={frame}
                  />
                </div>
              )}
            </div>
            {showSides && (
              <div className="flex shrink-0 justify-center">
                <MockupSidesStrip
                  active={activeView}
                  onSelect={setActiveView}
                  sides={sides.map((side) => ({
                    view: templateView(side),
                    thumbnail: side.baseImageUrl,
                    preview: <MockupPhotoPreview photo={side} garmentColor={previewColor} background={shownBackground} />,
                    title: mockupViewLabel(templateView(side), side),
                  }))}
                />
              </div>
            )}
          </section>

          <aside className="space-y-4 border-t px-5 py-4 md:overflow-y-auto md:border-t-0 md:border-l">
            {round && <WrapPreview template={template} items={items} designUrl={designUrl} background={shownBackground} />}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{t("batchJobs.editMockup.template")}</p>
                <MockupKindBadge template={template} />
              </div>
              <p className="text-muted-foreground text-sm">{template.name}</p>
              {showSides && <p className="text-muted-foreground text-xs">{t("batchSetup.mockup.placementSides")}</p>}
            </div>

            {template.allowRecolor && (
              <div className="space-y-2 rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">{t("batchJobs.mockups.garmentColors")}</p>
                  <p className="text-muted-foreground text-xs">{t(showSides ? "batchJobs.editMockup.colorsHintSides" : "batchJobs.editMockup.colorsHint")}</p>
                </div>
                <GarmentColorPicker selected={colors} max={MAX_GARMENT_COLORS} onToggle={toggleColor} palette={palette} allowCustom={!template.printify} />
                {colors.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-muted-foreground">{t("batchJobs.editMockup.shownIn")}</span>
                    {colors.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-pressed={sameColor(hex, previewColor)}
                        aria-label={t("batchJobs.mockups.showIn", { name: garmentColorName(hex, palette) })}
                        title={garmentColorName(hex, palette)}
                        onClick={() => setShownColor(hex)}
                        className={
                          sameColor(hex, previewColor)
                            ? "border-ink-300 ring-primary size-5 rounded-full border ring-2 ring-offset-1"
                            : "border-ink-300 hover:border-ink-500 size-5 rounded-full border"
                        }
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {template.allowBackground && (
              <div className="space-y-2 rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">{t("batchJobs.editMockup.background")}</p>
                  {colors.length > 1 && <p className="text-muted-foreground text-xs">{t("batchJobs.editMockup.backgroundPerColor")}</p>}
                </div>
                {colors.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("batchJobs.editMockup.backgroundColorGroup")}>
                    {colors.map((hex) => {
                      const shown = sameColor(hex, previewColor);
                      const chosen = resolveBackground(backgrounds, backgroundKeys([hex])[0]);
                      return (
                        <button
                          key={hex}
                          type="button"
                          aria-label={t("batchJobs.editMockup.backgroundFor", { name: garmentColorName(hex, palette) })}
                          aria-pressed={shown}
                          onClick={() => setShownColor(hex)}
                          className={shown ? "ring-primary flex items-center gap-1 rounded-full p-0.5 ring-2" : "flex items-center gap-1 rounded-full p-0.5"}
                        >
                          <GarmentColorSwatch hex={hex} className="size-5" />
                          {/* The background chosen for this garment color, so all of them can be seen at a glance. */}
                          {chosen && <MockupBackgroundSwatch hex={chosen} className="mr-1" />}
                        </button>
                      );
                    })}
                  </div>
                )}
                {colors.length > 1 && previewColor && (
                  <p className="text-ink-700 flex items-center gap-1.5 text-xs">
                    <GarmentColorSwatch hex={previewColor} />
                    {t("batchJobs.editMockup.garment", { name: garmentColorName(previewColor, palette) })}
                  </p>
                )}
                {/* Keyed by the garment color, so a color typed for one is not left in the field for the next. */}
                <MockupBackgroundPicker key={shownKey} value={shownBackground} onChange={chooseBackground} />
              </div>
            )}
          </aside>
        </div>

        <DialogFooter className="flex-wrap items-center gap-2 border-t px-5 py-3">
          <Button type="button" variant="ghost" onClick={onClose}>{t("batchSetup.cancel")}</Button>
          <Button type="button" disabled={!draft} onClick={save}>{t("batchJobs.editMockup.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
