import { describe, expect, it } from "vitest";

import { mockupViewLabel, savedViewName } from "@/helpers/mockup-template";
import { coverPhoto, defaultPlaces, leadOf, parsePlace, wrapAspect, wrapPhotos } from "@/helpers/wrap-places";
import { buildMockupTemplate } from "@/test/factories";
import type { WrapPlace } from "@/types/mockup-templates";

const photo = (id: string, place: WrapPlace, x: number) =>
  buildMockupTemplate({
    id,
    name: id,
    productType: "mug",
    printAreaConfig: JSON.stringify({
      x: 650, y: 500, width: 740, height: 950,
      place,
      curve: { x: 650, y: 500, width: 740, height: 950, angle: 88, topBow: 12, bottomBow: 20, aspect: 0.64 },
      printifyBox: { x, y: 0, width: 0.298, height: 1 },
    }),
  });
const mug = { ...photo("center", "center", 0.351), views: [photo("right", "right", 0.656), photo("left", "left", 0.046)] };
const tee = buildMockupTemplate({ id: "tee", name: "Tee", productType: "tshirt" });

describe("places of a round product", () => {
  it("are its template's photo and its other sides, from left to right", () => {
    expect(wrapPhotos(mug).map(({ place, template, box }) => [place, template.id, box.x])).toEqual([
      ["left", "left", 0.046],
      ["center", "center", 0.351],
      ["right", "right", 0.656],
    ]);
    expect(wrapPhotos(tee)).toEqual([]);
    expect(wrapAspect(mug)).toBeCloseTo(0.64 / 0.298, 5);
    expect(wrapAspect(tee)).toBeNull();
    expect(parsePlace("not json")).toBeNull();
    expect(parsePlace('{"place":"behind"}')).toBeNull();
  });

  it("are printed on both sides of the handle unless chosen", () => {
    expect(defaultPlaces(["left", "center", "right"])).toEqual(["left", "right"]);
    expect(defaultPlaces(["center"])).toEqual(["center"]);
  });

  it("picture the mug with its handle in sight", () => {
    expect(coverPhoto(mug).id).toBe("right");
    expect(coverPhoto({ ...mug, views: [photo("left", "left", 0.046)] }).id).toBe("left");
    expect(coverPhoto({ ...mug, views: [] })).toMatchObject({ id: "center" });
    expect(coverPhoto(tee)).toBe(tee);
    expect(leadOf([{ place: undefined }])).toBeUndefined();
  });

  it("name a photo instead of the side of a garment", () => {
    expect(mockupViewLabel("front", mug)).toBe("Center");
    expect(mockupViewLabel("left", mug.views[1])).toBe("Left");
    expect(mockupViewLabel("left", tee)).toBe("Left sleeve");
    expect(mockupViewLabel("left")).toBe("Left sleeve");
  });

  it("leave sleeves to garments", () => {
    const old = { productType: "mug", printAreaConfig: "{}" };
    expect(mockupViewLabel("front", old)).toBe("Main photo");
    expect(mockupViewLabel("left", old)).toBe("Left side");
    expect(mockupViewLabel("front", { productType: "tote_bag" })).toBe("Front");
    expect(mockupViewLabel("right", { productType: "tote_bag" })).toBe("Right side");
    expect(savedViewName("left", "mug", "left")).toBe("Left");
    expect(savedViewName("left", "tote_bag", null)).toBe("Left side");
    expect(savedViewName("left", "hoodie", null)).toBe("Left sleeve");
  });
});
