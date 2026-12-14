import { beforeEach, describe, expect, it, vi } from "vitest";

import { ScenePreviews } from "@/components/workflows/nodes/preview/scene-previews";
import type { PromoVideo } from "@/types/video-workflow";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  play: vi.fn(), pause: vi.fn(),
  scenes: [{ sceneOrder: 0, generationStrategy: "standard", durationFrames: 90 }, { sceneOrder: 1, generationStrategy: "standard", durationFrames: 120 }],
  clips: {} as Record<number, string>,
}));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string, values?: { scene?: string | number }) => {
  if (key === "workflowEditor.runView.previewScene") return `Scene ${values?.scene}`;
  if (key === "workflowEditor.runView.previewExpandScene") return `Expand ${values?.scene}`;
  if (key === "workflowEditor.runView.previewPlayScene") return `Play ${values?.scene}`;
  return key;
} }) }));
vi.mock("@remotion/player", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  return { Player: forwardRef(function MockPlayer(props: {
    inputProps: { sceneOrder: number; clips: Record<number, string> }; controls: boolean; autoPlay?: boolean;
    durationInFrames: number; compositionWidth: number; compositionHeight: number;
  }, ref) {
    useImperativeHandle(ref, () => ({ play: mocks.play, pause: mocks.pause, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    return <div data-testid="scene-player" data-scene={props.inputProps.sceneOrder} data-clip={props.inputProps.clips[props.inputProps.sceneOrder]}
      data-controls={props.controls} data-autoplay={props.autoPlay ?? false} data-duration={props.durationInFrames}
      data-width={props.compositionWidth} data-height={props.compositionHeight} />;
  }) };
});
vi.mock("@/components/workflows/media/composed-video-preview", () => ({
  FPS: 30,
  REFRESH_LINKS_MS: 60_000,
  toComposition: () => ({
    storyboard: { scenes: mocks.scenes },
    sources: {},
    clips: mocks.clips,
  }),
  ComposedVideoPreview: () => <div data-testid="composed-video" />,
}));

const video = (changes: Partial<PromoVideo> = {}) =>
  ({ id: "video", runId: "run", version: 1, width: 1080, height: 1440, previewUrl: null, thumbnailUrl: null, preview: {}, ...changes }) as unknown as PromoVideo;
const show = (value: PromoVideo) =>
  render(<QueryClientProvider client={new QueryClient()}><ScenePreviews video={value} /></QueryClientProvider>);

describe("ScenePreviews", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.scenes = [{ sceneOrder: 0, generationStrategy: "standard", durationFrames: 90 }, { sceneOrder: 1, generationStrategy: "standard", durationFrames: 120 }];
    mocks.clips = {};
  });
  it("plays the rendered file of the whole video under its scenes", () => {
    show(video({ previewUrl: "https://videos/v1.mp4" }));

    expect(screen.getAllByTestId("scene-player")).toHaveLength(2);
    const full = screen.getByRole("region", { name: "workflowEditor.runView.previewFullVideo" });
    expect(full.querySelector("video")).toHaveAttribute("src", "https://videos/v1.mp4");
  });

  it("draws the whole video from its scenes while it has no file yet", () => {
    show(video());

    expect(screen.getByRole("region", { name: "workflowEditor.runView.previewFullVideo" })).toContainElement(screen.getByTestId("composed-video"));
  });

  it("opens the selected scene at its original resolution with playback controls and pauses the inline player", async () => {
    show(video());
    await userEvent.click(screen.getByRole("button", { name: "Expand Scene 2" }));
    const dialog = screen.getByRole("dialog", { name: "Scene 2" });
    const player = within(dialog).getByTestId("scene-player");
    expect(player).toHaveAttribute("data-scene", "1");
    expect(player).toHaveAttribute("data-duration", "120");
    expect(player).toHaveAttribute("data-width", "1080");
    expect(player).toHaveAttribute("data-height", "1440");
    expect(player).toHaveAttribute("data-controls", "true");
    expect(player).toHaveAttribute("data-autoplay", "true");
    expect(mocks.pause).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getAllByTestId("scene-player")).toHaveLength(2);
    await waitFor(() => expect(screen.getByRole("button", { name: "Expand Scene 2" })).toHaveFocus());
  });

  it("keeps inline playback available without opening a dialog", async () => {
    show(video());
    await userEvent.click(screen.getByRole("button", { name: "Play Scene 1" }));
    expect(mocks.play).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("expands an available AI clip and leaves an unavailable scene without an expand control", async () => {
    mocks.scenes = [{ sceneOrder: 0, generationStrategy: "ai_shot", durationFrames: 180 }, { sceneOrder: 1, generationStrategy: "ai_shot", durationFrames: 90 }];
    mocks.clips = { 0: "/scene-1.mp4" };
    show(video());
    expect(screen.queryByRole("button", { name: "Expand Scene 2" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Expand Scene 1" }));
    const player = within(screen.getByRole("dialog", { name: "Scene 1" })).getByTestId("scene-player");
    expect(player).toHaveAttribute("data-clip", "/scene-1.mp4");
    expect(player).toHaveAttribute("data-duration", "180");
  });
});
