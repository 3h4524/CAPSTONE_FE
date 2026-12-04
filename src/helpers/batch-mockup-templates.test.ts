import { describe, expect, it } from "vitest";

import { colorsForTemplates, templatesForBatch } from "@/helpers/batch-mockup-templates";
import type { MockupTemplate } from "@/types/mockup-templates";

const template = (id: string, productType: string, extra: Partial<MockupTemplate> = {}) =>
  ({
    id,
    name: id,
    productType,
    usageCount: 0,
    isSystemTemplate: true,
    allowRecolor: true,
    garmentColor: "#ffffff",
    printify: null,
    ...extra,
  }) as MockupTemplate;

const printify = (colors: { name: string; hex: string }[]) =>
  ({ colors }) as unknown as MockupTemplate["printify"];

const magicMug = template("magic-mug", "mug", { printify: printify([{ name: "Black", hex: "#000000" }]) });
const printifyTee = template("printify-tee", "tshirt", { usageCount: 3, printify: printify([{ name: "White", hex: "#fefefe" }]) });
const otherPrintifyTee = template("other-tee", "tshirt", { usageCount: 9, printify: printify([{ name: "White", hex: "#fefefe" }]) });
const plainTee = template("plain-tee", "tshirt", { usageCount: 50 });
const hoodie = template("hoodie", "hoodie", { printify: printify([{ name: "Navy", hex: "#1f2a44" }]) });
const model = template("model", "tshirt", { kind: "model", usageCount: 99, printify: printify([]) });
const all = [magicMug, printifyTee, otherPrintifyTee, plainTee, hoodie, model];

describe("templatesForBatch", () => {
  it("swaps a mug template for the most used Printify one of each type the new batch has", () => {
    expect(templatesForBatch(all, ["magic-mug"], ["tshirt", "hoodie"], true)).toEqual(["other-tee", "hoodie"]);
  });

  it("keeps a chosen template the batch still has a product type for", () => {
    expect(templatesForBatch(all, ["magic-mug", "printify-tee"], ["TSHIRT"], true)).toEqual(["printify-tee"]);
  });

  it("changes nothing when the selection already fits the batch", () => {
    expect(templatesForBatch(all, ["printify-tee", "hoodie"], ["tshirt", "hoodie"], true)).toBeNull();
  });

  it("offers any template for a ZIP export, but never a model photo", () => {
    expect(templatesForBatch(all, [], ["tshirt"], false)).toEqual(["plain-tee"]);
  });

  it("drops a template that is not linked to Printify when the mock-ups are for a Printify product", () => {
    expect(templatesForBatch(all, ["plain-tee"], ["tshirt"], true)).toEqual(["other-tee"]);
  });

  it("keeps one template per product type, the first chosen", () => {
    expect(templatesForBatch(all, ["printify-tee", "other-tee"], ["tshirt"], true)).toEqual(["printify-tee"]);
  });

  it("leaves a product type without a template when there is none for it", () => {
    expect(templatesForBatch(all, ["magic-mug"], ["poster"], true)).toEqual([]);
  });
});

describe("colorsForTemplates", () => {
  it("starts a new Printify template in its white and keeps the colors already chosen", () => {
    const colors = colorsForTemplates(all, ["other-tee", "hoodie"], { hoodie: ["#1f2a44"], "magic-mug": ["#000000"] });

    expect(colors).toEqual({ "other-tee": ["#fefefe"], hoodie: ["#1f2a44"], "magic-mug": ["#000000"] });
  });
});
