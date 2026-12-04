import { describe, expect, it, vi } from "vitest";

import { overlayFromTemplate, TEXT_TEMPLATES } from "@/components/workflows/media/text-templates";
import { OverlayText } from "@/components/workflows/media/video-composition";
import { generateVideoConfigSchema } from "@/schemas/workflow";
import { TEXT_ANIMATIONS, type VideoOverlay } from "@/types/video-workflow";
import { fireEvent, render } from "@testing-library/react";

// The text is drawn outside a Player here: only the video's settings are stood in for.
vi.mock("remotion", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useVideoConfig: () => ({ fps: 30, width: 1080, height: 1920, durationInFrames: 300, id: "test" }),
}));

const template = (id: string) => TEXT_TEMPLATES.find((item) => item.id === id)!;
const overlay = (changes: Partial<VideoOverlay> = {}): VideoOverlay => ({
  id: "text", type: "headline", text: "New collection", startFrame: 0, endFrame: 90, x: 0.5, y: 0.2, align: "center",
  preset: "bold", fontScale: 0.06, textColor: "#FFFFFF", backgroundColor: "#FF3D7F", ...changes,
});
const draw = (item: VideoOverlay, frame: number) =>
  render(<OverlayText item={item} frame={frame} width={1080} height={1920} />).container.firstElementChild as HTMLElement;

describe("text templates", () => {
  it("offers one template per animation, each with an animation the composition draws", () => {
    expect(new Set(TEXT_TEMPLATES.map((item) => item.animation))).toEqual(new Set(TEXT_ANIMATIONS));
  });

  it("starts a text at the playhead for three seconds, and a call to action at the end of the video", () => {
    const headline = overlayFromTemplate(template("pop_title"), { id: "a", text: "Hi", playhead: 30, totalFrames: 300 });
    const cta = overlayFromTemplate(template("shop_pulse"), { id: "b", text: "Shop now", playhead: 30, totalFrames: 300 });

    expect(headline).toMatchObject({ startFrame: 30, endFrame: 120, animation: "pop", type: "headline" });
    expect(cta).toMatchObject({ startFrame: 210, endFrame: 300, animation: "pulse", type: "cta" });
  });

  it("keeps a text added near the end whole, and fits it in a video shorter than three seconds", () => {
    expect(overlayFromTemplate(template("neon"), { id: "a", text: "Hi", playhead: 280, totalFrames: 300 })).toMatchObject({ startFrame: 210, endFrame: 300 });
    expect(overlayFromTemplate(template("neon"), { id: "a", text: "Hi", playhead: 10, totalFrames: 60 })).toMatchObject({ startFrame: 0, endFrame: 60 });
  });

  it("makes texts the saved settings accept, with their animation kept", () => {
    const overlays = TEXT_TEMPLATES.map((item, index) =>
      overlayFromTemplate(item, { id: `t${index}`, text: "Shop now", playhead: 0, totalFrames: 300 })
    );
    const result = generateVideoConfigSchema.shape.videoEdit.safeParse({ version: 1, music: null, overlays });

    expect(result.success).toBe(true);
    expect(result.data?.overlays.map((item) => item.animation)).toEqual(TEXT_TEMPLATES.map((item) => item.animation));
    expect(generateVideoConfigSchema.shape.videoEdit.safeParse({ version: 1, music: null, overlays: [overlay({ animation: "explode" as never })] }).success).toBe(false);
  });
});

describe("OverlayText", () => {
  it("draws a text saved before animations exactly as before", () => {
    const box = draw(overlay({ type: "cta", preset: "pill" }), 3);

    expect(box.style.padding).toBe("18px 30px");
    expect(box.style.fontWeight).toBe("700");
    expect(box.style.opacity).toBe("0.5");
    expect(box.textContent).toBe("New collection");
  });

  it("types a typewriter text a character at a time, keeping the rest of it invisible", () => {
    const box = draw(overlay({ animation: "typewriter", text: "Hello" }), 2);

    expect(box.textContent).toBe("Hello");
    expect(box.firstChild?.textContent).toBe("He");
  });

  it("pops a text's words in one after another", () => {
    const words = Array.from(draw(overlay({ animation: "word_pop", text: "Bold Bright Yours" }), 3).querySelectorAll("span"));

    expect(words.map((word) => word.textContent)).toEqual(["Bold", "Bright", "Yours"]);
    expect(Number(words[0]!.style.opacity)).toBeGreaterThan(0);
    expect(Number(words[2]!.style.opacity)).toBe(0);
  });

  it("settles a popping text at its size and lets it go at the end of its time", () => {
    expect(draw(overlay({ animation: "pop" }), 0).style.opacity).toBe("0");
    expect(draw(overlay({ animation: "pop" }), 45).style.opacity).toBe("1");
    expect(Number(draw(overlay({ animation: "pop" }), 88).style.opacity)).toBeLessThan(0.3);
  });

  it("lets the editor select a text and start dragging it from where it was pressed", () => {
    const onSelect = vi.fn();
    const onDragStart = vi.fn();
    const { getByRole } = render(
      <OverlayText item={overlay()} frame={30} width={1080} height={1920} interactive={{ selected: false, label: "Title", onSelect, onDragStart }} />
    );
    const text = getByRole("button", { name: "Title" });

    fireEvent.pointerDown(text, { button: 0, clientX: 120, clientY: 80 });

    expect(text).toHaveAttribute("data-overlay-id", "text");
    expect(text.style.cursor).toBe("move");
    expect(onSelect).toHaveBeenCalled();
    expect(onDragStart).toHaveBeenCalledWith(120, 80);
  });

  it("keeps a text as wide wherever it is moved, so it wraps the same way", () => {
    const left = draw(overlay({ animation: "pop", x: 0.2 }), 45);
    const right = draw(overlay({ animation: "pop", x: 0.8 }), 45);

    for (const box of [left, right]) {
      expect(box.style.width).toBe("max-content");
      expect(box.style.maxWidth).toBe("78%");
    }
  });

  it("stamps its text in capitals", () => {
    expect(draw(overlay({ animation: "stamp", type: "cta", text: "50% off" }), 20).style.textTransform).toBe("uppercase");
  });
});
