"use client";

import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";
import { AlignCenterVertical, Copy, RotateCcw, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { MugFromAbove } from "@/components/mockups/mug-from-above";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  centerOf,
  defaultWrap,
  hasPattern,
  hugged,
  keepOnPrint,
  MAX_WRAP_ITEMS,
  MAX_WRAP_SPACING,
  movedBy,
  patternCopies,
  placesOfWrap,
  sameWrap,
  scaledBy,
  togglePlace,
  turnedTo,
  WRAP_PATTERNS,
} from "@/helpers/wrap-layout";
import { wrapAspect, wrapPhotos, wrapPlaceLabel } from "@/helpers/wrap-places";
import type { MockupTemplate, WrapItem, WrapPattern, WrapPatternKind } from "@/types/mockup-templates";
import { cn } from "@/utils/cn";

type WrapEditorProps = {
  template: MockupTemplate;
  items: WrapItem[];
  onChange: (items: WrapItem[]) => void;
  /** A design shown while it is arranged; a plain box stands for it otherwise. */
  designUrl?: string | null;
  /** The arrangement the reset button goes back to; both sides of the handle unless given. */
  resetTo?: WrapItem[];
  disabled?: boolean;
};

type Drag = { mode: "move" | "scale" | "turn"; pointerId: number; startX: number; startY: number; start: WrapItem; index: number };

const CORNERS = ["-top-1.5 -left-1.5 cursor-nwse-resize", "-top-1.5 -right-1.5 cursor-nesw-resize", "-right-1.5 -bottom-1.5 cursor-nwse-resize", "-bottom-1.5 -left-1.5 cursor-nesw-resize"];
const KEY_STEP = 0.005;

// The cells of a pattern's little picture, as Printify's editor draws them.
const PATTERN_CELLS: Record<WrapPatternKind, [number, number][]> = {
  grid: [[3, 3], [12, 3], [3, 12], [12, 12]],
  brick_horizontal: [[7, 3], [16, 3], [2, 12], [11, 12]],
  brick_vertical: [[3, 2], [12, 7], [3, 11], [12, 16]],
};

const PatternPicture = ({ kind }: { kind: WrapPatternKind }) => (
  <svg viewBox="0 0 26 26" className="size-6" aria-hidden="true">
    {PATTERN_CELLS[kind].map(([x, y]) => (
      <rect key={`${x}-${y}`} x={x} y={y} width="9" height="9" fill="none" stroke="currentColor" strokeWidth="1.5" />
    ))}
  </svg>
);

/**
 * The print that goes around a mug, laid flat as in Printify's editor: copies of the design are dragged, resized and
 * turned anywhere on it. Below it, each place with a photo; its mug adds a copy there or takes it off.
 */
