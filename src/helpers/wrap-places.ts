import { i18n } from "@/i18n/client";
import type { MockupTemplate, WrapPlace } from "@/types/mockup-templates";

/** The places of a print that wraps around a round product, from left to right on the print laid flat. */
export const WRAP_PLACES: readonly WrapPlace[] = ["left", "center", "right"];

const isPlace = (value: unknown): value is WrapPlace => WRAP_PLACES.includes(value as WrapPlace);

const readConfig = (json: string): Record<string, unknown> | null => {
  try {
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** The place a template's photo shows, or null for a photo that names none. Mirrors the backend's WrapPlaces.Of. */
export const parsePlace = (printAreaConfig: string): WrapPlace | null => {
  const place = readConfig(printAreaConfig)?.place;
  return isPlace(place) ? place : null;
};

export const wrapPlaceLabel = (place: WrapPlace) => i18n.t(`mockups.wrap.${place}`);

/** A photo of one place of a round product: the template itself, or one of its other sides. */
export type WrapPhoto = {
  place: WrapPlace;
  template: MockupTemplate;
  /** The part of the print it shows, as shares of its width. */
  box: { x: number; width: number };
};

/** The photos of a round product's places, from left to right; none for any other template. */
export const wrapPhotos = (template: MockupTemplate): WrapPhoto[] => {
  const photos = [template, ...(template.views ?? [])].flatMap((item): WrapPhoto[] => {
    const place = parsePlace(item.printAreaConfig);
    const box = readConfig(item.printAreaConfig)?.printifyBox as { x?: unknown; width?: unknown } | undefined;
    return place && typeof box?.x === "number" && typeof box.width === "number" && box.width > 0
      ? [{ place, template: item, box: { x: box.x, width: box.width } }]
      : [];
  });
  return WRAP_PLACES.flatMap((place) => photos.filter((photo) => photo.place === place));
};

/** The places in the order a mug is shown from: with its handle on the right, else on the left, else behind it. */
const LEAD_PLACES: readonly WrapPlace[] = ["right", "left", "center"];

/** Of these, the one that leads a mug's pictures. Mirrors the backend's WrapPlaces.Lead. */
export const leadOf = <T extends { place?: WrapPlace | null }>(items: readonly T[]): T | undefined =>
  LEAD_PLACES.flatMap((place) => items.filter((item) => item.place === place))[0];

/** The photo a template is pictured by: its own, or of a mug the one that shows its handle. */
export const coverPhoto = (template: MockupTemplate): MockupTemplate => leadOf(wrapPhotos(template))?.template ?? template;

/** How many times as wide as high the print laid flat is, or null when the template does not tell. */
export const wrapAspect = (template: MockupTemplate): number | null => {
  const config = readConfig(template.printAreaConfig);
  const aspect = (config?.curve as { aspect?: unknown } | undefined)?.aspect;
  const width = (config?.printifyBox as { width?: unknown } | undefined)?.width;
  return typeof aspect === "number" && aspect > 0 && typeof width === "number" && width > 0 ? aspect / width : null;
};

/** The places printed unless the seller arranges the print: both sides of the handle, else all there are. Mirrors the backend. */
export const defaultPlaces = (available: readonly WrapPlace[]): WrapPlace[] =>
  available.includes("left") && available.includes("right")
    ? ["left", "right"]
    : WRAP_PLACES.filter((place) => available.includes(place));
