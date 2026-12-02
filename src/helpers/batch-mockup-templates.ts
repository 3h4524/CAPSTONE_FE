import { defaultTemplateColors, printifyStartColors, type TemplateColors } from "@/helpers/garment-colors";
import { sortMockupList } from "@/helpers/mockup-template";
import type { MockupTemplate } from "@/types/mockup-templates";

const typeOf = (template: Pick<MockupTemplate, "productType">) => template.productType.toLowerCase();

/**
 * The mock-up templates a run makes after its batch changed: each chosen one whose product type the batch has, then for
 * a type left without one the most used template of that type, linked to Printify when the mock-ups are for a Printify
 * product. One template per type, as the picker keeps them. Null when the selection already fits the batch.
 */
export const templatesForBatch = (
  templates: MockupTemplate[],
  chosenIds: string[],
  productTypes: string[],
  printify: boolean
): string[] | null => {
  const types = productTypes.map((type) => type.toLowerCase());
  const offered = sortMockupList(templates.filter((template) => template.kind !== "model" && (!printify || template.printify)));
  const kept = chosenIds
    .map((id) => offered.find((template) => template.id === id))
    .filter((template): template is MockupTemplate => template !== undefined && types.includes(typeOf(template)))
    .filter((template, index, list) => list.findIndex((other) => typeOf(other) === typeOf(template)) === index);
  const added = types
    .filter((type) => !kept.some((template) => typeOf(template) === type))
    .flatMap((type) => offered.find((template) => typeOf(template) === type) ?? []);
  const ids = [...kept, ...added].map((template) => template.id);
  return ids.length === chosenIds.length && ids.every((id, index) => id === chosenIds[index]) ? null : ids;
};

/** The colors of a selection: each template keeps its own, and one new to it starts in the color its garment has. */
export const colorsForTemplates = (templates: MockupTemplate[], ids: string[], colors: TemplateColors): TemplateColors => {
  const next = { ...colors };
  for (const id of ids) {
    const template = templates.find((item) => item.id === id);
    if (!template || (next[id] ?? []).length > 0) continue;
    const start = template.printify ? printifyStartColors(template) : defaultTemplateColors(template);
    if (start.length > 0) next[id] = start;
  }
  return next;
};
