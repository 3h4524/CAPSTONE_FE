"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { batchJobKeys, cancelBatchJob, startBatchJob } from "@/api/batch-jobs";
import { batchKeys } from "@/api/batches";
import { applyBatchMockupTemplates, generateAllBatchMockups, getBatchJobMockups, getBatchMockupSelection, listMockupTemplates, mockupTemplateKeys } from "@/api/mockup-templates";
import { RUN_GROUP_PARAM } from "@/constants/run-group";
import { getErrorMessage } from "@/helpers/error-message";
import { countProductTypes, printifySelectionIssue } from "@/helpers/mockup-template";
import { showWorkflowActionToast } from "@/helpers/toast";
import { reportWorkflowContentIssues } from "@/helpers/workflow-content-issues";
import { effectiveMockupTarget } from "@/helpers/workflow-graph";
import {
  ACTIVE_JOB_STATUSES,
  deriveNodeStatuses,
  DESIGNS_READY_STATUSES,
  extractMockupSelection,
  extractRunPlan,
  FINISHED_JOB_STATUSES,
  isRunBusy,
  narrowMockupSelection,
  productsAwaitingReview,
  validateRunnable,
} from "@/helpers/workflow-run";
import { NothingPendingError, prepareRun, RunBlockedError } from "@/helpers/workflow-run-prepare";
import { useBatchJob } from "@/hooks/queries/use-batch-job";
import { i18n } from "@/i18n/client";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowContentIssuesStore } from "@/stores/workflow-content-issues";
import { useWorkflowRunStore } from "@/stores/workflow-run";
import type { BatchJobDetail } from "@/types/batch-jobs";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";

// The batch job a reloaded page follows. (`run` in the same URL is the video run.)
export const BATCH_JOB_PARAM = "job";

// Set to "video" while a run still has to go on to the video once its mock-ups are made, so a page that
// was reloaded in between carries on. Removed when the video part starts.
export const NEXT_PART_PARAM = "then";

/** How a start ended: the batch job is under way, there was nothing left to generate, or something has to be fixed first. */
export type BatchRunOutcome = "started" | "nothing-pending" | "blocked";

const setRunParam = (router: ReturnType<typeof useRouter>, batchJobId: string | null, videoFollows = false) => {
  const params = new URLSearchParams(window.location.search);
  if (batchJobId) params.set(BATCH_JOB_PARAM, batchJobId);
  else params.delete(BATCH_JOB_PARAM);
  if (batchJobId && videoFollows) params.set(NEXT_PART_PARAM, "video");
  else params.delete(NEXT_PART_PARAM);
  // A new run's videos form a new batch video run; the previous one stays on the server.
  if (batchJobId && videoFollows) params.delete(RUN_GROUP_PARAM);
  const query = params.toString();
  router.replace(query ? `/workflows?${query}` : "/workflows");
};

// Bumped by every start and every stop, so a start that is still preparing can tell it was stopped.
let activeRunToken = 0;

// Composites the selected mock-up templates onto every product's design. Safe to repeat: the
// backend reuses mock-ups that are already up to date.
// `onlyIfSelected` is for runs opened from history: a job that never had templates chosen is left
// alone instead of reporting an error nobody asked for.
export const generateRunMockups = async (batchJobId: string, options: { onlyIfSelected?: boolean } = {}) => {
  try {
    if (options.onlyIfSelected && (await getBatchMockupSelection(batchJobId)).templateIds.length === 0) return;
    if (useWorkflowRunStore.getState().batchJobId !== batchJobId) return;
    useWorkflowRunStore.getState().setMockupState("running");
    const result = await generateAllBatchMockups(batchJobId);
    if (useWorkflowRunStore.getState().batchJobId !== batchJobId) return;
    useWorkflowRunStore.getState().setMockupResult(result);
    useWorkflowRunStore.getState().setMockupState("done");
    if (result.noApprovedImageCount && result.generatedCount === 0 && result.images.length === 0) showWorkflowActionToast("warning", "None of the designs is approved yet. Approve at least one to make mock-ups.");
    else if (result.errors.length > 0) showWorkflowActionToast("warning", `Mock-ups finished with ${result.errors.length} problem${result.errors.length === 1 ? "" : "s"}. Open the Apply mock-up node to review them.`);
    else showWorkflowActionToast("success", `Mock-ups ready: ${result.images.length} image${result.images.length === 1 ? "" : "s"}.`);
  } catch (error) {
    if (useWorkflowRunStore.getState().batchJobId !== batchJobId) return;
    useWorkflowRunStore.getState().setMockupState("failed");
    showWorkflowActionToast("error", getErrorMessage(error));
  }
};

