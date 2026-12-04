import { WORKFLOW_NODE_DEFINITIONS } from "@/constants/workflow";
import { DEFAULT_BACKGROUND_KEY, type TemplateBackgrounds } from "@/helpers/mockup-backgrounds";
import { workflowNodeConfigSchemas } from "@/schemas/workflow";
import type { TemplatePlacements } from "@/types/mockup-templates";
import type { WorkflowField, WorkflowNodeConfig, WorkflowNodeDefinition, WorkflowNodeType } from "@/types/workflow";

export const readString = (value: unknown): string => (typeof value === "string" ? value : "");

export const readNumber = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

export const readTemplateColors = (value: unknown): Record<string, string[]> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).map(([templateId, colors]) => [templateId, readStringArray(colors)]))
    : {};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Apply mock-up's model photo per product type; anything that is not a photo id is left out. */
export const readModelPhotos = (value: unknown): Record<string, string> =>
  isRecord(value)
    ? Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== ""))
    : {};

// A template saved with one plain color (before backgrounds went per garment color) has it as its default.
export const readTemplateBackgrounds = (value: unknown): TemplateBackgrounds =>
  isRecord(value)
    ? Object.fromEntries(
        Object.entries(value)
          .map(([templateId, backgrounds]): [string, Record<string, string>] => [
            templateId,
            typeof backgrounds === "string"
              ? { [DEFAULT_BACKGROUND_KEY]: backgrounds }
              : isRecord(backgrounds)
                ? Object.fromEntries(Object.entries(backgrounds).filter((entry): entry is [string, string] => typeof entry[1] === "string"))
                : {},
          ])
          .filter(([, backgrounds]) => Object.keys(backgrounds).length > 0)
      )
    : {};

// The print position chosen per template; one that cannot be read is left out, so the template's own is used.
export const readTemplatePlacements = (value: unknown): TemplatePlacements => {
  if (!isRecord(value)) return {};
  const placements: TemplatePlacements = {};
  for (const [templateId, placement] of Object.entries(value)) {
    if (!isRecord(placement)) continue;
    const [x, y, width, height] = [placement.x, placement.y, placement.width, placement.height].map(readNumber);
    if (x === undefined || y === undefined || !width || !height || x < 0 || y < 0 || width < 0 || height < 0) continue;
    placements[templateId] = { x, y, width, height, rotation: readNumber(placement.rotation) ?? 0 };
  }
  return placements;
};

export const readBoolean = (value: unknown): boolean => value === true;

export const readStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

/** "16:9" as [16, 9], for drawing the ratio's shape; anything else draws a square. */
export const parseAspectRatio = (ratio: string): [number, number] => {
  const [width, height] = ratio.split(":").map(Number);
  return width && height ? [width, height] : [1, 1];
};

export const readInstructionsPreview =(config: WorkflowNodeConfig): string =>
  readString(config.instructions).trim();

const MAX_NODE_LABEL_LENGTH = 60;

export const sanitizeNodeLabel = (value: string, fallback: string): string => {
  const normalized = value.trim().replace(/\s+/g, " ");
  if (!normalized) return fallback;
  return normalized.slice(0, MAX_NODE_LABEL_LENGTH);
};

export const isWorkflowNodeType = (value: string): value is WorkflowNodeType =>
  Object.hasOwn(WORKFLOW_NODE_DEFINITIONS, value);

export const getWorkflowNodeDefinition = (type: string): WorkflowNodeDefinition | undefined =>
  isWorkflowNodeType(type) ? WORKFLOW_NODE_DEFINITIONS[type] : undefined;

export const getSelectFieldOptions = (type: WorkflowNodeType, name: string) => {
  const field = getWorkflowNodeDefinition(type)?.fields.find((item) => item.name === name);
  return field?.kind === "select" ? field.options : [];
};

const LEGACY_LISTING_MODEL_LABELS = new Map([
  ["gpt-4o", "GPT-4o"],
  ["gemini", "Gemini"],
]);

export const getSelectFieldLabel = (type: WorkflowNodeType, name: string, value: unknown) =>
  getSelectFieldOptions(type, name).find((option) => option.value === value)?.label ??
  (type === "generate-listing" && name === "model" && typeof value === "string"
    ? LEGACY_LISTING_MODEL_LABELS.get(value)
    : undefined);

