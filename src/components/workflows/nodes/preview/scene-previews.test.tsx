import { describe, expect, it, vi } from "vitest";

import { ScenePreviews } from "@/components/workflows/nodes/preview/scene-previews";
import type { PromoVideo } from "@/types/video-workflow";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock("@remotion/player", () => ({ Player: () => <div data-testid="scene-player" /> }));
vi.mock("@/components/workflows/media/composed-video-preview", () => ({
  FPS: 30,
  REFRESH_LINKS_MS: 60_000,
  toComposition: () => ({
    storyboard: { scenes: [{ sceneOrder: 0, generationStrategy: "standard", durationFrames: 90 }, { sceneOrder: 1, generationStrategy: "standard", durationFrames: 90 }] },
    sources: {},
    clips: {},
  }),
  ComposedVideoPreview: () => <div data-testid="composed-video" />,
}));

const video = (changes: Partial<PromoVideo> = {}) =>
  ({ id: "video", runId: "run", version: 1, width: 1080, height: 1440, previewUrl: null, thumbnailUrl: null, preview: {}, ...changes }) as unknown as PromoVideo;
const show = (value: PromoVideo) =>
  render(<QueryClientProvider client={new QueryClient()}><ScenePreviews video={value} /></QueryClientProvider>);

describe("ScenePreviews", () => {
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
});
