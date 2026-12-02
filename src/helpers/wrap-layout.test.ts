import { describe, expect, it } from "vitest";

import {
  centerOf,
  copyOnPlace,
  defaultWrap,
  hugged,
  keepOnPrint,
  movedBy,
  patternCopies,
  placesOfWrap,
  readTemplateWraps,
  sameWrap,
  scaledBy,
  togglePlace,
  turnedTo,
} from "@/helpers/wrap-layout";
import { wrapPhotos } from "@/helpers/wrap-places";
import { buildMockupTemplate } from "@/test/factories";
import type { WrapItem, WrapPlace } from "@/types/mockup-templates";

const photo = (id: string, place: WrapPlace, x: number) =>
  buildMockupTemplate({
    id,
    productType: "mug",
    printAreaConfig: JSON.stringify({ x: 1, y: 1, width: 4, height: 4, place, printifyBox: { x, y: 0, width: 0.3, height: 1 } }),
  });
const photos = wrapPhotos({ ...photo("center", "center", 0.35), views: [photo("left", "left", 0.05), photo("right", "right", 0.65)] });
// Half as high as it is wide.
const ASPECT = 2;
const item = (x: number, y = 0.25, values: Partial<WrapItem> = {}): WrapItem => ({ x, y, width: 0.2, height: 0.4, rotation: 0, ...values });

const near = (copy: WrapItem) => {
  const { x, y } = centerOf(copy);
  return { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
};

describe("a design arranged on a mug's print", () => {
  it("starts on both sides of the handle", () => {
    expect(defaultWrap(photos).map((copy) => copy.x)).toEqual([0.05, 0.65]);
    expect(defaultWrap(photos.filter((one) => one.place === "center"))).toEqual([{ x: 0.35, y: 0, width: 0.3, height: 1, rotation: 0 }]);
  });

  it("gets a mock-up of each photo a copy is in the middle of, and of all of them with a pattern", () => {
    expect(placesOfWrap([item(0.7), item(0.1), item(0.15)], photos)).toEqual(["left", "right"]);
    expect(placesOfWrap([item(0.4, 0.25, { pattern: { kind: "grid", spacingX: 0, spacingY: 0 } })], photos)).toEqual(["left", "center", "right"]);
  });

  it("is moved, and taken to the middle of a place when it comes near", () => {
    expect(near(movedBy(item(0.1), 0.05, 0.1, ASPECT, photos))).toEqual({ x: 0.25, y: 0.55 });
    expect(near(movedBy(item(0.1), 0.295, 0.04, ASPECT, photos))).toEqual({ x: 0.5, y: 0.5 });
    expect(near(movedBy(item(0.1), 0.295, 0.04, ASPECT, photos, false))).toEqual({ x: 0.495, y: 0.49 });
  });

  it("stays on the print, turned as it is", () => {
    expect(movedBy(item(0.1), -5, 5, ASPECT, photos)).toMatchObject({ x: 0, y: 0.6 });
    // Turned by a quarter it reaches as far up and down as it is wide: 0.2 of the width is 0.4 of the height.
    expect(keepOnPrint(item(0.9, 0.9, { rotation: 90 }), ASPECT)).toMatchObject({ x: 0.8, y: 0.6 });
    const large = keepOnPrint(item(0, 0, { width: 2, height: 2 }), ASPECT);
    expect(large).toMatchObject({ x: 0, y: 0, width: 1, height: 1 });
  });

  it("is resized about its middle, until it reaches an edge", () => {
    expect(scaledBy(item(0.4), 0.5, ASPECT)).toMatchObject({ x: 0.45, width: 0.1, height: 0.2 });
    expect(scaledBy(item(0.4), 10, ASPECT)).toMatchObject({ x: 0.275, width: 0.45, height: 0.9 });
    expect(scaledBy(item(0.4), 0.0001, ASPECT).width).toBeCloseTo(0.02);
  });

  it("is turned in whole degrees", () => {
    expect(turnedTo(item(0.4), 200.4, ASPECT).rotation).toBe(-160);
    expect(turnedTo(item(0.4), -190, ASPECT).rotation).toBe(170);
  });

  it("takes the shape of the design, around the same middle", () => {
    expect(hugged({ ...item(0.35), y: 0, width: 0.3, height: 1 }, ASPECT, 0.5)).toEqual({ x: 0.375, y: 0, width: 0.25, height: 1, rotation: 0 });
    expect(hugged(item(0.35), ASPECT, null)).toEqual(item(0.35));
  });

  it("is put on a place or taken off it, but never off the last one", () => {
    const one = [item(0.1)];
    const two = togglePlace(one, photos[2], photos, ASPECT);
    expect(two).toHaveLength(2);
    expect(near(two[1])).toEqual({ x: 0.8, y: 0.45 });
    expect(togglePlace(two, photos[0], photos, ASPECT)).toEqual([two[1]]);
    expect(togglePlace(one, photos[0], photos, ASPECT)).toBe(one);
    const full = Array.from({ length: 6 }, () => item(0.1));
    expect(togglePlace(full, photos[2], photos, ASPECT)).toBe(full);
    expect(copyOnPlace(photos[1], undefined, ASPECT)).toMatchObject({ x: 0.35, y: 0, width: 0.3, height: 1 });
  });

  it("is the same only where everything is", () => {
    const pattern = { kind: "grid", spacingX: 0, spacingY: 0 } as const;
    expect(sameWrap([item(0.1)], [item(0.1001)])).toBe(true);
    expect(sameWrap([item(0.1)], [item(0.11)])).toBe(false);
    expect(sameWrap([item(0.1)], [item(0.1), item(0.2)])).toBe(false);
    expect(sameWrap([{ ...item(0.1), pattern }], [item(0.1)])).toBe(false);
    expect(sameWrap([{ ...item(0.1), pattern }], [{ ...item(0.1), pattern: { ...pattern, spacingX: 0.2 } }])).toBe(false);
    expect(sameWrap([{ ...item(0.1), pattern }], [{ ...item(0.1), pattern: { ...pattern } }])).toBe(true);
  });

  it.each([
    ["grid", { x: 0.6, y: 0.5 }, true],
    ["grid", { x: 0.5, y: 0 }, false],
    ["brick_horizontal", { x: 0.5, y: 0 }, true],
    ["brick_vertical", { x: 0.6, y: 0.75 }, true],
    ["brick_vertical", { x: 0.6, y: 0.5 }, false],
  ] as const)("is repeated as a %s pattern", (kind, at, there) => {
    // Copies of 0.2 by 0.5 around one in the middle of (0.4, 0.5).
    const copies = patternCopies({ x: 0.3, y: 0.25, width: 0.2, height: 0.5, rotation: 0, pattern: { kind, spacingX: 0, spacingY: 0 } }, ASPECT).map(centerOf);
    expect(copies.some(({ x, y }) => Math.abs(x - at.x) < 0.001 && Math.abs(y - at.y) < 0.001)).toBe(there);
    expect(copies.some(({ x, y }) => Math.abs(x - 0.4) < 0.001 && Math.abs(y - 0.5) < 0.001)).toBe(false);
    expect(copies.some(({ x }) => x <= 0) && copies.some(({ x }) => x >= 1)).toBe(true);
  });

  it("is read from a workflow's settings, without what can't be", () => {
    expect(readTemplateWraps({ a: [item(0.1), { x: 1 }], b: [], c: "left" })).toEqual({ a: [item(0.1)] });
    expect(readTemplateWraps(null)).toEqual({});
    expect(readTemplateWraps([item(0.1)])).toEqual({});
  });
});
