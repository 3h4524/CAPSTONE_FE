import type { AiVideoSceneOptions, GenerateVideoConfig, VideoTransition } from "@/types/video-workflow";

const DEFAULT_TRANSITION_FRAMES = 12;
const normalizeTransition = (transition: VideoTransition): VideoTransition =>
  transition === "cut" ? "none" : transition;

/** Selecting an effect must also enable its duration after a cut or a removed effect. */
export const setSceneTransition = (scene: AiVideoSceneOptions, transition: VideoTransition): AiVideoSceneOptions => {
  const transitionIn = normalizeTransition(transition);
  return {
    ...scene,
    transitionIn,
    transitionDurationFrames: transitionIn === "none"
      ? 0
      : (scene.transitionDurationFrames ?? 0) > 0
        ? scene.transitionDurationFrames
        : DEFAULT_TRANSITION_FRAMES,
  };
};

/** Match the render planner: a scene override wins over the shared transition. */
export const resolveTimelineTransitions = (config: GenerateVideoConfig): GenerateVideoConfig => ({
  ...config,
  aiScenes: config.aiScenes?.map((scene, index) => {
    const transitionIn = index === 0
      ? "none"
      : normalizeTransition(scene.transitionIn ?? config.standardOptions?.transition ?? "none");
    return {
      ...scene,
      transitionIn,
      transitionDurationFrames: transitionIn === "none" ? 0 : scene.transitionDurationFrames ?? DEFAULT_TRANSITION_FRAMES,
    };
  }),
});

/** A new shared selection applies to every boundary, including pack defaults. */
export const applyVideoTransition = (config: GenerateVideoConfig, transition: VideoTransition): GenerateVideoConfig => ({
  ...config,
  standardOptions: { ...config.standardOptions, transition },
  aiScenes: config.aiScenes?.map((scene, index) => setSceneTransition(scene, index === 0 ? "none" : transition)),
});
