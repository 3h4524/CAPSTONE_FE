"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Music2, Pause, Play } from "lucide-react";
import { useTranslation } from "react-i18next";

import { listMusicTracks, videoWorkflowKeys } from "@/api/video-workflow";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { showToast } from "@/helpers/toast";
import type { MusicTrack, VideoEditConfig } from "@/types/video-workflow";
import { cn } from "@/utils/cn";
import { useQuery } from "@tanstack/react-query";

type Music = NonNullable<VideoEditConfig["music"]>;

/** What a newly chosen track starts with: the same defaults the full video editor gives it. */
const DEFAULT_MUSIC: Omit<Music, "trackId"> = {
  startFrame: 0,
  sourceOffsetFrames: 0,
  volume: 0.25,
  fadeInFrames: 15,
  fadeOutFrames: 15,
  loop: false,
  muted: false,
};

/**
 * Plays one track of the library at a time, so a seller can hear it before choosing it. Starting another track stops
 * the one playing; the preview stops when the field goes away.
 */
const useTrackAudition = () => {
  const { t } = useTranslation("common");
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);

  useEffect(
    () => () => {
      audio.current?.pause();
      audio.current = null;
    },
    []
  );

  const stop = () => {
    audio.current?.pause();
    setPlayingId(null);
    setLoadingId(null);
  };

  const toggle = (track: MusicTrack) => {
    if (playingId === track.id || loadingId === track.id) {
      stop();
      return;
    }
    audio.current?.pause();
    const element = new Audio(track.previewUrl);
    audio.current = element;
    setPlayingId(null);
    setLoadingId(track.id);
    const current = () => audio.current === element;
    element.addEventListener("playing", () => {
      if (!current()) return;
      setLoadingId(null);
      setPlayingId(track.id);
    });
    element.addEventListener("ended", () => {
      if (current()) setPlayingId(null);
    });
    element.play().catch((error: unknown) => {
      // A pause before it started (another track, or Stop) is not a failure.
      if (!current() || (error instanceof DOMException && error.name === "AbortError")) return;
      setLoadingId(null);
      setPlayingId(null);
      showToast("error", t("workflowMedia.timeline.music.previewFailed", { name: track.name }));
    });
  };

  return { playingId, loadingId, toggle, stop };
};

type TrackPlayButtonProps = {
  track: MusicTrack;
  playing: boolean;
  loading: boolean;
  onToggle: () => void;
  className?: string;
};

/** Plays or stops the preview of one track, apart from choosing it. */
const TrackPlayButton = ({ track, playing, loading, onToggle, className }: TrackPlayButtonProps) => {
  const { t } = useTranslation("common");
  const label =
    playing || loading
      ? t("workflowMedia.timeline.music.stopPreview", { name: track.name })
      : t("workflowMedia.timeline.music.preview", { name: track.name });
  return (
    <Button
      type="button"
      size="icon-sm"
      variant="ghost"
      aria-label={label}
      title={label}
      aria-pressed={playing}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={cn(
        "text-muted-foreground hover:text-primary hover:bg-primary/10 shrink-0 rounded-full hover:translate-y-0",
        (playing || loading) && "text-primary bg-primary/10",
        className
      )}
    >
      {loading ? (
        <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
      ) : playing ? (
        <Pause aria-hidden="true" className="size-3.5 fill-current" />
      ) : (
        <Play aria-hidden="true" className="size-3.5 fill-current" />
      )}
    </Button>
  );
};

type Props = {
  music: VideoEditConfig["music"] | null | undefined;
  disabled?: boolean;
  onChange: (music: Music | null) => void;
};

/**
 * The background music of the whole video, chosen without opening the full video editor. Each track can be played
 * first. The volume, fades and loop set in the editor stay when another track is chosen.
 */
export const BackgroundMusicField = ({ music, disabled, onChange }: Props) => {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const { data: tracks = [], isPending, isError } = useQuery({
    queryKey: videoWorkflowKeys.music(),
    queryFn: listMusicTracks,
  });
  const { playingId, loadingId, toggle, stop } = useTrackAudition();
  const selected = music ? tracks.find((track) => track.id === music.trackId) : undefined;

  const choose = (trackId: string | null) => {
    setOpen(false);
    stop();
    if (trackId === (music?.trackId ?? null)) return;
    onChange(
      trackId
        ? {
            ...DEFAULT_MUSIC,
            ...(music ? { volume: music.volume, fadeInFrames: music.fadeInFrames, fadeOutFrames: music.fadeOutFrames, loop: music.loop } : {}),
            trackId,
          }
        : null
    );
  };

  const playButton = (track: MusicTrack, className?: string) => (
    <TrackPlayButton
      track={track}
      playing={playingId === track.id}
      loading={loadingId === track.id}
      onToggle={() => toggle(track)}
      className={className}
    />
  );

  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium">{t("workflowMedia.timeline.music.background")}</p>
      <div className="flex items-center gap-1.5">
        <Popover
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) stop();
          }}
        >
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              disabled={disabled}
              aria-label={t("workflowMedia.timeline.music.choose")}
              className="border-border/80 bg-background hover:bg-muted/40 h-10 min-w-0 flex-1 justify-start gap-2.5 rounded-lg px-3 text-left font-normal hover:translate-y-0"
            >
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-md",
                  selected ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                )}
              >
                <Music2 aria-hidden="true" className="size-3.5" />
              </span>
              <span className={cn("min-w-0 flex-1 truncate text-sm", !selected && "text-muted-foreground")}>
                {selected?.name ?? (music && isPending ? "…" : t("workflowMedia.timeline.music.noMusic"))}
              </span>
              <ChevronDown aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-1.5">
            <div
              className="max-h-80 space-y-0.5 overflow-y-auto overscroll-contain"
              role="listbox"
              aria-label={t("workflowMedia.timeline.music.library")}
            >
              <button
                type="button"
                role="option"
                aria-selected={!music}
                onClick={() => choose(null)}
                className={cn(
                  "hover:bg-muted focus-visible:ring-primary flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none",
                  !music && "bg-primary/10"
                )}
              >
                <span className="text-muted-foreground min-w-0 flex-1 font-medium">
                  {t("workflowMedia.timeline.music.noMusic")}
                </span>
                {!music && <Check aria-hidden="true" className="text-primary size-4 shrink-0" />}
              </button>
              {tracks.map((track) => {
                const isSelected = music?.trackId === track.id;
                return (
                  <div
                    key={track.id}
                    className={cn(
                      "hover:bg-muted flex items-center gap-1 rounded-md pr-1",
                      isSelected && "bg-primary/10 hover:bg-primary/15"
                    )}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => choose(track.id)}
                      className="focus-visible:ring-primary flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{track.name}</span>
                        <span className="text-muted-foreground block truncate text-[11px]">
                          {track.artistName} · {track.genre} · {track.durationSeconds}s
                        </span>
                      </span>
                      {isSelected && <Check aria-hidden="true" className="text-primary size-4 shrink-0" />}
                    </button>
                    {playButton(track)}
                  </div>
                );
              })}
              {isPending && (
                <p className="text-muted-foreground flex items-center gap-2 px-2.5 py-3 text-xs">
                  <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
                  {t("workflowMedia.timeline.music.loading")}
                </p>
              )}
              {!isPending && (isError || tracks.length === 0) && (
                <p className="text-muted-foreground px-2.5 py-3 text-xs leading-5">
                  {t("workflowMedia.timeline.music.noTracks")}
                </p>
              )}
            </div>
          </PopoverContent>
        </Popover>
        {selected && !open && playButton(selected, "size-10 rounded-lg border")}
      </div>
    </div>
  );
};
