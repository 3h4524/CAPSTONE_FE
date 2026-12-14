"use client";

import {
  type ComponentRef,
  type CSSProperties,
  type PointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Check,
  ChevronRight,
  Clapperboard,
  GripVertical,
  Loader2,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Type,
  Undo2,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { AbsoluteFill, Audio, Img, Sequence, useCurrentFrame, useVideoConfig, Video } from "remotion";

import { listMusicTracks, videoWorkflowKeys } from "@/api/video-workflow";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  anchorPosition,
  cropAnchor,
  cropPosition,
  NumberInputWithSteppers,
  NumberStepperControls,
  positionedCrop,
  RotationDial,
  ScalePercentageInput,
  STANDARD_MOTION_OPTIONS,
} from "@/components/workflows/config-panel/fields/standard-motion-editor";
import { TextTemplatePicker } from "@/components/workflows/media/text-template-picker";
import { overlayFromTemplate, type TextTemplate } from "@/components/workflows/media/text-templates";
import { TextTrack } from "@/components/workflows/media/text-track";
import { OverlayText } from "@/components/workflows/media/video-composition";
import { sceneStartImage } from "@/helpers/main-mockup";
import { loadMusicPreview } from "@/helpers/music-preview";
import { getVideoOutputFormat } from "@/helpers/video-output-formats";
import { resolveTimelineTransitions, setSceneTransition } from "@/helpers/video-transitions";
import { parseAspectRatio } from "@/helpers/workflow-config";
import type {
  AiSceneVideo,
  AiVideoSceneOptions,
  GenerateVideoConfig,
  MockupAsset,
  Region,
  SceneMotion,
  VideoEditConfig,
  VideoOverlay,
  VideoTransition,
} from "@/types/video-workflow";
import { TEXT_ANIMATIONS } from "@/types/video-workflow";
import { getTransitionFrameStyle } from "@apcs/video-composition";
import { Player } from "@remotion/player";
import { useQuery } from "@tanstack/react-query";

const FPS = 30;
/** Texts one video takes at most (the backend and the media worker refuse more). */
const MAX_OVERLAYS = 12;
/** Whether a key goes to something the person types in: a text field, a select or editable content. */
export const isEditableTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLInputElement &&
      !["button", "checkbox", "color", "radio", "range", "reset", "submit"].includes(target.type)));
const OVERLAY_PRESETS: VideoOverlay["preset"][] = ["clean", "bold", "minimal", "solid", "pill", "outline"];
/** Pixels a pressed text moves before it is dragged rather than only selected. */
const TEXT_DRAG_THRESHOLD = 3;
// Low enough to fit the selection frame of an image scaled well past the canvas, so its handles stay reachable.
const CANVAS_ZOOM_MIN = 0.3;
// The rotate handle hangs 1.5rem below the selection frame and is 1.75rem across (see SceneTransformOverlay).
const ROTATE_HANDLE_REACH = 38;
const CORNER_HANDLE_REACH = 8;
const CANVAS_ZOOM_MAX = 1.6;
const CANVAS_ZOOM_STEP = 0.1;
const FULL_REGION: Region = { x: 0, y: 0, width: 1, height: 1 };
const FAST_MOTION_CROP = 1 / 1.2;
const PUSH_PULL_SCALE = 1.1;
const TRANSITION_DRAG_TYPE = "application/x-apcs-video-transition";
const TRANSITIONS: { value: VideoTransition; label: string }[] = [
  { value: "fade", label: "Fade" },
  { value: "swipe", label: "Swipe" },
  { value: "zoom", label: "Zoom" },
  { value: "flash", label: "Flash" },
  { value: "whip_pan", label: "Whip pan" },
  { value: "blur", label: "Blur" },
];
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const blankEdit = (): VideoEditConfig => ({ version: 1, music: null, overlays: [] });
type MusicPreparation =
  | { status: "idle" }
  | { status: "loading"; trackName: string }
  | { status: "ready"; trackName: string; sourceUrl: string }
  | { status: "error"; trackName: string };

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, value));
const sceneSourceFrames = (scene: AiVideoSceneOptions) =>
  Math.max(
    1,
    Math.round(
      scene.mode === "standard"
        ? (scene.displayDurationFrames ?? scene.durationSeconds * FPS)
        : scene.durationSeconds * FPS
    )
  );
const sceneTrim = (scene: AiVideoSceneOptions) => {
  const sourceFrames = sceneSourceFrames(scene);
  const minimumFrames = Math.min(FPS, sourceFrames);
  const trimStartFrames = clamp(
    Math.round(scene.trimStartFrames ?? 0),
    0,
    sourceFrames - minimumFrames
  );
  const trimEndFrames = clamp(
    Math.round(scene.trimEndFrames ?? 0),
    0,
    sourceFrames - minimumFrames - trimStartFrames
  );
  return { sourceFrames, minimumFrames, trimStartFrames, trimEndFrames };
};
const sceneFrames = (scene: AiVideoSceneOptions) => {
  const { sourceFrames, trimStartFrames, trimEndFrames } = sceneTrim(scene);
  return sourceFrames - trimStartFrames - trimEndFrames;
};
const sceneProgress = (scene: AiVideoSceneOptions, localFrame: number) => {
  const { sourceFrames, trimStartFrames } = sceneTrim(scene);
  return Math.min(1, (localFrame + trimStartFrames) / Math.max(1, sourceFrames - 1));
};
const transitionFrames = (scene: AiVideoSceneOptions, index: number) =>
  index && scene.transitionIn && !["none", "cut"].includes(scene.transitionIn)
    ? (scene.transitionDurationFrames ?? 12)
    : 0;
const total = (scenes: AiVideoSceneOptions[]) =>
  scenes.reduce((sum, scene) => sum + sceneFrames(scene), 0);
