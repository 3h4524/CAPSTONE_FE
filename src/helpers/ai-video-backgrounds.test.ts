import { describe, expect, it } from "vitest";

import {
  countBackgroundScenes,
  groupAiBackgrounds,
  isUnknownAiBackground,
  resolveAiBackground,
} from "@/helpers/ai-video-backgrounds";
import type { AiVideoBackgroundCatalog, AiVideoBackgroundCategory } from "@/types/video-workflow";

const item = (code: string, category: AiVideoBackgroundCategory = "studio") => ({
  code,
  name: code,
  category,
  description: "",
  thumbnailUrl: "",
  previewUrl: "",
});
const catalog: AiVideoBackgroundCatalog = {
  defaultCode: "white_cyclorama",
  templateCodes: ["fabric_glide_reference", "cinematic_showcase_reference"],
  backgrounds: [item("white_cyclorama"), item("park_greenery")],
};

describe("ai video backgrounds", () => {
  it("resolves the chosen background, or the default when none is chosen", () => {
    expect(resolveAiBackground(catalog, "park_greenery")?.code).toBe("park_greenery");
    expect(resolveAiBackground(catalog, null)?.code).toBe("white_cyclorama");
    expect(resolveAiBackground(catalog, "")?.code).toBe("white_cyclorama");
    expect(resolveAiBackground(undefined, "park_greenery")).toBeUndefined();
  });

  it("counts only the AI scenes whose template is filmed in the background", () => {
    expect(
      countBackgroundScenes(
        [
          { mode: "ai", templateCode: "fabric_glide_reference" },
          { mode: "ai", templateCode: "cinematic_product_showcase" },
          { mode: "standard", templateCode: "cinematic_showcase_reference" },
          { mode: "ai", templateCode: "cinematic_showcase_reference" },
        ],
        catalog.templateCodes
      )
    ).toBe(2);
    expect(countBackgroundScenes(undefined, catalog.templateCodes)).toBe(0);
  });

  it("flags a chosen background the catalog no longer offers", () => {
    expect(isUnknownAiBackground(catalog, "moon_base")).toBe(true);
    expect(isUnknownAiBackground(catalog, "park_greenery")).toBe(false);
    expect(isUnknownAiBackground(catalog, null)).toBe(false);
    expect(isUnknownAiBackground(undefined, "moon_base")).toBe(false);
  });

  it("groups backgrounds as studio, interior then outdoor, leaving out empty kinds", () => {
    const groups = groupAiBackgrounds([item("park", "outdoor"), item("white"), item("cafe", "interior"), item("alley", "outdoor")]);

    expect(groups.map((group) => group.category)).toEqual(["studio", "interior", "outdoor"]);
    expect(groups[2]?.backgrounds.map((background) => background.code)).toEqual(["park", "alley"]);
    expect(groupAiBackgrounds([item("park", "outdoor")]).map((group) => group.category)).toEqual(["outdoor"]);
  });
});
