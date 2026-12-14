import { describe, expect, it, vi } from "vitest";

import type * as VideoWorkflowApi from "@/api/video-workflow";
import { VideoTimelineEditor } from "@/components/workflows/media/video-timeline-editor";
import { WORKFLOW_NODE_DEFINITIONS } from "@/constants/workflow";
import { renderWithQuery } from "@/test/render-with-query";
import type { GenerateVideoConfig } from "@/types/video-workflow";
import { fireEvent, screen, within } from "@testing-library/react";

vi.mock("@remotion/player", () => ({ Player: () => <div data-testid="video-preview" /> }));
vi.mock("@/components/workflows/media/text-template-picker", () => ({ TextTemplatePicker: () => null }));
vi.mock("@/api/video-workflow", async (importOriginal) => ({
  ...await importOriginal<typeof VideoWorkflowApi>(),
  listMusicTracks: vi.fn().mockResolvedValue([]),
}));

const config = (): GenerateVideoConfig => ({
  ...WORKFLOW_NODE_DEFINITIONS["generate-video"].defaultConfig,
  mode: "standard", durationSeconds: 8, textOverlay: "",
  standardOptions: { motionPreset: "static", crop: "safe", transition: "whip_pan" },
  aiScenes: [0, 1].map(() => ({ mode: "standard", durationSeconds: 4, mockupId: null })),
}) as GenerateVideoConfig;

describe("VideoTimelineEditor transitions", () => {
  it("shows_the_selected_global_transition_in_the_popup", () => {
    const onSave = vi.fn();
    renderWithQuery(<VideoTimelineEditor config={config()} assets={[]} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: /Edit full video/ }));

    const boundary = screen.getByRole("button", { name: /Edit Whip pan between Scene 1 and Scene 2/ });
    fireEvent.click(boundary);
    const effects = screen.getByRole("group", { name: "Transition effects for Scene 2" });
    expect(within(effects).getByRole("button", { name: /Whip pan/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("0.4s")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      aiScenes: [expect.objectContaining({ transitionIn: "none", transitionDurationFrames: 0 }),
        expect.objectContaining({ transitionIn: "whip_pan", transitionDurationFrames: 12 })],
    }));
  });

  it("applies_a_visible_transition_after_a_boundary_had_no_transition", () => {
    const initial = config();
    initial.aiScenes![1] = { ...initial.aiScenes![1]!, transitionIn: "none", transitionDurationFrames: 0 };
    const onSave = vi.fn();
    renderWithQuery(<VideoTimelineEditor config={initial} assets={[]} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: /Edit full video/ }));
    expect(screen.queryByRole("button", { name: /Edit Whip pan between/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Transition/ }));
    const effects = screen.getByRole("group", { name: "Transition effects for Scene 2" });
    fireEvent.click(within(effects).getByRole("button", { name: /Whip pan/ }));

    expect(screen.getByRole("button", { name: /Edit Whip pan between Scene 1 and Scene 2/ })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave.mock.calls[0]![0].aiScenes[1]).toMatchObject({ transitionIn: "whip_pan", transitionDurationFrames: 12 });
  });

  it("preserves_an_explicit_scene_transition_when_opening_again", () => {
    const initial = config();
    initial.aiScenes![1] = { ...initial.aiScenes![1]!, transitionIn: "fade", transitionDurationFrames: 9 };
    const onSave = vi.fn();
    renderWithQuery(<VideoTimelineEditor config={initial} assets={[]} onSave={onSave} />);
    fireEvent.click(screen.getByRole("button", { name: /Edit full video/ }));

    expect(screen.getByRole("button", { name: /Edit Fade between Scene 1 and Scene 2/ })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave.mock.calls[0]![0].aiScenes[1]).toMatchObject({ transitionIn: "fade", transitionDurationFrames: 9 });
  });
});
