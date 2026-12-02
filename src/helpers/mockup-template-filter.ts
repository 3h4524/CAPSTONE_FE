import type { MockupTemplate } from "@/types/mockup-templates";

/** Whether a template shows a Printify product or is a photo somebody uploaded. */
export type MockupTemplateOrigin = "printify" | "uploaded";

export type MockupTemplateFilter = {
  search: string;
  productType: string | null;
  origin: MockupTemplateOrigin | null;
  /** The shared templates or the seller's own. */
  source: "system" | "mine" | null;
};

export const NO_TEMPLATE_FILTER: MockupTemplateFilter = { search: "", productType: null, origin: null, source: null };

// Typed without accents, a name written with them is found too.
const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/gi, "d").toLowerCase().trim();

const typeOf = (template: MockupTemplate) => template.productType.toLowerCase();

/** The product types there are templates of, in the order of the list. */
export const templateProductTypes = (templates: MockupTemplate[]): string[] => [...new Set(templates.map(typeOf))];

export const isFiltered = ({ search, productType, origin, source }: MockupTemplateFilter) =>
  search.trim() !== "" || productType !== null || origin !== null || source !== null;

/** The templates that match all that is asked for: every word typed, in their name or that of the Printify product they show. */
export const filterMockupTemplates = (templates: MockupTemplate[], filter: MockupTemplateFilter): MockupTemplate[] => {
  const words = plain(filter.search).split(/\s+/).filter(Boolean);
  return templates.filter((template) => {
    const text = plain([template.name, template.printify?.blueprintTitle, template.printify?.printProviderTitle].filter(Boolean).join(" "));
    return (
      words.every((word) => text.includes(word)) &&
      (filter.productType === null || typeOf(template) === filter.productType) &&
      (filter.origin === null || Boolean(template.printify) === (filter.origin === "printify")) &&
      (filter.source === null || template.isSystemTemplate === (filter.source === "system"))
    );
  });
};
