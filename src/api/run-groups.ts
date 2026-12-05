import { api } from "@/api/client";
import type {
  GenerateVideoConfig,
  RunCostEstimate,
  RunGroup,
  RunGroupFollowUp,
  RunGroupSummary,
  SceneMockupOverride,
} from "@/types/video-workflow";

/** Batch video runs: one video per design confirmed at Mockup Approval. */
export const runGroupKeys = {
  detail: (id: string | null) => ["run-groups", id] as const,
  list: (workflowId: string | null) => ["run-groups", "workflow", workflowId] as const,
};

export const startRunGroup = async ({
  workflowId,
  revision,
  key,
  batchJobId,
}: {
  workflowId: string;
  revision: number;
  key: string;
  batchJobId?: string | null;
}) =>
  (
    await api.post<RunGroup>(`/api/workflows/${workflowId}/run-groups`, {
      expectedWorkflowRevision: revision,
      idempotencyKey: key,
      batchJobId: batchJobId ?? null,
    })
  ).data;

/** What a Run of the saved workflow is expected to cost, item by item. */
export const estimateWorkflowRun = async (workflowId: string) =>
  (await api.get<RunCostEstimate>(`/api/workflows/${workflowId}/run-estimate`)).data;

export const getRunGroup = async (id: string) => (await api.get<RunGroup>(`/api/run-groups/${id}`)).data;

export const listRunGroups = async (workflowId: string) =>
  (await api.get<RunGroupSummary[]>(`/api/workflows/${workflowId}/run-groups`)).data;

export const updateRunGroupOverride = async ({
  groupId,
  expectedRevision,
  productId,
  artworkGroupKey,
  scenes,
}: {
  groupId: string;
  expectedRevision: number;
  productId: string;
  artworkGroupKey: string;
  scenes: SceneMockupOverride[] | null;
}) =>
  (
    await api.put<RunGroup>(`/api/run-groups/${groupId}/overrides`, {
      expectedRevision,
      productId,
      artworkGroupKey,
      scenes,
    })
  ).data;

/** One design's own Generate Video settings before its video starts; null puts it back on the shared ones. */
export const updateRunGroupDesignConfig = async ({
  groupId,
  expectedRevision,
  productId,
  artworkGroupKey,
  config,
}: {
  groupId: string;
  expectedRevision: number;
  productId: string;
  artworkGroupKey: string;
  config: GenerateVideoConfig | null;
}) =>
  (
    await api.put<RunGroup>(`/api/run-groups/${groupId}/design-config`, {
      expectedRevision,
      productId,
      artworkGroupKey,
      config,
    })
  ).data;

export const confirmRunGroup = async ({
  groupId,
  expectedRevision,
  aiShotQuoteToken,
}: {
  groupId: string;
  expectedRevision: number;
  aiShotQuoteToken?: string;
}) => (await api.post<RunGroup>(`/api/run-groups/${groupId}/confirm`, { expectedRevision, aiShotQuoteToken })).data;

/**
 * Goes on from Review Video once every video of the batch is approved or rejected: approved ones are exported with their
 * product, rejected ones are left out and their product is exported without a video.
 */
export const continueRunGroupReview = async ({ groupId, expectedRevision }: { groupId: string; expectedRevision: number }) =>
  (await api.post<RunGroup>(`/api/run-groups/${groupId}/continue-review`, { expectedRevision })).data;

/** How many videos of a batch video run have a package ready to download together. */
export type RunGroupExportSummary = { groupId: string; ready: number; videos: number };

export const getRunGroupExport = async (groupId: string) =>
  (await api.get<RunGroupExportSummary>(`/api/run-groups/${groupId}/export`)).data;

/** The link of one ZIP holding every ready package of the run. */
export const downloadRunGroupExport = async (groupId: string) =>
  (await api.get<string>(`/api/run-groups/${groupId}/export/download`)).data;

export const cancelRunGroup = async ({ groupId, expectedRevision }: { groupId: string; expectedRevision: number }) =>
  (await api.post<RunGroup>(`/api/run-groups/${groupId}/cancel`, { expectedRevision })).data;

/** The steps added to the saved workflow since this finished run was made, and the designs that would run them. */
export const getRunGroupFollowUp = async (groupId: string) =>
  (await api.get<RunGroupFollowUp>(`/api/run-groups/${groupId}/follow-up`)).data;

/** Runs only the steps added since, in a new run that keeps everything the finished run made. */
export const startRunGroupFollowUp = async ({ groupId, revision, key }: { groupId: string; revision: number; key: string }) =>
  (
    await api.post<RunGroup>(`/api/run-groups/${groupId}/follow-up`, {
      expectedWorkflowRevision: revision,
      idempotencyKey: key,
    })
  ).data;

/** Goes on with a stopped run from where each design stopped, keeping what was already made. */
export const resumeRunGroup = async ({ groupId, expectedRevision }: { groupId: string; expectedRevision: number }) =>
  (await api.post<RunGroup>(`/api/run-groups/${groupId}/resume`, { expectedRevision })).data;
