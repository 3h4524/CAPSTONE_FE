import { describe, expect, it } from "vitest";

import { goesOnAPerson, modelPhotoTypeFor, personUseOf } from "@/helpers/product-person";
import { productTypes } from "@/schemas/batches";

describe("product on a person", () => {
  it("says how a person is shown with each product", () => {
    expect(personUseOf("tshirt")).toBe("worn");
    expect(personUseOf(" Tote_Bag ")).toBe("carried");
    expect(personUseOf(" Cap ")).toBe("on_head");
    expect(personUseOf("mug")).toBe("none");
    expect(personUseOf("T-Shirt")).toBe("worn");
    expect(personUseOf(null)).toBe("worn");
  });

  it("makes a model photo only of what is worn or carried", () => {
    expect(productTypes.filter(goesOnAPerson)).toEqual(["tshirt", "hoodie", "tote_bag", "cap"]);
  });

  it("takes any model photo for a product that is carried, and its own type's for one that is worn", () => {
    expect(modelPhotoTypeFor("tote_bag")).toBeUndefined();
    expect(modelPhotoTypeFor("cap")).toBeUndefined();
    expect(modelPhotoTypeFor("hoodie")).toBe("hoodie");
  });
});
