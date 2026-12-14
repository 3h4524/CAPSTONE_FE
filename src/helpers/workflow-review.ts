import type { WorkflowNodeData } from "@/types/workflow";

const REVIEW_TYPES = new Set(["design-approval", "approval-gate", "review-video"]);

export const isManualReviewWaiting = (data: WorkflowNodeData) =>
  REVIEW_TYPES.has(data.type) && data.config.mode === "manual" &&
  (data.status === "waiting_for_review" || data.status === "waiting_for_input");
