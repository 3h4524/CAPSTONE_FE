import { describe, expect, it } from "vitest";

import { filterMockupTemplates, isFiltered, NO_TEMPLATE_FILTER, templateProductTypes } from "@/helpers/mockup-template-filter";
import { buildMockupTemplate } from "@/test/factories";

const printify = (blueprintTitle: string) => ({ blueprintId: 1, blueprintTitle, printProviderId: 2, printProviderTitle: "Colorway", defaultSizes: [], colors: [] });
const mug = buildMockupTemplate({ id: "mug", name: "Ly sứ trắng", productType: "Mug", isSystemTemplate: true, printify: printify("White Ceramic Mug, 11oz") });
const tee = buildMockupTemplate({ id: "tee", name: "Áo đen", productType: "tshirt", isSystemTemplate: false, printify: null });
const hoodie = buildMockupTemplate({ id: "hoodie", name: "Hoodie", productType: "hoodie", isSystemTemplate: true, printify: null });
const all = [mug, tee, hoodie];
const ids = (filter: Partial<typeof NO_TEMPLATE_FILTER>) => filterMockupTemplates(all, { ...NO_TEMPLATE_FILTER, ...filter }).map(({ id }) => id);

describe("filtering mock-up templates", () => {
  it("keeps all of them unless something is asked for", () => {
    expect(ids({})).toEqual(["mug", "tee", "hoodie"]);
    expect(isFiltered(NO_TEMPLATE_FILTER)).toBe(false);
    expect(isFiltered({ ...NO_TEMPLATE_FILTER, search: "  " })).toBe(false);
    expect(isFiltered({ ...NO_TEMPLATE_FILTER, origin: "printify" })).toBe(true);
  });

  it("finds every word typed in the name or the Printify product, with or without accents", () => {
    expect(ids({ search: "ly su" })).toEqual(["mug"]);
    expect(ids({ search: "AO DEN" })).toEqual(["tee"]);
    expect(ids({ search: "11oz colorway" })).toEqual(["mug"]);
    expect(ids({ search: "ly hoodie" })).toEqual([]);
  });

  it("narrows by product, photo and whose they are, all together", () => {
    expect(ids({ productType: "mug" })).toEqual(["mug"]);
    expect(ids({ origin: "uploaded" })).toEqual(["tee", "hoodie"]);
    expect(ids({ source: "mine" })).toEqual(["tee"]);
    expect(ids({ origin: "uploaded", source: "system" })).toEqual(["hoodie"]);
  });

  it("offers the product types there are", () => {
    expect(templateProductTypes([...all, { ...mug, productType: "mug" }])).toEqual(["mug", "tshirt", "hoodie"]);
  });
});
