"use client";

import { type PointerEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { VideoOverlay } from "@/types/video-workflow";
import { cn } from "@/utils/cn";

/** The shortest time a text can be on screen: the server refuses less than half a second. */
export const MIN_TEXT_FRAMES = 15;
/** Pixels within which a dragged edge snaps to the start or end of the video, or to the playhead. */
const SNAP_PIXELS = 6;
/** Pixels a pressed clip moves before it is dragged rather than only selected. */
const DRAG_THRESHOLD = 3;
const LANE_HEIGHT = 28;

type Timing = Pick<VideoOverlay, "startFrame" | "endFrame">;
type Gesture = "move" | "start" | "end";

/**
 * The rows texts are drawn on: each text goes on the first row free for its whole time, so texts shown together sit one
 * above the other instead of covering each other. Earlier texts take the upper rows.
 */
export const textLanes = (overlays: Pick<VideoOverlay, "id" | "startFrame" | "endFrame">[]) => {
  const laneEnds: number[] = [];
  const lanes = new Map<string, number>();
  [...overlays]
    .sort((left, right) => left.startFrame - right.startFrame || left.endFrame - right.endFrame)
    .forEach((item) => {
      let lane = laneEnds.findIndex((end) => end <= item.startFrame);
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = item.endFrame;
      lanes.set(item.id, lane);
    });
  return { lanes, count: Math.max(1, laneEnds.length) };
};

/**
 * Where a dragged text ends up: moved whole (keeping its length), or by one edge (never shorter than `MIN_TEXT_FRAMES`),
 * always inside the video. An edge near the start or end of the video, or the playhead, snaps to it.
 */
export const dragTextTiming = (
  origin: Timing,
  gesture: Gesture,
  deltaFrames: number,
  { totalFrames, snapFrames, snapTo }: { totalFrames: number; snapFrames: number; snapTo: number[] }
): Timing => {
  const snap = (frame: number) => {
    const target = snapTo.find((candidate) => Math.abs(candidate - frame) <= snapFrames);
    return target ?? frame;
  };
  const length = origin.endFrame - origin.startFrame;
  if (gesture === "move") {
    let start = Math.round(origin.startFrame + deltaFrames);
    const snappedStart = snap(start);
    const snappedEnd = snap(start + length) - length;
    start = snappedStart !== start ? snappedStart : snappedEnd;
    start = Math.min(Math.max(0, start), Math.max(0, totalFrames - length));
    return { startFrame: start, endFrame: start + length };
  }
  if (gesture === "start") {
    const start = snap(Math.round(origin.startFrame + deltaFrames));
    return { startFrame: Math.min(Math.max(0, start), origin.endFrame - MIN_TEXT_FRAMES), endFrame: origin.endFrame };
  }
  const end = snap(Math.round(origin.endFrame + deltaFrames));
  return { startFrame: origin.startFrame, endFrame: Math.max(Math.min(totalFrames, end), origin.startFrame + MIN_TEXT_FRAMES) };
};

type Props = {
  overlays: VideoOverlay[];
  totalFrames: number;
  playhead: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Called once a drag really starts, so the whole drag is one undo step. */
  onBegin: () => void;
  onChange: (id: string, timing: Timing) => void;
};

/** The Text row of the timeline: each text is a clip to select, drag along the video, or shorten and lengthen by its edges. */
export const TextTrack = ({ overlays, totalFrames, playhead, selectedId, onSelect, onBegin, onChange }: Props) => {
  const { t } = useTranslation("common");
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: string;
    gesture: Gesture;
    pointerId: number;
    startX: number;
    origin: Timing;
    framesPerPixel: number;
    begun: boolean;
  } | null>(null);
  const [dragging, setDragging] = useState<{ id: string; gesture: Gesture } | null>(null);
  const { lanes, count } = textLanes(overlays);
  const frames = Math.max(1, totalFrames);

  const begin = (event: PointerEvent<HTMLElement>, item: VideoOverlay, gesture: Gesture) => {
    if (event.button !== 0) return;
    const width = track.current?.getBoundingClientRect().width ?? 0;
    if (width === 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    onSelect(item.id);
    drag.current = {
      id: item.id,
      gesture,
      pointerId: event.pointerId,
      startX: event.clientX,
      origin: { startFrame: item.startFrame, endFrame: item.endFrame },
      framesPerPixel: frames / width,
      begun: false,
    };
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const deltaPixels = event.clientX - current.startX;
    if (!current.begun) {
      if (Math.abs(deltaPixels) < DRAG_THRESHOLD) return;
      current.begun = true;
      onBegin();
      setDragging({ id: current.id, gesture: current.gesture });
    }
    onChange(
      current.id,
      dragTextTiming(current.origin, current.gesture, deltaPixels * current.framesPerPixel, {
        totalFrames: frames,
        snapFrames: SNAP_PIXELS * current.framesPerPixel,
        snapTo: [0, frames, Math.round(playhead)],
      })
    );
  };
  const end = (event: PointerEvent<HTMLElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    setDragging(null);
  };
  const nudge = (item: VideoOverlay, gesture: Gesture, frames: number) => {
    onBegin();
    onChange(item.id, dragTextTiming(item, gesture, frames, { totalFrames, snapFrames: 0, snapTo: [] }));
  };

  return (
    <div
      ref={track}
      className="border-border bg-background relative rounded-lg border"
      style={{ height: count * LANE_HEIGHT + 4 }}
    >
      {overlays.map((item) => {
        const selected = selectedId === item.id;
        const active = dragging?.id === item.id;
        const handle = (edge: "start" | "end") => (
          <span
            role="slider"
            tabIndex={selected ? 0 : -1}
            aria-label={t(edge === "start" ? "workflowMedia.timeline.textTrack.startAria" : "workflowMedia.timeline.textTrack.endAria", { text: item.text })}
            aria-valuemin={0}
            aria-valuemax={totalFrames}
            aria-valuenow={edge === "start" ? item.startFrame : item.endFrame}
            aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight"
            // Moves and releases reach the clip's handlers: a captured pointer's events still bubble.
            onPointerDown={(event) => begin(event, item, edge)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              event.stopPropagation();
              nudge(item, edge, (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 15 : 1));
            }}
            className={cn(
              "absolute inset-y-0 z-20 flex w-2.5 cursor-ew-resize touch-none items-center justify-center focus-visible:outline-none",
              edge === "start" ? "left-0" : "right-0"
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "h-3.5 w-1 rounded-full bg-current transition-opacity",
                selected || active ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              )}
            />
          </span>
        );
        return (
          <div
            key={item.id}
            role="button"
            tabIndex={0}
            aria-pressed={selected}
            aria-label={t("workflowMedia.timeline.textTrack.clipAria", { text: item.text })}
            title={t("workflowMedia.timeline.textTrack.clipHint")}
            onPointerDown={(event) => begin(event, item, "move")}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(item.id);
              } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                event.stopPropagation();
                nudge(item, "move", (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? 15 : 1));
              }
            }}
            style={{
              left: `${(item.startFrame / frames) * 100}%`,
              width: `${Math.max(1, ((item.endFrame - item.startFrame) / frames) * 100)}%`,
              top: 2 + (lanes.get(item.id) ?? 0) * LANE_HEIGHT,
            }}
            className={cn(
              "group focus-visible:ring-ring absolute z-10 h-6 touch-none overflow-hidden rounded-md text-left text-[10px] font-semibold text-white select-none focus-visible:ring-2 focus-visible:outline-none",
              active && dragging?.gesture === "move" ? "cursor-grabbing" : "cursor-grab",
              selected ? "bg-secondary text-secondary-foreground ring-primary/60 shadow-sm ring-2" : "bg-violet-600 hover:bg-violet-500",
              active && "z-30 shadow-md"
            )}
          >
            <span className="pointer-events-none block truncate px-3 leading-6">{item.text}</span>
            {handle("start")}
            {handle("end")}
          </div>
        );
      })}
    </div>
  );
};
