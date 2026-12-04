"use client";
import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { getErrorMessage } from "@/helpers/error-message";
import { showToast, showWorkflowActionToast } from "@/helpers/toast";
import { hasListingSteps, isBatchRunNode, isServerRunNode, toCanvasStatus } from "@/helpers/workflow-run";
import { useStartWorkflowRun } from "@/hooks/mutations/use-start-workflow-run";
import { useWorkflowRunAction } from "@/hooks/mutations/use-workflow-run-action";
import { useWorkflowRun } from "@/hooks/queries/use-workflow-run";
import { NEXT_PART_PARAM } from "@/hooks/use-batch-run";
import { useListingStream } from "@/hooks/use-listing-stream";
import { useWorkflowStore } from "@/stores/workflow";
import type { WorkflowNodeRun } from "@/types/video-workflow";
import type { WorkflowNodeData } from "@/types/workflow";
import { uuid } from "@/utils/uuid";

/** The video run a reloaded page follows. (`job` in the same URL is the batch job the designs came from.) */
export const VIDEO_RUN_PARAM = "run";

const FINISHED_RUN_STATUSES = ["completed", "cancelled", "failed"];

// The server's run of the video steps: Mockup Approval, Generate Video, Review Video and Export ZIP.
export const useWorkflowRuntime = () => {
  const router = useRouter();
  const params = useSearchParams();
  const urlRunId = params.get(VIDEO_RUN_PARAM);
  const storedRunId = useWorkflowStore(state => state.videoRunId);
  const runId = urlRunId ?? storedRunId;
  const { data: run, isError, refetch } = useWorkflowRun(runId);
  const { mutate: start, isPending: isStarting } = useStartWorkflowRun();
  const { mutate: action, isPending: isActing } = useWorkflowRunAction();
  const workflowId = useWorkflowStore(state => state.workflowId);
  const setVideoRunId = useWorkflowStore(state => state.setVideoRunId);
  const { openStream: openListingStream } = useListingStream();
  // The URL decides when it changes: a run entering it is followed, and one leaving it is closed. Only a change counts,
  // since a run closed here leaves the store before it leaves the URL, and would otherwise be put back meanwhile.
  const previousUrlRunId = useRef<string | null>(null);
  useEffect(() => {
    const previous = previousUrlRunId.current;
    previousUrlRunId.current = urlRunId;
    if (urlRunId === previous) return;
    const stored = useWorkflowStore.getState().videoRunId;
    if (urlRunId && urlRunId !== stored) setVideoRunId(urlRunId);
    else if (!urlRunId && previous && stored === previous) setVideoRunId(null);
  }, [urlRunId, setVideoRunId]);
  // `onFailed` is called when no run was started, so a caller waiting for it can stop waiting.
  const startRun = (onFailed?: () => void) => {
    const state = useWorkflowStore.getState();
    if (!state.workflowId) { onFailed?.(); return; }
    if (state.isDirty) { showWorkflowActionToast("warning", "Save your configuration before running."); onFailed?.(); return; }
    const listingStreamId = hasListingSteps(state.nodes) ? openListingStream() : undefined;
    start({ workflowId: state.workflowId, revision: state.revision, key: uuid(), listingStreamId }, { onError: error => { showToast("error", getErrorMessage(error)); onFailed?.(); }, onSuccess: result => {
      // The listing is written while the run starts. Failing it does not stop a video, so it is easy to miss.
      if (result.nodes.some(node => node.nodeType === "generate-listing" && node.status === "failed"))
        showWorkflowActionToast("warning", `Listing content could not be generated. Open the Listing content node to try again${result.status === "failed" ? "." : "; the video steps go on."}`);
      // The other parameters stay: the batch job that made the designs is still open beside the new run.
      const query = new URLSearchParams(window.location.search);
      query.set("id", result.workflowId);
      query.set(VIDEO_RUN_PARAM, result.id);
      setVideoRunId(result.id);
      // The video part has started, so the note that it was still to come goes.
      query.delete(NEXT_PART_PARAM);
      router.replace(`/workflows?${query.toString()}`, { scroll: false });
    } });
  };
  const cancelRun = () => { if (run) action({ runId: run.id, expectedRevision: run.revision, action: "cancel" }); };
  const selectRun = (selectedRunId: string) => {
    setVideoRunId(selectedRunId);
    const query = new URLSearchParams(window.location.search);
    if (workflowId) query.set("id", workflowId);
    query.set(VIDEO_RUN_PARAM, selectedRunId);
    router.replace(`/workflows?${query.toString()}`, { scroll: false });
  };
  // Leaves the run where it is on the server and stops following it, so the next one starts from clean steps.
  const closeRun = () => {
    setVideoRunId(null);
    const query = new URLSearchParams(window.location.search);
    if (!query.has(VIDEO_RUN_PARAM)) return;
    query.delete(VIDEO_RUN_PARAM);
    const rest = query.toString();
    router.replace(rest ? `/workflows?${rest}` : "/workflows", { scroll: false });
  };
  return { run: run?.workflowId === workflowId ? run : undefined, runId, isRunning: Boolean(run && run.workflowId === workflowId && !FINISHED_RUN_STATUSES.includes(run.status)), isPending: isStarting || isActing, isError, refetch, startRun, cancelRun, selectRun, closeRun };
};