export const WrapEditor = ({ template, items, onChange, designUrl, resetTo, disabled = false }: WrapEditorProps) => {
  const { t } = useTranslation("common");
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [selected, setSelected] = useState(0);
  const [designAspect, setDesignAspect] = useState<number | null>(null);
  const photos = wrapPhotos(template);
  const aspect = wrapAspect(template);
  if (photos.length === 0 || !aspect) return null;

  const active = Math.min(selected, items.length - 1);
  const places = placesOfWrap(items, photos);
  const patterned = hasPattern(items);
  const pattern = items[active].pattern ?? null;
  const start = resetTo ?? defaultWrap(photos);
  const replace = (index: number, item: WrapItem) => onChange(items.map((current, position) => (position === index ? item : current)));
  // A box is taken to the design's own shape once it is changed, so it goes as far as the design does.
  const shaped = (index: number) => hugged(items[index], aspect, designAspect);

  const begin = (event: PointerEvent<HTMLElement>, index: number, mode: Drag["mode"]) => {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setSelected(index);
    drag.current = { mode, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, start: shaped(index), index };
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current;
    const bounds = canvas.current?.getBoundingClientRect();
    if (!current || current.pointerId !== event.pointerId || !bounds || bounds.width === 0) return;
    const { x, y } = centerOf(current.start);
    const middle = { x: bounds.left + x * bounds.width, y: bounds.top + y * bounds.height };
    if (current.mode === "move") {
      const dx = (event.clientX - current.startX) / bounds.width;
      const dy = (event.clientY - current.startY) / bounds.height;
      replace(current.index, movedBy(current.start, dx, dy, aspect, photos, !event.altKey));
    } else if (current.mode === "scale") {
      const from = Math.hypot(current.startX - middle.x, current.startY - middle.y);
      replace(current.index, scaledBy(current.start, Math.hypot(event.clientX - middle.x, event.clientY - middle.y) / Math.max(1, from), aspect));
    } else {
      const degrees = (Math.atan2(event.clientY - middle.y, event.clientX - middle.x) * 180) / Math.PI + 90;
      const step = event.shiftKey ? 15 : 1;
      const turned = Math.round(degrees / step) * step;
      replace(current.index, turnedTo(current.start, Math.abs(turned) <= 3 ? 0 : turned, aspect));
    }
  };
  const end = (event: PointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  };

  const remove = (index: number) => {
    if (items.length < 2) return;
    onChange(items.filter((_, position) => position !== index));
    setSelected(0);
  };
  const duplicate = () => {
    if (items.length >= MAX_WRAP_ITEMS) return;
    const copy = shaped(active);
    // Beside the copy it is made of; where there is no room it lies a little off it, so both can be seen.
    const right = movedBy(copy, copy.width, 0, aspect, photos, false);
    onChange([...items, sameWrap([right], [keepOnPrint(copy, aspect)]) ? movedBy(copy, -copy.width, 0, aspect, photos, false) : right]);
    setSelected(items.length);
  };
  // A pattern is made of one copy: the others would lie on top of its own.
  const setPattern = (next: WrapPattern | null) => {
    const copy = { ...shaped(active), pattern: next };
    if (next) {
      setSelected(0);
      onChange([copy]);
    } else replace(active, copy);
  };
  const onKey = (event: KeyboardEvent<HTMLElement>, index: number) => {
    if (disabled) return;
    const step = event.shiftKey ? KEY_STEP * 5 : KEY_STEP;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step * aspect], ArrowDown: [0, step * aspect] };
    if (moves[event.key]) {
      event.preventDefault();
      replace(index, movedBy(shaped(index), ...moves[event.key], aspect, photos, false));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove(index);
    }
  };

  return (
    <div className="space-y-2" role="group" aria-label={t("mockups.wrap.arrange", { name: template.name })}>
      {designUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- read only for the design's shape
        <img src={designUrl} alt="" className="hidden" onLoad={({ currentTarget: image }) => setDesignAspect(image.naturalHeight ? image.naturalWidth / image.naturalHeight : null)} />
      )}
      <div className="bg-ink-50 rounded-lg border p-3 pt-6">
        <div ref={canvas} className="bg-card border-ink-500 relative w-full touch-none rounded-sm border-2 select-none" style={{ aspectRatio: aspect }}>
          {patterned && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" data-testid="wrap-pattern">
              {items.flatMap((item, index) =>
                patternCopies(hugged(item, aspect, designAspect), aspect).map((copy) => (
                  <div
                    key={`${index}:${copy.x}:${copy.y}`}
                    className="absolute"
                    style={{
                      left: `${copy.x * 100}%`,
                      top: `${copy.y * 100}%`,
                      width: `${copy.width * 100}%`,
                      height: `${copy.height * 100}%`,
                      transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined,
                    }}
                  >
                    {designUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a generated design, repeated as it is printed
                      <img src={designUrl} alt="" draggable={false} className="size-full object-contain" />
                    ) : (
                      <span className="block size-full rounded border border-emerald-500/40 bg-emerald-500/10" />
                    )}
                  </div>
                ))
              )}
            </div>
          )}
          {photos.map((photo) => (
            <div
              key={photo.place}
              data-testid={`wrap-guide-${photo.place}`}
              className="border-ink-300 pointer-events-none absolute -inset-y-3 border-l border-dashed"
              style={{ left: `${(photo.box.x + photo.box.width / 2) * 100}%` }}
            />
          ))}
          {items.map((item, index) => {
            const isActive = index === active && !disabled;
            return (
              <div
                key={index}
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-label={t("mockups.wrap.copy", { number: index + 1 })}
                aria-pressed={index === active}
                data-testid={`wrap-item-${index}`}
                className={cn("absolute outline-none", disabled ? "cursor-default" : "cursor-move", isActive ? "ring-primary z-10 ring-2" : "hover:ring-ink-400 hover:ring-1")}
                style={{
                  left: `${item.x * 100}%`,
                  top: `${item.y * 100}%`,
                  width: `${item.width * 100}%`,
                  height: `${item.height * 100}%`,
                  transform: item.rotation ? `rotate(${item.rotation}deg)` : undefined,
                }}
                onFocus={() => setSelected(index)}
                onKeyDown={(event) => onKey(event, index)}
                onPointerDown={(event) => begin(event, index, "move")}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
              >
                {designUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a generated design, shown while it is arranged
                  <img src={designUrl} alt="" draggable={false} className="pointer-events-none size-full object-contain" />
                ) : (
                  <span className="pointer-events-none flex size-full items-center justify-center rounded bg-emerald-500/20 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                    {t("mockups.wrap.design")}
                  </span>
                )}
                {isActive && (
                  <>
                    {CORNERS.map((corner) => (
                      <span
                        key={corner}
                        data-testid="wrap-resize"
                        className={cn("border-primary bg-card absolute size-3 rounded-full border-2", corner)}
                        onPointerDown={(event) => begin(event, index, "scale")}
                        onPointerMove={move}
                        onPointerUp={end}
                        onPointerCancel={end}
                      />
                    ))}
                    <span
                      data-testid="wrap-turn"
                      title={t("mockups.printAreaEditor.turnTitle")}
                      className="border-primary absolute -top-5 left-1/2 size-3 -translate-x-1/2 cursor-grab rounded-full border-2 bg-emerald-500"
                      onPointerDown={(event) => begin(event, index, "turn")}
                      onPointerMove={move}
                      onPointerUp={end}
                      onPointerCancel={end}
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>
        <div className="relative mt-3 h-16">
          {photos.map((photo) => {
            const on = places.includes(photo.place);
            const last = on && places.length === 1;
            return (
              <button
                key={photo.place}
                type="button"
                role="checkbox"
                aria-checked={on}
                aria-label={t(`mockups.wrap.${photo.place}Handle`)}
                title={last ? t("mockups.wrap.oneStays") : t(`mockups.wrap.${photo.place}Handle`)}
                disabled={disabled || last || patterned}
                onClick={() => {
                  onChange(togglePlace(items, photo, photos, aspect));
                  setSelected(on ? 0 : items.length);
                }}
                className={cn(
                  "absolute flex -translate-x-1/2 flex-col items-center rounded-md px-2 py-1 text-xs transition-colors disabled:cursor-default",
                  on ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground hover:bg-card"
                )}
                style={{ left: `${(photo.box.x + photo.box.width / 2) * 100}%` }}
              >
                <MugFromAbove place={photo.place} active={on} />
                {wrapPlaceLabel(photo.place)}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button type="button" variant="outline" size="sm" disabled={disabled || patterned || items.length >= MAX_WRAP_ITEMS} onClick={duplicate}>
          <Copy aria-hidden="true" />
          {t("mockups.wrap.addCopy")}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => replace(active, keepOnPrint({ ...shaped(active), y: 0.5 - shaped(active).height / 2 }, aspect))}
        >
          <AlignCenterVertical aria-hidden="true" />
          {t("mockups.wrap.centerRow")}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={disabled || items.length < 2} onClick={() => remove(active)}>
          <Trash2 aria-hidden="true" />
          {t("mockups.wrap.removeCopy")}
        </Button>
        {!sameWrap(items, start) && (
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => onChange(start)}>
            <RotateCcw aria-hidden="true" />
            {t("mockups.wrap.reset")}
          </Button>
        )}
      </div>
      <div className="space-y-2 rounded-lg border p-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <Label htmlFor={`wrap-pattern-${template.id}`}>{t("mockups.wrap.pattern")}</Label>
            <p className="text-muted-foreground text-xs">{t("mockups.wrap.patternHint")}</p>
          </div>
          <Switch
            id={`wrap-pattern-${template.id}`}
            checked={pattern !== null}
            disabled={disabled}
            onCheckedChange={(on) => setPattern(on ? { kind: "grid", spacingX: 0, spacingY: 0 } : null)}
          />
        </div>
        {pattern && (
          <>
            <div role="radiogroup" aria-label={t("mockups.wrap.pattern")} className="grid grid-cols-3 gap-1.5">
              {WRAP_PATTERNS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={pattern.kind === kind}
                  disabled={disabled}
                  onClick={() => setPattern({ ...pattern, kind })}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-md border px-2 py-1.5 text-xs",
                    pattern.kind === kind ? "border-emerald-600 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300" : "border-ink-200 hover:bg-ink-50"
                  )}
                >
                  <PatternPicture kind={kind} />
                  {t(`mockups.wrap.kinds.${kind}`)}
                </button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["spacingX", "spacingY"] as const).map((key) => (
                <label key={key} className="text-muted-foreground space-y-1 text-xs">
                  <span>{t(`mockups.wrap.${key}`, { percent: Math.round(pattern[key] * 100) })}</span>
                  <input
                    type="range"
                    min={0}
                    max={MAX_WRAP_SPACING}
                    step={0.05}
                    value={pattern[key]}
                    disabled={disabled}
                    onChange={(event) => setPattern({ ...pattern, [key]: Number(event.target.value) })}
                    className="w-full accent-emerald-600"
                  />
                </label>
              ))}
            </div>
          </>
        )}
      </div>
      <p className="text-muted-foreground text-xs">{t("mockups.wrap.arrangeHint", { count: places.length })}</p>
    </div>
  );
};
