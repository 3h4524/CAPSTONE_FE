import axios from "axios";

import { api } from "@/api/client";
import { getCurrentLocale } from "@/i18n/client";
import type {
  AiCharacterCatalogItem,
  AiSceneVideo,
  AiShotQuote,
  AiStudioFrameGeneration,
  AiStudioFrameQuote,
  AiStudioFrameRequest,
  AiVideoBackgroundCatalog,
  AiVideoTemplateDefinition,
  GenerateVideoConfig,
  MockupAsset,
  MusicTrack,
  PromoVideo,
  ReviseVideoExperienceRequest,
  RunAction,
  SaveVideoSceneReviewRequest,
  VideoExperience,
  VideoPackDefinition,
  VideoQualitySummary,
  VideoRunSummary,
  VideoSceneQuality,
  VideoStoryboard,
  VideoTemplateCatalogItem,
  WorkflowCapabilities,
  WorkflowRun,
} from "@/types/video-workflow";

export const videoWorkflowKeys = {
  capabilities: () => ["workflow-capabilities"] as const,
  templates: (locale: string = getCurrentLocale()) => ["video-templates", locale] as const,
  aiTemplates: (locale: string = getCurrentLocale()) => ["ai-video-templates", locale] as const,
  videoPacks: (locale: string = getCurrentLocale()) => ["video-packs", locale] as const,
  aiCharacters: (locale: string = getCurrentLocale()) => ["ai-character-models", locale] as const,
  aiBackgrounds: () => ["ai-video-backgrounds"] as const,
  run: (id: string | null) => ["workflow-runs", id] as const,
  latestRun: (workflowId: string | null) => ["workflow-runs", "latest", workflowId] as const,
  videoRuns: (workflowId: string | null) => ["workflow-runs", "videos", workflowId] as const,
  assets: (id: string) => ["mockup-assets", id] as const,
  videos: (id: string | null) => ["workflow-videos", id] as const,
  sceneVideos: (id: string | null) => ["workflow-scene-videos", id] as const,
  sceneQuality: (runId: string | null, videoId: string | null, sceneOrder: number | null) =>
    ["video-scene-quality", runId, videoId, sceneOrder] as const,
  videoQualitySummary: (runId: string | null, videoId: string | null) =>
    ["video-quality-summary", runId, videoId] as const,
  music: (locale: string = getCurrentLocale()) => ["music-tracks", locale] as const,
};
export const getWorkflowCapabilities = async () =>
  (await api.get<WorkflowCapabilities>("/api/workflows/capabilities")).data;
export const listVideoTemplates = async () =>
  (await api.get<VideoTemplateCatalogItem[]>("/api/workflows/video-templates")).data;
export const listAiVideoTemplates = async () =>
  (await api.get<AiVideoTemplateDefinition[]>("/api/workflows/ai-video-templates")).data;
export const listVideoPacks = async () =>
  (await api.get<VideoPackDefinition[]>("/api/workflows/video-packs")).data;
export const listAiCharacterModels = async () =>
  (await api.get<AiCharacterCatalogItem[]>("/api/workflows/ai-character-models")).data;
export const listAiVideoBackgrounds = async () =>
  (await api.get<AiVideoBackgroundCatalog>("/api/workflows/ai-video-backgrounds")).data;
export const listMusicTracks = async () => (await api.get<MusicTrack[]>("/api/music-tracks")).data;
export const startWorkflowRun = async ({
  workflowId,
  revision,
  key,
  listingStreamId,
}: {
  workflowId: string;
  revision: number;
  key: string;
  listingStreamId?: string;
}) =>
  (
    await api.post<WorkflowRun>(`/api/workflows/${workflowId}/runs`, {
      expectedWorkflowRevision: revision,
      idempotencyKey: key,
      listingStreamId,
    })
  ).data;
export const getWorkflowRun = async (id: string) =>
  (await api.get<WorkflowRun>(`/api/workflow-runs/${id}`)).data;
