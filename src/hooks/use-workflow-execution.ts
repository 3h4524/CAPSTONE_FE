"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { batchJobKeys, listBatchJobs } from "@/api/batch-jobs";
import { importGeneratedMockups } from "@/api/generated-mockups";
import { getRunGroup, getRunGroupFollowUp, listRunGroups, runGroupKeys, startRunGroupFollowUp } from "@/api/run-groups";
import { actOnWorkflowRun, getWorkflowRun, videoWorkflowKeys } from "@/api/video-workflow";
import { RUN_GROUP_PARAM } from "@/constants/run-group";
import { WORKFLOW_NODE_DEFINITIONS } from "@/constants/workflow";
import { getErrorMessage } from "@/helpers/error-message";
import { confirmRunCost } from "@/helpers/run-cost";
import { publishConnectionIssue } from "@/helpers/shop-connections";
import { showWorkflowActionToast } from "@/helpers/toast";
import { readString } from "@/helpers/workflow-config";
import {
  extractMockupSelection,
  findVideoDurationIssue,
  followsDesigns,
  hasBatchSteps,
  hasListingSteps,
  hasServerPart,
  hasVideoSteps,
  runsPerDesign,
} from "@/helpers/workflow-run";
import {
  batchHasNewWork,
  followUpConfirmRequest,
  listSteps,
  planFinishedRuns,
  readFinishedRuns,
} from "@/helpers/workflow-run-finished";
import { useCancelRunGroup, useResumeRunGroup, useStartRunGroup } from "@/hooks/mutations/use-run-group-actions";
import { ACTIVE_RUN_GROUP_STATUSES, useRunGroup } from "@/hooks/queries/use-run-group";
import { useShopConnections } from "@/hooks/queries/use-shop-connections";
import { applySelectionAndGenerateMockups, BATCH_JOB_PARAM, NEXT_PART_PARAM, useBatchRun } from "@/hooks/use-batch-run";
import { useOpenReviewPanel } from "@/hooks/use-open-review-panel";
import { useRunGroupSync } from "@/hooks/use-run-group-sync";
import { type MockupApprovalPhase, useVideoRunSync, useWorkflowRuntime, VIDEO_RUN_PARAM } from "@/hooks/use-workflow-runtime";
import { askCostConfirm } from "@/stores/cost-confirm";
import { useRunSimulationStore } from "@/stores/run-simulation";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowCommandStore,type WorkflowCommand } from "@/stores/workflow-command";
import { useWorkflowRunStore } from "@/stores/workflow-run";
import type { BatchJobSummary } from "@/types/batch-jobs";
import type { RunGroupSummary } from "@/types/video-workflow";
import { uuid } from "@/utils/uuid";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";

const findNode = (type: string) => useWorkflowStore.getState().nodes.find((node) => node.data.type === type);

/** The step's name as the canvas shows it. */
const stepLabel = (type: string) =>
  findNode(type)?.data.label ?? WORKFLOW_NODE_DEFINITIONS[type as keyof typeof WORKFLOW_NODE_DEFINITIONS]?.label ?? type;

/** Mock-up imports sent at once: each stores up to 24 images. */
const IMPORT_CONCURRENCY = 3;

// Stores the mock-ups composited for each product as video sources, a few products at a time, so they are waiting
// at Mockup Approval. A product whose import fails can still have its mock-ups added there.
const importMockups = async (queryClient: QueryClient, productIds: string[]) => {
  let failed = 0;
  for (let index = 0; index < productIds.length; index += IMPORT_CONCURRENCY) {
    const slice = productIds.slice(index, index + IMPORT_CONCURRENCY);
    const results = await Promise.allSettled(slice.map((productId) => importGeneratedMockups(productId)));
    results.forEach((result, offset) => {
      if (result.status === "fulfilled") {
        queryClient.setQueryData(videoWorkflowKeys.assets(slice[offset]), result.value.mockups);
        failed += result.value.failedCount;
      } else failed += 1;
    });
  }
  if (failed > 0)
    showWorkflowActionToast("warning", `${failed} mock-up${failed === 1 ? "" : "s"} could not be added for the videos. Add them again at Mockup Approval.`);
};

const timeOf = (value: string | null | undefined) => (value ? Date.parse(value) : Number.NaN);

/**
 * The batch video run that made a design job's videos. One started from the job names it; one started after it
 * without a job (Run again once every product had its design, so no new job was made) belongs to it when it started
 * after this job and before the batch's next one. A run whose videos started comes before one still at Mockup
 * Approval (an attempt that stopped there), and the newest before older ones.
 */
