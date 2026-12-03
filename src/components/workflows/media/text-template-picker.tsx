"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

import { TEXT_TEMPLATES,type TextTemplate } from "@/components/workflows/media/text-templates";
import { OverlayText } from "@/components/workflows/media/video-composition";
import type { VideoOverlay } from "@/types/video-workflow";
import { cn } from "@/utils/cn";
import { Player, Thumbnail } from "@remotion/player";

const PREVIEW_WIDTH = 640;
const PREVIEW_HEIGHT = 400;
const PREVIEW_FRAMES = 90;
const PREVIEW_FPS = 30;
/** The frame a card shows while it is not played: every animation has settled by then. */
const STILL_FRAME = 45;

/** A template's text on a dark stand-in for the video, drawn by the composition that renders the real one. */
const TemplatePreview = ({ overlay }: { overlay: VideoOverlay }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "linear-gradient(135deg, #475569 0%, #0f172a 55%, #1e293b 100%)" }}>
      {frame >= overlay.startFrame && frame < overlay.endFrame && (
        <OverlayText item={overlay} frame={frame} width={width} height={height} />
      )}
    </AbsoluteFill>
  );
};

const previewOverlay = (template: TextTemplate, text: string): VideoOverlay => ({
  id: template.id,
  type: template.type,
  text,
  startFrame: 0,
  // A short pause before the loop starts again, so the entrance is seen each time.
  endFrame: PREVIEW_FRAMES - 10,
  x: 0.5,
  y: 0.5,
  align: "center",
  preset: template.preset,
  // The card is far smaller than the video: the text is drawn larger to read the same.
  fontScale: Math.min(0.2, template.fontScale * 1.8),
  textColor: template.textColor,
  backgroundColor: template.backgroundColor,
  animation: template.animation,
});

type Props = {
  /** Adds a text made from the template, with its sample wording. */
  onAdd: (template: TextTemplate, text: string) => void;
  /** No more texts fit in the video. */
  full: boolean;
};

/** The text templates of the full video editor: each plays its animation while pointed at, and is added on click. */
export const TextTemplatePicker = ({ onAdd, full }: Props) => {
  const { t } = useTranslation("common");
  const [playing, setPlaying] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-2.5 px-1">
        <span className="bg-primary/10 text-primary grid size-8 shrink-0 place-items-center rounded-lg">
          <Sparkles aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-foreground text-sm font-semibold">{t("workflowMedia.timeline.textTemplates.title")}</h2>
          <p className="text-muted-foreground mt-0.5 text-xs leading-5">
            {full ? t("workflowMedia.timeline.textTemplates.full") : t("workflowMedia.timeline.textTemplates.description")}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2" role="list" aria-label={t("workflowMedia.timeline.textTemplates.title")}>
        {TEXT_TEMPLATES.map((template) => {
          const name = t(`workflowMedia.timeline.textTemplates.items.${template.id}.name`);
          const text = t(`workflowMedia.timeline.textTemplates.items.${template.id}.sample`);
          const overlay = previewOverlay(template, text);
          const isPlaying = playing === template.id;
          const media = {
            component: TemplatePreview,
            inputProps: { overlay },
            durationInFrames: PREVIEW_FRAMES,
            compositionWidth: PREVIEW_WIDTH,
            compositionHeight: PREVIEW_HEIGHT,
            fps: PREVIEW_FPS,
            style: { width: "100%", height: "100%" },
          };
          return (
            <div key={template.id} role="listitem">
              <button
                type="button"
                disabled={full}
                onClick={() => onAdd(template, text)}
                onPointerEnter={() => setPlaying(template.id)}
                onPointerLeave={() => setPlaying((current) => (current === template.id ? null : current))}
                onFocus={() => setPlaying(template.id)}
                onBlur={() => setPlaying((current) => (current === template.id ? null : current))}
                aria-label={t("workflowMedia.timeline.textTemplates.add", { name })}
                className="group border-border hover:border-primary/50 focus-visible:ring-primary w-full overflow-hidden rounded-xl border text-left transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="pointer-events-none block aspect-[16/10] overflow-hidden">
                  {isPlaying ? (
                    <Player {...media} autoPlay loop controls={false} clickToPlay={false} />
                  ) : (
                    <Thumbnail {...media} frameToDisplay={STILL_FRAME} />
                  )}
                </span>
                <span className="block px-2.5 py-2">
                  <span className="block truncate text-xs font-semibold">{name}</span>
                  <span
                    className={cn(
                      "block truncate text-[11px]",
                      isPlaying ? "text-primary" : "text-muted-foreground"
                    )}
                  >
                    {t(`workflowMedia.timeline.textAnimations.${template.animation}`)}
                  </span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
