import type { TextAnimation, VideoOverlay } from "@/types/video-workflow";

/**
 * A ready-made text for the video: its look (box, colours, size), where it sits and how it moves. Choosing one adds a text
 * overlay with these settings; every one of them can be changed afterwards in the text's settings.
 */
export type TextTemplate = {
  id: string;
  /** `cta` texts are short (40 characters) and, by default, close the video. */
  type: VideoOverlay["type"];
  animation: TextAnimation;
  preset: VideoOverlay["preset"];
  textColor: string;
  backgroundColor: string;
  fontScale: number;
  y: number;
};

export const TEXT_TEMPLATES: TextTemplate[] = [
  { id: "pop_title", type: "headline", animation: "pop", preset: "bold", textColor: "#FFFFFF", backgroundColor: "#FF3D7F", fontScale: 0.065, y: 0.16 },
  { id: "kinetic_words", type: "headline", animation: "word_pop", preset: "minimal", textColor: "#FFE14D", backgroundColor: "#000000", fontScale: 0.075, y: 0.45 },
  { id: "marker", type: "headline", animation: "highlight", preset: "solid", textColor: "#111827", backgroundColor: "#FFE14D", fontScale: 0.06, y: 0.18 },
  { id: "neon", type: "headline", animation: "neon", preset: "minimal", textColor: "#22D3EE", backgroundColor: "#000000", fontScale: 0.07, y: 0.3 },
  { id: "typewriter", type: "headline", animation: "typewriter", preset: "minimal", textColor: "#FFFFFF", backgroundColor: "#000000", fontScale: 0.055, y: 0.2 },
  { id: "slide_caption", type: "headline", animation: "slide_up", preset: "clean", textColor: "#FFFFFF", backgroundColor: "#0F172A", fontScale: 0.05, y: 0.8 },
  { id: "bounce_tag", type: "headline", animation: "bounce", preset: "pill", textColor: "#FFFFFF", backgroundColor: "#7C3AED", fontScale: 0.055, y: 0.2 },
  { id: "glitch", type: "headline", animation: "glitch", preset: "bold", textColor: "#FFFFFF", backgroundColor: "#0B0B0F", fontScale: 0.065, y: 0.5 },
  { id: "sale_stamp", type: "cta", animation: "stamp", preset: "solid", textColor: "#FFFFFF", backgroundColor: "#E11D48", fontScale: 0.07, y: 0.3 },
  { id: "shop_pulse", type: "cta", animation: "pulse", preset: "pill", textColor: "#FFFFFF", backgroundColor: "#2563EB", fontScale: 0.045, y: 0.86 },
  { id: "shine_badge", type: "cta", animation: "shine", preset: "solid", textColor: "#1F2937", backgroundColor: "#FBBF24", fontScale: 0.045, y: 0.14 },
  { id: "classic", type: "headline", animation: "fade", preset: "clean", textColor: "#FFFFFF", backgroundColor: "#111827", fontScale: 0.055, y: 0.14 },
];

/** How long a new text stays on screen: three seconds, or the whole video when it is shorter. */
export const TEXT_TEMPLATE_FRAMES = 90;

/**
 * The text a template adds. A call to action closes the video, as one did before templates; any other text starts at the
 * playhead, or early enough to have its three seconds before the end.
 */
export const overlayFromTemplate = (
  template: TextTemplate,
  { id, text, playhead, totalFrames }: { id: string; text: string; playhead: number; totalFrames: number }
): VideoOverlay => {
  const duration = Math.min(TEXT_TEMPLATE_FRAMES, totalFrames);
  const latestStart = Math.max(0, totalFrames - duration);
  const startFrame = template.type === "cta" ? latestStart : Math.min(Math.max(0, Math.round(playhead)), latestStart);
  return {
    id,
    type: template.type,
    text,
    startFrame,
    endFrame: Math.min(totalFrames, startFrame + duration),
    x: 0.5,
    y: template.y,
    align: "center",
    preset: template.preset,
    fontScale: template.fontScale,
    textColor: template.textColor,
    backgroundColor: template.backgroundColor,
    animation: template.animation,
  };
};
