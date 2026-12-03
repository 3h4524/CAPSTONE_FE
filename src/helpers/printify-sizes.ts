/** The sizes most shirts sell in. */
const COMMON_SIZES = ["S", "M", "L", "XL", "2XL"];

/** Whether a product is made in shirt sizes; a tote bag or a mug is not. */
export const madeInShirtSizes = (sizes: string[]) => sizes.some((size) => COMMON_SIZES.includes(size));

/**
 * The sizes a template starts with: the usual ones of a shirt, else the first size made, as the others differ in print
 * area and price.
 */
export const defaultPrintifySizes = (sizes: string[]) =>
  madeInShirtSizes(sizes) ? sizes.filter((size) => COMMON_SIZES.includes(size)) : sizes.slice(0, 1);
