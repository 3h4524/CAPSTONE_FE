"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Film, Maximize2, Play } from "lucide-react";
import { useTranslation } from "react-i18next";

import { videoWorkflowKeys } from "@/api/video-workflow";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ComposedVideoPreview, FPS, REFRESH_LINKS_MS, toComposition } from "@/components/workflows/media/composed-video-preview";
import { ExportScene, type SceneCompositionProps } from "@/components/workflows/media/video-composition";
import { VideoPreviewFrame } from "@/components/workflows/media/video-preview-frame";
import type { PromoVideo } from "@/types/video-workflow";
import { Player, type PlayerRef } from "@remotion/player";
import { useQueryClient } from "@tanstack/react-query";

/**
 * Each scene of a made video on its own, Photo motion and AI alike, drawn by the composition Export ZIP packages a scene
 * with (`ExportScene`): its picture, motion, crop and text, without the music; and the whole video under them. A video
 * without scene data (an older API) plays whole instead.
 */
export const ScenePreviews = ({ video }: { video: PromoVideo }) => {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const composition = useMemo(() => (video.preview ? toComposition(video.preview) : null), [video.preview]);

  useEffect(() => {
    const timer = setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: videoWorkflowKeys.videos(video.runId) });
    }, REFRESH_LINKS_MS);
    return () => clearInterval(timer);
  }, [queryClient, video.runId]);

  if (!composition)
    return video.previewUrl ? (
      <VideoPreviewFrame width={video.width} height={video.height} maxHeightRem={22}>
        <video
          src={video.previewUrl}
          poster={video.thumbnailUrl ?? undefined}
          className="size-full object-contain"
          controls
          playsInline
          preload="metadata"
          aria-label={t("workflowEditor.videoPreview.alt", { version: video.version })}
        />
      </VideoPreviewFrame>
    ) : (
      <ComposedVideoPreview video={video} compact />
    );

  return (
    <div className="grid gap-2.5">
    <div className="grid grid-cols-2 gap-1.5">
      {composition.storyboard.scenes.map((scene) => {
        const label = t("workflowEditor.runView.previewScene", { scene: scene.sceneOrder + 1 });
        const ai = scene.generationStrategy === "ai_shot";
        const kind = ai ? t("workflowEditor.runView.previewSceneAi") : t("workflowEditor.runView.previewScenePhoto");
        const missingClip = ai && !composition.clips?.[scene.sceneOrder];
        const props: SceneCompositionProps = { ...composition, sceneOrder: scene.sceneOrder };
        return (
          <figure key={scene.sceneOrder} className="nodrag nowheel grid gap-1">
            <div
              className="border-wf-line relative overflow-hidden rounded-md border bg-black"
              style={{ aspectRatio: `${video.width} / ${video.height}` }}
            >
              {missingClip ? (
                <span className="text-wf-faint absolute inset-0 grid place-items-center">
                  <Film className="size-4" aria-hidden="true" />
                </span>
              ) : (
                <ScenePlayer
                  props={props}
                  durationFrames={scene.durationFrames}
                  width={video.width}
                  height={video.height}
                  label={label}
                  kind={kind}
                  version={video.version}
                />
              )}
            </div>
            <figcaption className="text-wf-dim flex items-center justify-between gap-1 text-[9px] font-medium tracking-wide">
              <span>{label}</span>
              <span className="text-wf-faint">{kind}</span>
            </figcaption>
          </figure>
        );
      })}
    </div>
    <FullVideo video={video} />
    </div>
  );
};

/**
 * The whole video, scenes, transitions, texts and music together: its file once it is rendered, otherwise drawn from its
 * scenes by the composition that renders it (as at Review Video).
 */
