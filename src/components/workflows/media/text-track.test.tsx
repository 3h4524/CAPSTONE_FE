import { describe, expect, it, vi } from "vitest";

import { dragTextTiming, MIN_TEXT_FRAMES, textLanes,TextTrack } from "@/components/workflows/media/text-track";
import type { VideoOverlay } from "@/types/video-workflow";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string, values?: { text?: string }) => (values?.text ? `${key}:${values.text}` : key) }),
}));

const options = { totalFrames: 300, snapFrames: 0, snapTo: [] as number[] };
const text = (id: string, startFrame: number, endFrame: number): VideoOverlay => ({
  id, type: "headline", text: id, startFrame, endFrame, x: 0.5, y: 0.2, align: "center", preset: "bold", fontScale: 0.06,
  textColor: "#FFFFFF", backgroundColor: "#111827", animation: "pop",
});

describe("dragTextTiming", () => {
  it("moves a text whole, keeping its length, and never past the start or end of the video", () => {
    expect(dragTextTiming({ startFrame: 30, endFrame: 120 }, "move", 40, options)).toEqual({ startFrame: 70, endFrame: 160 });
    expect(dragTextTiming({ startFrame: 30, endFrame: 120 }, "move", -100, options)).toEqual({ startFrame: 0, endFrame: 90 });
    expect(dragTextTiming({ startFrame: 30, endFrame: 120 }, "move", 500, options)).toEqual({ startFrame: 210, endFrame: 300 });
  });

  it("shortens and lengthens a text by an edge, never below half a second", () => {
    expect(dragTextTiming({ startFrame: 30, endFrame: 120 }, "end", 60, options)).toEqual({ startFrame: 30, endFrame: 180 });
    expect(dragTextTiming({ startFrame: 30, endFrame: 120 }, "end", -200, options)).toEqual({ startFrame: 30, endFrame: 30 + MIN_TEXT_FRAMES });
    expect(dragTextTiming({ startFrame: 30, endFrame: 120 }, "start", 200, options)).toEqual({ startFrame: 120 - MIN_TEXT_FRAMES, endFrame: 120 });
    expect(dragTextTiming({ startFrame: 30, endFrame: 120 }, "start", -50, options)).toEqual({ startFrame: 0, endFrame: 120 });
    expect(dragTextTiming({ startFrame: 30, endFrame: 120 }, "end", 400, options)).toEqual({ startFrame: 30, endFrame: 300 });
  });

  it("snaps an edge to the playhead when it comes close", () => {
    const snapping = { totalFrames: 300, snapFrames: 4, snapTo: [0, 300, 150] };

    expect(dragTextTiming({ startFrame: 30, endFrame: 120 }, "end", 28, snapping)).toEqual({ startFrame: 30, endFrame: 150 });
    expect(dragTextTiming({ startFrame: 30, endFrame: 120 }, "move", 122, snapping)).toEqual({ startFrame: 150, endFrame: 240 });
  });
});

describe("textLanes", () => {
  it("puts texts shown at the same time on rows of their own, and reuses a row once it is free", () => {
    const { lanes, count } = textLanes([text("a", 0, 90), text("b", 60, 150), text("c", 90, 200)]);

    expect(lanes.get("a")).toBe(0);
    expect(lanes.get("b")).toBe(1);
    expect(lanes.get("c")).toBe(0);
    expect(count).toBe(2);
  });
});

describe("TextTrack", () => {
  const renderTrack = () => {
    const onSelect = vi.fn();
    const onBegin = vi.fn();
    const onChange = vi.fn();
    render(<TextTrack overlays={[text("Title", 30, 120)]} totalFrames={300} playhead={0} selectedId="Title" onSelect={onSelect} onBegin={onBegin} onChange={onChange} />);
    const track = screen.getByRole("button", { name: /clipAria:Title/ }).parentElement!;
    track.getBoundingClientRect = () => ({ width: 300, height: 30, left: 0, top: 0, right: 300, bottom: 30, x: 0, y: 0, toJSON: () => ({}) });
    return { onSelect, onBegin, onChange };
  };

  it("drags a text along the video, one undo step for the whole drag", () => {
    const { onSelect, onBegin, onChange } = renderTrack();
    const clip = screen.getByRole("button", { name: /clipAria:Title/ });
    clip.setPointerCapture = vi.fn();

    fireEvent.pointerDown(clip, { button: 0, pointerId: 1, clientX: 50 });
    fireEvent.pointerMove(clip, { pointerId: 1, clientX: 70 });
    fireEvent.pointerMove(clip, { pointerId: 1, clientX: 90 });
    fireEvent.pointerUp(clip, { pointerId: 1, clientX: 90 });

    expect(onSelect).toHaveBeenCalledWith("Title");
    expect(onBegin).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith("Title", { startFrame: 70, endFrame: 160 });
  });

  it("only selects a text that is pressed without moving", () => {
    const { onSelect, onBegin, onChange } = renderTrack();
    const clip = screen.getByRole("button", { name: /clipAria:Title/ });
    clip.setPointerCapture = vi.fn();

    fireEvent.pointerDown(clip, { button: 0, pointerId: 1, clientX: 50 });
    fireEvent.pointerUp(clip, { pointerId: 1, clientX: 51 });

    expect(onSelect).toHaveBeenCalledWith("Title");
    expect(onBegin).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("lengthens a text by its end edge", () => {
    const { onChange } = renderTrack();
    const edge = screen.getByRole("slider", { name: /endAria:Title/ });
    edge.setPointerCapture = vi.fn();

    fireEvent.pointerDown(edge, { button: 0, pointerId: 2, clientX: 120 });
    fireEvent.pointerMove(edge, { pointerId: 2, clientX: 180 });

    expect(onChange).toHaveBeenLastCalledWith("Title", { startFrame: 30, endFrame: 180 });
  });

  it("nudges a selected text with the arrow keys", () => {
    const { onChange } = renderTrack();

    fireEvent.keyDown(screen.getByRole("button", { name: /clipAria:Title/ }), { key: "ArrowRight", shiftKey: true });

    expect(onChange).toHaveBeenLastCalledWith("Title", { startFrame: 45, endFrame: 135 });
  });
});