export const pickJobGroup = (groups: RunGroupSummary[], jobId: string, jobs: Pick<BatchJobSummary, "id" | "createdAt">[]) => {
  const start = timeOf(jobs.find((job) => job.id === jobId)?.createdAt);
  const next = jobs
    .map((job) => timeOf(job.createdAt))
    .filter((at) => at > start)
    .sort((left, right) => left - right)[0];
  const inWindow = (at: number) => at >= start && (next === undefined || at < next);
  const newest = groups
    .filter((group) => group.batchJobId === jobId || (!group.batchJobId && inWindow(timeOf(group.createdAt))))
    .sort((left, right) => timeOf(right.createdAt) - timeOf(left.createdAt));
  return newest.find((group) => group.targetCount > 0) ?? newest[0] ?? null;
};

/**
 * The batch video run made from a design job (see `pickJobGroup`) and the run of its first video to open with it.
 * Null when the job never got to its videos, or the list cannot be read.
 */
export const findJobVideos = async (queryClient: QueryClient, workflowId: string, jobId: string, batchId = "") => {
  try {
    const groups = await queryClient.fetchQuery({
      queryKey: runGroupKeys.list(workflowId),
      queryFn: () => listRunGroups(workflowId),
      staleTime: 0,
    });
    const jobs = batchId
      ? await queryClient
          .fetchQuery({ queryKey: batchJobKeys.byBatch(batchId), queryFn: () => listBatchJobs(batchId) })
          .catch(() => [])
      : [];
    const group = pickJobGroup(groups, jobId, jobs);
    if (!group) return null;
    const detail = await queryClient.fetchQuery({ queryKey: runGroupKeys.detail(group.id), queryFn: () => getRunGroup(group.id) });
    return { groupId: group.id, runId: detail.targets.find((target) => target.runId)?.runId ?? null };
  } catch {
    return null;
  }
};

// Starts the video part for the one product chosen at Mockup Approval (settings that fit one product only). Its
// composited mock-ups are stored as video sources first, so they are waiting at Mockup Approval when the run gets there.
// `onFailed` is called when no run was started.
const startSingleVideoRun = async (
  queryClient: QueryClient,
  startRun: (onFailed?: () => void) => void,
  onFailed?: () => void
) => {
  const productId = readString(findNode("product-input")?.data.config.productId);
  if (!productId) {
    showWorkflowActionToast("error", "These video settings make one product's video: choose it under Product for the video in Mockup Approval.");
    onFailed?.();
    return;
  }
  await importMockups(queryClient, [productId]);
  startRun(onFailed);
};

