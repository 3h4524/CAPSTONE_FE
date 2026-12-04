import { RUN_GROUP_PARAM } from "@/constants/run-group";
import { BATCH_JOB_PARAM } from "@/hooks/use-batch-run";
import { VIDEO_RUN_PARAM } from "@/hooks/use-workflow-runtime";
import type { WorkflowProductSummary } from "@/types/workflow-products";

/**
 * The workflow page with the run that made the product open on it: a run of a whole batch opens with its design job and
 * group (the canvas then shows every design of it), a run of one product by itself, and a design never run with its design
 * job, to go on with it.
 */
export const workflowRunHref = (product: WorkflowProductSummary) => {
  const params = new URLSearchParams({ id: product.workflowId, batch: product.batchId });
  if (product.batchJobId) params.set(BATCH_JOB_PARAM, product.batchJobId);
  if (product.runGroupId) params.set(RUN_GROUP_PARAM, product.runGroupId);
  else if (product.runId) params.set(VIDEO_RUN_PARAM, product.runId);
  return `/workflows?${params.toString()}`;
};

export const batchHref = (batchId: string) => `/batches?${new URLSearchParams({ batch: batchId }).toString()}`;

/** The status a product shows: published once Printify put it on Etsy, else where its run is. */
export const productStatus = (product: WorkflowProductSummary) =>
  product.printify?.status === "succeeded" && product.printify.etsyUrl ? "published" : product.runStatus;