export const getLatestWorkflowRun = async (workflowId: string): Promise<WorkflowRun | null> => {
  try {
    return (await api.get<WorkflowRun>(`/api/workflows/${workflowId}/runs/latest`)).data;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 404) return null;
    throw error;
  }
};
export const listWorkflowVideoRuns = async (workflowId: string) =>
  (await api.get<VideoRunSummary[]>(`/api/workflows/${workflowId}/video-runs`)).data;
export const actOnWorkflowRun = async ({ runId, ...action }: RunAction & { runId: string }) =>
  (await api.post<WorkflowRun>(`/api/workflow-runs/${runId}/actions`, action)).data;
export const quoteAiShot = async (
  runId: string,
  config?: GenerateVideoConfig,
  regenerate = false,
  sceneOrder?: number,
  expectedStoryboardFingerprint?: string
) =>
  (
    await api.post<AiShotQuote>(`/api/workflow-runs/${runId}/ai-shot-quote`, {
      config,
      regenerate,
      sceneOrder,
      expectedStoryboardFingerprint,
    })
  ).data;
export const listMockupAssets = async (id: string) =>
  (await api.get<MockupAsset[]>(`/api/products/${id}/mockup-assets`)).data;
export const uploadMockupAsset = async ({ productId, file }: { productId: string; file: File }) =>
  (await api.postForm<MockupAsset>(`/api/products/${productId}/mockup-assets`, { file })).data;
/** Dresses the people in an uploaded photo, or in a model photo from the library, in a mock-up of the product. */
export const generateLifestyleMockup = async ({ productId, garmentMockupId, file, modelPhotoId }: { productId: string; garmentMockupId: string; file?: File; modelPhotoId?: string }) => {
  const form = new FormData();
  form.append("garmentMockupId", garmentMockupId);
  if (file) form.append("file", file);
  else if (modelPhotoId) form.append("modelPhotoId", modelPhotoId);
  return (await api.post<MockupAsset>(`/api/products/${productId}/mockup-assets/lifestyle`, form)).data;
};
// The image putting a mock-up on a model photo would make, as a URL to look at; nothing is stored.
export const previewModelPhotoMockup = async ({ productId, ...request }: { productId: string; garmentMockupId: string; modelPhotoId: string; garmentColor?: string | null }) =>
  (await api.post<{ url: string }>(`/api/products/${productId}/mockup-assets/on-model/preview`, request)).data;
// No AI: the model photo's garment takes the mock-up's color and design, composited like any mock-up.
export const generateModelPhotoMockup = async ({ productId, ...request }: { productId: string; garmentMockupId: string; modelPhotoId: string; garmentColor?: string | null }) =>
  (await api.post<MockupAsset>(`/api/products/${productId}/mockup-assets/on-model`, request)).data;
const studioFrameForm = (request: AiStudioFrameRequest) => {
  const form = new FormData();
  form.append("sourceMockupId", request.sourceMockupId);
  form.append("layout", request.layout);
  form.append("outputFormat", request.outputFormat);
  form.append("regenerate", String(request.regenerate ?? false));
  form.append("referenceRightsConfirmed", String(request.referenceRightsConfirmed ?? false));
  if (request.expectedFingerprint) form.append("expectedFingerprint", request.expectedFingerprint);
  if (request.confirmedEstimatedCostUsd !== undefined)
    form.append("confirmedEstimatedCostUsd", String(request.confirmedEstimatedCostUsd));
  if (request.customPrompt) form.append("customPrompt", request.customPrompt);
  if (request.templateCode) form.append("templateCode", request.templateCode);
  request.references?.forEach((file) => form.append("references", file, file.name));
  return form;
};
export const quoteAiStudioFrame = async ({
  productId,
  ...request
}: AiStudioFrameRequest & { productId: string }) =>
  (
    await api.post<AiStudioFrameQuote>(
      `/api/products/${productId}/studio-keyframe/quote`,
      studioFrameForm(request)
    )
  ).data;
export const generateAiStudioFrame = async ({
  productId,
  ...request
}: AiStudioFrameRequest & { productId: string }) =>
  (
    await api.post<AiStudioFrameGeneration>(
      `/api/products/${productId}/studio-keyframe/generate`,
      studioFrameForm(request)
    )
  ).data;