// One Run for the whole workflow, which has up to two parts with a different engine each. The design and mock-up
// steps run from here as a batch job (useBatchRun). The video steps run on the server: with Standard scenes as a
// batch video run, one video per design chosen at Mockup Approval; with AI scenes for one product
// (useWorkflowRuntime). This starts them in order, shows them on the canvas and stops whichever is working.
export const useWorkflowExecution = (activeWorkflowId: string | null, isEditorReady: boolean) => {
  const queryClient = useQueryClient();
  const router = useRouter();
  const params = useSearchParams();
  const videoIsNext = params.get(NEXT_PART_PARAM) === "video";
  const openJobId = params.get(BATCH_JOB_PARAM);
  const groupId = params.get(RUN_GROUP_PARAM);
  const batch = useBatchRun(activeWorkflowId, isEditorReady);
  const video = useWorkflowRuntime();
  const { data: group } = useRunGroup(groupId);
  const { mutateAsync: startGroup, isPending: isStartingGroup } = useStartRunGroup();
  const { mutate: cancelGroup, isPending: isCancellingGroup } = useCancelRunGroup();
  const { mutateAsync: resumeGroup, isPending: isResumingGroup } = useResumeRunGroup();
  const resuming = useRef(false);
  const [isResumingRun, setIsResumingRun] = useState(false);
  const hasBatchRun = useWorkflowRunStore((state) => state.step !== "idle" || state.job !== null);
  const mockupState = useWorkflowRunStore((state) => state.mockupState);
  const batchJobId = useWorkflowRunStore((state) => state.batchJobId);
  const setRunning = useWorkflowStore((state) => state.setRunning);
  const selectNode = useWorkflowStore((state) => state.selectNode);
  const publishesToEtsy = useWorkflowStore((state) => state.nodes.some((node) => node.data.type === "publish-etsy"));
  const publishesToPrintify = useWorkflowStore((state) => state.nodes.some((node) => node.data.type === "publish-printify"));
  const connections = useShopConnections({ etsy: publishesToEtsy, printify: publishesToPrintify });
  useRunGroupSync(group?.workflowId === activeWorkflowId ? groupId : null);

  // A group waiting at Mockup Approval leaves the settings open: the scenes saved there are the ones it uses.
  // ... as does one still being made ready in the background, before its videos start by themselves.
  const groupWorking = group?.status === "running" || group?.preparing === true;
  // From the mock-ups being done to the batch video run being started: the Run goes on. It stays on until the started
  // group is the one in the URL, since the URL changes a moment after the start returns: without it the Run would stop
  // for a render or two, and the panels hidden while it runs would open and close again.
  const [isLaunchingVideo, setIsLaunchingVideo] = useState(false);
  const [launchedFromGroupId, setLaunchedFromGroupId] = useState(groupId);
  if (launchedFromGroupId !== groupId) {
    setLaunchedFromGroupId(groupId);
    setIsLaunchingVideo(false);
  }
  // The job whose video part could not be started from here, so the Run does not wait for it any more.
  const [videoStartFailedFor, setVideoStartFailedFor] = useState<string | null>(null);
  // Between the mock-ups being done and the video part being started (by the effect below) nothing else is working,
  // so the Run would stop for a moment there too.
  const awaitingVideo =
    videoIsNext && mockupState === "done" && Boolean(batchJobId) && !video.runId && videoStartFailedFor !== batchJobId;
  const isRunning =
    batch.isBusy || video.isRunning || groupWorking || isStartingGroup || isResumingRun || isLaunchingVideo || awaitingVideo;
  // Mockup Approval is the step at work until the videos' runs exist: the mock-ups are imported, approved and the model
  // photos made, with no node otherwise showing it.
  // An automatic Mockup Approval approves them by itself and the seller waits. A manual one has nothing to review while
  // the mock-ups are stored as video sources, and from then on they are there to review, model photos still being made
  // included: they arrive in the strip one by one, so the step is not shown as running.
  const automaticApproval = useWorkflowStore(
    (state) => state.nodes.find((node) => node.data.type === "approval-gate")?.data.config.mode === "auto"
  );
  const ownGroup = group?.workflowId === activeWorkflowId ? group : undefined;
  const waitingForReview = ownGroup?.status === "waiting_for_targets";
  // Past Mockup Approval: its videos started (or it finished). A run stopped before any video started never got past it.
  const pastApproval =
    ownGroup !== undefined &&
    ownGroup.status !== "waiting_for_targets" &&
    (ownGroup.status !== "cancelled" || ownGroup.targets.some((target) => target.runId));
  const approvalPhase: MockupApprovalPhase | null = isLaunchingVideo || awaitingVideo
    ? automaticApproval ? "approving" : "preparing"
    : waitingForReview && automaticApproval
      // Started with the designs, it has nothing to approve before the first one's mock-ups are made.
      ? ownGroup?.preparing && (ownGroup.targets.length > 0 || !batch.isBusy) ? "approving" : null
      : waitingForReview ? "review"
      // Started with the designs, it goes on approving the mock-ups of the designs still being made.
      : pastApproval ? (automaticApproval && batch.isBusy ? "approving" : "done") : null;
  useVideoRunSync(hasBatchRun, approvalPhase);
  useOpenReviewPanel({
    workflowId: activeWorkflowId,
    enabled: isEditorReady,
    designJobId: openJobId ?? batchJobId,
    runGroupId: ownGroup?.id ?? null,
    videoRunId: video.runId,
  });
  useEffect(() => {
    // Loading the graph resets the editor state, including isRunning, even if the run loaded first.
    if (!isEditorReady) return;
    setRunning(isRunning);
    if (isRunning) useRunSimulationStore.getState().clearImages();
  }, [isEditorReady, isRunning, setRunning]);

  // An automatic Mockup Approval approves the mock-ups on the server: their cards read them again when the run moves
  // on (prepared, started, finished), not on every change, since each read signs their image links anew. The same when
  // the mock-ups of a design change in number (a model photo was made), so the new one is there to review.
  const mockupTotal = group?.targets.reduce((sum, target) => sum + target.mockupCount, 0) ?? 0;
  const groupPhase = group ? `${group.id}:${group.status}:${group.preparing ? "preparing" : ""}:${mockupTotal}` : null;
  useEffect(() => {
    if (groupPhase) void queryClient.invalidateQueries({ queryKey: ["mockup-assets"] });
  }, [groupPhase, queryClient]);

  // After Continue the canvas follows the first design's run (see RunGroupPanel). An automatic Mockup Approval starts
  // the videos' runs on the server, with no Continue: without this the canvas follows none of them, so the video steps
  // never show as running and the run camera stays on Mockup Approval. Once per group, so a run closed later stays closed.
  const firstGroupRunId =
    ownGroup?.status === "running" ? (ownGroup.targets.find((target) => target.runId)?.runId ?? null) : null;
  const followedGroupFor = useRef<string | null>(null);
  const selectVideoRun = useRef(video.selectRun);
  useEffect(() => {
    selectVideoRun.current = video.selectRun;
  });
  useEffect(() => {
    if (!ownGroup || !firstGroupRunId || followedGroupFor.current === ownGroup.id) return;
    // A run of an earlier group is closed by RunGroupBar first; this one is followed once it has gone.
    const followsOwnRun = ownGroup.targets.some((target) => target.runId === video.runId);
    if (video.runId && !followsOwnRun) return;
    followedGroupFor.current = ownGroup.id;
    if (!video.runId) selectVideoRun.current(firstGroupRunId);
  }, [ownGroup, firstGroupRunId, video.runId]);

  // The job whose video part was started from here, so it is started once however often the page re-renders.
  const videoStartedFor = useRef<string | null>(null);
  // The job stopped by the person, in case its run was still being started then.
  const stoppedJob = useRef<string | null>(null);
  // Counted so the effect below looks again when a job's mock-ups were already done by the time its early start failed.
  const [startWithDesignsFailed, setStartWithDesignsFailed] = useState(0);
  // Set when this page started the video run, so only that run points the person to Mockup Approval.
  const announceWaiting = useRef(false);
  const startVideo = useRef(video.startRun);
  const closeVideo = useRef(video.closeRun);
  useEffect(() => {
    startVideo.current = video.startRun;
    closeVideo.current = video.closeRun;
  });

  // Opening another job stops following the video run of the one before (it goes on on the server). An earlier job
  // opened from Previous runs then gets its own videos back: the batch video run made from it, with its first video's
  // run open, so the video steps show their status, settings and videos as they were. A Run closes the old video run
  // itself before its job enters the URL and makes that job's videos later, and a reloaded page keeps both.
  const shownJobId = useRef(openJobId);
  const reopenJobVideos = useRef<(jobId: string) => Promise<void>>(async () => {});
  useEffect(() => {
    reopenJobVideos.current = async (jobId: string) => {
      const workflowId = useWorkflowStore.getState().workflowId;
      if (!workflowId) return;
      const found = await findJobVideos(queryClient, workflowId, jobId, readString(findNode("product-input")?.data.config.batchId));
      const query = new URLSearchParams(window.location.search);
      // The person may have opened another job, or started a Run, while this was read.
      if (query.get(BATCH_JOB_PARAM) !== jobId || query.has(NEXT_PART_PARAM)) return;
      if (!found) {
        if (!query.has(RUN_GROUP_PARAM)) return;
        query.delete(RUN_GROUP_PARAM);
      } else {
        query.set(RUN_GROUP_PARAM, found.groupId);
        if (found.runId) query.set(VIDEO_RUN_PARAM, found.runId);
        useWorkflowStore.getState().setVideoRunId(found.runId);
      }
      router.replace(`/workflows?${query.toString()}`, { scroll: false });
    };
  });
  useEffect(() => {
    if (openJobId === shownJobId.current) return;
    shownJobId.current = openJobId;
    if (openJobId) closeVideo.current();
  }, [openJobId]);
  // Once per job and workflow, as soon as the workflow is on the canvas: also for a page opened on a job (from the
  // Jobs menu of the Batches page, or reloaded), whose videos are not in the URL yet. A page reloaded with this job's
  // videos already in the URL keeps them; a job chosen later always replaces the videos of the one before.
  const firstJobId = useRef(openJobId);
  const reopenedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!openJobId || !activeWorkflowId || !isEditorReady) return;
    const key = `${activeWorkflowId}:${openJobId}`;
    if (reopenedFor.current === key) return;
    reopenedFor.current = key;
    const query = new URLSearchParams(window.location.search);
    // A Run that just started this job makes its own videos once its mock-ups are done.
    if (query.has(NEXT_PART_PARAM)) return;
    if (openJobId === firstJobId.current && query.has(RUN_GROUP_PARAM)) return;
    void reopenJobVideos.current(openJobId);
  }, [openJobId, activeWorkflowId, isEditorReady]);

  // Starts the batch video run of a design job (or of the whole batch) and points the person to Mockup Approval.
  const startVideoGroup = useRef<(jobId: string | null) => Promise<void>>(async () => {});
  useEffect(() => {
    startVideoGroup.current = async (jobId: string | null) => {
      const { workflowId, revision, nodes } = useWorkflowStore.getState();
      if (!workflowId) return;
      const withVideo = hasVideoSteps(nodes);
      setIsLaunchingVideo(true);
      try {
        // The server stores the mock-ups as video sources and, at the same time, makes the model photos from the
        // composites, so the group is started at once instead of after the mock-ups are stored. The cost was shown on
        // Run: the model photos and AI clips are made from here without asking again.
        const started = await startGroup({ workflowId, revision, key: uuid(), batchJobId: jobId });
        useWorkflowStore.getState().setVideoRunId(null);
        const query = new URLSearchParams(window.location.search);
        query.set(RUN_GROUP_PARAM, started.id);
        query.delete(NEXT_PART_PARAM);
        query.delete(VIDEO_RUN_PARAM);
        router.replace(`/workflows?${query.toString()}`, { scroll: false });
        if (started.preparing && findNode("approval-gate")?.data.config.mode !== "auto") {
          // Manual: nothing starts by itself. The mock-ups are there to review while the model photos are being made.
          const gate = findNode("approval-gate");
          if (gate) selectNode(gate.id);
          showWorkflowActionToast("info", "The mock-ups appear for review as they are stored. Model photos for the scenes with a person follow as they are made.");
        } else if (started.preparing) {
          showWorkflowActionToast("info", withVideo ? "Getting the videos ready. They start by themselves." : "Approving the mock-ups. The run goes on by itself.");
        } else if (started.status === "waiting_for_targets") {
          const gate = findNode("approval-gate");
          if (gate) selectNode(gate.id);
          showWorkflowActionToast(
            started.notice ? "warning" : "info",
            started.notice
              ? `The run did not go on by itself. ${started.notice}`
              : withVideo
                ? "Approve the mock-ups of each design that should get a video, then choose Continue."
                : "Approve the mock-ups of each design to continue with, then choose Continue."
          );
        } else {
          // Mockup Approval is on Approve automatically: the mock-ups are approved and the run is on its way.
          showWorkflowActionToast(
            started.notice ? "warning" : "success",
            started.notice ?? (withVideo ? "Mock-ups approved automatically. The videos are starting." : "Mock-ups approved automatically. The run goes on.")
          );
        }
        // The launch ends once the URL shows the started group (see `launchedFromGroupId`).
      } catch (error) {
        setIsLaunchingVideo(false);
        if (jobId) setVideoStartFailedFor(jobId);
        showWorkflowActionToast("error", `${withVideo ? "The videos" : "The run"} could not be started. ${getErrorMessage(error)}`);
      }
    };
  });

  // Starts the run of a design job together with it, so each product goes on as soon as its own design is made instead
  // of after the slowest one. When the server cannot (the plan, the number of products...), nothing is said and the
  // note in the URL stays: the run starts once every mock-up is made, as it would have.
  const startWithDesigns = async (jobId: string) => {
    const { workflowId, revision } = useWorkflowStore.getState();
    if (!workflowId) return;
    videoStartedFor.current = jobId;
    try {
      const started = await startGroup({ workflowId, revision, key: uuid(), batchJobId: jobId }, { onError: () => {} });
      if (stoppedJob.current === jobId) {
        cancelGroup({ groupId: started.id, expectedRevision: started.revision });
        return;
      }
      // Another job was opened while it was starting: the run goes on on the server.
      if (useWorkflowRunStore.getState().batchJobId !== jobId) return;
      useWorkflowStore.getState().setVideoRunId(null);
      const query = new URLSearchParams(window.location.search);
      query.set(BATCH_JOB_PARAM, jobId);
      query.set(RUN_GROUP_PARAM, started.id);
      query.delete(NEXT_PART_PARAM);
      query.delete(VIDEO_RUN_PARAM);
      router.replace(`/workflows?${query.toString()}`, { scroll: false });
    } catch {
      videoStartedFor.current = null;
      setStartWithDesignsFailed((count) => count + 1);
    }
  };

  // A Run that includes the video leaves a note in the URL. Once the mock-ups of its batch job are made the
  // video part follows, also on a page that was reloaded in the meantime.
  useEffect(() => {
    if (!videoIsNext || mockupState !== "done" || !batchJobId || video.runId) return;
    if (videoStartedFor.current === batchJobId) return;
    videoStartedFor.current = batchJobId;
    if (runsPerDesign(useWorkflowStore.getState().nodes)) {
      void startVideoGroup.current(batchJobId);
      return;
    }
    // Video settings for one product: the video is made for the product chosen at Mockup Approval. When this job made
    // nothing for it, the video would show none of the mock-ups just made, so it waits for one of the job's products.
    const videoProductId = readString(findNode("product-input")?.data.config.productId);
    const jobProducts = useWorkflowRunStore.getState().job?.products ?? [];
    if (videoProductId && jobProducts.length > 0 && !jobProducts.some((product) => product.productId === videoProductId)) {
      const query = new URLSearchParams(window.location.search);
      query.delete(NEXT_PART_PARAM);
      router.replace(`/workflows?${query.toString()}`, { scroll: false });
      const gate = findNode("approval-gate") ?? findNode("product-input");
      if (gate) selectNode(gate.id);
      showWorkflowActionToast("warning", `The video was not started: its product is not in this run. Choose ${jobProducts.length === 1 ? jobProducts[0].productName : "one of this run's products"} under Product for the video in Mockup Approval, save, then Run again.`);
      return;
    }
    announceWaiting.current = true;
    // The note leaves the URL together with the video run entering it (see useWorkflowRuntime).
    const jobId = batchJobId;
    void startSingleVideoRun(queryClient, (onFailed) => startVideo.current(onFailed), () => setVideoStartFailedFor(jobId));
  }, [videoIsNext, mockupState, batchJobId, video.runId, startWithDesignsFailed, queryClient, router, selectNode]);

  const videoStatus = video.run?.status;
  useEffect(() => {
    if (!announceWaiting.current || videoStatus !== "waiting_for_input") return;
    announceWaiting.current = false;
    const gate = findNode("approval-gate");
    if (gate) selectNode(gate.id);
    showWorkflowActionToast(
      "info",
      hasVideoSteps(useWorkflowStore.getState().nodes)
        ? "Approve the mock-ups to use in the video, then continue."
        : "Approve the mock-ups to publish, then choose Continue."
    );
  }, [videoStatus, selectNode]);

  // A finished batch run keeps the workflow it was made with. Steps the seller added since (Push to Instagram, Publish to
  // Etsy, Export ZIP, Listing content) run in a follow-up run: it keeps everything the finished run made and runs only
  // them, once the seller confirms. False when nothing was added, so the Run says the run is finished.
  const runNewSteps = async (groupId: string): Promise<boolean> => {
    try {
      const followUp = await getRunGroupFollowUp(groupId);
      if (followUp.newSteps.length === 0 || followUp.runs === 0) return false;
      if (!(await askCostConfirm(followUpConfirmRequest(followUp, stepLabel)))) return true;
      const { revision } = useWorkflowStore.getState();
      const started = await startRunGroupFollowUp({ groupId, revision, key: uuid() });
      queryClient.setQueryData(runGroupKeys.detail(started.id), started);
      const query = new URLSearchParams(window.location.search);
      query.set(RUN_GROUP_PARAM, started.id);
      query.delete(NEXT_PART_PARAM);
      query.delete(VIDEO_RUN_PARAM);
      router.replace(`/workflows?${query.toString()}`, { scroll: false });
      showWorkflowActionToast("info", `Running ${listSteps(followUp.newSteps.map(stepLabel))}. What the run made before stays as it is.`);
    } catch (error) {
      // A step that cannot be added (one that makes a video), a shop that is not connected...: the server says why.
      showWorkflowActionToast("error", getErrorMessage(error));
    }
    return true;
  };

  // With the batch video run (or the single run) open on the canvas finished, a Run goes on with it instead of starting
  // a new one from Mockup Approval: each failed step after it (Push to Instagram, Export ZIP, Listing content...) runs
  // again on its own, and a batch run whose steps all succeeded goes on only with the steps added since (runNewSteps).
  // True when the Run was handled here.
  // A batch with something new to make (products added since, a job still working) runs as before, as does a single
  // run made for another product than the one chosen now.
  const goOnWithFinishedRun = async (batchVideos: boolean): Promise<boolean> => {
    const ownGroupId = ownGroup?.id ?? null;
    const singleRun = !ownGroupId && !batchVideos ? video.run : undefined;
    if (!ownGroupId && !singleRun) return false;
    if (singleRun && singleRun.productId !== readString(findNode("product-input")?.data.config.productId)) return false;
    try {
      const { nodes } = useWorkflowStore.getState();
      const batchId = readString(findNode("product-input")?.data.config.batchId);
      if (hasBatchSteps(nodes) && batchId && (await batchHasNewWork(queryClient, batchId))) return false;
      const runs = await readFinishedRuns(queryClient, { groupId: ownGroupId, runId: singleRun?.id ?? null });
      if (!runs) return false;
      const { retries, videoFailed } = planFinishedRuns(runs);
      if (retries.length === 0 && videoFailed === 0) {
        // Steps added to the workflow since the run finished run on their own, in a run that keeps what it made.
        if (ownGroupId && (await runNewSteps(ownGroupId))) return true;
        showWorkflowActionToast("info", "This run is already finished: every step is done. Add new products to the batch to run again.");
        return true;
      }
      let retried = 0;
      for (const retry of retries) {
        try {
          const run = await actOnWorkflowRun({ runId: retry.runId, expectedRevision: retry.expectedRevision, action: retry.action });
          queryClient.setQueryData(videoWorkflowKeys.run(run.id), run);
          retried += 1;
        } catch (error) {
          showWorkflowActionToast("error", `${stepLabel(retry.nodeType)} could not be retried. ${getErrorMessage(error)}`);
        }
      }
      if (ownGroupId) await queryClient.invalidateQueries({ queryKey: runGroupKeys.detail(ownGroupId) });
      if (retried > 0) {
        const steps = [...new Set(retries.map((retry) => stepLabel(retry.nodeType)))].join(", ");
        showWorkflowActionToast("info", `Retrying ${steps} from where ${retried === 1 ? "it" : "they"} failed.`);
      }
      if (videoFailed > 0) {
        const generate = findNode("generate-video");
        if (generate) selectNode(generate.id);
        showWorkflowActionToast(
          "warning",
          `The video of ${videoFailed === 1 ? "1 design" : `${videoFailed} designs`} failed. Retry it from Generate Video, where its settings and cost are confirmed.`
        );
      }
      return true;
    } catch (error) {
      showWorkflowActionToast("error", `The run could not be read. ${getErrorMessage(error)}`);
      return true;
    }
  };

  // Run on a stopped run means continue that run. Its saved per-design settings can differ from the workflow
  // used for a new run, so neither a new-run estimate nor a new group may replace them here.
  const resumeStoppedRun = async (): Promise<boolean> => {
    const single = !ownGroup ? video.run : undefined;
    if (ownGroup?.status !== "cancelled" && single?.status !== "cancelled") return false;
    if (single && single.productId !== readString(findNode("product-input")?.data.config.productId)) return false;
    if (resuming.current) return true;
    resuming.current = true;
    setIsResumingRun(true);
    try {
      if (ownGroup) {
        const fresh = await getRunGroup(ownGroup.id);
        if (fresh.workflowId !== activeWorkflowId) throw new Error("This run belongs to another workflow.");
        if (fresh.status === "cancelled") await resumeGroup({ groupId: fresh.id, expectedRevision: fresh.revision });
        else queryClient.setQueryData(runGroupKeys.detail(fresh.id), fresh);
        // The group's runs were queued again: refresh the open run as well as its group.
        if (video.runId) await queryClient.invalidateQueries({ queryKey: videoWorkflowKeys.run(video.runId) });
      } else if (single) {
        const fresh = await getWorkflowRun(single.id);
        if (fresh.workflowId !== activeWorkflowId) throw new Error("This run belongs to another workflow.");
        const continued = fresh.status === "cancelled"
          ? await actOnWorkflowRun({ runId: fresh.id, expectedRevision: fresh.revision, action: "resume" })
          : fresh;
        queryClient.setQueryData(videoWorkflowKeys.run(continued.id), continued);
      }
    } catch (error) {
      showWorkflowActionToast("error", `The stopped run could not be resumed. ${getErrorMessage(error)}`);
    } finally {
      resuming.current = false;
      setIsResumingRun(false);
    }
    return true;
  };

  const start = async () => {
    const { nodes, isDirty } = useWorkflowStore.getState();
    // After Mockup Approval the server goes on for each design approved there (a video, publishing, listing content),
    // or, with video settings that fit one product only, for the product chosen there.
    const wantsServerPart = hasServerPart(nodes);
    const batchVideos = runsPerDesign(nodes);
    // Publishing comes last, after every paid step and both approvals: a shop that is not connected stops the
    // run here instead of there. The backend checks the same when the run starts.
    const unpublishable = nodes.find((node) => publishConnectionIssue(node.data.type, connections));
    if (unpublishable) {
      showWorkflowActionToast("error", publishConnectionIssue(unpublishable.data.type, connections)!.message);
      selectNode(unpublishable.id);
      return;
    }
    // The server reads the video settings only once the mock-ups are made: a video of the wrong length is stopped
    // here, before any design or mock-up is paid for, instead of at Mockup Approval.
    const durationIssue = findVideoDurationIssue(nodes);
    if (durationIssue) {
      showWorkflowActionToast("error", durationIssue.message);
      if (durationIssue.nodeId) selectNode(durationIssue.nodeId);
      return;
    }
    const listingOnly = hasListingSteps(nodes) && !hasBatchSteps(nodes) && !wantsServerPart;
    if (listingOnly) {
      if (isDirty) {
        showWorkflowActionToast("warning", "Save your configuration before running.");
        return;
      }
      if (await resumeStoppedRun()) return;
      const input = findNode("product-input");
      if (input && !readString(input.data.config.productId)) {
        showWorkflowActionToast("error", "Choose the product for listing content in Product input.");
        selectNode(input.id);
        return;
      }
      video.closeRun();
      video.startRun();
      return;
    }
    if (wantsServerPart) {
      // The video or publishing part is made from the saved workflow.
      if (isDirty) {
        showWorkflowActionToast("warning", "Save your configuration before running.");
        return;
      }
      if (await resumeStoppedRun()) return;
      const input = findNode("product-input");
      if (!batchVideos && input && !readString(input.data.config.productId)) {
        showWorkflowActionToast("error", "These video settings make one product's video: choose it under Product for the video in Mockup Approval.");
        selectNode(findNode("approval-gate")?.id ?? input.id);
        return;
      }
    }
    // A run that already went through on the canvas is not started again from Mockup Approval: a failed step goes
    // again from where it failed, and a run whose steps are all done has nothing left to run.
    if (wantsServerPart && (await goOnWithFinishedRun(batchVideos))) return;
    // What the Run will cost is shown first, item by item, from the saved workflow. Unsaved changes are not in it,
    // so a canvas with unsaved design settings runs without the estimate (the video part asks to save above).
    const { workflowId } = useWorkflowStore.getState();
    if (workflowId && !isDirty && !(await confirmRunCost(workflowId))) return;

    // An earlier video run is finished by now (a working one shows Stop), so its steps start clean.
    video.closeRun();

    if (hasBatchSteps(nodes) || !wantsServerPart) {
      // When it starts a job, the note that the video (or publishing) is next goes into the URL with the job.
      const outcome = await batch.start({ videoFollows: wantsServerPart });
      const { batchJobId: jobId } = useWorkflowRunStore.getState();
      if (outcome === "started" && jobId && followsDesigns(nodes)) await startWithDesigns(jobId);
      if (outcome !== "nothing-pending") return;
    }
    if (batchVideos) {
      await startVideoGroup.current(null);
      return;
    }
    announceWaiting.current = true;
    await startSingleVideoRun(queryClient, video.startRun);
  };

  const cancel = () => {
    if (group && ACTIVE_RUN_GROUP_STATUSES.includes(group.status) && !batch.isBusy) {
      cancelGroup({ groupId: group.id, expectedRevision: group.revision });
      return;
    }
    if (video.isRunning && !batch.isBusy) {
      video.cancelRun();
      return;
    }
    stoppedJob.current = batchJobId;
    // Started with its designs, the run stops with them. Its revision moves on with every product, so it is read again.
    if (group && ACTIVE_RUN_GROUP_STATUSES.includes(group.status) && group.batchJobId === batchJobId)
      void getRunGroup(group.id)
        .then((fresh) => cancelGroup({ groupId: fresh.id, expectedRevision: fresh.revision }))
        .catch((error: unknown) => showWorkflowActionToast("error", getErrorMessage(error)));
    // Stopping the designs also drops the video that was to follow them.
    const query = new URLSearchParams(window.location.search);
    if (query.has(NEXT_PART_PARAM)) {
      query.delete(NEXT_PART_PARAM);
      router.replace(`/workflows?${query.toString()}`, { scroll: false });
    }
    void batch.cancel();
  };

  const continueRun = async ({ stage, batchJobId, runGroupId, runId, workflowId }: WorkflowCommand) => {
    const query = new URLSearchParams(window.location.search);
    if ((stage === "design_approval" || stage === "designs_ready") && batchJobId) {
      const mockupNode = findNode("apply-mockup");
      if (!mockupNode || extractMockupSelection(mockupNode.data.config).templateIds.length === 0) {
        showWorkflowActionToast("warning", "Choose mock-up templates in the Apply mock-up node first.");
        if (mockupNode) selectNode(mockupNode.id);
        return;
      }
      if (query.get(BATCH_JOB_PARAM) !== batchJobId) {
        query.set(BATCH_JOB_PARAM, batchJobId);
        if (hasServerPart(useWorkflowStore.getState().nodes)) query.set(NEXT_PART_PARAM, "video");
        router.replace(`/workflows?${query.toString()}`, { scroll: false });
      }
      if (useWorkflowRunStore.getState().batchJobId !== batchJobId) useWorkflowRunStore.getState().attach(workflowId, batchJobId);
      await applySelectionAndGenerateMockups(batchJobId, queryClient);
      return;
    }
    if (runGroupId && query.get(RUN_GROUP_PARAM) !== runGroupId) {
      query.set(RUN_GROUP_PARAM, runGroupId);
      router.replace(`/workflows?${query.toString()}`, { scroll: false });
    } else if (runId && !runGroupId && query.get(VIDEO_RUN_PARAM) !== runId) {
      query.set(VIDEO_RUN_PARAM, runId);
      useWorkflowStore.getState().setVideoRunId(runId);
      router.replace(`/workflows?${query.toString()}`, { scroll: false });
    }
    const gate = findNode("approval-gate");
    if (gate) selectNode(gate.id);
    useWorkflowCommandStore.getState().requestPanelContinue({ id: uuid(), workflowId, requestedAt: Date.now() });
  };

  return { isRunning, isPending: video.isPending || isStartingGroup || isCancellingGroup || isResumingGroup || isResumingRun, start, cancel, continueRun };
};
