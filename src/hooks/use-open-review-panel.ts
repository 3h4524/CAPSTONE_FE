"use client";

import { useEffect, useRef } from "react";

import { isManualReviewWaiting } from "@/helpers/workflow-review";
import { useWorkflowStore } from "@/stores/workflow";

/** Open each manual review when it arrives, without taking selection back on polling or progress updates. */
export const useOpenReviewPanel = ({ workflowId, enabled, designJobId, runGroupId, videoRunId }: {
  workflowId: string | null;
  enabled: boolean;
  designJobId: string | null;
  runGroupId: string | null;
  videoRunId: string | null;
}) => {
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
    if (key && nodeId) useWorkflowStore.getState().selectNode(nodeId);
  }, [key, nodeId]);
};
