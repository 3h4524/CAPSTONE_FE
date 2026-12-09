import { beforeEach, describe, expect, it } from "vitest";

import { useOpenReviewPanel } from "@/hooks/use-open-review-panel";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowRunStore } from "@/stores/workflow-run";
import { buildWorkflowNode } from "@/test/factories";
import type { BatchJobDetail } from "@/types/batch-jobs";
import type { WorkflowNodeStatus, WorkflowNodeType } from "@/types/workflow";
import { act, renderHook } from "@testing-library/react";

const initial = useWorkflowStore.getState();
const options = { workflowId: "wf", enabled: true, designJobId: "job", runGroupId: "group", videoRunId: "run" };
const node = (type: WorkflowNodeType, status: WorkflowNodeStatus, mode = "manual") =>
  buildWorkflowNode({ id: type, data: { type, label: type, status, config: { mode } } });
const setStatus = (status: WorkflowNodeStatus) => act(() =>
  useWorkflowStore.getState().setNodeStatus("review-video", status)
);

describe("opening manual review panels", () => {
  beforeEach(() => {
    useWorkflowStore.setState(initial, true);
    useWorkflowRunStore.getState().reset();
  });

  it.each([
    ["design-approval", "waiting_for_review"],
    ["approval-gate", "waiting_for_input"],
    ["review-video", "waiting_for_review"],
  ] as const)("opens %s when it waits for manual review", (type, status) => {
    useWorkflowStore.setState({ nodes: [node(type, "running")], selectedNodeIds: ["other"] });
    renderHook(() => useOpenReviewPanel(options));
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["other"]);

    act(() => useWorkflowStore.getState().setNodeStatus(type, status));

    expect(useWorkflowStore.getState().selectedNodeIds).toEqual([type]);
  });

  it("leaves automatic review selection unchanged", () => {
    useWorkflowStore.setState({ nodes: [node("review-video", "waiting_for_review", "auto")], selectedNodeIds: ["other"] });
    renderHook(() => useOpenReviewPanel(options));
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["other"]);
  });

  it("does not reopen a panel closed during the same review", () => {
    useWorkflowStore.setState({ nodes: [node("review-video", "waiting_for_review")] });
    const { rerender } = renderHook(() => useOpenReviewPanel(options));
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["review-video"]);
    act(() => useWorkflowStore.getState().selectNode(null));

    act(() => useWorkflowStore.setState((state) => ({
      nodes: state.nodes.map((item) => ({ ...item, data: { ...item.data, stage: "Review", progress: 75 } })),
    })));
    rerender();

    expect(useWorkflowStore.getState().selectedNodeIds).toEqual([]);
  });

  it("opens the panel again when a retry reaches review", () => {
    useWorkflowStore.setState({ nodes: [node("review-video", "waiting_for_review")] });
    renderHook(() => useOpenReviewPanel(options));
    act(() => useWorkflowStore.getState().selectNode(null));
    setStatus("running");
    setStatus("waiting_for_review");
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["review-video"]);
  });

  it("opens an already waiting review once its workflow is ready", () => {
    useWorkflowStore.setState({ nodes: [node("review-video", "waiting_for_review")] });
    const { rerender } = renderHook((enabled) => useOpenReviewPanel({ ...options, enabled }), { initialProps: false });
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual([]);
    rerender(true);
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["review-video"]);
  });

  it("opens review for a new group even when the waiting status is unchanged", () => {
    useWorkflowStore.setState({ nodes: [node("review-video", "waiting_for_review")] });
    const { rerender } = renderHook((runGroupId) => useOpenReviewPanel({ ...options, runGroupId }), { initialProps: "first" });
    act(() => useWorkflowStore.getState().selectNode(null));
    rerender("second");
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["review-video"]);
  });

  it("ignores waiting nodes without an open run", () => {
    useWorkflowStore.setState({ nodes: [node("review-video", "waiting_for_review")] });
    renderHook(() => useOpenReviewPanel({ ...options, designJobId: null, runGroupId: null, videoRunId: null }));
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual([]);
  });

  it("opens the next review once the earlier review finishes", () => {
    useWorkflowStore.setState({ nodes: [node("design-approval", "waiting_for_review"), node("approval-gate", "waiting_for_input")] });
    renderHook(() => useOpenReviewPanel(options));
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["design-approval"]);
    act(() => useWorkflowStore.getState().setNodeStatus("design-approval", "success"));
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["approval-gate"]);
  });

  it("keeps design approval open while an existing design is being regenerated", () => {
    useWorkflowStore.setState({ nodes: [node("design-approval", "waiting_for_review"), node("approval-gate", "waiting_for_input")] });
    renderHook(() => useOpenReviewPanel(options));
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["design-approval"]);
    const regeneratingJob: BatchJobDetail = {
      id: "job", batchId: "batch", batchName: "Batch", status: "queued", totalProducts: 1, processedProducts: 0,
      failedProducts: 0, progressPercentage: 0, startedAt: null, completedAt: null, variationCount: 1, aspectRatio: "1:1",
      counters: { pending: 0, processing: 1, completed: 0, failed: 0 }, requireApproval: true,
      products: [{
        id: "row", productId: "product", productName: "Tee", productType: "tshirt", sequence: 0,
        status: "generating_image", errorMessage: null, images: [{ id: "old", imageUrl: "/old.png", variationIndex: 0,
          widthPx: 512, heightPx: 512, approvalStatus: "pending" }],
      }],
    };
    act(() => {
      useWorkflowRunStore.getState().setJob(regeneratingJob);
      useWorkflowStore.getState().setNodeStatus("design-approval", "idle");
    });
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["design-approval"]);
    act(() => {
      useWorkflowRunStore.getState().setJob({ ...regeneratingJob, status: "completed" });
      useWorkflowStore.getState().setNodeStatus("design-approval", "waiting_for_review");
    });
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["design-approval"]);
  });
});