const seconds = (frames: number) => `${(frames / FPS).toFixed(frames % FPS ? 1 : 0)}s`;
const timecode = (frames: number) => {
  const totalSeconds = Math.max(0, Math.floor(frames / FPS));
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, "0")}`;
};
const interpolate = (start: number, end: number, progress: number) =>
  start + (end - start) * progress;
const mixRegion = (start: Region, end: Region, progress: number): Region => ({
  x: interpolate(start.x, end.x, progress),
  y: interpolate(start.y, end.y, progress),
  width: interpolate(start.width, end.width, progress),
  height: interpolate(start.height, end.height, progress),
});
const pan = (bounds: Region, horizontal: -1 | 0 | 1, vertical: -1 | 0 | 1): [Region, Region] => {
  const width = bounds.width * FAST_MOTION_CROP;
  const height = bounds.height * FAST_MOTION_CROP;
  const horizontalTravel = bounds.width - width;
  const verticalTravel = bounds.height - height;
  const startX =
    bounds.x + (horizontal > 0 ? 0 : horizontal < 0 ? horizontalTravel : horizontalTravel / 2);
  const startY = bounds.y + (vertical > 0 ? 0 : vertical < 0 ? verticalTravel : verticalTravel / 2);
  const endX =
    bounds.x + (horizontal > 0 ? horizontalTravel : horizontal < 0 ? 0 : horizontalTravel / 2);
  const endY = bounds.y + (vertical > 0 ? verticalTravel : vertical < 0 ? 0 : verticalTravel / 2);
  return [
    { x: startX, y: startY, width, height },
    { x: endX, y: endY, width, height },
  ];
};
const contains = (outer: Region, inner: Region) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.width <= outer.x + outer.width &&
  inner.y + inner.height <= outer.y + outer.height;
const aspectForFormat = (format: GenerateVideoConfig["outputFormat"]) =>
  parseAspectRatio(getVideoOutputFormat(format).aspectRatio);
function standardMotionFrames(motion: string, base: Region): [Region, Region] {
  if (motion === "contain_gentle") return [FULL_REGION, FULL_REGION];
  if (
    motion === "gentle" ||
    motion === "zoom" ||
    motion === "rotate_zoom_cw" ||
    motion === "rotate_zoom_ccw"
  )
    return [base, base];
  if (motion === "zoom_out") return [base, base];
  if (motion === "pan") return pan(base, 1, 0);
  if (motion === "pan_left") return pan(base, -1, 0);
  if (motion === "pan_up") return pan(base, 0, -1);
  if (motion === "pan_down") return pan(base, 0, 1);
  if (motion === "diagonal_up_right") return pan(base, 1, -1);
  if (motion === "diagonal_up_left") return pan(base, -1, -1);
  if (motion === "diagonal_down_right") return pan(base, 1, 1);
  if (motion === "diagonal_down_left") return pan(base, -1, 1);
  return [base, base];
}
function resolveStandardMotion(
  scene: TimelineScene,
  index: number,
  config: GenerateVideoConfig
) {
  const motion =
    scene.standardMotionPreset ??
    config.sceneMotionPresets?.[index] ??
    config.standardOptions?.motionPreset ??
    "zoom";
  return motion === "varied"
    ? (["zoom", "pan_left", "diagonal_up_right", "zoom_out"][index % 4] ?? "zoom")
    : motion;
}
function defaultBaseCrop(image: MockupAsset, aspectRatio: number): Region {
  const sourceRatio = image.width / Math.max(1, image.height);
  const height = sourceRatio < aspectRatio ? sourceRatio / aspectRatio : 1;
  const width = sourceRatio > aspectRatio ? aspectRatio / sourceRatio : 1;
  const focal = image.regions.focalPoint ?? { x: 0.5, y: 0.5 };
  return {
    x: Math.min(Math.max(focal.x - width / 2, 0), 1 - width),
    y: Math.min(Math.max(focal.y - height / 2, 0), 1 - height),
    width,
    height,
  };
}
function getStandardFrame(
  scene: TimelineScene,
  image: MockupAsset,
  index: number,
  progress: number,
  config: GenerateVideoConfig,
  aspectRatio: number
) {
  const base = scene.standardBaseCrop ?? defaultBaseCrop(image, aspectRatio);
  const hasCustomFrame = Boolean(
    scene.standardStartCrop ||
      scene.standardEndCrop ||
      scene.standardBaseCrop ||
      scene.standardStartScale != null ||
      scene.standardEndScale != null ||
      scene.standardStartRotation != null ||
      scene.standardEndRotation != null
  );
  let motion = resolveStandardMotion(scene, index, config);

  let startCrop: Region;
  let endCrop: Region;
  let startScale = 1;
  let endScale = 1;
  let startRotation = 0;
  let endRotation = 0;
  let containMotion = motion === "contain_gentle";
  if (hasCustomFrame) {
    startCrop = scene.standardStartCrop ?? base;
    endCrop = scene.standardEndCrop ?? startCrop;
    startScale = scene.standardStartScale ?? 1;
    endScale = scene.standardEndScale ?? 1;
    startRotation = scene.standardStartRotation ?? 0;
    endRotation = scene.standardEndRotation ?? 0;
  } else {
    if (motion !== "contain_gentle" && motion !== "static") {
      const protectedRegion =
        image.role === "ArtworkDetail"
          ? (image.regions.detail ?? image.regions.artwork ?? image.regions.product)
          : image.regions.product;
      if (protectedRegion && !contains(base, protectedRegion)) {
        motion = "contain_gentle";
        containMotion = true;
      }
    }
    [startCrop, endCrop] = standardMotionFrames(motion, base);
    if (motion === "gentle" || motion === "zoom") endScale = PUSH_PULL_SCALE;
    if (motion === "zoom_out") startScale = PUSH_PULL_SCALE;
    if (motion === "rotate_cw" || motion === "rotate_zoom_cw") endRotation = 12;
    if (motion === "rotate_ccw" || motion === "rotate_zoom_ccw") endRotation = -12;
    if (endRotation !== 0) {
      const radians = (12 * Math.PI) / 180;
      const rotationCoverScale = Math.min(
        5,
        Math.max(
          Math.cos(radians) + Math.sin(radians) / aspectRatio,
          Math.cos(radians) + Math.sin(radians) * aspectRatio
        ) * 1.01
      );
      startScale = rotationCoverScale;
      endScale = rotationCoverScale *
        (motion === "rotate_zoom_cw" || motion === "rotate_zoom_ccw" ? PUSH_PULL_SCALE : 1);
    }
  }
  return {
    crop: mixRegion(startCrop, endCrop, progress),
    scale:
      interpolate(startScale, endScale, progress) * (containMotion ? 0.97 + 0.03 * progress : 1),
    rotation: interpolate(startRotation, endRotation, progress),
    contain: containMotion,
  };
}
/**
 * How far the selection frame of a Standard scene reaches from the canvas center, in unzoomed canvas pixels, at the
 * start and end of the scene: the image box drawn by SceneTransformOverlay, its corner handles and the rotate handle
 * below it. An image cropped to cover the canvas, or scaled up, reaches well past the canvas edges.
 */
function sceneFrameReach(
  scene: TimelineScene,
  image: MockupAsset,
  index: number,
  config: GenerateVideoConfig,
  canvasWidth: number,
  canvasHeight: number
) {
  const [ratioWidth, ratioHeight] = aspectForFormat(config.outputFormat);
  let reachX = 0;
  let reachY = 0;
  for (const progress of [0, 1]) {
    const frame = getStandardFrame(scene, image, index, progress, config, ratioWidth / ratioHeight);
    const width = frame.contain ? canvasWidth : canvasWidth / frame.crop.width;
    const height = frame.contain ? canvasHeight : canvasHeight / frame.crop.height;
    const centerX = frame.contain
      ? 0
      : canvasWidth * ((0.5 - frame.crop.x) / frame.crop.width - 0.5);
    const centerY = frame.contain
      ? 0
      : canvasHeight * ((0.5 - frame.crop.y) / frame.crop.height - 0.5);
    const radians = (frame.rotation * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    const halfWidth = (frame.scale * width) / 2 + CORNER_HANDLE_REACH;
    const halfHeight = (frame.scale * height) / 2 + CORNER_HANDLE_REACH;
    const handleDistance = (frame.scale * height) / 2 + frame.scale * ROTATE_HANDLE_REACH;
    reachX = Math.max(
      reachX,
      Math.abs(centerX) + Math.abs(halfWidth * cos) + Math.abs(halfHeight * sin),
      Math.abs(centerX - sin * handleDistance)
    );
    reachY = Math.max(
      reachY,
      Math.abs(centerY) + Math.abs(halfWidth * sin) + Math.abs(halfHeight * cos),
      Math.abs(centerY + cos * handleDistance)
    );
  }
  return { x: reachX, y: reachY };
}
type Selection =
  | { kind: "overlay"; id: string }
  | { kind: "text" }
  | { kind: "music" }
  | { kind: "scene"; sceneIndex: number }
  | { kind: "transition"; sceneIndex: number }
  | null;
type TimelineScene = NonNullable<GenerateVideoConfig["aiScenes"]>[number];

function TimelineAiVideoFilmstrip({
  src,
  trimStartFrames,
  trimEndFrames,
  sourceFrames,
}: {
  src: string;
  trimStartFrames: number;
  trimEndFrames: number;
  sourceFrames: number;
}) {
  const start = trimStartFrames / Math.max(1, sourceFrames);
  const end = 1 - trimEndFrames / Math.max(1, sourceFrames);
  // The timeline should communicate the body of the clip, not repeat the initial pose.
  // Keep its three stills around the middle of the visible portion after trimming.
  const samplePoints = [0.35, 0.5, 0.65];

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-3 overflow-hidden opacity-90">
      {samplePoints.map((samplePoint) => {
        const progress = start + (end - start) * samplePoint;
        const seekToPreviewFrame = (video: HTMLVideoElement) => {
          if (!Number.isFinite(video.duration) || video.duration <= 0) return;
          const target = Math.min(
            Math.max(0, video.duration * progress),
            Math.max(0, video.duration - 0.05)
          );
          if (Math.abs(video.currentTime - target) >= 0.03) video.currentTime = target;
          video.pause();
        };
        return (
          <video
            key={samplePoint}
            src={src}
            muted
            playsInline
            preload="metadata"
            onLoadedMetadata={(event) => seekToPreviewFrame(event.currentTarget)}
            onCanPlay={(event) => seekToPreviewFrame(event.currentTarget)}
            onSeeked={(event) => event.currentTarget.pause()}
            className="h-full w-full min-w-0 object-cover"
            style={{ objectPosition: "50% 62%" }}
          />
        );
      })}
    </div>
  );
}

function sceneAtFrame(scenes: TimelineScene[], frame: number) {
  let offset = 0;
  for (let index = 0; index < scenes.length; index += 1) {
    const scene = scenes[index]!;
    const end = offset + sceneFrames(scene);
    if (frame < end || index === scenes.length - 1)
      return { scene, index, localFrame: Math.max(0, frame - offset) };
    offset = end;
  }
  return null;
}

function transitionAtFrame(scenes: TimelineScene[], frame: number) {
  if (scenes.length < 2) return null;
  let boundaryFrame = sceneFrames(scenes[0]!);
  for (let sceneIndex = 1; sceneIndex < scenes.length; sceneIndex += 1) {
    const scene = scenes[sceneIndex]!;
    const durationFrames = transitionFrames(scene, sceneIndex);
    // The timeline draws each transition centered on its scene boundary, so playback must use
    // the same left and right edges instead of starting the effect at the boundary itself.
    const startFrame = boundaryFrame - Math.floor(durationFrames / 2);
    if (durationFrames > 0 && frame >= startFrame && frame < startFrame + durationFrames) {
      return {
        sceneIndex,
        boundaryFrame,
        durationFrames,
        localFrame: frame - startFrame,
      };
    }
    boundaryFrame += sceneFrames(scene);
  }
  return null;
}

type PreviewTransitionStyle = ReturnType<typeof getTransitionFrameStyle>;

function PreviewSceneMedia({
  scene,
  sceneIndex,
  localFrame,
  playbackStartFrame,
  visible,
  assets,
  sceneVideos,
  config,
  aspectRatio,
  transitionStyle,
}: {
  scene: TimelineScene;
  sceneIndex: number;
  localFrame: number;
  playbackStartFrame: number;
  visible: boolean;
  assets: MockupAsset[];
  sceneVideos: AiSceneVideo[];
  config: GenerateVideoConfig;
  aspectRatio: number;
  transitionStyle?: PreviewTransitionStyle;
}) {
  const { t } = useTranslation("common");
  const image = sceneStartImage(scene, assets);
  const generatedClip =
    scene.mode !== "standard"
      ? sceneVideos.find(
          (clip) =>
            clip.sceneOrder === sceneIndex && clip.status === "stored" && Boolean(clip.previewUrl)
        )
      : undefined;
  const trim = sceneTrim(scene);
  const playbackFrames = trim.sourceFrames - trim.trimStartFrames - trim.trimEndFrames;
  const progress = sceneProgress(scene, localFrame);
  const standardFrame =
    scene.mode === "standard" && image
      ? getStandardFrame(scene, image, sceneIndex, progress, config, aspectRatio)
      : null;
  const style =
    transitionStyle ??
    ({
      opacity: 1,
      transform: "none",
      clipPath: "none",
      filter: "none",
      flashOpacity: 0,
    } satisfies PreviewTransitionStyle);

  return (
    <AbsoluteFill
      style={{
        opacity: visible ? style.opacity : 0,
        visibility: visible ? "visible" : "hidden",
        pointerEvents: visible ? "auto" : "none",
        transform: style.transform,
        clipPath: style.clipPath as CSSProperties["clipPath"],
        filter: style.filter,
        overflow: "hidden",
      }}
    >
      <AbsoluteFill style={{ background: "#090f1b", overflow: "hidden" }}>
        {image ? (
          standardFrame && !standardFrame.contain ? (
            <Img
              src={image.previewUrl}
              style={{
                position: "absolute",
                maxWidth: "none",
                width: `${100 / standardFrame.crop.width}%`,
                height: `${100 / standardFrame.crop.height}%`,
                left: `${(-standardFrame.crop.x / standardFrame.crop.width) * 100}%`,
                top: `${(-standardFrame.crop.y / standardFrame.crop.height) * 100}%`,
                objectFit: "fill",
                transform: `translate3d(0, 0, 0) scale(${standardFrame.scale}) rotate(${standardFrame.rotation}deg)`,
                transformOrigin: "center",
                willChange: "transform",
              }}
            />
          ) : (
            <Img
              src={image.previewUrl}
              style={{
                width: "100%",
                height: "100%",
                objectFit: scene.mode === "standard" ? "contain" : "cover",
                transform: standardFrame
                  ? `translate3d(0, 0, 0) scale(${standardFrame.scale}) rotate(${standardFrame.rotation}deg)`
                  : undefined,
                transformOrigin: "center",
                willChange: "transform",
              }}
            />
          )
        ) : (
          <AbsoluteFill style={{ display: "grid", placeItems: "center", color: "#94a3b8" }}>
            {t("workflowMedia.timeline.chooseSourceImage")}
          </AbsoluteFill>
        )}
        {generatedClip?.previewUrl && (
          <Sequence
            from={playbackStartFrame}
            durationInFrames={playbackFrames}
            premountFor={playbackStartFrame}
            postmountFor={FPS}
            styleWhilePremounted={{ opacity: 1 }}
            styleWhilePostmounted={{ opacity: 1 }}
          >
            <Video
              src={generatedClip.previewUrl}
              trimBefore={trim.trimStartFrames}
              durationInFrames={playbackFrames}
              muted
              pauseWhenBuffering
              preload="auto"
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: `${(scene.aiCropPosition?.x ?? 0.5) * 100}% ${(scene.aiCropPosition?.y ?? 0.5) * 100}%`,
              }}
            />
          </Sequence>
        )}
      </AbsoluteFill>
      {visible && style.flashOpacity > 0 && (
        <AbsoluteFill style={{ backgroundColor: "white", opacity: style.flashOpacity }} />
      )}
    </AbsoluteFill>
  );
}

function Preview({
  scenes,
  assets,
  sceneVideos,
  edit,
  musicUrl,
  musicDurationInFrames,
  durationInFrames,
  selectedId,
  onSelect,
  onStartTextDrag,
  config,
}: {
  scenes: TimelineScene[];
  assets: MockupAsset[];
  sceneVideos: AiSceneVideo[];
  edit: VideoEditConfig;
  musicUrl?: string;
  musicDurationInFrames?: number;
  durationInFrames: number;
  selectedId: string | null;
  onSelect: (value: Selection) => void;
  onStartTextDrag: (item: Pick<VideoOverlay, "id" | "x" | "y">, clientX: number, clientY: number) => void;
  config: GenerateVideoConfig;
}) {
  const { t } = useTranslation("common");
  const frame = useCurrentFrame();
  // Texts are sized against the composition, as in the rendered video, so the preview shows them at their real size.
  const { width: compositionWidth, height: compositionHeight } = useVideoConfig();
  const activeScene = sceneAtFrame(scenes, frame);
  const activeTransition = transitionAtFrame(scenes, frame);
  const currentIndex = activeTransition?.sceneIndex ?? activeScene?.index ?? 0;
  const current = scenes[currentIndex];
  const scenePlaybackStarts: number[] = [];
  let playbackOffset = 0;
  scenes.forEach((scene) => {
    scenePlaybackStarts.push(playbackOffset);
    playbackOffset += sceneFrames(scene);
  });
  const localFrame = activeTransition
    ? Math.max(0, frame - activeTransition.boundaryFrame)
    : (activeScene?.localFrame ?? 0);
  const [ratioWidth, ratioHeight] = aspectForFormat(config.outputFormat);
  const aspectRatio = ratioWidth / ratioHeight;
  const boundaryFrames = activeTransition?.durationFrames ?? 0;
  const previousScene = activeTransition ? scenes[currentIndex - 1] : undefined;
  const previousLocalFrame =
    previousScene && activeTransition
      ? Math.min(
          sceneFrames(previousScene) - 1,
          Math.max(0, frame - (activeTransition.boundaryFrame - sceneFrames(previousScene)))
        )
      : 0;
  const transitionEffect = current?.transitionIn ?? "none";
  const musicPlaybackFrames = edit.music
    ? Math.max(0, durationInFrames - edit.music.startFrame)
    : 0;
  const shouldLoopMusic = Boolean(
    edit.music?.loop &&
      musicDurationInFrames &&
      edit.music.sourceOffsetFrames + musicPlaybackFrames > musicDurationInFrames
  );
  const incomingTransition = activeTransition
    ? getTransitionFrameStyle(
        transitionEffect,
        activeTransition.localFrame,
        boundaryFrames,
        "incoming"
      )
    : undefined;
  const outgoingTransition = activeTransition
    ? {
        ...getTransitionFrameStyle(
          transitionEffect,
          activeTransition.localFrame,
          boundaryFrames,
          "outgoing"
        ),
        flashOpacity: 0,
      }
    : undefined;
  return (
    <AbsoluteFill
      style={{
        background: "#090f1b",
        overflow: "hidden",
        border: "none",
        outline: "none",
        boxShadow: "none",
      }}
      onClick={() => onSelect(current ? { kind: "scene", sceneIndex: currentIndex } : null)}
    >
      {edit.music && !edit.music.muted && musicUrl && (
        <Sequence from={edit.music.startFrame}>
          <Audio
            src={musicUrl}
            startFrom={edit.music.sourceOffsetFrames}
            loop={shouldLoopMusic}
            pauseWhenBuffering
            volume={(localFrame) => {
              const fadeIn = edit.music!.fadeInFrames
                ? Math.min(1, localFrame / edit.music!.fadeInFrames)
                : 1;
              const remainingFrames = durationInFrames - edit.music!.startFrame - localFrame;
              const fadeOut = edit.music!.fadeOutFrames
                ? Math.min(1, Math.max(0, remainingFrames / edit.music!.fadeOutFrames))
                : 1;
              return edit.music!.volume * Math.min(fadeIn, fadeOut);
            }}
          />
        </Sequence>
      )}
      {scenes.map((scene, sceneIndex) => {
        const isOutgoingTransitionScene = Boolean(
          activeTransition && sceneIndex === currentIndex - 1
        );
        const isIncomingTransitionScene = Boolean(
          activeTransition && sceneIndex === currentIndex
        );
        const isActiveScene = !activeTransition && sceneIndex === activeScene?.index;
        const visible = isOutgoingTransitionScene || isIncomingTransitionScene || isActiveScene;
        const sceneLocalFrame = isOutgoingTransitionScene
          ? previousLocalFrame
          : isIncomingTransitionScene
            ? localFrame
            : isActiveScene
              ? (activeScene?.localFrame ?? 0)
              : 0;
        return (
          <PreviewSceneMedia
            key={`preview-scene-${sceneIndex}`}
            scene={scene}
            sceneIndex={sceneIndex}
            localFrame={sceneLocalFrame}
            playbackStartFrame={scenePlaybackStarts[sceneIndex] ?? 0}
            visible={visible}
            assets={assets}
            sceneVideos={sceneVideos}
            config={config}
            aspectRatio={aspectRatio}
            transitionStyle={
              isOutgoingTransitionScene
                ? outgoingTransition
                : isIncomingTransitionScene
                  ? incomingTransition
                  : undefined
            }
          />
        );
      })}
      {!current && (
        <AbsoluteFill style={{ display: "grid", placeItems: "center", color: "#94a3b8" }}>
          {t("workflowMedia.timeline.chooseSourceImage")}
        </AbsoluteFill>
      )}
      {edit.overlays
        .filter((item) => frame >= item.startFrame && frame < item.endFrame)
        .map((item) => (
          <OverlayText
            key={item.id}
            item={item}
            frame={frame}
            width={compositionWidth}
            height={compositionHeight}
            interactive={{
              selected: selectedId === item.id,
              label: t("workflowMedia.timeline.overlay.select", { text: item.text }),
              onSelect: () => onSelect({ kind: "overlay", id: item.id }),
              onDragStart: (clientX, clientY) => onStartTextDrag(item, clientX, clientY),
            }}
          />
        ))}
    </AbsoluteFill>
  );
}

type SceneTransformEndpoint = "start" | "end";
type SceneTransformGesture =
  | {
      kind: "move";
      pointerId: number;
      crop: Region;
      startX: number;
      startY: number;
      width: number;
      height: number;
      scale: number;
    }
  | { kind: "scale"; pointerId: number; scale: number; startDistance: number }
  | { kind: "rotate"; pointerId: number; angle: number; rotation: number };

function SceneTransformOverlay({
  scene,
  sceneIndex,
  image,
  progress,
  config,
  onBegin,
  onChange,
  onPressText,
}: {
  scene: TimelineScene;
  sceneIndex: number;
  image: MockupAsset;
  progress: number;
  config: GenerateVideoConfig;
  onBegin: () => void;
  onChange: (changes: Partial<TimelineScene>) => void;
  /** A press on a text drawn under the frame: true when the text took it (it is dragged instead of the scene). */
  onPressText?: (clientX: number, clientY: number) => boolean;
}) {
  const { t } = useTranslation("common");
  const gesture = useRef<SceneTransformGesture | null>(null);
  const selectionFrame = useRef<HTMLDivElement>(null);
  const [ratioWidth, ratioHeight] = aspectForFormat(config.outputFormat);
  const baseCrop = scene.standardBaseCrop ?? defaultBaseCrop(image, ratioWidth / ratioHeight);
  const endpoint: SceneTransformEndpoint = progress <= 0.5 ? "start" : "end";
  const start = getStandardFrame(scene, image, sceneIndex, 0, config, ratioWidth / ratioHeight);
  const end = getStandardFrame(scene, image, sceneIndex, 1, config, ratioWidth / ratioHeight);
  const active = endpoint === "start" ? start : end;
  const currentFrame = getStandardFrame(
    scene,
    image,
    sceneIndex,
    progress,
    config,
    ratioWidth / ratioHeight
  );

  const updateEndpoint = (crop: Region, scale: number, rotation: number) => {
    onChange({
      standardMotionPreset: "custom",
      standardBaseCrop: baseCrop,
      standardStartCrop: endpoint === "start" ? crop : start.crop,
      standardEndCrop: endpoint === "end" ? crop : end.crop,
      standardStartScale: endpoint === "start" ? scale : start.scale,
      standardEndScale: endpoint === "end" ? scale : end.scale,
      standardStartRotation: endpoint === "start" ? rotation : start.rotation,
      standardEndRotation: endpoint === "end" ? rotation : end.rotation,
    });
  };
  const move = (
    crop: Region,
    scale: number,
    horizontalPixels: number,
    verticalPixels: number,
    width: number,
    height: number
  ) =>
    updateEndpoint(
      {
        ...crop,
        x: Number(
          Math.max(
            -1,
            Math.min(1, crop.x - ((horizontalPixels / width) * crop.width) / Math.max(0.001, scale))
          ).toFixed(6)
        ),
        y: Number(
          Math.max(
            -1,
            Math.min(1, crop.y - ((verticalPixels / height) * crop.height) / Math.max(0.001, scale))
          ).toFixed(6)
        ),
      },
      scale,
      active.rotation
    );
  const startMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (onPressText?.(event.clientX, event.clientY)) {
      event.preventDefault();
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    onBegin();
    gesture.current = {
      kind: "move",
      pointerId: event.pointerId,
      crop: active.crop,
      scale: active.scale,
      startX: event.clientX,
      startY: event.clientY,
      width: bounds.width,
      height: bounds.height,
    };
  };
  const startScale = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = selectionFrame.current?.getBoundingClientRect();
    if (!bounds) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    onBegin();
    gesture.current = {
      kind: "scale",
      pointerId: event.pointerId,
      scale: active.scale,
      startDistance: Math.max(
        1,
        Math.hypot(
          event.clientX - (bounds.left + bounds.width / 2),
          event.clientY - (bounds.top + bounds.height / 2)
        )
      ),
    };
  };
  const startRotation = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = selectionFrame.current?.getBoundingClientRect();
    if (!bounds) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    onBegin();
    gesture.current = {
      kind: "rotate",
      pointerId: event.pointerId,
      angle:
        (Math.atan2(
          event.clientY - (bounds.top + bounds.height / 2),
          event.clientX - (bounds.left + bounds.width / 2)
        ) *
          180) /
        Math.PI,
      rotation: active.rotation,
    };
  };
  const handleMove = (event: PointerEvent<HTMLElement>) => {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    event.preventDefault();
    if (current.kind === "move") {
      move(
        current.crop,
        current.scale,
        event.clientX - current.startX,
        event.clientY - current.startY,
        current.width,
        current.height
      );
      return;
    }
    const bounds = selectionFrame.current?.getBoundingClientRect();
    if (!bounds) return;
    if (current.kind === "rotate") {
      const angle =
        (Math.atan2(
          event.clientY - (bounds.top + bounds.height / 2),
          event.clientX - (bounds.left + bounds.width / 2)
        ) *
          180) /
        Math.PI;
      const delta = ((angle - current.angle + 540) % 360) - 180;
      current.angle = angle;
      current.rotation = Math.max(-9999, Math.min(9999, current.rotation + delta));
      updateEndpoint(active.crop, active.scale, current.rotation);
      return;
    }
    const distance = Math.max(
      1,
      Math.hypot(
        event.clientX - (bounds.left + bounds.width / 2),
        event.clientY - (bounds.top + bounds.height / 2)
      )
    );
    updateEndpoint(
      active.crop,
      Math.max(0.01, Math.min(5, (current.scale * distance) / current.startDistance)),
      active.rotation
    );
  };
  const finish = (event: PointerEvent<HTMLElement>) => {
    if (gesture.current?.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const nudge = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const amount: Record<string, [number, number]> = {
      ArrowLeft: [-0.025, 0],
      ArrowRight: [0.025, 0],
      ArrowUp: [0, -0.025],
      ArrowDown: [0, 0.025],
    };
    const delta = amount[event.key];
    if (!delta) return;
    event.preventDefault();
    onBegin();
    updateEndpoint(
      {
        ...active.crop,
        x: active.crop.x + delta[0] * active.crop.width,
        y: active.crop.y + delta[1] * active.crop.height,
      },
      active.scale,
      active.rotation
    );
  };

  return (
    <div
      ref={selectionFrame}
      role="button"
      tabIndex={0}
      aria-label={t("workflowMedia.timeline.editSceneImage", { scene: sceneIndex + 1 })}
      onKeyDown={nudge}
      onPointerDown={startMove}
      onPointerMove={handleMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      className="border-primary focus-visible:ring-primary absolute z-20 cursor-grab touch-none border-2 outline-none focus-visible:ring-2 active:cursor-grabbing"
      style={
        currentFrame.contain
          ? {
              inset: 0,
              transform: `translate3d(0, 0, 0) scale(${currentFrame.scale}) rotate(${currentFrame.rotation}deg)`,
              transformOrigin: "center",
            }
          : {
              width: `${100 / currentFrame.crop.width}%`,
              height: `${100 / currentFrame.crop.height}%`,
              left: `${(-currentFrame.crop.x / currentFrame.crop.width) * 100}%`,
              top: `${(-currentFrame.crop.y / currentFrame.crop.height) * 100}%`,
              transform: `translate3d(0, 0, 0) scale(${currentFrame.scale}) rotate(${currentFrame.rotation}deg)`,
              transformOrigin: "center",
            }
      }
    >
      {([
        ["top-left", "topLeft"],
        ["top-right", "topRight"],
        ["bottom-left", "bottomLeft"],
        ["bottom-right", "bottomRight"],
      ] as const).map(([corner, cornerKey]) => (
        <button
          key={corner}
          type="button"
          aria-label={t("workflowMedia.timeline.resizeSceneImage", { scene: sceneIndex + 1, corner: t(`workflowConfig.motion.corners.${cornerKey}`) })}
          title={t("workflowMedia.timeline.dragToScale")}
          onPointerDown={startScale}
          onPointerMove={handleMove}
          onPointerUp={finish}
          onPointerCancel={finish}
          className={`focus-visible:ring-card absolute grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize appearance-none place-items-center rounded-full border-0 bg-transparent p-0 focus-visible:ring-2 focus-visible:outline-none ${corner.includes("right") ? "left-full" : "left-0"} ${corner.includes("bottom") ? "top-full" : "top-0"}`}
        >
          <span className="bg-primary size-3 rounded-full" />
        </button>
      ))}
      <button
        type="button"
        aria-label={t("workflowMedia.timeline.rotateSceneImage", { scene: sceneIndex + 1 })}
        title={t("workflowMedia.timeline.dragToRotate")}
        onPointerDown={startRotation}
        onPointerMove={handleMove}
        onPointerUp={finish}
        onPointerCancel={finish}
        className="border-primary bg-card text-primary focus-visible:ring-card absolute top-[calc(100%+1.5rem)] left-1/2 grid size-7 -translate-x-1/2 -translate-y-1/2 cursor-grab place-items-center rounded-full border-2 shadow-md focus-visible:ring-2 focus-visible:outline-none active:cursor-grabbing"
      >
        <svg viewBox="0 0 24 24" className="size-3.5" aria-hidden="true">
          <path
            d="M19 8.5A8 8 0 1 0 20 14M19 4v4.5h-4.5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      </button>
    </div>
  );
}

type Props = {
  disabled?: boolean;
  config: GenerateVideoConfig;
  assets: MockupAsset[];
  sceneVideos?: AiSceneVideo[];
  onSave: (config: GenerateVideoConfig) => void;
};
export function VideoTimelineEditor({
  disabled,
  config,
  assets,
  sceneVideos = [],
  onSave,
}: Props) {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<GenerateVideoConfig | null>(null);
  const [past, setPast] = useState<GenerateVideoConfig[]>([]);
  const [future, setFuture] = useState<GenerateVideoConfig[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [playing, setPlaying] = useState(false);
  const [canvasZoom, setCanvasZoom] = useState(1);
  const [playhead, setPlayhead] = useState(0);
  const [musicPreparation, setMusicPreparation] = useState<MusicPreparation>({ status: "idle" });
  const [musicLoadAttempt, setMusicLoadAttempt] = useState(0);
  const player = useRef<ComponentRef<typeof Player>>(null);
  const previewCanvasRef = useRef<HTMLElement>(null);
  const canvasStageRef = useRef<HTMLDivElement>(null);
  const { data: tracks = [] } = useQuery({
    queryKey: videoWorkflowKeys.music(),
    queryFn: listMusicTracks,
    enabled: open,
  });
  const active = draft ?? config;
  const scenes = useMemo(() => active.aiScenes ?? [], [active.aiScenes]);
  const [previewWidth, previewHeight] = aspectForFormat(active.outputFormat);
  const edit = useMemo(() => active.videoEdit ?? blankEdit(), [active.videoEdit]);
  const frameTotal = Math.max(FPS, total(scenes));
  const overlay =
    selection?.kind === "overlay"
      ? edit.overlays.find((item) => item.id === selection.id)
      : undefined;
  const transitionIndex = selection?.kind === "transition" ? selection.sceneIndex : null;
  const transition = transitionIndex === null ? undefined : scenes[transitionIndex];
  const previewScene = sceneAtFrame(scenes, playhead);
  const selectedScene =
    selection?.kind === "scene"
      ? (() => {
          const scene = scenes[selection.sceneIndex];
          if (!scene) return undefined;
          return {
            scene,
            index: selection.sceneIndex,
            localFrame: previewScene?.index === selection.sceneIndex ? previewScene.localFrame : 0,
          };
        })()
      : undefined;
  const previewImage = selectedScene
    ? sceneStartImage(selectedScene.scene, assets)
    : previewScene
      ? sceneStartImage(previewScene.scene, assets)
      : undefined;
  // The preview section clips what overflows it, and the selection frame of a Standard scene is the whole image box,
  // which reaches past the canvas when the image covers it or is scaled up. Selecting such a scene zooms the canvas
  // out (never in) until the frame, its corners and its rotate handle are all on screen.
  const select = useCallback(
    (value: Selection) => {
      setSelection(value);
      if (value?.kind !== "scene") return;
      const scene = scenes[value.sceneIndex];
      const section = previewCanvasRef.current;
      const stage = canvasStageRef.current;
      if (scene?.mode !== "standard" || !section || !stage) return;
      const image = sceneStartImage(scene, assets);
      if (!image || stage.offsetWidth === 0 || stage.offsetHeight === 0) return;
      const reach = sceneFrameReach(scene, image, value.sceneIndex, active, stage.offsetWidth, stage.offsetHeight);
      const fit = Math.min(
        (section.clientWidth / 2 - 8) / Math.max(1, reach.x),
        (section.clientHeight / 2 - 8) / Math.max(1, reach.y)
      );
      setCanvasZoom((current) =>
        fit >= current ? current : Math.max(CANVAS_ZOOM_MIN, Math.floor(fit * 100) / 100)
      );
    },
    [active, assets, scenes]
  );
  const musicTrackId = edit.music?.trackId;
  const musicMuted = edit.music?.muted ?? false;
  const track = useMemo(
    () => tracks.find((item) => item.id === musicTrackId),
    [musicTrackId, tracks]
  );
  const trackId = track?.id;
  const trackName = track?.name;
  const trackPreviewUrl = track?.previewUrl;
  const musicIsPreparing = Boolean(edit.music && !edit.music.muted && musicPreparation.status !== "ready");
  const musicLoadFailed = Boolean(edit.music && musicPreparation.status === "error");
  const musicPreviewUrl = musicPreparation.status === "ready" ? musicPreparation.sourceUrl : undefined;
  const musicDurationInFrames = track
    ? Math.max(1, Math.round(track.durationSeconds * FPS))
    : undefined;
  // Moves a text with the pointer from where it was pressed, as a share of the canvas: one undo step for the whole drag,
  // taken once it really moves, so a plain click only selects the text.
  const startTextDrag = useCallback(
    (item: Pick<VideoOverlay, "id" | "x" | "y">, clientX: number, clientY: number) => {
      const stage = canvasStageRef.current;
      if (!stage) return;
      const bounds = stage.getBoundingClientRect();
      if (bounds.width === 0 || bounds.height === 0) return;
      setSelection({ kind: "overlay", id: item.id });
      let begun = false;
      const move = (event: globalThis.PointerEvent) => {
        const deltaX = event.clientX - clientX;
        const deltaY = event.clientY - clientY;
        if (!begun && Math.hypot(deltaX, deltaY) < TEXT_DRAG_THRESHOLD) return;
        const x = Number(Math.min(1, Math.max(0, item.x + deltaX / bounds.width)).toFixed(4));
        const y = Number(Math.min(1, Math.max(0, item.y + deltaY / bounds.height)).toFixed(4));
        setDraft((current) => {
          if (!current) return current;
          if (!begun) {
            begun = true;
            setPast((history) => [...history.slice(-49), clone(current)]);
            setFuture([]);
          }
          const videoEdit = current.videoEdit ?? blankEdit();
          return {
            ...current,
            videoEdit: {
              ...videoEdit,
              overlays: videoEdit.overlays.map((overlay) => (overlay.id === item.id ? { ...overlay, x, y } : overlay)),
            },
          };
        });
      };
      const stop = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop);
    },
    []
  );
  const previewInputProps = useMemo(
    () => ({
      scenes,
      assets,
      sceneVideos,
      edit,
      musicUrl: musicPreviewUrl,
      musicDurationInFrames,
      durationInFrames: frameTotal,
      selectedId: overlay?.id ?? null,
      onSelect: select,
      onStartTextDrag: startTextDrag,
      config: active,
    }),
    [
      active,
      assets,
      edit,
      frameTotal,
      musicDurationInFrames,
      musicPreviewUrl,
      overlay?.id,
      scenes,
      sceneVideos,
      select,
      startTextDrag,
    ]
  );
  const commit = useCallback((recipe: (current: GenerateVideoConfig) => GenerateVideoConfig) =>
    setDraft((current) => {
      if (!current) return current;
      setPast((history) => [...history.slice(-49), clone(current)]);
      setFuture([]);
      return recipe(clone(current));
    }), []);
  const updateEdit = useCallback(
    (recipe: (value: VideoEditConfig) => VideoEditConfig) =>
      commit((current) => ({ ...current, videoEdit: recipe(current.videoEdit ?? blankEdit()) })),
    [commit]
  );
  const retryMusicPreparation = () => setMusicLoadAttempt((attempt) => attempt + 1);
  const start = () => {
    const next = resolveTimelineTransitions(clone(config));
    setDraft(next);
    setPast([]);
    setFuture([]);
    // The editor opens on the text templates.
    setSelection({ kind: "text" });
    setPlaying(false);
    setCanvasZoom(1);
    setPlayhead(0);
    setOpen(true);
  };
  const seekTo = (frame: number) => {
    const nextFrame = Math.max(0, Math.min(frameTotal - 1, Math.round(frame)));
    setPlaying(false);
    setPlayhead(nextFrame);
    player.current?.pause();
    player.current?.seekTo(nextFrame);
  };
  const togglePlayback = useCallback(() => {
    if (player.current?.isPlaying() ?? playing) {
      player.current?.pause();
      setPlaying(false);
      return;
    }
    if (musicIsPreparing || musicLoadFailed) return;
    player.current?.play();
    setPlaying(true);
  }, [musicIsPreparing, musicLoadFailed, playing]);
  useEffect(() => {
    if (!open || !musicTrackId || musicMuted) {
      setMusicPreparation({ status: "idle" });
      return;
    }
    if (!trackId || !trackName || !trackPreviewUrl) {
      setMusicPreparation({ status: "loading", trackName: "selected soundtrack" });
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    let objectUrl: string | undefined;
    let preload: HTMLAudioElement | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    setMusicPreparation({ status: "loading", trackName });
    player.current?.pause();
    setPlaying(false);

    const prepare = async () => {
      let sourceUrl = trackPreviewUrl;
      try {
        const audioBlob = await loadMusicPreview(trackPreviewUrl, controller.signal);
        if (cancelled) return;
        objectUrl = URL.createObjectURL(audioBlob);
        sourceUrl = objectUrl;
      } catch {
        if (controller.signal.aborted || cancelled) return;
        // Some CDN configurations allow media playback but block fetch() CORS requests.
        // Fall back to the CDN URL while still waiting until the browser can play it.
      }

      if (cancelled) return;
      const audioElement = new window.Audio();
      preload = audioElement;
      audioElement.preload = "auto";
      const ready = () => {
        if (cancelled) return;
        if (timeout) clearTimeout(timeout);
        setMusicPreparation({ status: "ready", trackName, sourceUrl });
      };
      const failed = () => {
        if (cancelled) return;
        if (timeout) clearTimeout(timeout);
        setMusicPreparation({ status: "error", trackName });
      };
      audioElement.addEventListener("canplay", ready, { once: true });
      audioElement.addEventListener("error", failed, { once: true });
      timeout = setTimeout(failed, 20_000);
      audioElement.src = sourceUrl;
      audioElement.load();
      if (audioElement.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) ready();
    };

    void prepare();
    return () => {
      cancelled = true;
      controller.abort();
      if (timeout) clearTimeout(timeout);
      preload?.pause();
      preload?.removeAttribute("src");
      preload?.load();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [musicLoadAttempt, musicMuted, musicTrackId, open, trackId, trackName, trackPreviewUrl]);
  const adjustCanvasZoom = (amount: number) =>
    setCanvasZoom((current) =>
      Math.min(CANVAS_ZOOM_MAX, Math.max(CANVAS_ZOOM_MIN, Number((current + amount).toFixed(2))))
    );
  const cancel = () => {
    if (past.length && !window.confirm(t("workflowMedia.timeline.discardConfirm"))) return;
    setOpen(false);
  };
  const undo = useCallback(() =>
    setPast((history) => {
      if (!history.length || !draft) return history;
      const next = history.at(-1)!;
      setFuture((items) => [...items, clone(draft)]);
      setDraft(clone(next));
      return history.slice(0, -1);
    }), [draft]);
  const redo = useCallback(() =>
    setFuture((history) => {
      if (!history.length || !draft) return history;
      const next = history.at(-1)!;
      setPast((items) => [...items, clone(draft)]);
      setDraft(clone(next));
      return history.slice(0, -1);
    }), [draft]);
  // The video takes at most 12 texts (the server refuses more).
  const textsFull = edit.overlays.length >= MAX_OVERLAYS;
  // The tools panel shows the text templates unless Music or a transition is chosen: they are what the editor opens on.
  const leftTab: "text" | "music" | "transition" =
    selection?.kind === "music" ? "music" : transition && transitionIndex !== null ? "transition" : "text";
  const addTextTemplate = (template: TextTemplate, text: string) => {
    if (textsFull) return;
    const item = overlayFromTemplate(template, {
      id: crypto.randomUUID(),
      text,
      playhead,
      totalFrames: frameTotal,
    });
    updateEdit((value) => ({ ...value, overlays: [...value.overlays, item] }));
    setSelection({ kind: "overlay", id: item.id });
  };
  const changeOverlay = (changes: Partial<VideoOverlay>) => {
    if (!overlay) return;
    updateEdit((value) => ({
      ...value,
      overlays: value.overlays.map((item) =>
        item.id === overlay.id ? { ...item, ...changes } : item
      ),
    }));
  };
  const changeTransition = (changes: Partial<TimelineScene>) => {
    if (transitionIndex === null) return;
    commit((current) => ({
      ...current,
      aiScenes: (current.aiScenes ?? []).map((scene, index) =>
        index === transitionIndex
          ? changes.transitionIn
            ? setSceneTransition({ ...scene, ...changes }, changes.transitionIn)
            : { ...scene, ...changes }
          : scene
      ),
    }));
  };
  const assignTransition = (sceneIndex: number, transitionIn: VideoTransition) => {
    if (sceneIndex <= 0 || sceneIndex >= scenes.length) return;
    commit((current) => ({
      ...current,
      aiScenes: (current.aiScenes ?? []).map((scene, index) =>
        index === sceneIndex ? setSceneTransition(scene, transitionIn) : scene
      ),
    }));
    setSelection({ kind: "transition", sceneIndex });
  };
  const removeTransition = useCallback(
    (sceneIndex: number) => {
      if (sceneIndex <= 0) return;
      commit((current) => ({
        ...current,
        aiScenes: (current.aiScenes ?? []).map((scene, index) =>
          index === sceneIndex ? setSceneTransition(scene, "none") : scene
        ),
      }));
      setSelection(null);
    },
    [commit]
  );
  useEffect(() => {
    const removeWithKeyboard = (event: KeyboardEvent) => {
      if (
        !open ||
        selection?.kind !== "transition" ||
        (event.key !== "Delete" && event.key !== "Backspace")
      )
        return;
      const selectedTransition = transition?.transitionIn;
      if (!selectedTransition || selectedTransition === "none" || selectedTransition === "cut") return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']"))
      )
        return;
      event.preventDefault();
      removeTransition(selection.sceneIndex);
    };
    window.addEventListener("keydown", removeWithKeyboard);
    return () => window.removeEventListener("keydown", removeWithKeyboard);
  }, [open, removeTransition, selection, transition]);
  // A text drawn under the selected scene's transform frame is still the one pressed: the frame hands the press over.
  const textUnderPointer = (clientX: number, clientY: number) => {
    const id = document
      .elementsFromPoint(clientX, clientY)
      .map((element) => element.closest<HTMLElement>("[data-overlay-id]")?.dataset.overlayId)
      .find(Boolean);
    return id ? edit.overlays.find((item) => item.id === id) : undefined;
  };
  const beginSceneTransform = () => {
    if (!draft) return;
    setPast((history) => [...history.slice(-49), clone(draft)]);
    setFuture([]);
  };
  const beginTimelineSceneTrim = () => {
    if (!draft) return;
    setPast((history) => [...history.slice(-49), clone(draft)]);
    setFuture([]);
  };
  const changeTimelineSceneTrim = (sceneIndex: number, changes: Partial<TimelineScene>) => {
    setDraft((current) =>
      current
        ? {
            ...current,
            aiScenes: (current.aiScenes ?? []).map((scene, index) =>
              index === sceneIndex ? { ...scene, ...changes } : scene
            ),
          }
        : current
    );
  };
  // A text's time while it is dragged on the timeline: the drag's undo step is taken when it begins.
  const changeOverlayTiming = (id: string, timing: Pick<VideoOverlay, "startFrame" | "endFrame">) =>
    setDraft((current) => {
      if (!current) return current;
      const videoEdit = current.videoEdit ?? blankEdit();
      return {
        ...current,
        videoEdit: {
          ...videoEdit,
          overlays: videoEdit.overlays.map((item) => (item.id === id ? { ...item, ...timing } : item)),
        },
      };
    });
  const changeSelectedSceneTransform = (changes: Partial<TimelineScene>) => {
    if (!selectedScene) return;
    setDraft((current) =>
      current
        ? {
            ...current,
            aiScenes: (current.aiScenes ?? []).map((scene, index) =>
              index === selectedScene.index ? { ...scene, ...changes } : scene
            ),
          }
        : current
    );
  };
  const commitSelectedSceneTransform = (changes: Partial<TimelineScene>) => {
    if (!selectedScene) return;
    commit((current) => ({
      ...current,
      aiScenes: (current.aiScenes ?? []).map((scene, index) =>
        index === selectedScene.index ? { ...scene, ...changes } : scene
      ),
    }));
  };
  const resetSelectedSceneTransform = () => {
    if (!selectedScene) return;
    commit((current) => ({
      ...current,
      aiScenes: (current.aiScenes ?? []).map((scene, index) =>
        index === selectedScene.index
          ? {
              ...scene,
              standardMotionPreset: undefined,
              standardBaseCrop: undefined,
              standardStartCrop: undefined,
              standardEndCrop: undefined,
              standardStartScale: undefined,
              standardEndScale: undefined,
              standardStartRotation: undefined,
              standardEndRotation: undefined,
            }
          : scene
      ),
    }));
  };
  const save = () => {
    if (!draft) return;
    const videoEdit = clone(draft.videoEdit ?? blankEdit());
    if (draft.textOverlay.trim() && videoEdit.overlays.length === 0)
      videoEdit.overlays.push({
        id: crypto.randomUUID(),
        type: "headline",
        text: draft.textOverlay.trim(),
        startFrame: 0,
        endFrame: frameTotal,
        x: 0.5,
        y: 0.14,
        align: "center",
        preset: "clean",
        fontScale: 0.055,
        textColor: "#FFFFFF",
        backgroundColor: "#111827",
      });
    onSave({ ...draft, textOverlay: "", videoEdit });
    setOpen(false);
  };
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => {
      // Keys typed in a field are the field's: a space, Delete or Ctrl+Z there edits the text, not the video. A key a
      // control already handled (a timeline clip, a select) is not taken again either.
      if (event.defaultPrevented || isEditableTarget(event.target)) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (event.code === "Space") {
        event.preventDefault();
        togglePlayback();
      } else if (event.key === "Escape") setSelection(null);
      else if (event.key === "Delete" && overlay) {
        updateEdit((value) => ({
          ...value,
          overlays: value.overlays.filter((item) => item.id !== overlay.id),
        }));
        setSelection(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, overlay, draft, redo, togglePlayback, undo, updateEdit]);
  useEffect(() => {
    if (!open || !player.current) return;
    const currentPlayer = player.current;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlayhead(frameTotal - 1);
      setPlaying(false);
    };
    currentPlayer.addEventListener("play", onPlay);
    currentPlayer.addEventListener("pause", onPause);
    currentPlayer.addEventListener("ended", onEnded);
    return () => {
      currentPlayer.removeEventListener("play", onPlay);
      currentPlayer.removeEventListener("pause", onPause);
      currentPlayer.removeEventListener("ended", onEnded);
    };
  }, [open, frameTotal]);
  useEffect(() => {
    if (!open || !playing) return;
    let animationFrame = 0;
    const syncPlayhead = () => {
      const currentFrame = player.current?.getCurrentFrame();
      if (typeof currentFrame === "number")
        setPlayhead((previousFrame) =>
          previousFrame === currentFrame ? previousFrame : currentFrame
        );
      if (player.current?.isPlaying()) animationFrame = requestAnimationFrame(syncPlayhead);
      else setPlaying(false);
    };
    animationFrame = requestAnimationFrame(syncPlayhead);
    return () => cancelAnimationFrame(animationFrame);
  }, [open, playing]);
  useEffect(() => {
    if (!open || playhead < frameTotal) return;
    const lastFrame = frameTotal - 1;
    player.current?.pause();
    player.current?.seekTo(lastFrame);
    setPlaying(false);
    setPlayhead(lastFrame);
  }, [frameTotal, open, playhead]);
  useEffect(() => {
    const surface = previewCanvasRef.current;
    if (!open || !surface) return;
    const zoomWithWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      if (event.cancelable) event.preventDefault();
      const amount = event.deltaY < 0 ? CANVAS_ZOOM_STEP : -CANVAS_ZOOM_STEP;
      setCanvasZoom((current) =>
        Math.min(CANVAS_ZOOM_MAX, Math.max(CANVAS_ZOOM_MIN, Number((current + amount).toFixed(2))))
      );
    };
    surface.addEventListener("wheel", zoomWithWheel, { passive: false });
    return () => surface.removeEventListener("wheel", zoomWithWheel);
  }, [open]);
  const tool = (
    icon: React.ReactNode,
    title: string,
    hint: string,
    click: () => void,
    activeTool = false
  ) => (
    <button
      type="button"
      onClick={click}
      aria-pressed={activeTool}
      className={`focus-visible:ring-primary flex min-h-10 w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none xl:flex-row xl:justify-center xl:gap-1.5 xl:px-2 xl:py-1 xl:text-center ${activeTool ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground hover:bg-muted"}`}
    >
      <span
        className={`grid size-7 shrink-0 place-items-center rounded-md xl:size-6 ${activeTool ? "bg-white/15" : "bg-primary/10 text-primary"}`}
      >
        {icon}
      </span>
      <span className="min-w-0 xl:w-auto">
        <span className="block text-[13px] font-semibold xl:text-xs">{title}</span>
        <span
          className={`mt-0.5 block truncate text-[11px] xl:hidden ${activeTool ? "text-primary-foreground/75" : "text-muted-foreground"}`}
        >
          {hint}
        </span>
      </span>
    </button>
  );
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="group border-border/80 bg-background hover:border-primary/30 hover:bg-muted/40 hover:text-primary min-h-16 w-full justify-start gap-3 rounded-lg border px-3 py-3 text-left whitespace-normal transition-colors hover:translate-y-0"
        disabled={disabled || scenes.length === 0}
        onClick={start}
      >
        <span className="bg-muted text-primary flex size-9 shrink-0 items-center justify-center rounded-md">
          <Clapperboard aria-hidden="true" className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{t("workflowMedia.timeline.editFullVideo")}</span>
          <span className="text-muted-foreground mt-0.5 block text-xs leading-relaxed font-normal">
            {t("workflowMedia.timeline.editFullVideoHint")}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-colors" />
      </Button>
      <Dialog open={open} onOpenChange={(value) => (value ? start() : cancel())}>
        <DialogContent
          showCloseButton={false}
          className="border-border bg-card text-card-foreground h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-none gap-0 overflow-hidden rounded-xl p-0 shadow-2xl [--dialog-phone-height:100dvh] sm:h-[calc(100dvh-2rem)] sm:w-[calc(100vw-2rem)] sm:max-w-[calc(100vw-2rem)] xl:h-[min(90dvh,60rem)] xl:w-[min(96vw,88rem)] xl:max-w-[88rem]"
        >
          {draft && (
            <div className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden max-lg:grid-cols-1">
              <DialogHeader className="border-border bg-card flex-row items-center justify-between gap-4 border-b px-5 py-4 text-left max-sm:flex-wrap max-sm:gap-1 max-sm:px-3 max-sm:py-2 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-lg">
                    <Clapperboard className="size-4" />
                  </span>
                  <div>
                    <DialogTitle className="text-foreground text-lg">{t("workflowMedia.timeline.editorTitle")}</DialogTitle>
                    <DialogDescription className="mt-1 text-sm">
                      {seconds(frameTotal)} · {t("workflowMedia.timeline.sceneCount", { count: scenes.length })} · 30 fps
                    </DialogDescription>
                  </div>
                </div>
                <div className="flex items-center gap-1 max-sm:ml-auto">
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={!past.length}
                    onClick={undo}
                    aria-label={t("workflowMedia.timeline.undo")}
                  >
                    <Undo2 />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    disabled={!future.length}
                    onClick={redo}
                    aria-label={t("workflowMedia.timeline.redo")}
                  >
                    <Redo2 />
                  </Button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    onClick={cancel}
                    aria-label={t("workflowMedia.timeline.closeEditor")}
                  >
                    <X />
                  </Button>
                  <Button type="button" size="sm" className="ml-2" onClick={save}>
                    {t("workflowMedia.timeline.saveChanges")}
                  </Button>
                </div>
              </DialogHeader>
              <div className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_auto] overflow-hidden max-lg:grid-cols-1">
                <div className="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] overflow-y-auto max-lg:grid-cols-1 lg:overflow-hidden xl:grid-cols-[minmax(32rem,1.15fr)_minmax(22rem,0.85fr)_minmax(26rem,28rem)] xl:grid-rows-1">
                  <aside
                    className="border-border bg-card border-b p-2 lg:flex lg:items-start lg:gap-2 xl:grid xl:min-h-0 xl:grid-rows-[auto_minmax(0,1fr)] xl:overflow-hidden xl:border-r xl:border-b-0"
                    aria-label={t("workflowMedia.timeline.editingTools")}
                  >
                    <div className="grid flex-1 grid-cols-3 gap-1 xl:gap-1.5">
                        {tool(
                          <Type className="size-4" />,
                          t("workflowMedia.timeline.tools.text"),
                          t("workflowMedia.timeline.tools.textHint"),
                          () => setSelection({ kind: "text" }),
                          leftTab === "text"
                        )}
                        {tool(
                          <Music2 className="size-4" />,
                          t("workflowMedia.timeline.tools.music"),
                          track?.name ?? t("workflowMedia.timeline.tools.musicHint"),
                          () => setSelection({ kind: "music" }),
                          selection?.kind === "music"
                        )}
                        {tool(
                          <SlidersHorizontal className="size-4" />,
                          t("workflowMedia.timeline.tools.transition"),
                          t("workflowMedia.timeline.tools.transitionHint"),
                          () =>
                            setSelection({
                              kind: "transition",
                              sceneIndex: Math.min(1, Math.max(0, scenes.length - 1)),
                            }),
                          selection?.kind === "transition"
                        )}
                    </div>
                    <div className="border-border mt-2 h-full max-h-[calc(100dvh-13rem)] min-h-0 scroll-pb-4 overflow-y-auto overscroll-contain border-t pt-3 pr-1 xl:mt-2 xl:max-h-none">
                      {leftTab === "music" ? (
                        <MusicPicker
                          tracks={tracks}
                          edit={edit}
                          preparation={musicPreparation}
                          onChange={updateEdit}
                          onRetry={retryMusicPreparation}
                        />
                      ) : leftTab === "transition" && transition && transitionIndex !== null ? (
                        <TransitionPicker
                          scene={transition}
                          sceneNumber={transitionIndex + 1}
                          onChange={changeTransition}
                        />
                      ) : (
                        <TextTemplatePicker onAdd={addTextTemplate} full={textsFull} />
                      )}
                    </div>
                  </aside>
                  <div className="grid min-h-0 min-w-0 max-lg:grid-cols-1 lg:grid-cols-[minmax(28rem,1fr)_minmax(26rem,28rem)] lg:overflow-hidden xl:contents">
                    <section
                      ref={previewCanvasRef}
                      className="bg-muted/55 relative flex min-h-[25rem] min-w-0 items-center justify-center overflow-hidden p-6 max-sm:min-h-[16rem] max-sm:p-3 sm:p-8 lg:min-h-0 lg:p-8"
                      aria-label={t("workflowMedia.timeline.previewCanvas")}
                    >
                      <div
                        className="pointer-events-none absolute inset-0 opacity-70"
                        style={{
                          backgroundImage:
                            "linear-gradient(var(--border) 1px, transparent 1px), linear-gradient(90deg, var(--border) 1px, transparent 1px)",
                          backgroundSize: "32px 32px",
                        }}
                      />
                      <div
                        ref={canvasStageRef}
                        className="relative z-10 max-h-full min-h-56 overflow-visible rounded-xl border-0 bg-transparent shadow-none ring-0 outline-none"
                        style={{
                          height: "min(72vh, 100%)",
                          aspectRatio: `${previewWidth} / ${previewHeight}`,
                          transform: `scale(${canvasZoom})`,
                          transformOrigin: "center",
                        }}
                      >
                        <div className="absolute inset-0 overflow-hidden rounded-xl border-0 ring-0 outline-none">
                          <Player
                            ref={player}
                            component={Preview}
                            inputProps={previewInputProps}
                            durationInFrames={frameTotal}
                            fps={FPS}
                            compositionWidth={previewWidth === 1 ? 1080 : previewWidth * 120}
                            compositionHeight={previewHeight === 1 ? 1080 : previewHeight * 120}
                            autoPlay={playing}
                            moveToBeginningWhenEnded={false}
                            controls={false}
                            style={{
                              width: "100%",
                              height: "100%",
                              border: "none",
                              outline: "none",
                              boxShadow: "none",
                            }}
                          />
                        </div>
                        {selectedScene?.scene.mode === "standard" &&
                          previewScene?.index === selectedScene.index &&
                          previewImage && (
                          <SceneTransformOverlay
                            scene={selectedScene.scene}
                            sceneIndex={selectedScene.index}
                            image={previewImage}
                            progress={sceneProgress(selectedScene.scene, selectedScene.localFrame)}
                            config={active}
                            onBegin={beginSceneTransform}
                            onChange={changeSelectedSceneTransform}
                            onPressText={(clientX, clientY) => {
                              const text = textUnderPointer(clientX, clientY);
                              if (!text) return false;
                              startTextDrag(text, clientX, clientY);
                              return true;
                            }}
                          />
                        )}
                      </div>
                      <div
                        className="border-border bg-background/95 absolute right-4 bottom-4 z-20 flex items-center overflow-hidden rounded-lg border shadow-md backdrop-blur-sm"
                        role="group"
                        aria-label={t("workflowConfig.motion.zoomControlsAria")}
                      >
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          className="text-foreground hover:bg-muted hover:translate-y-0"
                          disabled={canvasZoom <= CANVAS_ZOOM_MIN}
                          onClick={() => adjustCanvasZoom(-CANVAS_ZOOM_STEP)}
                          aria-label={t("workflowConfig.motion.zoomOutAria")}
                          title={t("workflowConfig.motion.zoomOut")}
                        >
                          <Minus className="size-4" />
                        </Button>
                        <span className="border-border text-foreground min-w-12 border-x px-2 text-center text-xs font-semibold tabular-nums">
                          {Math.round(canvasZoom * 100)}%
                        </span>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          className="text-foreground hover:bg-muted hover:translate-y-0"
                          disabled={canvasZoom >= CANVAS_ZOOM_MAX}
                          onClick={() => adjustCanvasZoom(CANVAS_ZOOM_STEP)}
                          aria-label={t("workflowConfig.motion.zoomInAria")}
                          title={t("workflowConfig.motion.zoomIn")}
                        >
                          <Plus className="size-4" />
                        </Button>
                      </div>
                    </section>
                    <aside className="border-border bg-card h-full min-h-0 min-w-0 overflow-y-auto border-t p-5 lg:border-t-0 lg:border-l xl:p-6">
                      {overlay ? (
                        <OverlayInspector
                          overlay={overlay}
                          onChange={changeOverlay}
                          onDelete={() => {
                            updateEdit((value) => ({
                              ...value,
                              overlays: value.overlays.filter((item) => item.id !== overlay.id),
                            }));
                            setSelection(null);
                          }}
                        />
                      ) : selectedScene?.scene.mode === "standard" ? (
                        <SceneInspector
                          scene={selectedScene.scene}
                          sceneNumber={selectedScene.index + 1}
                          sceneIndex={selectedScene.index}
                          image={previewImage}
                          config={active}
                          endpoint={
                            selectedScene.localFrame /
                              Math.max(1, sceneFrames(selectedScene.scene) - 1) <=
                            0.5
                              ? "start"
                              : "end"
                          }
                          onReset={resetSelectedSceneTransform}
                          onChange={changeSelectedSceneTransform}
                        />
                      ) : selectedScene ? (
                        <AiCropInspector scene={selectedScene.scene} sceneNumber={selectedScene.index + 1} onChange={commitSelectedSceneTransform} />
                      ) : selection?.kind === "music" ? (
                        <MusicInspector
                          edit={edit}
                          preparation={musicPreparation}
                          onChange={updateEdit}
                          onRetry={retryMusicPreparation}
                        />
                      ) : transition && transitionIndex !== null ? (
                        <TransitionInspector
                          scene={transition}
                          sceneNumber={transitionIndex + 1}
                          onChange={changeTransition}
                        />
                      ) : (
                        <EmptyInspector />
                      )}
                    </aside>
                  </div>
                </div>
                <section className="border-border bg-muted/20 border-t px-4 py-2 sm:px-6">
                  <div className="mb-1 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        className="hover:bg-primary/10 hover:translate-y-0"
                        onClick={togglePlayback}
                        disabled={musicIsPreparing || musicLoadFailed}
                        aria-label={
                          musicIsPreparing
                            ? t("workflowMedia.timeline.preparingMusic")
                            : musicLoadFailed
                              ? t("workflowMedia.timeline.musicFailed")
                              : playing
                                ? t("workflowMedia.timeline.pausePreview")
                                : t("workflowMedia.timeline.playPreview")
                        }
                      >
                        {musicIsPreparing ? <Loader2 className="animate-spin" /> : playing ? <Pause /> : <Play />}
                      </Button>
                      <span className="text-muted-foreground text-xs font-medium tabular-nums">
                        {(playhead / FPS).toFixed(2)} / {seconds(frameTotal)}
                      </span>
                      {musicPreparation.status === "loading" && (
                        <span className="text-muted-foreground hidden items-center gap-1.5 text-[11px] sm:flex" role="status">
                          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                          {t("workflowMedia.timeline.preparingTrack", { name: musicPreparation.trackName })}
                        </span>
                      )}
                    </div>
                    <span className="text-muted-foreground hidden text-[11px] sm:inline">
                      {t("workflowMedia.timeline.timelineHint")}
                    </span>
                  </div>
                  <Timeline
                    scenes={scenes}
                    assets={assets}
                    sceneVideos={sceneVideos}
                    edit={edit}
                    musicTrackName={track?.name ?? null}
                    totalFrames={frameTotal}
                    playhead={playhead}
                    selection={selection}
                    onSeek={seekTo}
                    onSelect={select}
                    onBeginSceneTrim={beginTimelineSceneTrim}
                    onChangeSceneTrim={changeTimelineSceneTrim}
                    onChangeTransition={assignTransition}
                    onBeginTextTiming={beginTimelineSceneTrim}
                    onChangeTextTiming={changeOverlayTiming}
                  />
                </section>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function EmptyInspector() {
  const { t } = useTranslation("common");
  return (
    <div className="flex h-full min-h-48 flex-col justify-center text-center">
      <span className="bg-primary/10 text-primary mx-auto grid size-10 place-items-center rounded-lg">
        <SlidersHorizontal className="size-5" />
      </span>
      <h2 className="text-foreground mt-3 text-base font-semibold">{t("workflowMedia.timeline.selectElement")}</h2>
      <p className="text-muted-foreground mt-1.5 text-sm leading-6">
        {t("workflowMedia.timeline.selectElementHint")}
      </p>
    </div>
  );
}

function AiCropInspector({ scene, sceneNumber, onChange }: { scene: TimelineScene; sceneNumber: number; onChange: (changes: Partial<TimelineScene>) => void }) {
  const { t } = useTranslation("common");
  const position = scene.aiCropPosition ?? { x: 0.5, y: 0.5 };
  return (
    <div className="space-y-5">
      <Title icon={<SlidersHorizontal />} name={t("workflowMedia.timeline.framePosition")} description={t("workflowMedia.timeline.sceneLabel", { scene: sceneNumber })} />
      <p className="text-muted-foreground text-sm">{t("workflowMedia.timeline.framePositionHint")}</p>
      <Range label={t("workflowConfig.cropDialog.horizontalPosition")} value={Math.round(position.x * 100)} min={0} max={100} step={1} display={`${Math.round(position.x * 100)}%`} onChange={(value) => onChange({ aiCropPosition: { ...position, x: value / 100 } })} />
      <Range label={t("workflowConfig.cropDialog.verticalPosition")} value={Math.round(position.y * 100)} min={0} max={100} step={1} display={`${Math.round(position.y * 100)}%`} onChange={(value) => onChange({ aiCropPosition: { ...position, y: value / 100 } })} />
      <Button type="button" variant="outline" onClick={() => onChange({ aiCropPosition: { x: 0.5, y: 0.5 } })}>{t("workflowMedia.timeline.centerFrame")}</Button>
    </div>
  );
}

function SceneInspector({
  scene,
  sceneNumber,
  sceneIndex,
  image,
  config,
  endpoint,
  onReset,
  onChange,
}: {
  scene: TimelineScene;
  sceneNumber: number;
  sceneIndex: number;
  image?: MockupAsset;
  config: GenerateVideoConfig;
  endpoint: SceneTransformEndpoint;
  onReset: () => void;
  onChange: (changes: Partial<TimelineScene>) => void;
}) {
  const { t } = useTranslation("common");
  const [ratioWidth, ratioHeight] = aspectForFormat(config.outputFormat);
  const aspectRatio = ratioWidth / ratioHeight;
  const baseCrop =
    scene.standardBaseCrop ?? (image ? defaultBaseCrop(image, aspectRatio) : FULL_REGION);
  const startFrame = image
    ? getStandardFrame(scene, image, sceneIndex, 0, config, aspectRatio)
    : {
        crop: scene.standardStartCrop ?? baseCrop,
        scale: scene.standardStartScale ?? 1,
        rotation: scene.standardStartRotation ?? 0,
      };
  const endFrame = image
    ? getStandardFrame(scene, image, sceneIndex, 1, config, aspectRatio)
    : {
        crop: scene.standardEndCrop ?? baseCrop,
        scale: scene.standardEndScale ?? 1,
        rotation: scene.standardEndRotation ?? 0,
      };
  const motion = resolveStandardMotion(scene, sceneIndex, config);
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <Title icon={<SlidersHorizontal />} name={t("workflowConfig.motion.transform")} description={t("workflowMedia.timeline.sceneLabel", { scene: sceneNumber })} />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground hover:text-foreground size-9 shrink-0"
          onClick={onReset}
          aria-label={t("workflowMedia.timeline.resetTransform")}
          title={t("workflowMedia.timeline.resetTransform")}
        >
          <RotateCcw className="size-4" />
        </Button>
      </div>
      <label className="text-muted-foreground block space-y-2 text-sm font-medium">
        <span>{t("workflowConfig.motion.cameraMovement")}</span>
        <Select
          value={motion}
          onValueChange={(value) =>
            onChange(
              value === "custom"
                ? { standardMotionPreset: value as SceneMotion }
                : {
                    standardMotionPreset: value as SceneMotion,
                    standardBaseCrop: null,
                    standardStartCrop: null,
                    standardEndCrop: null,
                    standardStartScale: null,
                    standardEndScale: null,
                    standardStartRotation: null,
                    standardEndRotation: null,
                  }
            )
          }
        >
          <SelectTrigger className="border-input bg-background text-foreground h-11 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STANDARD_MOTION_OPTIONS.map(([value, label, labelKey]) => (
              <SelectItem key={value} value={value}>
                {t(labelKey, { defaultValue: label })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      {(["start", "end"] as const).map((frame) => {
        const fields =
          frame === "start"
            ? ({
                scale: "standardStartScale",
                rotation: "standardStartRotation",
                crop: "standardStartCrop",
              } as const)
            : ({
                scale: "standardEndScale",
                rotation: "standardEndRotation",
                crop: "standardEndCrop",
              } as const);
        const endpointFrame = frame === "start" ? startFrame : endFrame;
        const frameName = t(`workflowMedia.timeline.frameNames.${frame}`);
        const frameCrop = scene[fields.crop] ?? endpointFrame.crop;
        const scale = scene[fields.scale] ?? endpointFrame.scale;
        const rotation = scene[fields.rotation] ?? endpointFrame.rotation;
        const position = cropPosition(baseCrop, frameCrop, scale);
        const changeFrame = (changes: Partial<TimelineScene>) =>
          onChange({
            standardMotionPreset: "custom",
            standardBaseCrop: baseCrop,
            standardStartCrop: startFrame.crop,
            standardEndCrop: endFrame.crop,
            standardStartScale: startFrame.scale,
            standardEndScale: endFrame.scale,
            standardStartRotation: startFrame.rotation,
            standardEndRotation: endFrame.rotation,
            ...changes,
          });
        const setPosition = (axis: "x" | "y", value: number) =>
          changeFrame({
            [fields.crop]: positionedCrop(
              baseCrop,
              frameCrop,
              scale,
              axis === "x" ? value : position.x,
              axis === "y" ? value : position.y
            ),
          });
        return (
          <section
            key={frame}
            className={`border-border bg-muted/30 space-y-4 rounded-xl border p-4 transition-shadow ${endpoint === frame ? "ring-primary/35 ring-2" : ""}`}
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-foreground flex items-center text-sm font-semibold">
                {t(`workflowConfig.motion.frames.${frame}`)}
                {endpoint === frame && (
                  <span className="bg-primary/10 text-primary ml-2 rounded-full px-2 py-0.5 text-[10px]">
                    {t("workflowConfig.motion.editing")}
                  </span>
                )}
              </h3>
              <span className="bg-background text-muted-foreground rounded-md border px-2 py-1 text-[11px] font-medium tabular-nums">
                {frame === "start" ? "00:00" : `${scene.durationSeconds.toFixed(2)}s`}
              </span>
            </div>
            <label className="text-muted-foreground grid grid-cols-[3.5rem_minmax(0,1fr)_4rem] items-center gap-2 text-xs">
              <span>{t("workflowConfig.motion.scale")}</span>
              <input
                type="range"
                min="0.01"
                max="5"
                step="0.01"
                value={scale}
                aria-label={t("workflowMedia.timeline.frameScaleAria", { frame: frameName })}
                onChange={(event) => changeFrame({ [fields.scale]: Number(event.target.value) })}
                className="accent-primary h-8 min-w-0 cursor-pointer"
              />
              <ScalePercentageInput
                percentage={scale * 100}
                disabled={false}
                ariaLabel={t("workflowMedia.timeline.frameScalePercentageAria", { frame: frameName })}
                onChange={(percentage) =>
                  changeFrame({ [fields.scale]: Math.min(5, Math.max(0.01, percentage / 100)) })
                }
              />
            </label>
            <div className="text-muted-foreground grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-2 text-xs">
              <span>{t("workflowConfig.motion.rotation")}</span>
              <div className="flex items-center gap-1.5">
                <div className="relative w-28">
                  <input
                    type="number"
                    min={-9999}
                    max={9999}
                    step="0.5"
                    value={rotation}
                    aria-label={t("workflowMedia.timeline.frameRotationAria", { frame: frameName })}
                    onChange={(event) =>
                      changeFrame({ [fields.rotation]: Number(event.target.value) })
                    }
                    className="border-input bg-background text-foreground focus-visible:border-ring focus-visible:ring-ring/20 h-9 w-full appearance-none rounded-md border py-1 pr-7 pl-2 text-sm tabular-nums outline-none focus-visible:ring-2 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <span className="text-muted-foreground pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs">
                    °
                  </span>
                </div>
                <NumberStepperControls
                  value={rotation}
                  min={-9999}
                  max={9999}
                  step={1}
                  disabled={false}
                  ariaLabel={t("workflowMedia.timeline.frameRotationAria", { frame: frameName })}
                  onChange={(value) => changeFrame({ [fields.rotation]: value })}
                />
                <RotationDial
                  value={rotation}
                  min={-9999}
                  max={9999}
                  step={0.5}
                  disabled={false}
                  ariaLabel={t("workflowMedia.timeline.frameRotationDialAria", { frame: frameName })}
                  onChange={(value) => changeFrame({ [fields.rotation]: value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {(["x", "y"] as const).map((axis) => (
                <label
                  key={axis}
                  className="text-muted-foreground block space-y-1.5 text-xs font-medium"
                >
                  <span>{axis === "x" ? t("workflowConfig.motion.xPosition") : t("workflowConfig.motion.yPosition")}</span>
                  <NumberInputWithSteppers
                    value={position[axis]}
                    min={-100}
                    max={200}
                    disabled={false}
                    ariaLabel={t("workflowMedia.timeline.framePositionAria", { frame: frameName, axis: axis.toUpperCase() })}
                    onChange={(value) => setPosition(axis, value)}
                  />
                </label>
              ))}
            </div>
            <label className="text-muted-foreground block space-y-1.5 text-[11px] font-medium">
              <span>{t("workflowConfig.motion.positionAnchor")}</span>
              <Select
                value={cropAnchor(baseCrop, frameCrop, scale)}
                onValueChange={(anchor) => {
                  const point = anchorPosition(
                    anchor as "center" | "left" | "right" | "top" | "bottom"
                  );
                  changeFrame({
                    [fields.crop]: positionedCrop(baseCrop, frameCrop, scale, point.x, point.y),
                  });
                }}
              >
                <SelectTrigger className="w-fit">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(["center", "left", "right", "top", "bottom"] as const).map((anchor) => (
                    <SelectItem key={anchor} value={anchor}>
                      {t(`workflowConfig.motion.anchors.${anchor}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
          </section>
        );
      })}
    </div>
  );
}
function Title({
  icon,
  name,
  description,
}: {
  icon: React.ReactNode;
  name: string;
  description: string;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="bg-primary/10 text-primary grid size-8 place-items-center rounded-lg [&_svg]:size-4">
        {icon}
      </span>
      <div>
        <h2 className="text-foreground text-base font-semibold">{name}</h2>
        <p className="text-muted-foreground mt-0.5 text-xs">{description}</p>
      </div>
    </div>
  );
}
function NumberField({
  label,
  value,
  onChange,
  min,
  step = 1,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  step?: number;
}) {
  return (
    <label className="block space-y-2 text-sm font-medium">
      {label}
      <input
        type="number"
        min={min}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(event) => onChange(Number(event.target.value))}
        className="border-input bg-background h-10 w-full rounded-lg border px-3 text-sm font-normal"
      />
    </label>
  );
}
function Range({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block space-y-2 text-sm font-medium">
      <span className="flex justify-between">
        <span>{label}</span>
        <span className="text-muted-foreground text-xs font-normal tabular-nums">{display}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="accent-primary w-full"
      />
    </label>
  );
}
/** A colour of a text, as the `#RRGGBB` the composition and the server take. */
function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="block space-y-2 text-sm font-medium">
      <span className="block">{label}</span>
      <span className="border-input bg-background flex h-10 items-center gap-2 rounded-lg border px-2">
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          className="size-7 shrink-0 cursor-pointer rounded-md border-0 bg-transparent p-0"
        />
        <span className="text-muted-foreground font-mono text-xs uppercase">{value}</span>
      </span>
    </label>
  );
}
function OverlayInspector({
  overlay,
  onChange,
  onDelete,
}: {
  overlay: VideoOverlay;
  onChange: (changes: Partial<VideoOverlay>) => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div className="space-y-5">
      <Title
        icon={<Type />}
        name={t("workflowMedia.timeline.tools.text")}
        description={t("workflowMedia.timeline.overlay.description")}
      />
      <label className="block space-y-2 text-sm font-medium">
        {t("workflowMedia.timeline.overlay.text")}
        <textarea
          value={overlay.text}
          maxLength={overlay.type === "cta" ? 40 : 120}
          onChange={(event) => onChange({ text: event.target.value })}
          className="border-input bg-background focus-visible:ring-ring min-h-24 w-full rounded-lg border p-3 text-sm font-normal outline-none focus-visible:ring-2"
        />
      </label>
      <label className="block space-y-2 text-sm font-medium">
        {t("workflowMedia.timeline.overlay.animation")}
        <Select
          value={overlay.animation ?? "fade"}
          onValueChange={(value) => onChange({ animation: value as VideoOverlay["animation"] })}
        >
          <SelectTrigger className="border-input bg-background text-foreground h-10 w-full font-normal">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TEXT_ANIMATIONS.map((animation) => (
              <SelectItem key={animation} value={animation}>
                {t(`workflowMedia.timeline.textAnimations.${animation}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <ColorField
          label={t("workflowMedia.timeline.overlay.textColor")}
          value={overlay.textColor}
          onChange={(textColor) => onChange({ textColor })}
        />
        <ColorField
          label={
            overlay.animation === "highlight"
              ? t("workflowMedia.timeline.overlay.markerColor")
              : t("workflowMedia.timeline.overlay.backgroundColor")
          }
          value={overlay.backgroundColor}
          onChange={(backgroundColor) => onChange({ backgroundColor })}
        />
      </div>
      <Range
        label={t("workflowMedia.timeline.overlay.size")}
        value={Math.round(overlay.fontScale * 1000)}
        min={20}
        max={200}
        step={5}
        display={`${Math.round(overlay.fontScale * 1000) / 10}%`}
        onChange={(value) => onChange({ fontScale: value / 1000 })}
      />
      <div className="grid grid-cols-2 gap-3">
        <NumberField
          label={t("workflowConfig.motion.xPosition")}
          value={overlay.x}
          step={0.01}
          onChange={(value) => onChange({ x: value })}
        />
        <NumberField
          label={t("workflowConfig.motion.yPosition")}
          value={overlay.y}
          step={0.01}
          onChange={(value) => onChange({ y: value })}
        />
      </div>
      <label className="block space-y-2 text-sm font-medium">
        {t("workflowMedia.timeline.overlay.style")}
        <Select
          value={overlay.preset}
          onValueChange={(value) => onChange({ preset: value as VideoOverlay["preset"] })}
        >
          <SelectTrigger className="border-input bg-background text-foreground h-10 w-full font-normal">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OVERLAY_PRESETS.map((preset) => (
              <SelectItem key={preset} value={preset}>
                {t(`workflowMedia.timeline.overlay.presets.${preset}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <Button type="button" variant="destructive" size="sm" onClick={onDelete}>
        <Trash2 />
        {t("workflowMedia.timeline.overlay.delete")}
      </Button>
    </div>
  );
}
function MusicPicker({
  tracks,
  edit,
  preparation,
  onChange,
  onRetry,
}: {
  tracks: Awaited<ReturnType<typeof listMusicTracks>>;
  edit: VideoEditConfig;
  preparation: MusicPreparation;
  onChange: (recipe: (value: VideoEditConfig) => VideoEditConfig) => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation("common");
  const music = edit.music;
  const selectTrack = (trackId: string | null) =>
    onChange((value) => ({
      ...value,
      music: trackId
        ? {
            trackId,
            startFrame: 0,
            sourceOffsetFrames: 0,
            volume: 0.25,
            fadeInFrames: 15,
            fadeOutFrames: 15,
            loop: false,
            muted: false,
          }
        : null,
    }));
  return (
    <div className="space-y-3">
      <label className="hidden">
        {t("workflowMedia.timeline.music.track")}
        <select
          value={music?.trackId ?? ""}
          onChange={(event) =>
            onChange((value) => ({
              ...value,
              music: event.target.value
                ? {
                    trackId: event.target.value,
                    startFrame: 0,
                    sourceOffsetFrames: 0,
                    volume: 0.25,
                    fadeInFrames: 15,
                    fadeOutFrames: 15,
                    loop: false,
                    muted: false,
                  }
                : null,
            }))
          }
          className="border-input bg-background h-10 w-full rounded-lg border px-3 text-sm font-normal"
        >
          <option value="">{t("workflowMedia.timeline.music.noMusic")}</option>
          {tracks.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} — {item.artistName}
            </option>
          ))}
        </select>
      </label>
      {music && preparation.status !== "idle" && (
        <div
          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${preparation.status === "error" ? "border-destructive/40 bg-destructive/5 text-destructive" : "border-primary/20 bg-primary/5 text-muted-foreground"}`}
          role={preparation.status === "error" ? "alert" : "status"}
        >
          {preparation.status === "loading" ? (
            <Loader2 className="text-primary size-3.5 shrink-0 animate-spin" aria-hidden="true" />
          ) : preparation.status === "ready" ? (
            <Check className="text-primary size-3.5 shrink-0" aria-hidden="true" />
          ) : null}
          <span className="min-w-0 flex-1">
            {preparation.status === "loading"
              ? t("workflowMedia.timeline.music.preparingSync", { name: preparation.trackName })
              : preparation.status === "ready"
                ? t("workflowMedia.timeline.music.ready", { name: preparation.trackName })
                : t("workflowMedia.timeline.music.loadFailed", { name: preparation.trackName })}
          </span>
          {preparation.status === "error" && (
            <Button type="button" size="sm" variant="outline" className="h-7 shrink-0" onClick={onRetry}>
              {t("workflowMedia.timeline.music.retry")}
            </Button>
          )}
        </div>
      )}
      <div className="grid gap-2" role="list" aria-label={t("workflowMedia.timeline.music.library")}>
        <button
          type="button"
          onClick={() => selectTrack(null)}
          aria-pressed={!music}
          className={`border-input focus-visible:ring-primary flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-dashed px-3 py-2 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none ${!music ? "border-primary bg-primary/10 text-foreground" : "bg-background text-muted-foreground hover:border-primary/40 hover:bg-muted/50"}`}
        >
          <span className="bg-muted text-muted-foreground grid size-7 shrink-0 place-items-center rounded-md">
            <Music2 className="size-3.5" />
          </span>
          <span className="min-w-0 flex-1 font-medium">{t("workflowMedia.timeline.music.noMusic")}</span>
          {!music && <Check className="text-primary size-4 shrink-0" aria-hidden="true" />}
        </button>
        {tracks.map((item) => {
          const selected = music?.trackId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => (selected ? onRetry() : selectTrack(item.id))}
              aria-pressed={selected}
              className={`group border-input focus-visible:ring-primary flex min-h-[4.5rem] w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none ${selected ? "border-primary bg-primary/10 text-foreground shadow-sm" : "bg-background hover:border-primary/40 hover:bg-muted/50"}`}
            >
              <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${selected ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary group-hover:bg-primary/15"}`}>
                <Music2 className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold tracking-tight">{item.name}</span>
                <span className="text-muted-foreground mt-0.5 block truncate text-xs">{item.artistName}</span>
                <span className="text-muted-foreground mt-1 block text-[11px] font-medium">
                  {item.genre} · {item.mood} · {item.durationSeconds}s
                </span>
              </span>
              {selected && preparation.status === "loading" ? (
                <Loader2 className="text-primary size-4 shrink-0 animate-spin" aria-label={t("workflowMedia.timeline.preparingMusic")} />
              ) : selected ? (
                <Check className="text-primary size-4 shrink-0" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
        {!tracks.length && (
          <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm leading-6">
            {t("workflowMedia.timeline.music.noTracks")}
          </p>
        )}
      </div>
    </div>
  );
}

function MusicInspector({
  edit,
  preparation,
  onChange,
  onRetry,
}: {
  edit: VideoEditConfig;
  preparation: MusicPreparation;
  onChange: (recipe: (value: VideoEditConfig) => VideoEditConfig) => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation("common");
  const music = edit.music;
  return (
    <div className="space-y-5">
      <Title icon={<Music2 />} name={t("workflowMedia.timeline.music.settings")} description={t("workflowMedia.timeline.music.settingsDescription")} />
      {music ? (
        <>
          {preparation.status === "loading" && (
            <p className="text-muted-foreground border-primary/20 bg-primary/5 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs" role="status">
              <Loader2 className="text-primary size-3.5 animate-spin" aria-hidden="true" />
              {t("workflowMedia.timeline.music.preparingUnlock", { name: preparation.trackName })}
            </p>
          )}
          {preparation.status === "error" && (
            <div className="border-destructive/40 bg-destructive/5 text-destructive flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs" role="alert">
              <span>{t("workflowMedia.timeline.music.prepareFailed", { name: preparation.trackName })}</span>
              <Button type="button" size="sm" variant="outline" className="h-7 shrink-0" onClick={onRetry}>
                {t("workflowMedia.timeline.music.retry")}
              </Button>
            </div>
          )}
          <Range
            label={t("workflowMedia.timeline.music.volume")}
            value={music.volume}
            min={0}
            max={1}
            step={0.05}
            display={`${Math.round(music.volume * 100)}%`}
            onChange={(value) =>
              onChange((current) => ({ ...current, music: { ...music, volume: value } }))
            }
          />
          <div className="grid grid-cols-2 gap-3">
            <NumberField
              label={t("workflowMedia.timeline.music.start")}
              value={music.startFrame / FPS}
              min={0}
              step={0.1}
              onChange={(value) =>
                onChange((current) => ({
                  ...current,
                  music: { ...music, startFrame: Math.round(value * FPS) },
                }))
              }
            />
            <NumberField
              label={t("workflowMedia.timeline.music.sourceOffset")}
              value={music.sourceOffsetFrames / FPS}
              min={0}
              step={0.1}
              onChange={(value) =>
                onChange((current) => ({
                  ...current,
                  music: { ...music, sourceOffsetFrames: Math.round(value * FPS) },
                }))
              }
            />
          </div>
          <label className="flex items-center justify-between rounded-lg border p-3 text-sm font-medium">
            <span>{t("workflowMedia.timeline.music.loop")}</span>
            <input
              type="checkbox"
              checked={music.loop}
              onChange={(event) =>
                onChange((current) => ({
                  ...current,
                  music: { ...music, loop: event.target.checked },
                }))
              }
            />
          </label>
        </>
      ) : (
        <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm leading-6">
          {t("workflowMedia.timeline.music.chooseTrack")}
        </p>
      )}
    </div>
  );
}
function TransitionPreviewArtwork({ variant }: { variant: "from" | "to" }) {
  if (variant === "from") {
    return (
      <svg viewBox="0 0 160 200" className="size-full" preserveAspectRatio="xMidYMid slice">
        <rect width="160" height="200" fill="#EEE8DE" />
        <rect x="14" y="14" width="132" height="172" rx="12" fill="#F9F6F0" />
        <path d="M42 62 59 46h42l17 16-11 25-11-8v76H64V79l-11 8Z" fill="#C98655" />
        <path d="M67 89h26v29H67z" fill="#F2D3B9" opacity=".9" />
        <circle cx="36" cy="36" r="9" fill="#D9B696" />
        <text x="123" y="40" fill="#8D6546" fontSize="13" fontFamily="system-ui" fontWeight="700">
          01
        </text>
        <path d="M35 169h90" stroke="#D7CFC2" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 160 200" className="size-full" preserveAspectRatio="xMidYMid slice">
      <rect width="160" height="200" fill="#1F3146" />
      <rect x="14" y="14" width="132" height="172" rx="12" fill="#29435D" />
      <circle cx="108" cy="81" r="38" fill="#F2B05E" />
      <path d="M47 141c18-28 40-43 67-43 17 0 29 5 40 13v45H31Z" fill="#5BA9A6" />
      <path d="m49 125 14-20 14 17 14-28 17 31 12-12 15 20" fill="none" stroke="#D9F0E9" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="36" cy="36" r="9" fill="#79C5BF" />
      <text x="123" y="40" fill="#D9F0E9" fontSize="13" fontFamily="system-ui" fontWeight="700">
        02
      </text>
      <path d="M35 169h90" stroke="#46647A" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function TransitionPreview({ effect }: { effect: VideoTransition }) {
  const [progress, setProgress] = useState(0);
  const animationRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const transitionFrames = 30;
  const frame = Math.min(transitionFrames - 1, Math.round(progress * (transitionFrames - 1)));
  const incoming = getTransitionFrameStyle(effect, frame, transitionFrames, "incoming");
  const outgoing = getTransitionFrameStyle(effect, frame, transitionFrames, "outgoing");
  const isCut = effect === "none" || effect === "cut";
  const isFlash = effect === "flash";
  const isBlur = effect === "blur";
  const flashOpacity = incoming.flashOpacity;

  const cancelPreview = () => {
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
  };
  const stopPreview = () => {
    cancelPreview();
    setProgress(0);
  };
  const startPreview = () => {
    cancelPreview();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setProgress(0.55);
      return;
    }
    startedAtRef.current = performance.now();
    const tick = (now: number) => {
      const cycle = (now - startedAtRef.current) % 1400;
      setProgress(Math.min(1, cycle / 900));
      animationRef.current = requestAnimationFrame(tick);
    };
    animationRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => cancelPreview(), []);

  const imageStyle = (style: ReturnType<typeof getTransitionFrameStyle>): CSSProperties => ({
    opacity: style.opacity,
    transform: style.transform,
    clipPath: style.clipPath as CSSProperties["clipPath"],
    filter: style.filter,
    transformOrigin: "center",
    willChange: "transform, opacity, filter, clip-path",
  });
  const blurOutgoingStyle: CSSProperties = {
    opacity: 1 - progress * 0.7,
    transform: `scale(${1 + progress * 0.06})`,
    filter: `blur(${progress * 14}px)`,
    transformOrigin: "center",
    willChange: "transform, opacity, filter",
  };
  const blurIncomingStyle: CSSProperties = {
    opacity: progress,
    transform: `scale(${1.1 - progress * 0.1})`,
    filter: `blur(${(1 - progress) * 18}px)`,
    transformOrigin: "center",
    willChange: "transform, opacity, filter",
  };

  return (
    <span
      aria-hidden="true"
      onMouseEnter={startPreview}
      onMouseLeave={stopPreview}
      className="bg-muted relative block size-full overflow-hidden"
    >
      <span
        className="absolute inset-0"
        style={
          isCut
            ? { opacity: progress < 0.5 ? 1 : 0 }
            : isFlash
              ? { opacity: 1 - progress }
              : isBlur
                ? blurOutgoingStyle
            : imageStyle({ ...outgoing, flashOpacity: 0 })
        }
      >
        <TransitionPreviewArtwork variant="from" />
      </span>
      <span
        className="absolute inset-0"
        style={
          isCut
            ? { opacity: progress < 0.5 ? 0 : 1 }
            : isFlash
              ? { opacity: progress }
              : isBlur
                ? blurIncomingStyle
            : imageStyle({ ...incoming, flashOpacity: 0 })
        }
      >
        <TransitionPreviewArtwork variant="to" />
      </span>
      {!isCut && flashOpacity > 0 && (
        <span
          className="bg-card absolute inset-0"
          style={{ opacity: flashOpacity }}
        />
      )}
      <span className="pointer-events-none absolute inset-0 ring-1 ring-black/10 ring-inset" />
    </span>
  );
}

function TransitionPicker({
  scene,
  sceneNumber,
  onChange,
}: {
  scene: TimelineScene;
  sceneNumber: number;
  onChange: (changes: Partial<TimelineScene>) => void;
}) {
  const { t } = useTranslation("common");
  const effect = scene.transitionIn ?? "none";
  return (
    <div>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label={t("workflowMedia.timeline.transitionEffects", { scene: sceneNumber })}>
          {TRANSITIONS.map((item) => {
            const selected = effect === item.value;
            const label = t(`workflowMedia.timeline.transitionNames.${item.value}`, { defaultValue: item.label });
            return (
              <button
                key={item.value}
                type="button"
                draggable
                aria-pressed={selected}
                onClick={() => onChange({ transitionIn: item.value })}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "copy";
                  event.dataTransfer.setData(TRANSITION_DRAG_TYPE, item.value);
                  event.dataTransfer.setData("text/plain", item.value);
                }}
                title={t("workflowMedia.timeline.transitionTileTitle", { label })}
                className={`group focus-visible:ring-primary relative aspect-[4/5] min-w-0 cursor-grab overflow-hidden rounded-xl border text-left shadow-sm transition-[border-color,box-shadow] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:cursor-grabbing ${
                  selected
                    ? "border-primary ring-primary/30 ring-2"
                    : "border-border bg-background hover:border-primary/50 hover:shadow-md"
                }`}
              >
                <TransitionPreview effect={item.value} />
                <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-2 pt-8 pb-2 text-white">
                  <span className="block truncate text-xs font-semibold">{label}</span>
                </span>
                {selected && (
                  <span className="bg-primary text-primary-foreground pointer-events-none absolute top-2 right-2 grid size-6 place-items-center rounded-full shadow-sm">
                    <Check aria-hidden="true" className="size-3.5" />
                  </span>
                )}
                <span className="pointer-events-none absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm">
                  <GripVertical aria-hidden="true" className="size-3.5" />
                </span>
              </button>
            );
          })}
      </div>
    </div>
  );
}

function TransitionInspector({
  scene,
  sceneNumber,
  onChange,
}: {
  scene: TimelineScene;
  sceneNumber: number;
  onChange: (changes: Partial<TimelineScene>) => void;
}) {
  const effect = scene.transitionIn ?? "none";
  const { t } = useTranslation("common");
  const frames = effect === "none" || effect === "cut" ? 0 : (scene.transitionDurationFrames ?? 12);
  return (
    <div className="space-y-5">
      <Title
        icon={<Zap />}
        name={t("workflowMedia.timeline.transitionSettings")}
        description={t("workflowMedia.timeline.sceneBoundary", { scene: sceneNumber })}
      />
      {effect !== "none" && effect !== "cut" ? (
        <Range
          label={t("workflowMedia.timeline.duration")}
          value={frames}
          min={1}
          max={30}
          step={1}
          display={seconds(frames)}
          onChange={(value) => onChange({ transitionDurationFrames: value })}
        />
      ) : (
        <p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm leading-6">
          {t("workflowMedia.timeline.noTransition")}
        </p>
      )}
    </div>
  );
}
function Timeline({
  scenes,
  assets,
  sceneVideos,
  edit,
  musicTrackName,
  totalFrames,
  playhead,
  selection,
  onSeek,
  onSelect,
  onBeginSceneTrim,
  onChangeSceneTrim,
  onChangeTransition,
  onBeginTextTiming,
  onChangeTextTiming,
}: {
  scenes: TimelineScene[];
  assets: MockupAsset[];
  sceneVideos: AiSceneVideo[];
  edit: VideoEditConfig;
  musicTrackName: string | null;
  totalFrames: number;
  playhead: number;
  selection: Selection;
  onSeek: (frame: number) => void;
  onSelect: (value: Selection) => void;
  onBeginSceneTrim: () => void;
  onChangeSceneTrim: (sceneIndex: number, changes: Partial<TimelineScene>) => void;
  onChangeTransition: (sceneIndex: number, transition: VideoTransition) => void;
  onBeginTextTiming: () => void;
  onChangeTextTiming: (id: string, timing: Pick<VideoOverlay, "startFrame" | "endFrame">) => void;
}) {
  const { t } = useTranslation("common");
  const trimGesture = useRef<{
    pointerId: number;
    sceneIndex: number;
    edge: "start" | "end";
    startX: number;
    sceneWidth: number;
    sceneFrames: number;
    sourceFrames: number;
    minimumFrames: number;
    trimStartFrames: number;
    trimEndFrames: number;
    pendingTrimStartFrames: number;
    pendingTrimEndFrames: number;
    lastMovementFrames: number;
    dragged: boolean;
    changed: boolean;
  } | null>(null);
  const suppressEndpointClick = useRef(false);
  const playheadDragPointer = useRef<number | null>(null);
  const timelineSurfaceRef = useRef<HTMLDivElement>(null);
  const [pendingTrim, setPendingTrim] = useState<{
    sceneIndex: number;
    edge: "start" | "end";
    trimStartFrames: number;
    trimEndFrames: number;
  } | null>(null);
  const [dragOverBoundary, setDragOverBoundary] = useState<number | null>(null);
  useEffect(() => {
    const clearDragTarget = () => setDragOverBoundary(null);
    window.addEventListener("dragend", clearDragTarget);
    window.addEventListener("drop", clearDragTarget);
    return () => {
      window.removeEventListener("dragend", clearDragTarget);
      window.removeEventListener("drop", clearDragTarget);
    };
  }, []);
  const maxFrame = Math.max(0, totalFrames - 1);
  const currentFrame = Math.min(playhead, maxFrame);
  const playheadPercent = (currentFrame / Math.max(1, maxFrame)) * 100;
  const durationSeconds = Math.max(1, Math.ceil(totalFrames / FPS));
  const labelStepSeconds = Math.max(2, Math.ceil(durationSeconds / 6));
  const rulerTicks = Array.from({ length: Math.ceil(maxFrame / (FPS / 2)) + 1 }, (_, index) => {
    const frame = Math.min(maxFrame, index * (FPS / 2));
    const wholeSecond = frame % FPS === 0;
    const seconds = Math.floor(frame / FPS);
    const labeled = wholeSecond && seconds % labelStepSeconds === 0;
    return { frame, label: labeled ? timecode(frame) : null, major: wholeSecond };
  });
  const scenePlaybackStarts: number[] = [];
  let playbackOffset = 0;
  scenes.forEach((scene) => {
    scenePlaybackStarts.push(playbackOffset);
    playbackOffset += sceneFrames(scene);
  });
  const selectSceneFrame = (sceneIndex: number, endpoint: "start" | "end" = "start") => {
    const scene = scenes[sceneIndex];
    if (!scene) return;
    const frame =
      scenePlaybackStarts[sceneIndex]! +
      (endpoint === "end"
        ? sceneFrames(scene) - 1
        : 0);
    onSeek(Math.min(maxFrame, Math.max(0, frame)));
    onSelect({ kind: "scene", sceneIndex });
  };
  // Selecting a scene must also move the preview to it. Without seeking, the inspector
  // would show the selected scene while the player still rendered the previous playhead.
  const selectScene = (sceneIndex: number) => selectSceneFrame(sceneIndex);
  const resolveTrim = (
    edge: "start" | "end",
    sourceFrames: number,
    minimumFrames: number,
    trimStartFrames: number,
    trimEndFrames: number,
    movementFrames: number
  ) => {
    const maximumTrim = sourceFrames - minimumFrames;
    const nextTrimStart =
      edge === "start"
        ? clamp(trimStartFrames + movementFrames, 0, maximumTrim - trimEndFrames)
        : trimStartFrames;
    const nextTrimEnd =
      edge === "end"
        ? clamp(trimEndFrames - movementFrames, 0, maximumTrim - trimStartFrames)
        : trimEndFrames;
    return {
      trimStartFrames: nextTrimStart,
      trimEndFrames: nextTrimEnd,
      changed: nextTrimStart !== trimStartFrames || nextTrimEnd !== trimEndFrames,
    };
  };
  const applyTrim = (
    sceneIndex: number,
    edge: "start" | "end",
    sourceFrames: number,
    minimumFrames: number,
    trimStartFrames: number,
    trimEndFrames: number,
    movementFrames: number,
    beforeChange?: () => void
  ) => {
    const next = resolveTrim(
      edge,
      sourceFrames,
      minimumFrames,
      trimStartFrames,
      trimEndFrames,
      movementFrames
    );
    if (!next.changed) return false;
    beforeChange?.();
    onChangeSceneTrim(sceneIndex, next);
    return true;
  };
  const beginSceneTrim = (
    event: PointerEvent<HTMLButtonElement>,
    sceneIndex: number,
    edge: "start" | "end"
  ) => {
    const scene = scenes[sceneIndex];
    if (!scene || event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const sceneElement = event.currentTarget.closest<HTMLElement>("[data-timeline-scene]");
    const bounds = sceneElement?.getBoundingClientRect();
    const trim = sceneTrim(scene);
    trimGesture.current = {
      pointerId: event.pointerId,
      sceneIndex,
      edge,
      startX: event.clientX,
      sceneWidth: Math.max(1, bounds?.width ?? 1),
      sceneFrames: sceneFrames(scene),
      ...trim,
      pendingTrimStartFrames: trim.trimStartFrames,
      pendingTrimEndFrames: trim.trimEndFrames,
      lastMovementFrames: 0,
      dragged: false,
      changed: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelect({ kind: "scene", sceneIndex });
  };
  const moveSceneTrim = (event: PointerEvent<HTMLButtonElement>) => {
    const gesture = trimGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const movementPixels = event.clientX - gesture.startX;
    if (!gesture.changed && Math.abs(movementPixels) < 3) return;
    gesture.dragged = true;
    const movementFrames = Math.round((movementPixels / gesture.sceneWidth) * gesture.sceneFrames);
    if (movementFrames === gesture.lastMovementFrames) return;
    const next = resolveTrim(
      gesture.edge,
      gesture.sourceFrames,
      gesture.minimumFrames,
      gesture.trimStartFrames,
      gesture.trimEndFrames,
      movementFrames
    );
    gesture.lastMovementFrames = movementFrames;
    gesture.changed = next.changed;
    gesture.pendingTrimStartFrames = next.trimStartFrames;
    gesture.pendingTrimEndFrames = next.trimEndFrames;
    setPendingTrim({
      sceneIndex: gesture.sceneIndex,
      edge: gesture.edge,
      trimStartFrames: next.trimStartFrames,
      trimEndFrames: next.trimEndFrames,
    });
  };
  const finishSceneTrim = (event: PointerEvent<HTMLButtonElement>) => {
    const gesture = trimGesture.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    trimGesture.current = null;
    setPendingTrim(null);
    suppressEndpointClick.current = true;
    if (gesture.changed) {
      onBeginSceneTrim();
      onChangeSceneTrim(gesture.sceneIndex, {
        trimStartFrames: gesture.pendingTrimStartFrames,
        trimEndFrames: gesture.pendingTrimEndFrames,
      });
    } else if (!gesture.dragged) {
      selectSceneFrame(gesture.sceneIndex, gesture.edge);
    }
  };
  const cancelSceneTrim = (event: PointerEvent<HTMLButtonElement>) => {
    if (trimGesture.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    trimGesture.current = null;
    setPendingTrim(null);
  };
  const nudgeSceneTrim = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    sceneIndex: number,
    edge: "start" | "end"
  ) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    const scene = scenes[sceneIndex];
    if (!scene) return;
    event.preventDefault();
    const trim = sceneTrim(scene);
    const movementFrames =
      (event.key === "ArrowRight" ? 1 : -1) * (event.shiftKey ? FPS : 1);
    applyTrim(
      sceneIndex,
      edge,
      trim.sourceFrames,
      trim.minimumFrames,
      trim.trimStartFrames,
      trim.trimEndFrames,
      movementFrames,
      onBeginSceneTrim
    );
    onSelect({ kind: "scene", sceneIndex });
  };
  const seekFromPlayheadPointer = (event: PointerEvent<HTMLButtonElement>) => {
    const bounds = timelineSurfaceRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
    onSeek(Math.round(ratio * maxFrame));
  };
  const beginPlayheadDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    playheadDragPointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    seekFromPlayheadPointer(event);
  };
  const movePlayheadDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    if (playheadDragPointer.current !== event.pointerId) return;
    seekFromPlayheadPointer(event);
  };
  const endPlayheadDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    if (playheadDragPointer.current === event.pointerId) playheadDragPointer.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  };
  return (
    <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2">
      <div className="grid grid-rows-[1.5rem_3.5rem_2rem_2rem] gap-2">
        <span aria-hidden="true" />
        <span className="text-muted-foreground flex items-center text-xs font-medium">{t("workflowMedia.timeline.tracks.scenes")}</span>
        <span className="text-muted-foreground flex items-center text-xs font-medium">{t("workflowMedia.timeline.tracks.text")}</span>
        <span className="text-muted-foreground flex items-center text-xs font-medium">{t("workflowMedia.timeline.tracks.music")}</span>
      </div>
      <div className="relative min-w-0">
        <div className="space-y-2">
          <div
            className="border-border relative h-6 overflow-hidden border-b"
            aria-label={t("workflowMedia.timeline.ruler")}
          >
            {rulerTicks.map((tick, index) => (
              <span
                key={tick.frame}
                style={{ left: `${(tick.frame / Math.max(1, maxFrame)) * 100}%` }}
                className="absolute top-0 bottom-0"
              >
                {tick.label && (
                  <span
                    className={`text-foreground absolute top-0 text-[10px] font-semibold whitespace-nowrap tabular-nums ${index === 0 ? "left-0" : index === rulerTicks.length - 1 ? "right-0" : "-translate-x-1/2"}`}
                  >
                    {tick.label}
                  </span>
                )}
                <span
                  className={`absolute bottom-0 left-0 w-px ${tick.major ? "bg-primary/80 h-2" : "bg-foreground/40 h-1.5"}`}
                />
              </span>
            ))}
          </div>
          <div
            ref={timelineSurfaceRef}
            className="border-border bg-background relative h-14 overflow-hidden rounded-lg border shadow-sm"
          >
            <div className="absolute inset-y-1.5 right-1.5 left-1.5 flex">
              {scenes.map((scene, index) => {
                const duration = Math.max(1, sceneFrames(scene));
                const asset = sceneStartImage(scene, assets);
                const generatedClip =
                  scene.mode !== "standard"
                    ? sceneVideos.find(
                        (clip) =>
                          clip.sceneOrder === index &&
                          clip.status === "stored" &&
                          Boolean(clip.previewUrl)
                      )
                    : undefined;
                const isSelected = selection?.kind === "scene" && selection.sceneIndex === index;
                const trim = sceneTrim(scene);
                const pending = pendingTrim?.sceneIndex === index ? pendingTrim : null;
                const startPreviewPercent = pending
                  ? clamp(
                      ((pending.trimStartFrames - trim.trimStartFrames) /
                        Math.max(1, sceneFrames(scene))) *
                        100,
                      0,
                      95
                    )
                  : 0;
                const endPreviewPercent = pending
                  ? clamp(
                      ((pending.trimEndFrames - trim.trimEndFrames) /
                        Math.max(1, sceneFrames(scene))) *
                        100,
                      0,
                      95
                    )
                  : 0;
                return (
                  <div
                    key={`${scene.mockupId}-${index}`}
                    data-timeline-scene
                    style={{ flex: `${duration} 1 0%` }}
                    className={`border-border bg-muted/60 group relative min-w-0 overflow-hidden rounded-sm border ${isSelected ? "ring-primary ring-2" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        selectScene(index);
                      }}
                      className="focus-visible:ring-ring absolute inset-0 z-10 size-full cursor-pointer focus-visible:ring-2 focus-visible:ring-inset"
                      aria-label={t("workflowMedia.timeline.editSceneTransform", { scene: index + 1 })}
                    >
                      <span className="sr-only">{t("workflowMedia.timeline.selectScene", { scene: index + 1 })}</span>
                    </button>
                    {generatedClip?.previewUrl ? (
                      <TimelineAiVideoFilmstrip
                        src={generatedClip.previewUrl}
                        trimStartFrames={trim.trimStartFrames}
                        trimEndFrames={trim.trimEndFrames}
                        sourceFrames={trim.sourceFrames}
                      />
                    ) : asset && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-75"
                        style={{
                          backgroundImage: `url(${JSON.stringify(asset.previewUrl)})`,
                          backgroundPosition: "center",
                          backgroundRepeat: "repeat-x",
                          backgroundSize: "7rem auto",
                        }}
                      />
                    )}
                    {startPreviewPercent > 0 && (
                      <span
                        aria-hidden="true"
                        className="border-primary/70 bg-background/70 pointer-events-none absolute inset-y-0 left-0 z-20 border-r"
                        style={{ width: `${startPreviewPercent}%` }}
                      />
                    )}
                    {endPreviewPercent > 0 && (
                      <span
                        aria-hidden="true"
                        className="border-primary/70 bg-background/70 pointer-events-none absolute inset-y-0 right-0 z-20 border-l"
                        style={{ width: `${endPreviewPercent}%` }}
                      />
                    )}
                    <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {t("workflowMedia.timeline.sceneLabel", { scene: index + 1 })}
                    </span>
                    {generatedClip && (
                      <span className="bg-primary text-primary-foreground pointer-events-none absolute top-1 right-1 z-20 rounded px-1.5 py-0.5 text-[9px] leading-none font-semibold uppercase shadow-sm">
                        {t("workflowMedia.timeline.videoBadge")}
                      </span>
                    )}
                    <button
                      type="button"
                      onPointerDown={(event) => beginSceneTrim(event, index, "start")}
                      onPointerMove={moveSceneTrim}
                      onPointerUp={finishSceneTrim}
                      onPointerCancel={cancelSceneTrim}
                      onKeyDown={(event) => nudgeSceneTrim(event, index, "start")}
                      onClick={() => {
                        if (suppressEndpointClick.current) {
                          suppressEndpointClick.current = false;
                          return;
                        }
                        selectSceneFrame(index, "start");
                      }}
                      style={
                        pending?.edge === "start" ? { left: `${startPreviewPercent}%` } : undefined
                      }
                      className={`focus-visible:ring-ring hover:bg-primary/15 active:bg-primary/20 absolute inset-y-0 left-0 ${isSelected ? "z-40" : "z-20"} flex w-6 cursor-ew-resize touch-none items-center justify-start rounded-l-sm bg-transparent pl-1.5 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset`}
                      aria-label={t("workflowMedia.timeline.trimStartAria", { scene: index + 1, duration: seconds(duration) })}
                      aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight"
                      title={t("workflowMedia.timeline.trimStartTitle", { scene: index + 1 })}
                    >
                      <span
                        aria-hidden="true"
                        className={`bg-primary h-7 w-1 rounded-full shadow-sm transition-opacity ${isSelected || pending?.edge === "start" ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
                      />
                    </button>
                    <button
                      type="button"
                      onPointerDown={(event) => beginSceneTrim(event, index, "end")}
                      onPointerMove={moveSceneTrim}
                      onPointerUp={finishSceneTrim}
                      onPointerCancel={cancelSceneTrim}
                      onKeyDown={(event) => nudgeSceneTrim(event, index, "end")}
                      onClick={() => {
                        if (suppressEndpointClick.current) {
                          suppressEndpointClick.current = false;
                          return;
                        }
                        selectSceneFrame(index, "end");
                      }}
                      style={
                        pending?.edge === "end" ? { right: `${endPreviewPercent}%` } : undefined
                      }
                      className={`focus-visible:ring-ring hover:bg-primary/15 active:bg-primary/20 absolute inset-y-0 right-0 ${isSelected ? "z-40" : "z-20"} flex w-6 cursor-ew-resize touch-none items-center justify-end rounded-r-sm bg-transparent pr-1.5 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset`}
                      aria-label={t("workflowMedia.timeline.trimEndAria", { scene: index + 1, duration: seconds(duration) })}
                      aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight"
                      title={t("workflowMedia.timeline.trimEndTitle", { scene: index + 1 })}
                    >
                      <span
                        aria-hidden="true"
                        className={`bg-primary h-7 w-1 rounded-full shadow-sm transition-opacity ${isSelected || pending?.edge === "end" ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
                      />
                    </button>
                  </div>
                );
              })}
              {scenes.slice(1).map((scene, boundaryOffset) => {
                const sceneIndex = boundaryOffset + 1;
                const boundaryFrame = scenePlaybackStarts[sceneIndex] ?? 0;
                const effect = scene.transitionIn ?? "none";
                const frames = transitionFrames(scene, sceneIndex);
                const hasTransition = frames > 0;
                const selectedBoundary =
                  selection?.kind === "transition" && selection.sceneIndex === sceneIndex;
                const isDragTarget = dragOverBoundary === sceneIndex;
                const fallbackLabel = TRANSITIONS.find((item) => item.value === effect)?.label;
                const label = fallbackLabel
                  ? t(`workflowMedia.timeline.transitionNames.${effect}`, { defaultValue: fallbackLabel })
                  : t("workflowMedia.timeline.tools.transition");
                const between = { label, from: sceneIndex, to: sceneIndex + 1 };
                return (
                  <button
                    key={`boundary-${sceneIndex}`}
                    type="button"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={() => {
                      if (hasTransition) onSelect({ kind: "transition", sceneIndex });
                    }}
                    onDragEnter={(event) => {
                      if (
                        !event.dataTransfer.types.includes(TRANSITION_DRAG_TYPE) &&
                        !event.dataTransfer.types.includes("text/plain")
                      )
                        return;
                      event.preventDefault();
                      setDragOverBoundary(sceneIndex);
                    }}
                    onDragOver={(event) => {
                      if (
                        !event.dataTransfer.types.includes(TRANSITION_DRAG_TYPE) &&
                        !event.dataTransfer.types.includes("text/plain")
                      )
                        return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "copy";
                    }}
                    onDragLeave={(event) => {
                      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                      setDragOverBoundary((current) => (current === sceneIndex ? null : current));
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const value = (event.dataTransfer.getData(TRANSITION_DRAG_TYPE) ||
                        event.dataTransfer.getData("text/plain")) as VideoTransition;
                      setDragOverBoundary(null);
                      if (!TRANSITIONS.some((item) => item.value === value)) return;
                      onChangeTransition(sceneIndex, value);
                    }}
                    aria-label={`${selectedBoundary ? t("workflowMedia.timeline.boundary.selectedPrefix") : ""}${hasTransition ? t("workflowMedia.timeline.boundary.editBetween", between) : t("workflowMedia.timeline.boundary.addBetween", between)}`}
                    aria-keyshortcuts={hasTransition ? "Delete Backspace" : undefined}
                    aria-pressed={selectedBoundary}
                    aria-hidden={!hasTransition}
                    tabIndex={hasTransition ? 0 : -1}
                    title={
                      hasTransition
                        ? `${t("workflowMedia.timeline.boundary.title", between)}${selectedBoundary ? t("workflowMedia.timeline.boundary.deleteHint") : ""}`
                        : undefined
                    }
                    style={{
                      left: `${(boundaryFrame / Math.max(1, totalFrames)) * 100}%`,
                      // A transition shows its name, so it is as wide as the name needs, and at least as long as it lasts.
                      ...(hasTransition
                        ? { minWidth: `max(2rem, ${(frames / Math.max(1, totalFrames)) * 100}%)` }
                        : { width: "4rem" }),
                    }}
                    className={`focus-visible:ring-ring absolute top-1/2 ${hasTransition || isDragTarget ? "z-[25]" : "z-[15]"} flex h-8 max-w-36 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-1 overflow-hidden rounded-md border px-2 transition-[background-color,border-color,box-shadow] focus-visible:ring-2 focus-visible:outline-none ${
                      isDragTarget
                        ? "border-primary bg-primary/25 text-primary ring-primary/20 shadow-sm ring-4"
                        : hasTransition && selectedBoundary
                          ? "border-primary-foreground bg-primary text-primary-foreground ring-primary ring-offset-background shadow-md ring-2 ring-offset-2"
                          : hasTransition
                            ? "border-primary/70 bg-primary/80 text-primary-foreground hover:bg-primary shadow-sm"
                            : "border-transparent bg-transparent text-transparent"
                    }`}
                  >
                    {hasTransition ? (
                      <span className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent_0,transparent_5px,rgba(255,255,255,0.16)_5px,rgba(255,255,255,0.16)_7px)]" />
                    ) : null}
                    {hasTransition || isDragTarget ? (
                      <Zap aria-hidden="true" className="relative size-3.5 shrink-0" />
                    ) : null}
                    {hasTransition && (
                      <span aria-hidden="true" className="relative truncate text-[11px] leading-none font-semibold">
                        {label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <input
              type="range"
              min={0}
              max={maxFrame}
              step={1}
              value={currentFrame}
              aria-label={t("workflowMedia.timeline.playheadRange")}
              aria-valuetext={timecode(currentFrame)}
              onChange={(event) => onSeek(Number(event.currentTarget.value))}
              className="sr-only"
            />
          </div>
          <TextTrack
            overlays={edit.overlays}
            totalFrames={totalFrames}
            playhead={playhead}
            selectedId={selection?.kind === "overlay" ? selection.id : null}
            onSelect={(id) => onSelect({ kind: "overlay", id })}
            onBegin={onBeginTextTiming}
            onChange={onChangeTextTiming}
          />
          <button
            type="button"
            onClick={() => onSelect({ kind: "music" })}
            aria-label={edit.music ? t("workflowMedia.timeline.editMusic", { name: musicTrackName ?? t("workflowMedia.timeline.selectedMusicLower") }) : t("workflowMedia.timeline.chooseMusic")}
            className={`focus-visible:ring-ring relative z-10 h-8 w-full rounded-lg border px-3 text-left text-[11px] focus-visible:ring-2 ${selection?.kind === "music" ? "border-primary bg-primary/10 text-primary" : "bg-background text-muted-foreground hover:bg-muted"}`}
          >
            {edit.music ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <Volume2 className="size-3 shrink-0" />
                <span className="truncate">{musicTrackName ?? t("workflowMedia.timeline.selectedMusic")}</span>
                <span className="text-primary/70 shrink-0">{Math.round(edit.music.volume * 100)}%</span>
              </span>
            ) : (
              t("workflowMedia.timeline.noMusicSelected")
            )}
          </button>
        </div>
        <button
          type="button"
          className="focus-visible:ring-ring absolute top-0 bottom-0 z-50 flex w-6 -translate-x-1/2 cursor-ew-resize touch-none justify-center bg-transparent focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
          style={{ left: `${playheadPercent}%` }}
          onPointerDown={beginPlayheadDrag}
          onPointerMove={movePlayheadDrag}
          onPointerUp={endPlayheadDrag}
          onPointerCancel={endPlayheadDrag}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            onSeek(
              Math.max(
                0,
                Math.min(maxFrame, currentFrame + (event.key === "ArrowRight" ? 1 : -1) * (event.shiftKey ? FPS : 1))
              )
            );
          }}
          aria-label={t("workflowMedia.timeline.playheadAria", { time: timecode(currentFrame) })}
          title={t("workflowMedia.timeline.playheadTitle")}
        >
          <span aria-hidden="true" className="bg-primary/90 pointer-events-none absolute top-0 bottom-0 w-0.5 shadow-[0_0_0_1px_hsl(var(--background))]" />
          <span aria-hidden="true" className="bg-primary pointer-events-none absolute -top-1 left-1/2 size-2 -translate-x-1/2 rotate-45 rounded-[1px]" />
        </button>
      </div>
    </div>
  );
}
