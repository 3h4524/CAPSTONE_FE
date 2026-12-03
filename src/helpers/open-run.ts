/**
 * Whether the run open on the workflow shows another batch than the one now chosen: its job is of another batch, or,
 * for runs started per design, which show as a group without one job, a group is open (a group is of one batch).
 */
export const openRunOfAnotherBatch = (
  run: { batchJobId: string | null; job: { batchId: string } | null },
  batchId: string,
  groupOpen: boolean
) => (run.batchJobId ? run.job?.batchId !== batchId : groupOpen);

/**
 * Whether the run group open on the workflow was started on another batch than the one now chosen. A group is of one
 * batch, and Previous runs only offers those of the batch chosen: one of another batch was left in the link.
 */
export const groupOfAnotherBatch = (group: { batchId: string } | null | undefined, batchId: string) =>
  Boolean(group && batchId && group.batchId !== batchId);
