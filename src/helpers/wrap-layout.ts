import { defaultPlaces, type WrapPhoto } from "@/helpers/wrap-places";
import type { TemplateWraps, WrapItem, WrapPattern, WrapPatternKind, WrapPlace } from "@/types/mockup-templates";

// Mirrors the backend's WrapLayouts.
export const MAX_WRAP_ITEMS = 6;
export const MIN_WRAP_SIZE = 0.02;
export const WRAP_PATTERNS: readonly WrapPatternKind[] = ["grid", "brick_horizontal", "brick_vertical"];
/** The largest gap the editor offers, as a share of the design. */
export const MAX_WRAP_SPACING = 1;
/** A preview of a pattern draws no more copies than this. */
const MAX_PREVIEW_COPIES = 400;

type Box = Pick<WrapItem, "x" | "y" | "width" | "height">;

/** How close to a guide a dragged design is taken to it, as a share of the print's width. */
const SNAP = 0.012;

const round = (share: number) => Math.round(share * 100000) / 100000;
const rounded = (item: WrapItem): WrapItem => ({ ...item, x: round(item.x), y: round(item.y), width: round(item.width), height: round(item.height) });

export const centerOf = ({ x, y, width, height }: Box) => ({ x: x + width / 2, y: y + height / 2 });

const at = (item: WrapItem, x: number, y: number): WrapItem => ({ ...item, x: x - item.width / 2, y: y - item.height / 2 });

const placeCenter = (photo: WrapPhoto) => photo.box.x + photo.box.width / 2;

/** The design as large as fits a place. */
export const itemOn = (photo: WrapPhoto): WrapItem => ({ x: photo.box.x, y: 0, width: photo.box.width, height: 1, rotation: 0 });

/** What is printed unless the seller arranges it: both sides of the handle, else all the places there are. */
export const defaultWrap = (photos: WrapPhoto[]): WrapItem[] => {
  const places = defaultPlaces(photos.map((photo) => photo.place));
  return photos.filter((photo) => places.includes(photo.place)).map((photo) => rounded(itemOn(photo)));
};

/** The place a copy of the design is in the middle of: its photo gets a mock-up. */
export const placeOfItem = (item: Box, photos: WrapPhoto[]): WrapPlace | null =>
  photos.reduce<WrapPhoto | null>(
    (nearest, photo) =>
      !nearest || Math.abs(placeCenter(photo) - centerOf(item).x) < Math.abs(placeCenter(nearest) - centerOf(item).x) ? photo : nearest,
    null
  )?.place ?? null;

export const hasPattern = (items: WrapItem[]) => items.some((item) => item.pattern);

/** The places that get a mock-up, from left to right. */
export const placesOfWrap = (items: WrapItem[], photos: WrapPhoto[]): WrapPlace[] => {
  // A pattern covers the print.
  if (hasPattern(items)) return photos.map((photo) => photo.place);
  const shown = new Set(items.map((item) => placeOfItem(item, photos)));
  return photos.map((photo) => photo.place).filter((place) => shown.has(place));
};

// Half the box around the turned design, as shares of the print. `aspect` is how many times as wide as high the print is.
const halfExtents = ({ width, height, rotation }: WrapItem, aspect: number) => {
  const radians = (rotation * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(radians)), Math.abs(Math.sin(radians))];
  const [w, h] = [width * aspect, height];
  return { x: (w * cos + h * sin) / 2 / aspect, y: (w * sin + h * cos) / 2 };
};

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));

/** The copy moved and made small enough to lie on the print, turned as it is. */
export const keepOnPrint = (item: WrapItem, aspect: number): WrapItem => {
  const extents = halfExtents(item, aspect);
  const shrink = Math.min(1, 0.5 / extents.x, 0.5 / extents.y);
  const center = centerOf(item);
  const sized = { ...item, width: item.width * shrink, height: item.height * shrink };
  return rounded(
    at(
      sized,
      clamp(center.x, extents.x * shrink, 1 - extents.x * shrink),
      clamp(center.y, extents.y * shrink, 1 - extents.y * shrink)
    )
  );
};

/** The same copy in a box of the design's own shape, so it can be moved as far as the design itself goes. */
export const hugged = (item: WrapItem, aspect: number, designAspect: number | null): WrapItem => {
  if (!designAspect || !(designAspect > 0)) return item;
  const width = Math.min(item.width, (item.height * designAspect) / aspect);
  const center = centerOf(item);
  return at({ ...item, width, height: (width * aspect) / designAspect }, center.x, center.y);
};

/** The copy moved by shares of the print; near the middle of a place or of the print it is taken there. */
export const movedBy = (item: WrapItem, dx: number, dy: number, aspect: number, photos: WrapPhoto[], snap = true): WrapItem => {
  const from = centerOf(item);
  let [x, y] = [from.x + dx, from.y + dy];
  if (snap) {
    const guide = photos.map(placeCenter).find((middle) => Math.abs(middle - x) <= SNAP);
    if (guide !== undefined) x = guide;
    if (Math.abs(y - 0.5) <= SNAP * aspect) y = 0.5;
  }
  return keepOnPrint(at(item, x, y), aspect);
};

