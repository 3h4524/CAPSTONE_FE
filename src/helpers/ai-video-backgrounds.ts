import type {
  AiVideoBackgroundCatalog,
  AiVideoBackgroundCategory,
  AiVideoBackgroundItem,
} from "@/types/video-workflow";

const CATEGORY_ORDER: readonly AiVideoBackgroundCategory[] = ["studio", "interior", "outdoor"];

type SceneTemplate = { mode?: string | null; templateCode?: string | null };

export const resolveAiBackground = (
  catalog: AiVideoBackgroundCatalog | undefined,
  code: string | null | undefined
): AiVideoBackgroundItem | undefined => {
  if (!catalog) return undefined;
  const wanted = code || catalog.defaultCode;
  return catalog.backgrounds.find((item) => item.code === wanted);
};

export const countBackgroundScenes = (
  scenes: readonly SceneTemplate[] | null | undefined,
  templateCodes: readonly string[] | undefined
) =>
  (scenes ?? []).filter(
    (scene) =>
      scene.mode !== "standard" &&
      Boolean(scene.templateCode) &&
      (templateCodes ?? []).includes(scene.templateCode ?? "")
  ).length;

export const isUnknownAiBackground = (
  catalog: AiVideoBackgroundCatalog | undefined,
  code: string | null | undefined
) => Boolean(catalog && code && !catalog.backgrounds.some((item) => item.code === code));

export const groupAiBackgrounds = (backgrounds: readonly AiVideoBackgroundItem[] | undefined) =>
  CATEGORY_ORDER.map((category) => ({
    category,
    backgrounds: (backgrounds ?? []).filter((item) => item.category === category),
  })).filter((group) => group.backgrounds.length > 0);
