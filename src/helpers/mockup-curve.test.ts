import { describe, expect, it } from "vitest";

import { curveOutline, DEFAULT_ROUNDNESS, isRoundProduct, parseRoundness } from "@/helpers/mockup-curve";

describe("mock-up roundness", () => {
  it("is set on a mug only", () => {
    expect(isRoundProduct("Mug")).toBe(true);
    expect(isRoundProduct("tote_bag")).toBe(false);
  });

  it("reads what a template keeps, the mean of its two bows", () => {
    const config = JSON.stringify({ x: 1, y: 2, width: 400, height: 400, curve: { x: 1, y: 2, width: 400, height: 400, angle: 110, topBow: 10, bottomBow: 14 } });
    expect(parseRoundness(config)).toEqual({ angle: 110, bow: 0.03 });
    expect(parseRoundness(JSON.stringify({ x: 1, y: 2, width: 400, height: 400 }))).toBeNull();
    expect(parseRoundness(JSON.stringify({ curve: { width: 0, angle: 110, topBow: 1, bottomBow: 1 } }))).toBeNull();
    expect(parseRoundness("not json")).toBeNull();
  });

  it("draws a line that hangs lower in the middle, half of it each way", () => {
    const path = curveOutline({ x: 100, y: 200, width: 400, height: 300 }, { ...DEFAULT_ROUNDNESS, bow: 0.1 });
    const points = path.replace(/[MZ]/g, "").split("L").map((point) => point.trim().split(" ").map(Number));
    expect(points[0]).toEqual([100, 180]);
    expect(points[10]).toEqual([300, 220]);
    expect(points[20]).toEqual([500, 180]);
    expect(points[21]).toEqual([500, 480]);
  });
});