export const reviewMockupAsset = async ({
  id,
  revision,
  approved,
}: {
  id: string;
  revision: number;
  approved: boolean;
}) =>
  (
    await api.post<MockupAsset>(`/api/mockup-assets/${id}/review`, {
      expectedRevision: revision,
      approved,
    })
  ).data;
/** Approves or rejects every color and side of a design's mock-ups at once; returns the product's mock-ups. */
export const reviewDesignMockups = async ({
  productId,
  artworkGroupKey,
  approved,
  leftOut = [],
}: {
  productId: string;
  artworkGroupKey: string;
  approved: boolean;
  /** The mock-ups of the colors left out of the product: they are rejected while the rest is approved. */
  leftOut?: string[];
}) =>
  (
    await api.post<MockupAsset[]>(`/api/products/${productId}/mockup-assets/review-design`, {
      artworkGroupKey,
      approved,
      leftOut,
    })
  ).data;
export const listRunVideos = async (id: string) =>
  (await api.get<PromoVideo[]>(`/api/workflow-runs/${id}/videos`)).data;
export const listRunSceneVideos = async (id: string) =>
  (await api.get<AiSceneVideo[]>(`/api/workflow-runs/${id}/scene-videos`)).data;
export const getVideoQualitySummary = async ({ runId, videoId }: { runId: string; videoId: string }) =>
  (await api.get<VideoQualitySummary>(`/api/video-quality/runs/${runId}/videos/${videoId}`)).data;
export const getVideoSceneQuality = async ({
  runId,
  videoId,
  sceneOrder,
}: {
  runId: string;
  videoId: string;
  sceneOrder: number;
}) =>
  (
    await api.get<VideoSceneQuality>(
      `/api/video-quality/runs/${runId}/videos/${videoId}/scenes/${sceneOrder}`
    )
  ).data;
export const evaluateVideoScene = async ({
  runId,
  videoId,
  sceneOrder,
}: {
  runId: string;
  videoId: string;
  sceneOrder: number;
}) =>
  (
    await api.post<VideoSceneQuality>(
      `/api/video-quality/runs/${runId}/videos/${videoId}/scenes/${sceneOrder}/evaluate`
    )
  ).data;
export const saveVideoSceneReview = async ({
  runId,
  videoId,
  sceneOrder,
  ...request
}: { runId: string; videoId: string; sceneOrder: number } & SaveVideoSceneReviewRequest) =>
  (
    await api.put<VideoSceneQuality>(
      `/api/video-quality/runs/${runId}/videos/${videoId}/scenes/${sceneOrder}/reviews`,
      request
    )
  ).data;
export const setVideoExperienceStatus = async ({
  lessonId,
  status,
}: {
  lessonId: string;
  status: VideoExperience["status"];
}) =>
  (await api.put<VideoExperience>(`/api/video-quality/lessons/${lessonId}/status`, { status }))
    .data;
export const reviseVideoExperience = async ({
  runId,
  videoId,
  sceneOrder,
  lessonId,
  ...request
}: {
  runId: string;
  videoId: string;
  sceneOrder: number;
  lessonId: string;
} & ReviseVideoExperienceRequest) =>
  (
    await api.put<VideoSceneQuality>(
      `/api/video-quality/runs/${runId}/videos/${videoId}/scenes/${sceneOrder}/lessons/${lessonId}/revision`,
      request
    )
  ).data;
export const mediaDownload = async ({ id, zip }: { id: string; zip: boolean }) =>
  (await api.get<string>(`/api/${zip ? "video-exports" : "promo-videos"}/${id}/download`)).data;
export const previewVideoStoryboard = async ({
  productId,
  ...request
}: {
  productId: string;
  config: GenerateVideoConfig;
  mockupIds: string[];
  artworkGroupKey: string;
  /** Preview for one design of a batch video run: the scenes are first moved onto that design's mock-ups. */
  forDesign?: boolean;
}) =>
  (await api.post<VideoStoryboard>(`/api/products/${productId}/video-storyboard`, request)).data;
