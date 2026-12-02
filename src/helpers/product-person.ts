/** How a person is shown with a product. Mirrors the backend's ProductTraits. */
export type PersonUse = "worn" | "carried" | "none";

const PERSON_USE: Record<string, PersonUse> = {
  tote_bag: "carried",
  mug: "none",
  poster: "none",
  phone_case: "none",
};

/** A type the list doesn't know is taken for a garment, as the server takes it. */
export const personUseOf = (productType: string | null | undefined): PersonUse =>
  PERSON_USE[(productType ?? "").trim().toLowerCase()] ?? "worn";

/** Whether a model photo can be made of this product: a person wears it or carries it. */
export const goesOnAPerson = (productType: string | null | undefined) =>
  personUseOf(productType) !== "none";

/**
 * The product type a model photo must be of, or undefined for any. A carried product leaves the person's clothes as
 * they are, so a photo of someone in a t-shirt suits it as well.
 */
export const modelPhotoTypeFor = (productType: string) =>
  personUseOf(productType) === "carried" ? undefined : productType;
