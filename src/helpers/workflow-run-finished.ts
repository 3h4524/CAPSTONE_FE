import { batchJobKeys, listBatchJobs } from "@/api/batch-jobs";
import { batchKeys, listBatchProducts } from "@/api/batches";
import { getRunGroup, runGroupKeys } from "@/api/run-groups";
import { getWorkflowRun, videoWorkflowKeys } from "@/api/video-workflow";
import { ACTIVE_JOB_STATUSES } from "@/helpers/workflow-run";
import type { WorkflowRun } from "@/types/video-workflow";
import type { QueryClient } from "@tanstack/react-query";

/** Steps after the video that run again from the approved package, with nothing to change or confirm. */
const PACKAGE_STEPS = ["export-zip", "publish-printify", "publish-etsy", "publish-instagram"];
/** Steps whose retry makes the video again: its settings and cost are confirmed in Generate Video. */
const VIDEO_STEPS = ["generate-video", "review-video"];

export type FailedStepRetry = {
  runId: string;
  expectedRevision: number;
  action: "retry" | "retry_listing";
  nodeType: string;
};

/** What a Run does with runs that already finished, instead of starting them again from Mockup Approval. */
export type FinishedRunPlan = {
  /** Failed steps that go again on their own, from the step that failed. */
  retries: FailedStepRetry[];
  /** Runs whose video failed: retried from Generate Video, where the settings and the cost are confirmed. */
  videoFailed: number;
};

/**
 * Which failed step of each finished run goes again. A run whose steps all succeeded has nothing to do. A failed
 * export or publish step (Push to Instagram, Etsy, Printify) runs again on its own; a failed listing is written again.
 */
export const planFinishedRuns = (runs: WorkflowRun[]): FinishedRunPlan => {
  const retries: FailedStepRetry[] = [];
  let videoFailed = 0;
  for (const run of runs) {
    if (run.status === "cancelled") continue;
    const failed = run.nodes.filter((node) => node.status === "failed");
    if (failed.some((node) => VIDEO_STEPS.includes(node.nodeType))) {
      videoFailed += 1;
      continue;
    }
    const base = { runId: run.id, expectedRevision: run.revision };
    const packageStep = failed.find((node) => PACKAGE_STEPS.includes(node.nodeType));
    if (packageStep) {
      retries.push({ ...base, action: "retry", nodeType: packageStep.nodeType });
      continue;
    }
    const listing = failed.find((node) => node.nodeType === "generate-listing");
    if (listing) {
      retries.push({ ...base, action: "retry_listing", nodeType: listing.nodeType });
      continue;
    }
    // Failed without a step saying which: it is looked at from its panel.
    if (run.status === "failed") videoFailed += 1;
  }
  return { retries, videoFailed };
};

/**
 * Whether the batch has something new to make: a job still working, or products without their designs. A Run then
 * starts (or shows) that job as usual instead of going on with the finished run on the canvas.
 */
export const batchHasNewWork = async (queryClient: QueryClient, batchId: string): Promise<boolean> => {
  const fresh = { staleTime: 0 };
  const jobs = await queryClient.fetchQuery({ queryKey: batchJobKeys.byBatch(batchId), queryFn: () => listBatchJobs(batchId), ...fresh });
  if (jobs.some((job) => ACTIVE_JOB_STATUSES.includes(job.status.toLowerCase()))) return true;
  const products = await queryClient.fetchQuery({ queryKey: batchKeys.products(batchId), queryFn: () => listBatchProducts(batchId), ...fresh });
  return products.some((product) => product.status === "pending" || product.status === "failed");
};

/**
 * The runs of the finished batch video run (or the finished single run) open on the canvas, read again; null when
 * it is not finished (still working, waiting for the seller, stopped), so a Run goes on as before.
 * Only the runs that may have a failed step are read: the others have nothing to retry.
 */
export const readFinishedRuns = async (
  queryClient: QueryClient,
  { groupId, runId }: { groupId: string | null; runId: string | null }
): Promise<WorkflowRun[] | null> => {
  const readRun = (id: string) =>
    queryClient.fetchQuery({ queryKey: videoWorkflowKeys.run(id), queryFn: () => getWorkflowRun(id), staleTime: 0 });
  if (groupId) {
    const group = await queryClient.fetchQuery({ queryKey: runGroupKeys.detail(groupId), queryFn: () => getRunGroup(groupId), staleTime: 0 });
    if (group.status !== "completed") return null;
    const suspects = group.targets.filter(
      (target) =>
        target.runId &&
        (target.runStatus === "failed" ||
          target.videoStatus === "failed" ||
          target.printify?.status === "failed" ||
          target.exportZip?.status === "failed" ||
          target.listing?.status === "failed")
    );
    return Promise.all(suspects.map((target) => readRun(target.runId!)));
  }
  if (!runId) return null;
  const run = await readRun(runId);
  return run.status === "completed" || run.status === "failed" ? [run] : null;
};
