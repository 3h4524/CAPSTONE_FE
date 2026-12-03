import type { MockupPrintArea } from "@/types/mockup-templates";

/** How round the product on a template photo is (a mug). Mirrors the backend's MockupRoundness. */
export type Roundness = {
  /** Degrees around the product the print area covers; 0 for a flat product. */
  angle: number;
  /** How much lower the middle of a line around it is than its ends, as a share of the print area's width. */
  bow: number;
};

export const FLAT: Roundness = { angle: 0, bow: 0 };

/** A mug seen from a little above, its print area over the part that faces the camera. */
export const DEFAULT_ROUNDNESS: Roundness = { angle: 110, bow: 0.03 };

export const MIN_CURVE_ANGLE = 10;
export const MAX_CURVE_ANGLE = 150;
export const MAX_CURVE_BOW = 0.2;

/** Whether the product of this type is round, so its templates have a roundness to set. */
export const isRoundProduct = (productType: string) => productType.toLowerCase() === "mug";

/** The roundness a template's config keeps, or null for a flat product. */
export const parseRoundness = (json: string): Roundness | null => {
  try {
    const curve = (JSON.parse(json) as { curve?: unknown }).curve;
    if (!curve || typeof curve !== "object") return null;
    const { width, angle, topBow, bottomBow } = curve as Record<string, unknown>;
    if (![width, angle, topBow, bottomBow].every((value) => typeof value === "number" && Number.isFinite(value))) return null;
    if ((width as number) <= 0 || (angle as number) <= 0) return null;
    return { angle: angle as number, bow: ((topBow as number) + (bottomBow as number)) / 2 / (width as number) };
  } catch {
    return null;
  }
};

/** The outline a print area has around a round product, as an SVG path in the photo's pixels. */
export const curveOutline = (area: MockupPrintArea, { angle, bow }: Roundness) => {
  const half = (angle / 2) * (Math.PI / 180);
  const edge = Math.cos(half);
  const radius = area.width / 2 / Math.sin(half);
  // Half of the bow above the middle of the line and half below, as the server bends it.
  const line = (y: number, from: number, to: number) =>
    Array.from({ length: 21 }, (_, step) => {
      const x = from + ((to - from) * step) / 20;
      const cos = Math.sqrt(Math.max(0, 1 - ((x - area.width / 2) / radius) ** 2));
      const drop = ((cos - edge) / (1 - edge) - 0.5) * bow * area.width;
      return `${(area.x + x).toFixed(1)} ${(y + drop).toFixed(1)}`;
    }).join(" L ");
  return `M ${line(area.y, 0, area.width)} L ${line(area.y + area.height, area.width, 0)} Z`;
};