// Shows the mock-ups a job already has, without making any: after a reload the page knows nothing of them,
// and a job whose designs need approval must not have its mock-ups made until the person asks.
export const restoreRunMockups = async (batchJobId: string) => {
  try {
    const result = await getBatchJobMockups(batchJobId);
    const run = useWorkflowRunStore.getState();
    // Nothing made yet: the designs are still waiting for the review to finish.
    if (run.batchJobId !== batchJobId || run.mockupState !== "idle" || result.images.length === 0) return;
    run.setMockupResult(result);
    run.setMockupState("done");
  } catch {
    // Not being able to show them changes nothing: the panel can still ask for the mock-ups.
  }
};

// Sends the templates and colors currently chosen on the Apply mock-up node to the job, so a change
// made after the run started is what the next mock-ups use (the job only knows what was last saved).
// Returns false, after telling the user why, when nothing was saved.
export const saveRunMockupSelection = async (batchJobId: string): Promise<boolean> => {
  const { nodes, edges } = useWorkflowStore.getState();
  const node = nodes.find((item) => item.data.type === "apply-mockup");
  let selection = extractMockupSelection(node?.data.config ?? {});
  if (selection.templateIds.length === 0) {
    showWorkflowActionToast("error", "Choose at least one mock-up template in the node's Settings first.");
    return false;
  }
  try {
    let templates: Awaited<ReturnType<typeof listMockupTemplates>> | undefined;
    const allTemplates = async () => (templates ??= await listMockupTemplates());
    // The job takes only the templates its own products can use (see narrowMockupSelection).
    const job = useWorkflowRunStore.getState().job;
    if (job?.id === batchJobId) {
      selection = narrowMockupSelection(selection, await allTemplates(), countProductTypes(job.products));
      if (selection.templateIds.length === 0) {
        showWorkflowActionToast("error", "None of the chosen mock-up templates is for this run's products. Choose a template for them in the node's Settings first.");
        return false;
      }
    }
    // Mock-ups of a Printify product come from one linked template per product type, so they show what Printify prints.
    if (node && effectiveMockupTarget(node, nodes, edges) === "printify") {
      const { templateIds } = selection;
      const chosen = (await allTemplates()).filter((template) => templateIds.includes(template.id));
      if (chosen.length !== templateIds.length || printifySelectionIssue(chosen)) {
        showWorkflowActionToast("error", "The mock-ups are for a Printify product: choose one Printify template for each product type on Apply mock-up first.");
        return false;
      }
    }
    await applyBatchMockupTemplates(batchJobId, selection.templateIds, selection.garmentColors, selection.templateColors, selection.templateBackgrounds, undefined, selection.templatePlacements, selection.templateWraps);
    return true;
  } catch (error) {
    showWorkflowActionToast("error", getErrorMessage(error));
    return false;
  }
};

// Saves what the Apply mock-up node currently has chosen, then makes the mock-ups for the job (for a job that
// needs approval, from the approved designs). Used by "Continue" after reviewing and by "Apply & regenerate".
export const applySelectionAndGenerateMockups = async (batchJobId: string, queryClient: QueryClient) => {
  if (!(await saveRunMockupSelection(batchJobId))) return;
  await queryClient.invalidateQueries({ queryKey: mockupTemplateKeys.selection(batchJobId) });
  await generateRunMockups(batchJobId);
};

