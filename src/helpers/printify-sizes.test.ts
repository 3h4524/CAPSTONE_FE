import { describe, expect, it } from "vitest";

import { defaultPrintifySizes, madeInShirtSizes } from "@/helpers/printify-sizes";

describe("Printify default sizes", () => {
  it("starts a shirt with the usual sizes it is made in", () => {
    expect(defaultPrintifySizes(["XS", "S", "M", "5XL"])).toEqual(["S", "M"]);
    expect(madeInShirtSizes(["XS", "S"])).toBe(true);
  });

  it("starts anything else with its first size only", () => {
    expect(defaultPrintifySizes(["11oz", "15oz"])).toEqual(["11oz"]);
    expect(defaultPrintifySizes([])).toEqual([]);
    expect(madeInShirtSizes(['15" x 16"'])).toBe(false);
  });
});