// A field named "standardOptions.transition" edits a value inside the `standardOptions` key.
const getFieldKeys = (field: WorkflowField): string[] =>
  (field.kind === "mockup-selection"
    ? [field.name, field.templateColorsName, field.templateBackgroundsName, field.targetName]
    : [field.name]
  ).map((name) => name.split(".")[0]);

// The keys the node's settings schema declares. Some are written by an editor of their own rather than a field (the
// scene list of Generate Video, its shared AI instructions, its timeline edit), so the fields alone do not name them.
const getSchemaKeys = (type: WorkflowNodeType): string[] => {
  const schema = workflowNodeConfigSchemas[type] as unknown as { shape?: Record<string, unknown> };
  return schema?.shape ? Object.keys(schema.shape) : [];
};

// Keeps only the keys the node still declares (in its fields, its defaults or its schema), over its defaults, so a
// workflow saved before a key existed (or after one was removed) still loads into a config the schema accepts.
// A text value saved as null (an older product change cleared `artworkGroupKey` that way) takes its default, and so
// does a settings object the backend wrote as null (Generate Video's `standardOptions` when none was set).
export const normalizeNodeConfig = (type: WorkflowNodeType, config: WorkflowNodeConfig): WorkflowNodeConfig => {
  const definition = WORKFLOW_NODE_DEFINITIONS[type];
  const normalized: WorkflowNodeConfig = { ...definition.defaultConfig };
  new Set([...Object.keys(definition.defaultConfig), ...definition.fields.flatMap(getFieldKeys), ...getSchemaKeys(type)]).forEach((key) => {
    const fallback = normalized[key];
    if (config[key] === null && (typeof fallback === "string" || (typeof fallback === "object" && fallback !== null && !Array.isArray(fallback)))) return;
    if (key in config) normalized[key] = config[key];
  });
  // Design image makes one design per product; a workflow saved when it could make more makes one too.
  if (type === "design-image") normalized.variants = 1;
  if (type === "generate-video" && normalized.standardOptions && typeof normalized.standardOptions === "object") {
    const options = normalized.standardOptions as Record<string, unknown>;
    if (options.transition === "cut") normalized.standardOptions = { ...options, transition: "none" };
  }
  return normalized;
};

export const summarizeNodeConfig = (type: WorkflowNodeType, config: WorkflowNodeConfig): string[] => {
  const definition = getWorkflowNodeDefinition(type);
  if (!definition) return [];
  return definition.fields.flatMap((field) => {
    const value = config[field.name];

    switch (field.kind) {
      case "select": {
        const option = field.options.find((item) => item.value === value);
        return option ? [`${field.label}: ${option.label}`] : [];
      }
      case "source-select":
        if (readString(value)) return [`${field.label} selected`];
        return [field.optional ? `${field.label}: ${field.noneLabel ?? "none"}` : `${field.label} not set`];
      case "mockup-selection": {
        const count = readStringArray(value).length;
        if (count === 0) return [`${field.label} not set`];
        const colors = Object.values(readTemplateColors(config[field.templateColorsName])).reduce((total, list) => total + list.length, 0);
        return [
          `${count} ${field.label.toLowerCase()}`,
          ...(colors > 0 ? [`${colors} garment color${colors === 1 ? "" : "s"}`] : []),
          ...(Object.keys(readTemplateBackgrounds(config[field.templateBackgroundsName])).length > 0 ? ["Custom background"] : []),
        ];
      }
      case "model-photo-selection": {
        const count = Object.keys(readModelPhotos(value)).length;
        return count === 0 ? [] : [`${field.label}: ${count} product type${count === 1 ? "" : "s"}`];
      }
      case "number": {
        const amount = readNumber(value);
        return amount === undefined ? [] : [`${field.label}: ${amount}${field.unit ?? ""}`];
      }
      case "switch":
        return readBoolean(value) ? [field.label] : [];
      case "textarea":
      case "text":
      case "product-select":
      case "video-formats":
        return [];
    }
  });
};
