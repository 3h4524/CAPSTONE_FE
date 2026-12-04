import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BackgroundMusicField } from "@/components/workflows/media/background-music-field";
import type { MusicTrack } from "@/types/video-workflow";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const tracks: MusicTrack[] = [
  { id: "arcade", name: "Arcade Pop", artistName: "Studio", durationSeconds: 30, genre: "Pop", mood: "Upbeat", license: "royalty_free", previewUrl: "https://cdn.test/arcade.mp3" },
  { id: "calm", name: "Calm Morning", artistName: "Studio", durationSeconds: 45, genre: "Ambient", mood: "Calm", license: "royalty_free", previewUrl: "https://cdn.test/calm.mp3" },
];

vi.mock("@/api/video-workflow", () => ({
  listMusicTracks: () => Promise.resolve(tracks),
  videoWorkflowKeys: { music: () => ["music"] },
}));
vi.mock("@/helpers/toast", () => ({ showToast: vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: { name?: string }) => (values?.name ? `${key}:${values.name}` : key),
  }),
}));

class FakeAudio {
  static created: FakeAudio[] = [];
  listeners: Record<string, (() => void)[]> = {};
  paused = true;
  constructor(public src: string) {
    FakeAudio.created.push(this);
  }
  addEventListener(name: string, listener: () => void) {
    (this.listeners[name] ??= []).push(listener);
  }
  play() {
    this.paused = false;
    this.listeners.playing?.forEach((listener) => listener());
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

const renderField = (props: Partial<Parameters<typeof BackgroundMusicField>[0]> = {}) => {
  const onChange = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BackgroundMusicField music={null} onChange={onChange} {...props} />
    </QueryClientProvider>
  );
  return onChange;
};

describe("BackgroundMusicField", () => {
  beforeEach(() => {
    FakeAudio.created = [];
    vi.stubGlobal("Audio", FakeAudio);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("chooses a track with the editor's defaults", async () => {
    const onChange = renderField();

    await userEvent.click(screen.getByRole("button", { name: "workflowMedia.timeline.music.choose" }));
    await userEvent.click(await screen.findByRole("option", { name: /Arcade Pop/ }));

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ trackId: "arcade", volume: 0.25, startFrame: 0, muted: false }));
  });

  it("keeps the volume, fades and loop set in the editor when another track is chosen", async () => {
    const onChange = renderField({
      music: { trackId: "arcade", startFrame: 30, sourceOffsetFrames: 60, volume: 0.6, fadeInFrames: 0, fadeOutFrames: 30, loop: true, muted: false },
    });

    await userEvent.click(screen.getByRole("button", { name: "workflowMedia.timeline.music.choose" }));
    await userEvent.click(await screen.findByRole("option", { name: /Calm Morning/ }));

    expect(onChange).toHaveBeenCalledWith({
      trackId: "calm", startFrame: 0, sourceOffsetFrames: 0, volume: 0.6, fadeInFrames: 0, fadeOutFrames: 30, loop: true, muted: false,
    });
  });

  it("removes the music with No music", async () => {
    const onChange = renderField({
      music: { trackId: "arcade", startFrame: 0, sourceOffsetFrames: 0, volume: 0.25, fadeInFrames: 15, fadeOutFrames: 15, loop: false, muted: false },
    });

    await userEvent.click(screen.getByRole("button", { name: "workflowMedia.timeline.music.choose" }));
    await userEvent.click(await screen.findByRole("option", { name: "workflowMedia.timeline.music.noMusic" }));

    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("plays a track before choosing it, one at a time, without choosing it", async () => {
    const onChange = renderField();

    await userEvent.click(screen.getByRole("button", { name: "workflowMedia.timeline.music.choose" }));
    const list = await screen.findByRole("listbox");
    await userEvent.click(await within(list).findByRole("button", { name: "workflowMedia.timeline.music.preview:Arcade Pop" }));

    expect(FakeAudio.created[0]!.src).toBe("https://cdn.test/arcade.mp3");
    expect(within(list).getByRole("button", { name: "workflowMedia.timeline.music.stopPreview:Arcade Pop" })).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(within(list).getByRole("button", { name: "workflowMedia.timeline.music.preview:Calm Morning" }));

    expect(FakeAudio.created[0]!.paused).toBe(true);
    expect(FakeAudio.created[1]!.src).toBe("https://cdn.test/calm.mp3");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("plays the chosen track from beside the field", async () => {
    renderField({
      music: { trackId: "arcade", startFrame: 0, sourceOffsetFrames: 0, volume: 0.25, fadeInFrames: 15, fadeOutFrames: 15, loop: false, muted: false },
    });

    await userEvent.click(await screen.findByRole("button", { name: "workflowMedia.timeline.music.preview:Arcade Pop" }));

    expect(FakeAudio.created[0]!.paused).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "workflowMedia.timeline.music.stopPreview:Arcade Pop" }));
    expect(FakeAudio.created[0]!.paused).toBe(true);
  });
});