type SyncedStatus = Pick<WorkflowNodeData, "status" | "stage" | "progress">;

/**
 * What Mockup Approval is doing before the videos' runs exist:
 * - `preparing`: the mock-ups are being stored as video sources, so there is nothing to review yet (manual mode).
 * - `approving`: the server approves the mock-ups by itself and makes the model photos (automatic mode).
 * - `review`: the mock-ups are there to review; any model photos still being made arrive in them one by one (manual mode).
 * - `done`: the batch video run went past Mockup Approval (its videos started, or it finished): the step is done, even
 *   though no single video run is open to say so.
 */
export type MockupApprovalPhase = "preparing" | "approving" | "review" | "done";

const APPROVAL_PHASE_STATUS: Record<MockupApprovalPhase, SyncedStatus> = {
  preparing: { status: "running", stage: "Preparing mock-ups", progress: 0 },
  approving: { status: "running", stage: "Approving mock-ups", progress: 0 },
  review: { status: "waiting_for_input", stage: "Review mock-ups", progress: 0 },
  done: { status: "success", stage: null, progress: 100 },
};

/**
 * What the open video run (or the run being made ready) says about one step; null when it says nothing about it.
 * `approvingMockups` as `true` is the `approving` phase.
 */
export const videoSyncedStatus = (
  type: WorkflowNodeData["type"],
  step: Pick<WorkflowNodeRun, "status" | "stage" | "progress"> | undefined,
  hasBatchRun: boolean,
  approvingMockups: boolean | MockupApprovalPhase | null
): SyncedStatus | null => {
  let next: SyncedStatus | null = null;
  if (isServerRunNode(type)) next = step ? { status: toCanvasStatus(step.status), stage: step.stage, progress: step.progress } : { status: "idle", stage: null, progress: 0 };
  // Without a batch job these steps show what the video run recorded, and nothing once it is closed.
  else if (!hasBatchRun && isBatchRunNode(type)) next = { status: step ? toCanvasStatus(step.status) : "idle", stage: null, progress: 0 };
  // Until the videos' runs exist nothing else shows what Mockup Approval is doing.
  const phase = approvingMockups === true ? "approving" : approvingMockups || null;
  if (phase && type === "approval-gate" && next?.status === "idle") next = { ...APPROVAL_PHASE_STATUS[phase] };
  return next;
};

// Shows the open video run on the canvas. Mounted once, beside the hook that shows the batch job, so the two
// never write the same step: the video run owns the video steps, and the steps before them only while no batch
// job is open (the run records Product Input and Apply Mockup as done, and never touches the design steps).
/**
 * @param approvingMockups What Mockup Approval is doing while the batch video run has no video run yet (see
 * `MockupApprovalPhase`); `true` means the server approves the mock-ups and makes the model photos by itself.
 */
export const useVideoRunSync = (hasBatchRun: boolean, approvingMockups: boolean | MockupApprovalPhase | null = false) => {
  const { run } = useWorkflowRuntime();
  // Changes when the canvas gets its nodes, so a run that loaded first is still shown.
  const nodeSignature = useWorkflowStore(state => state.nodes.map(node => `${node.id}:${node.data.type}`).join("|"));
  useEffect(() => {
    useWorkflowStore.setState(state => {
      let changed = false;
      const nodes = state.nodes.map(node => {
        const step = run?.nodes.find(n => n.nodeId === node.id);
        const next = videoSyncedStatus(node.data.type, step, hasBatchRun, approvingMockups);
        if (!next || (next.status === node.data.status && (next.stage ?? null) === (node.data.stage ?? null) && (next.progress ?? 0) === (node.data.progress ?? 0))) return node;
        changed = true;
        return { ...node, data: { ...node.data, ...next } };
      });
      return changed ? { nodes } : state;
    });
  }, [run, hasBatchRun, approvingMockups, nodeSignature]);
};
