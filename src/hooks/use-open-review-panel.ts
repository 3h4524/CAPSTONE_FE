"use client";

import { useEffect, useRef } from "react";

import { isManualReviewWaiting } from "@/helpers/workflow-review";
import { ACTIVE_JOB_STATUSES } from "@/helpers/workflow-run";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowRunStore } from "@/stores/workflow-run";

/** Open each manual review when it arrives, without taking selection back on polling or progress updates. */
export const useOpenReviewPanel = ({ workflowId, enabled, designJobId, runGroupId, videoRunId }: {
  workflowId: string | null;
  enabled: boolean;
  designJobId: string | null;
  runGroupId: string | null;
  videoRunId: string | null;
}) => {
  const regeneratingDesign = useWorkflowRunStore(({ job }) => Boolean(
    job?.id === designJobId && ACTIVE_JOB_STATUSES.includes(job.status) &&
    job.products.some((product) => product.status === "generating_image" && product.images.length > 0)
  ));
  const node = useWorkflowStore((state) => state.nodes.find((candidate) =>
    isManualReviewWaiting(candidate.data) &&
    (candidate.data.type === "design-approval" ? designJobId : runGroupId ?? videoRunId)
  ));
  const owner = node?.data.type === "design-approval" ? designJobId : runGroupId ?? videoRunId;
  const key = enabled && workflowId && node && owner ? `${workflowId}:${node.id}:${owner}` : null;
  const previous = useRef<string | null>(null);
  const nodeId = node?.id;

  useEffect(() => {
    if (previous.current === key) return;
    previous.current = key;
    const state = useWorkflowStore.getState();
    // A regenerated design is shown in this panel as it arrives; another waiting review must not take it away.
    if (regeneratingDesign && state.nodes.some((candidate) =>
      candidate.data.type === "design-approval" && state.selectedNodeIds.includes(candidate.id)
    )) return;
    if (key && nodeId) useWorkflowStore.getState().selectNode(nodeId);
  }, [key, nodeId, regeneratingDesign]);
};
