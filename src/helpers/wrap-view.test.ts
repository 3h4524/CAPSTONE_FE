import { describe, expect, it } from "vitest";

import { parseWrapView, wrapColumns } from "@/helpers/wrap-view";

const config = (values: object = {}) =>
  JSON.stringify({
    curve: { x: 632, y: 627, width: 746, height: 935, angle: 88, topBow: 28, bottomBow: 56 },
    printifyBox: { x: 0.344, y: 0, width: 0.312, height: 1 },
    rim: { top: 499, bottom: 479 },
    ...values,
  });
const columns = (values?: object) => wrapColumns(parseWrapView(config(values))!);

describe("what a mug's photo shows of its print", () => {
  it("is the middle of its part in the middle of the product, hanging lower there", () => {
    const { share, top, bottom } = columns()(1005)!;
    expect(share).toBeCloseTo(0.5);
    expect(top).toBeCloseTo(627 + 14);
    expect(bottom).toBeCloseTo(627 + 935 + 28);
  });

  it("is its part from side to side, and higher there", () => {
    const at = columns();
    expect(at(632)!.share).toBeCloseTo(0.344);
    expect(at(1378)!.share).toBeCloseTo(0.656);
    expect(at(1378)!.top).toBeCloseTo(627 - 14);
  });

  it("goes on past the part to the outline, as far as the camera sees", () => {
    const at = columns();
    // 37 degrees more on either side, seen in 115 pixels.
    expect(at(1005 + 487)!.share).toBeGreaterThan(0.77);
    expect(at(1005 + 487)!.share).toBeLessThan(0.8);
    expect(at(1005 - 487)!.share).toBeCloseTo(1 - at(1005 + 487)!.share);
    expect(at(1005 + 500)).toBeNull();
    // Without a break where the part ends.
    expect(at(1379)!.share - at(1377)!.share).toBeLessThan(0.003);
  });

  it("goes on to about the outline while that was not measured", () => {
    const at = columns({ rim: undefined });
    expect(at(1005 + 480)).not.toBeNull();
    expect(at(1005 + 480)!.share).toBeCloseTo(columns()(1005 + 480)!.share, 1);
    expect(at(1005 + 520)).toBeNull();
  });

  it("ends at a part that reaches the outline itself", () => {
    const at = columns({ rim: undefined, curve: { x: 632, y: 627, width: 746, height: 935, angle: 170, topBow: 28, bottomBow: 56 } });
    expect(at(1377)).not.toBeNull();
    expect(at(1380)).toBeNull();
  });

  it("shows nothing where there is no print", () => {
    const at = columns({ printifyBox: { x: 0, y: 0, width: 0.3, height: 1 } });
    expect(at(1005 - 450)).toBeNull();
    expect(at(1005 + 450)).not.toBeNull();
  });

  it.each(["not json", "{}", config({ printifyBox: undefined }), config({ curve: { x: 1 } }), config({ curve: { x: 1, y: 1, width: 0, height: 1, angle: 88, topBow: 0, bottomBow: 0 } })])("is nothing for %s", (json) => {
    expect(parseWrapView(json)).toBeNull();
  });
});