const FullVideo = ({ video }: { video: PromoVideo }) => {
  const { t } = useTranslation("common");
  return (
    <section className="nodrag nowheel grid gap-1.5" aria-label={t("workflowEditor.runView.previewFullVideo")}>
      <h3 className="text-wf-dim text-[10px] font-semibold tracking-wider uppercase">
        {t("workflowEditor.runView.previewFullVideo")}
      </h3>
      {video.previewUrl ? (
        <VideoPreviewFrame width={video.width} height={video.height} maxHeightRem={18}>
          <video
            src={video.previewUrl}
            poster={video.thumbnailUrl ?? undefined}
            className="size-full object-contain"
            controls
            playsInline
            preload="metadata"
            aria-label={t("workflowEditor.videoPreview.alt", { version: video.version })}
          />
        </VideoPreviewFrame>
      ) : (
        <ComposedVideoPreview video={video} compact />
      )}
    </section>
  );
};

/**
 * One scene plays inline from its central button, or opens larger with playback controls. Opening the dialog pauses
 * the inline player; closing it unmounts the larger player and returns focus to the expand button.
 */
const ScenePlayer = ({
  props,
  durationFrames,
  width,
  height,
  label,
  kind,
  version,
}: {
  props: SceneCompositionProps;
  durationFrames: number;
  width: number;
  height: number;
  label: string;
  kind: string;
  version: number;
}) => {
  const { t } = useTranslation("common");
  const player = useRef<PlayerRef>(null);
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const expandLabel = t("workflowEditor.runView.previewExpandScene", { scene: label });

  useEffect(() => {
    const current = player.current;
    if (!current) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    current.addEventListener("play", onPlay);
    current.addEventListener("pause", onPause);
    return () => {
      current.removeEventListener("play", onPlay);
      current.removeEventListener("pause", onPause);
    };
  }, []);

  return (
    <Dialog open={expanded} onOpenChange={(open) => {
      if (open) player.current?.pause();
      setExpanded(open);
    }}>
      <Player
        ref={player}
        component={ExportScene}
        inputProps={props}
        durationInFrames={Math.max(1, durationFrames)}
        compositionWidth={width}
        compositionHeight={height}
        fps={FPS}
        controls={false}
        loop
        clickToPlay
        acknowledgeRemotionLicense
        style={{ width: "100%", height: "100%" }}
      />
      {!playing && (
        <button
          type="button"
          aria-label={t("workflowEditor.runView.previewPlayScene", { scene: label })}
          onClick={() => player.current?.play()}
          className="focus-visible:ring-wf-accent absolute inset-0 grid place-items-center bg-black/10 outline-none focus-visible:ring-2 focus-visible:ring-inset"
        >
          <span className="grid size-8 place-items-center rounded-full bg-black/55 text-white shadow-sm backdrop-blur-[2px] transition-transform duration-150 hover:scale-105 motion-reduce:transition-none">
            <Play className="ml-0.5 size-4 fill-current" aria-hidden="true" />
          </span>
        </button>
      )}
      <DialogTrigger asChild>
        <button type="button" aria-label={expandLabel} title={expandLabel}
          onPointerDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          className="focus-visible:ring-wf-accent absolute top-1.5 right-1.5 z-10 grid size-8 place-items-center rounded-md bg-black/65 text-white shadow-sm transition-colors hover:bg-black/85 focus-visible:ring-2 focus-visible:outline-none motion-reduce:transition-none">
          <Maximize2 className="size-3.5" aria-hidden="true" />
        </button>
      </DialogTrigger>
      <DialogContent className="nodrag nowheel flex flex-col gap-3 p-4 [--dialog-phone-height:90dvh] sm:max-w-4xl sm:p-6">
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {t("workflowEditor.runView.previewVideoVersion", { version })} · {kind} · {width}×{height}px
          </DialogDescription>
        </DialogHeader>
        <div className="flex min-h-0 items-center justify-center overflow-hidden rounded-lg bg-black">
          <div role="region" aria-label={expandLabel} className="w-full"
            style={{ aspectRatio: `${width} / ${height}`, maxWidth: `${65 * width / height}dvh` }}>
            <Player
              component={ExportScene}
              inputProps={props}
              durationInFrames={Math.max(1, durationFrames)}
              compositionWidth={width}
              compositionHeight={height}
              fps={FPS}
              controls
              autoPlay
              loop
              acknowledgeRemotionLicense
              style={{ width: "100%", height: "100%" }}
            />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
