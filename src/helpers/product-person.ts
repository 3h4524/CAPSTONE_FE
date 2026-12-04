/** How a person is shown with a product. Mirrors the backend's ProductTraits. */
export type PersonUse = "worn" | "carried" | "on_head" | "none";

const PERSON_USE: Record<string, PersonUse> = {
  tote_bag: "carried",
  cap: "on_head",
  mug: "none",
  poster: "none",
  phone_case: "none",
};

/** A type the list doesn't know is taken for a garment, as the server takes it. */
export const personUseOf = (productType: string | null | undefined): PersonUse =>
  PERSON_USE[(productType ?? "").trim().toLowerCase()] ?? "worn";

/** Whether a model photo can be made of this product: a person wears it, carries it or has it on their head. */
export const goesOnAPerson = (productType: string | null | undefined) =>
  personUseOf(productType) !== "none";

/**
 * The product type a model photo must be of, or undefined for any. A carried product (a bag) or a cap leaves the
 * person's clothes as they are, so a photo of someone in a t-shirt suits it as well.
 */
export const modelPhotoTypeFor = (productType: string) =>
  ["carried", "on_head"].includes(personUseOf(productType)) ? undefined : productType;
