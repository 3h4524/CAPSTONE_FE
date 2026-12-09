import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NodeConfigForm } from "@/components/workflows/config-panel/node-config-form";
import { WORKFLOW_NODE_DEFINITIONS } from "@/constants/workflow";
import { useWorkflowStore } from "@/stores/workflow";
import { buildWorkflowNode } from "@/test/factories";
import type { GenerateVideoConfig } from "@/types/video-workflow";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/hooks/queries/use-run-group", () => ({ useRunGroupId: () => null }));
vi.mock("@/hooks/use-node-overview", () => ({ useNodeOverview: () => [] }));
vi.mock("@/components/workflows/config-panel/fields/ai-shot-options", () => ({
  AiShotOptions: ({ afterTemplate }: { afterTemplate: ReactNode }) => <>{afterTemplate}</>,
}));
vi.mock("@/components/workflows/config-panel/product-scope-select", () => ({ ProductScopeSelect: () => null }));
vi.mock("@/components/workflows/config-panel/plan-lock-notice", () => ({ PlanLockNotice: () => null }));
vi.mock("@/components/workflows/config-panel/layout/panel-footer", () => ({ PanelFooter: () => null }));
vi.mock("@/components/workflows/media/storyboard-panel", () => ({ StoryboardPanel: () => null }));
vi.mock("@/components/workflows/media/video-review-panel", () => ({ VideoReviewPanel: () => null }));

const initialState = useWorkflowStore.getState();
const Settings = () => {
  const node = useWorkflowStore((state) => state.nodes[0]!);
  return <NodeConfigForm node={node} showHeader={false} showResults={false} />;
};

describe("NodeConfigForm transitions", () => {
  beforeEach(() => {
    useWorkflowStore.setState(initialState, true);
    useWorkflowStore.setState({ nodes: [buildWorkflowNode({
      id: "video",
      data: {
        type: "generate-video", label: "Generate Video", status: "idle",
        config: {
          ...WORKFLOW_NODE_DEFINITIONS["generate-video"].defaultConfig,
          mode: "standard", outputFormat: "portrait", textOverlay: "",
          standardOptions: { motionPreset: "static", crop: "safe", transition: "none" },
          aiScenes: [0, 1, 2].map((index) => ({
            mode: "standard", mockupId: null, durationSeconds: 4,
            transitionIn: index === 2 ? "fade" : "cut", transitionDurationFrames: index === 2 ? 9 : 0,
          })),
        },
      },
    })] });
  });

  it("syncs_the_global_dropdown_to_all_scene_boundaries", async () => {
    render(<Settings />);
    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(screen.getByRole("option", { name: "Whip pan" }));

    const saved = useWorkflowStore.getState().nodes[0]!.data.config as GenerateVideoConfig;
    expect(saved.standardOptions.transition).toBe("whip_pan");
    expect(saved.aiScenes).toEqual([
      expect.objectContaining({ transitionIn: "none", transitionDurationFrames: 0 }),
      expect.objectContaining({ transitionIn: "whip_pan", transitionDurationFrames: 12 }),
      expect.objectContaining({ transitionIn: "whip_pan", transitionDurationFrames: 9 }),
    ]);

    await userEvent.click(screen.getByRole("combobox"));
    await userEvent.click(screen.getByRole("option", { name: "None" }));
    const cleared = useWorkflowStore.getState().nodes[0]!.data.config as GenerateVideoConfig;
    expect(cleared.aiScenes).toEqual([
      expect.objectContaining({ transitionIn: "none", transitionDurationFrames: 0 }),
      expect.objectContaining({ transitionIn: "none", transitionDurationFrames: 0 }),
      expect.objectContaining({ transitionIn: "none", transitionDurationFrames: 0 }),
    ]);
  });
});