// Runs the design and mock-up steps of the open workflow against the batch-job API: approve the batch,
// save the mock-up selection, start image generation, follow the job, then composite the mock-ups. The job
// on the server drives the status of those steps; its id lives in the URL (?job=) so a reload picks it up.
export const useBatchRun = (activeWorkflowId: string | null, isEditorReady: boolean) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useSearchParams();
  const runParam = params.get(BATCH_JOB_PARAM);
  const followed = params.has(RUN_GROUP_PARAM);
  const batchJobId = useWorkflowRunStore((state) => state.batchJobId);
  const step = useWorkflowRunStore((state) => state.step);
  const job = useWorkflowRunStore((state) => state.job);
  const mockupState = useWorkflowRunStore((state) => state.mockupState);
  const nodeSignature = useWorkflowStore((state) => state.nodes.map((node) => `${node.id}:${node.data.type}`).join("|"));
  const hasMockupNode = useWorkflowStore((state) => state.nodes.some((node) => node.data.type === "apply-mockup"));
  const setNodeStatus = useWorkflowStore((state) => state.setNodeStatus);
  const selectNode = useWorkflowStore((state) => state.selectNode);
  const autoMockupJobs = useRef(new Set<string>());
  const previousStatus = useRef<string | null>(null);
  const jobQuery = useBatchJob(batchJobId ?? "");

  // The URL decides which job a reloaded page follows; another workflow never inherits a run.
  useEffect(() => {
    if (!activeWorkflowId) return;
    const state = useWorkflowRunStore.getState();
    if (state.workflowId && state.workflowId !== activeWorkflowId) state.reset();
    if (runParam && useWorkflowRunStore.getState().batchJobId !== runParam) {
      useWorkflowRunStore.getState().attach(activeWorkflowId, runParam);
    }
  }, [activeWorkflowId, runParam]);

  // A run closed from the URL (such as with Previous runs) takes its results off every step with it. Only a
  // job that was in the URL counts: a run being started is set here before its id reaches the URL.
  const previousRunParam = useRef(runParam);
  useEffect(() => {
    const closed = previousRunParam.current !== null && runParam === null;
    previousRunParam.current = runParam;
    if (closed && useWorkflowRunStore.getState().batchJobId) useWorkflowRunStore.getState().reset();
  }, [runParam]);

  useEffect(() => () => useWorkflowRunStore.getState().reset(), []);

  useEffect(() => {
    if (jobQuery.data) useWorkflowRunStore.getState().setJob(jobQuery.data);
  }, [jobQuery.data]);

  useEffect(() => {
    if (!jobQuery.isError || jobQuery.data) return;
    useWorkflowRunStore.getState().reset();
    setRunParam(router, null);
  }, [jobQuery.isError, jobQuery.data, router]);

  useEffect(() => {
    if (!isEditorReady) return;
    const { nodes } = useWorkflowStore.getState();
    // Only the steps this part runs: the video steps get their status from the video run.
    const statuses = deriveNodeStatuses(nodes, { step, job, mockupState, followed });
    nodes.forEach((node) => {
      const status = statuses[node.id];
      if (status && node.data.status !== status) setNodeStatus(node.id, status);
    });
  }, [isEditorReady, nodeSignature, step, job, mockupState, followed, setNodeStatus]);

  // A retry puts the job back to work, so its mock-ups are made again once it finishes.
  useEffect(() => {
    if (!job || !ACTIVE_JOB_STATUSES.includes(job.status)) return;
    autoMockupJobs.current.delete(job.id);
    if (mockupState !== "idle") useWorkflowRunStore.getState().setMockupState("idle");
  }, [job, mockupState]);

  useEffect(() => {
    const status = job?.status ?? null;
    if (previousStatus.current && ACTIVE_JOB_STATUSES.includes(previousStatus.current) && status && FINISHED_JOB_STATUSES.includes(status)) {
      const finished = useWorkflowRunStore.getState().job;
      const needsReview = finished?.requireApproval === true;
      // Automatic approval leaves the designs whose content check could not run for the Seller.
      const held = finished?.requireApproval === false && productsAwaitingReview(finished).length > 0;
      if (needsReview && status !== "failed") {
        // The panel stays where the person left it (often on the designs being made): the note says where to go next.
        showWorkflowActionToast("info", "Designs are ready. Approve the ones you want in Design approval, then continue to the mock-ups.");
      } else if (held && status !== "failed") showWorkflowActionToast("warning", i18n.t("workflowEditor.approvalReview.heldToast"));
      else if (status === "completed") showWorkflowActionToast("success", "Image generation finished.");
      else if (status === "partially_completed") showWorkflowActionToast("warning", "Image generation finished, but some products failed. Open the Design image node to retry them.");
      else {
        showWorkflowActionToast("error", "Image generation failed.");
        const design = useWorkflowStore.getState().nodes.find((node) => node.data.type === "design-image");
        if (design) selectNode(design.id);
      }
      // The "Previous runs" list shows each run's status, so it must not keep the old one.
      const finishedBatchId = useWorkflowRunStore.getState().job?.batchId;
      if (finishedBatchId) void queryClient.invalidateQueries({ queryKey: batchJobKeys.byBatch(finishedBatchId) });
    }
    previousStatus.current = status;
  }, [job?.status, queryClient, selectNode]);

  // Closing the open job forgets its mock-ups, so a job opened again must show them again
  // (choosing another batch and coming back would otherwise leave the panel empty).
  useEffect(() => {
    autoMockupJobs.current.clear();
  }, [batchJobId]);

  useEffect(() => {
    if (!isEditorReady || !hasMockupNode || !job || step !== "watching") return;
    if (!DESIGNS_READY_STATUSES.includes(job.status) || mockupState !== "idle") return;
    if (autoMockupJobs.current.has(job.id)) return;
    autoMockupJobs.current.add(job.id);
    // A job that needs approval waits: its mock-ups are made once the designs are reviewed. The ones made
    // before a reload are only shown again.
    if (job.requireApproval === true) void restoreRunMockups(job.id);
    else void generateRunMockups(job.id, { onlyIfSelected: true });
  }, [isEditorReady, hasMockupNode, job, step, mockupState]);

  // `videoFollows`: the run goes on to the video afterwards, so a batch whose designs are all made is not an error.
  const start = async (options: { videoFollows?: boolean } = {}): Promise<BatchRunOutcome> => {
    if (!activeWorkflowId) return "blocked";
    const { nodes, edges } = useWorkflowStore.getState();
    const issues = validateRunnable(nodes, edges);
    if (issues.length > 0) {
      showWorkflowActionToast("error", issues[0].message);
      selectNode(issues[0].nodeId);
      return "blocked";
    }

    const plan = extractRunPlan(nodes);
    const run = useWorkflowRunStore.getState();
    // The job that is open now, put back if this run turns out to have nothing to generate.
    const { workflowId, batchJobId: openJobId, step: openStep, job: openJob, mockupState: openMockupState, mockupResult: openMockupResult } = run;
    const token = ++activeRunToken;
    const isStopped = () => token !== activeRunToken;
    run.begin(activeWorkflowId);

    try {
      const mockupNode = nodes.find((item) => item.data.type === "apply-mockup");
      const printifyMockups = mockupNode !== undefined && effectiveMockupTarget(mockupNode, nodes, edges) === "printify";
      const prepared = await prepareRun(plan, queryClient, printifyMockups);
      if (isStopped()) return "blocked";
      for (const warning of prepared.warnings) showWorkflowActionToast("warning", warning);
      useWorkflowRunStore.setState({ batchJobId: prepared.batchJobId });
      if (prepared.attached) {
        showWorkflowActionToast("info", "This batch already has a running job. Showing its progress.");
      } else {
        // Saved while the job is still a draft: the backend refuses it once the job is running.
        if (plan.mockup) {
          run.setStep("saving-mockups");
          await applyBatchMockupTemplates(
            prepared.batchJobId,
            plan.mockup.templateIds,
            plan.mockup.garmentColors,
            plan.mockup.templateColors,
            plan.mockup.templateBackgrounds,
            undefined,
            plan.mockup.templatePlacements,
            plan.mockup.templateWraps
          );
        }
        // Stopping before this point leaves a draft job that the next run reuses; after it, the job is running.
        if (isStopped()) return "blocked";
        run.setStep("starting");
        const started = await startBatchJob({
          batchJobId: prepared.batchJobId,
          designTemplateId: plan.designTemplateId,
          styleArtPresetId: plan.styleArtPresetId,
          variationCount: plan.variationCount,
          aspectRatio: plan.aspectRatio,
          imageProvider: plan.imageProvider,
          ...(plan.instructions ? { instructions: plan.instructions } : {}),
          requireApproval: plan.requireApproval,
          workflowId: activeWorkflowId,
        });
        // The job was read while it was still a draft. Until it is read again the Run would look stopped for a moment
        // (a draft is not busy), and the panels hidden while it runs would open and close. The status the start
        // returned stands in until then.
        const markStarted = (job: BatchJobDetail | undefined) =>
          job?.id === prepared.batchJobId ? { ...job, status: started.status } : job;
        queryClient.setQueryData<BatchJobDetail>(batchJobKeys.detail(prepared.batchJobId), markStarted);
        const openJob = useWorkflowRunStore.getState().job;
        if (openJob?.id === prepared.batchJobId) useWorkflowRunStore.getState().setJob({ ...openJob, status: started.status });
        showWorkflowActionToast("success", "Image generation started.");
        useWorkflowContentIssuesStore.getState().clear();
      }
      run.setStep("watching");
      setRunParam(router, prepared.batchJobId, options.videoFollows);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: batchJobKeys.detail(prepared.batchJobId) }),
        queryClient.invalidateQueries({ queryKey: batchJobKeys.byBatch(plan.batchId) }),
        queryClient.invalidateQueries({ queryKey: batchKeys.all }),
      ]);
      return "started";
    } catch (error) {
      if (isStopped()) return "blocked";
      if (error instanceof NothingPendingError && options.videoFollows) {
        useWorkflowRunStore.setState({ workflowId, batchJobId: openJobId, step: openStep, job: openJob, mockupState: openMockupState, mockupResult: openMockupResult });
        return "nothing-pending";
      }
      useWorkflowRunStore.getState().reset();
      showWorkflowActionToast("error", error instanceof RunBlockedError ? error.message : getErrorMessage(error));
      // A content-policy refusal also marks the setting it names (the prompt step's extra instructions).
      reportWorkflowContentIssues(error);
      return "blocked";
    }
  };

  // A job that is generating is cancelled on the server and still followed until it settles. Before
  // that point there is nothing to cancel, so the run is simply abandoned.
  const cancel = async () => {
    const current = useWorkflowRunStore.getState().job;
    if (current && ACTIVE_JOB_STATUSES.includes(current.status)) {
      try {
        await cancelBatchJob(current.id);
        await queryClient.invalidateQueries({ queryKey: batchJobKeys.detail(current.id) });
        showWorkflowActionToast("info", "Stopping after the product being generated. The remaining products are marked as cancelled.");
      } catch (error) {
        showWorkflowActionToast("error", getErrorMessage(error));
      }
      return;
    }

    activeRunToken += 1;
    useWorkflowRunStore.getState().reset();
    setRunParam(router, null);
    showWorkflowActionToast("info", "Run stopped.");
  };

  return { isBusy: isRunBusy({ step, job, mockupState }), start, cancel };
};