/** The copy made larger or smaller about its middle, never past the print. */
export const scaledBy = (item: WrapItem, factor: number, aspect: number): WrapItem => {
  const center = centerOf(item);
  const extents = halfExtents(item, aspect);
  // It grows until it reaches an edge, rather than moving away from where it is.
  const largest = Math.min(center.x / extents.x, (1 - center.x) / extents.x, center.y / extents.y, (1 - center.y) / extents.y);
  const smallest = MIN_WRAP_SIZE / Math.min(item.width, item.height);
  const scale = Math.max(Math.min(factor, largest), Math.min(1, smallest));
  return keepOnPrint(at({ ...item, width: item.width * scale, height: item.height * scale }, center.x, center.y), aspect);
};

/** The copy turned to an angle, in whole degrees from -179 to 180. */
export const turnedTo = (item: WrapItem, degrees: number, aspect: number): WrapItem => {
  const whole = Math.round(degrees) % 360;
  return keepOnPrint({ ...item, rotation: whole > 180 ? whole - 360 : whole <= -180 ? whole + 360 : whole }, aspect);
};

/** A copy put on a place, as large and turned as another one. */
export const copyOnPlace = (photo: WrapPhoto, like: WrapItem | undefined, aspect: number): WrapItem =>
  keepOnPrint(like ? at({ ...like, pattern: null }, placeCenter(photo), centerOf(like).y) : itemOn(photo), aspect);

/** The other copies a pattern puts around this one, those reaching past an edge included. Mirrors the backend's CopiesOf. */
export const patternCopies = (item: WrapItem, aspect: number): Box[] => {
  if (!item.pattern) return [];
  const { kind, spacingX, spacingY } = item.pattern;
  const center = centerOf(item);
  const [stepX, stepY] = [item.width * (1 + spacingX), item.height * (1 + spacingY)];
  const diagonal = Math.hypot(item.width * aspect, item.height) / 2;
  const reach = { x: diagonal / aspect, y: diagonal };
  const span = (middle: number, step: number, past: number) => [Math.floor((-past - middle) / step) - 1, Math.ceil((1 + past - middle) / step) + 1];
  const [firstColumn, lastColumn] = span(center.x, stepX, reach.x);
  const [firstRow, lastRow] = span(center.y, stepY, reach.y);
  const copies: Box[] = [];
  for (let row = firstRow; row <= lastRow; row++) {
    for (let column = firstColumn; column <= lastColumn; column++) {
      if (row === 0 && column === 0) continue;
      const x = center.x + column * stepX + (kind === "brick_horizontal" && row % 2 !== 0 ? stepX / 2 : 0);
      const y = center.y + row * stepY + (kind === "brick_vertical" && column % 2 !== 0 ? stepY / 2 : 0);
      if (x <= -reach.x || x >= 1 + reach.x || y <= -reach.y || y >= 1 + reach.y) continue;
      copies.push({ x: x - item.width / 2, y: y - item.height / 2, width: item.width, height: item.height });
      if (copies.length >= MAX_PREVIEW_COPIES) return copies;
    }
  }
  return copies;
};

/** A place's copy taken off, or one put there when it has none; the last copy stays. */
export const togglePlace = (items: WrapItem[], photo: WrapPhoto, photos: WrapPhoto[], aspect: number): WrapItem[] => {
  const others = items.filter((item) => placeOfItem(item, photos) !== photo.place);
  if (others.length < items.length) return others.length > 0 ? others : items;
  return items.length < MAX_WRAP_ITEMS ? [...items, copyOnPlace(photo, items[0], aspect)] : items;
};

const samePattern = (left: WrapPattern | null | undefined, right: WrapPattern | null | undefined) =>
  left && right
    ? left.kind === right.kind && Math.abs(left.spacingX - right.spacingX) < 0.0005 && Math.abs(left.spacingY - right.spacingY) < 0.0005
    : !left === !right;

export const sameWrap = (left: WrapItem[], right: WrapItem[]) =>
  left.length === right.length &&
  left.every((item, index) => samePattern(item.pattern, right[index].pattern)) &&
  left.every((item, index) =>
    (["x", "y", "width", "height", "rotation"] as const).every((key) => Math.abs(item[key] - right[index][key]) < 0.0005)
  );

const isItem = (value: unknown): value is WrapItem => {
  const item = value as WrapItem | null;
  return (
    Boolean(item) &&
    [item!.x, item!.y, item!.width, item!.height, item!.rotation].every((number) => typeof number === "number" && Number.isFinite(number)) &&
    item!.width > 0 &&
    item!.height > 0
  );
};

/** The arrangements chosen per template, as an Apply mock-up node keeps them. */
export const readTemplateWraps = (value: unknown): TemplateWraps => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .map(([id, items]) => [id, Array.isArray(items) ? items.filter(isItem).slice(0, MAX_WRAP_ITEMS) : []] as const)
      .filter(([, items]) => items.length > 0)
  );
};
