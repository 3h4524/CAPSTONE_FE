"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ListOrdered, Workflow } from "lucide-react";
import { useTranslation } from "react-i18next";

import { PageLoading } from "@/components/commons/layout/page-loading";
import { SectionLoading } from "@/components/commons/loading/section-loading";
import { PageGuide } from "@/components/commons/onboarding/page-guide";
import { Button } from "@/components/ui/button";
import { AllowanceBanner } from "@/components/workflows/allowance-banner";
import { WorkflowCanvas } from "@/components/workflows/canvas/workflow-canvas";
import { NodeConfigPanel } from "@/components/workflows/config-panel/node-config-panel";
import { NodePalette } from "@/components/workflows/palette/node-palette";
import { ResizableAside } from "@/components/workflows/resizable-aside";
import { RunGroupBar } from "@/components/workflows/run/run-group-bar";
import { WorkflowStepList } from "@/components/workflows/steps/workflow-step-list";
import { WorkflowToolbar } from "@/components/workflows/toolbar/workflow-toolbar";
import { RUN_GROUP_PARAM } from "@/constants/run-group";
import { SITE_CONFIG } from "@/constants/site";
import { DEFAULT_WORKFLOW_DEFINITION, DEFAULT_WORKFLOW_NAME } from "@/constants/workflow";
import { isDockedPanelOpen } from "@/helpers/assistant-display-mode";
import { groupOfAnotherBatch, openRunOfAnotherBatch } from "@/helpers/open-run";
import { showToast } from "@/helpers/toast";
import { applyCompactDefaultLayoutIfStillVertical, resolveActiveWorkflowId } from "@/helpers/workflow-graph";
import { runsPerDesign } from "@/helpers/workflow-run";
import { useCreateWorkflow } from "@/hooks/mutations/use-create-workflow";
import { useRunGroup } from "@/hooks/queries/use-run-group";
import { useWorkflow } from "@/hooks/queries/use-workflow";
import { useWorkflows } from "@/hooks/queries/use-workflows";
import { BATCH_JOB_PARAM } from "@/hooks/use-batch-run";
import { useIsPhone } from "@/hooks/use-is-phone";
import { useRunFocus } from "@/hooks/use-run-focus";
import { VIDEO_RUN_PARAM } from "@/hooks/use-workflow-runtime";
import { useAssistantStore } from "@/stores/assistant";
import { usePopupStore } from "@/stores/popup";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowRunStore } from "@/stores/workflow-run";
import { cn } from "@/utils/cn";

const DEFAULT_WORKFLOW_DESCRIPTION =
  "A batch → designs → design approval → mock-ups → mock-up approval → Standard video → video review → ZIP.";

export const WorkflowWorkspace = () => {
  const { t } = useTranslation("common");
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("id");
  const isPhone = useIsPhone();
  const [showsDiagram, setShowsDiagram] = useState(false);
  const showsStepList = isPhone && !showsDiagram;
  const hasAutoCreatedRef = useRef(false);
  const openPopup = usePopupStore((state) => state.openPopup);
  const loadedWorkflowId = useWorkflowStore((state) => state.workflowId);
  const workflowName = useWorkflowStore((state) => state.name);
  const isDirty = useWorkflowStore((state) => state.isDirty);
  const hasSelectedNode = useWorkflowStore((state) => state.selectedNodeIds.length > 0);
  const isAssistantOpen = useAssistantStore(isDockedPanelOpen);
  const assistantWidth = useAssistantStore((state) => state.panelWidth);
  const showNodePanel = hasSelectedNode || !isAssistantOpen;
  const { focused: runFocused } = useRunFocus();
  const loadWorkflow = useWorkflowStore((state) => state.loadWorkflow);
  const resetEditor = useWorkflowStore((state) => state.reset);
  const productId = useWorkflowStore((state) => {
    const input = state.nodes.find((node) => node.data.type === "product-input");
    return typeof input?.data.config.productId === "string" ? input.data.config.productId : "";
  });
  const batchId = useWorkflowStore((state) => {
    const input = state.nodes.find((node) => node.data.type === "product-input");
    return typeof input?.data.config.batchId === "string" ? input.data.config.batchId : "";
  });
  const resetProductDependentState = useWorkflowStore((state) => state.resetProductDependentState);
  const previousProductId = useRef(productId);
  const previousBatch = useRef({ workflowId: loadedWorkflowId, batchId });

  const {
    data: workflows,
    isPending: isLoadingWorkflows,
    isError: isWorkflowsError,
    refetch: refetchWorkflows,
  } = useWorkflows();
  const { mutate: createWorkflow, isPending: isCreatingWorkflow } = useCreateWorkflow();
  const activeWorkflowId = workflows ? resolveActiveWorkflowId(workflows, requestedId) : null;
  const {
    data: workflow,
    isError: isWorkflowError,
    refetch: refetchWorkflow,
  } = useWorkflow(activeWorkflowId);

  const createDefaultWorkflow = () =>
    createWorkflow(
      { name: DEFAULT_WORKFLOW_NAME, description: DEFAULT_WORKFLOW_DESCRIPTION, definition: DEFAULT_WORKFLOW_DEFINITION },
      { onSuccess: (created) => showToast("success", t("workflowEditor.workspace.readyToCustomize", { name: created.name })) }
    );

  useEffect(() => {
    if (!workflows || workflows.length > 0 || hasAutoCreatedRef.current) return;
    hasAutoCreatedRef.current = true;
    createDefaultWorkflow();
  });

  useEffect(() => {
    if (workflow && workflow.id !== loadedWorkflowId) loadWorkflow(applyCompactDefaultLayoutIfStillVertical(workflow));
  }, [workflow, loadedWorkflowId, loadWorkflow]);

  // A workflow opened without a run in the URL shows none: its steps start without a status and Generate Video
  // without a preview, even when the same workflow was open with a run before. A run is opened from Previous runs;
  // a reloaded page keeps the one in its URL.
  useEffect(() => {
    if (searchParams.has(VIDEO_RUN_PARAM) || searchParams.has(BATCH_JOB_PARAM) || searchParams.has(RUN_GROUP_PARAM)) return;
    const state = useWorkflowStore.getState();
    state.setVideoRunId(null);
    state.resetStatuses();
    // Only on opening the page: a run started here enters the URL a moment after it starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (previousProductId.current === productId) return;
    const changedFromAnotherProduct = Boolean(previousProductId.current) && previousProductId.current !== productId;
    previousProductId.current = productId;
    if (!changedFromAnotherProduct) return;

    const params = new URLSearchParams(window.location.search);
    // With a scene list the product only previews the scenes: the run, its designs and its videos are the
    // batch's, so they stay. What was chosen among the previous product's mock-ups goes.
    if (runsPerDesign(useWorkflowStore.getState().nodes)) {
      useWorkflowStore.setState((state) => ({
        nodes: state.nodes.map((node) => node.data.type === "apply-mockup"
          ? { ...node, data: { ...node.data, config: { ...node.data.config, mockupIds: [], artworkGroupKey: "" } } }
          : node),
      }));
      return;
    }
    // A product the open job made designs for keeps that job on the canvas: only what was chosen for the
    // video belongs to the product before.
    if (useWorkflowRunStore.getState().job?.products.some((product) => product.productId === productId)) {
      useWorkflowStore.setState((state) => ({
        nodes: state.nodes.map((node) => node.data.type === "apply-mockup"
          ? { ...node, data: { ...node.data, config: { ...node.data.config, mockupIds: [], artworkGroupKey: "" } } }
          : node),
        videoRunId: null,
      }));
    } else {
      // Designs and mock-ups belong to the product that started the run.
      useWorkflowRunStore.getState().reset();
      resetProductDependentState();
      params.delete("job");
    }
    params.delete("then");
    // The store forgets the video run too, but the URL would still bring it back.
    params.delete("run");
    const query = params.toString();
    router.replace(query ? `/workflows?${query}` : "/workflows", { scroll: false });
  }, [productId, resetProductDependentState, router]);

  // The open job belongs to one batch: choosing another batch on the same workflow closes it, so the steps
  // stop showing that batch's designs and statuses, a group of runs started per design too. (Opening a workflow is
  // not a change of batch.)
  useEffect(() => {
    const previous = previousBatch.current;
    previousBatch.current = { workflowId: loadedWorkflowId, batchId };
    if (!previous.batchId || previous.workflowId !== loadedWorkflowId || previous.batchId === batchId) return;
    if (useWorkflowStore.getState().isRunning) return;

    const run = useWorkflowRunStore.getState();
    const params = new URLSearchParams(window.location.search);
    if (!openRunOfAnotherBatch(run, batchId, params.has(RUN_GROUP_PARAM))) return;
    run.reset();
    resetProductDependentState();
    params.delete("job");
    params.delete("then");
    params.delete("run");
    params.delete(RUN_GROUP_PARAM);
    const query = params.toString();
    router.replace(query ? `/workflows?${query}` : "/workflows", { scroll: false });
  }, [loadedWorkflowId, batchId, resetProductDependentState, router]);

  // A group of another batch can stay in the link (opened before, or a link kept): the steps show the batch chosen, so
  // its designs are not shown under them, which would list none of this batch's.
  const { data: openGroup } = useRunGroup(searchParams.get(RUN_GROUP_PARAM));
  useEffect(() => {
    if (!groupOfAnotherBatch(openGroup, batchId)) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get(RUN_GROUP_PARAM) !== openGroup?.id) return;
    params.delete(RUN_GROUP_PARAM);
    params.delete(VIDEO_RUN_PARAM);
    useWorkflowStore.getState().setVideoRunId(null);
    const query = params.toString();
    router.replace(query ? `/workflows?${query}` : "/workflows", { scroll: false });
  }, [openGroup, batchId, router]);

  useEffect(() => {
    if (workflows && workflows.length === 0 && loadedWorkflowId) resetEditor();
  }, [workflows, loadedWorkflowId, resetEditor]);

  const titleName = activeWorkflowId ? workflowName : "";

  useEffect(() => {
    const desiredTitle = titleName ? `${titleName} | ${SITE_CONFIG.name}` : `${t("workflowEditor.workspace.documentTitle")} | ${SITE_CONFIG.name}`;
    document.title = desiredTitle;
    const observer = new MutationObserver(() => {
      if (document.title !== desiredTitle) document.title = desiredTitle;
    });
    observer.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [titleName, t]);

  useEffect(() => () => resetEditor(), [resetEditor]);

  // /workflows?batch=<id> (from the Batches page) points the Product input at that batch, once.
  const requestedBatchId = searchParams.get("batch");
  const appliedBatchRef = useRef<string | null>(null);
  const isEditorLoaded = workflow !== undefined && workflow.id === loadedWorkflowId;
  useEffect(() => {
    if (!requestedBatchId || !isEditorLoaded || appliedBatchRef.current === requestedBatchId) return;
    appliedBatchRef.current = requestedBatchId;
    const { nodes, updateNodeConfig } = useWorkflowStore.getState();
    const input = nodes.find((node) => node.data.type === "product-input");
    if (input) updateNodeConfig(input.id, { ...input.data.config, batchId: requestedBatchId });
    const params = new URLSearchParams(window.location.search);
    params.delete("batch");
    const query = params.toString();
    router.replace(query ? `/workflows?${query}` : "/workflows");
  }, [requestedBatchId, isEditorLoaded, router]);

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [isDirty]);

  const openWorkflow = (id: string | null) => router.replace(id ? `/workflows?id=${id}` : "/workflows");

  const guardUnsavedChanges = (action: () => void) => {
    if (!useWorkflowStore.getState().isDirty) {
      action();
      return;
    }
    openPopup({
      title: t("workflowEditor.workspace.discardTitle"),
      description: t("workflowEditor.workspace.discardDescription"),
      positiveLabel: t("workflowEditor.workspace.discardChanges"),
      negativeLabel: t("workflowEditor.workspace.keepEditing"),
      onPositive: action,
    });
  };

  if (isLoadingWorkflows) return <PageLoading label={t("workflowEditor.workspace.loadingWorkflows")} />;

  if (isWorkflowsError || !workflows) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center" role="alert">
        <Workflow className="text-ink-400 size-8" aria-hidden="true" />
        <div>
          <p className="text-ink-900 font-semibold">{t("workflowEditor.workspace.unavailableTitle")}</p>
          <p className="text-muted-foreground mt-1 text-sm">{t("workflowEditor.workspace.unavailableDescription")}</p>
        </div>
        <Button type="button" onClick={() => refetchWorkflows()}>{t("workflowEditor.workspace.tryAgain")}</Button>
      </div>
    );
  }

  if (workflows.length === 0) {
    return isCreatingWorkflow ? (
      <SectionLoading label={t("workflowEditor.workspace.preparingFirst")} className="flex-1" />
    ) : (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <Workflow className="text-ink-400 size-8" aria-hidden="true" />
        <div>
          <p className="text-ink-900 font-semibold">{t("workflowEditor.workspace.emptyTitle")}</p>
          <p className="text-muted-foreground mt-1 text-sm">{t("workflowEditor.workspace.emptyDescription")}</p>
        </div>
        <Button type="button" onClick={createDefaultWorkflow}>{t("workflowEditor.workspace.createWorkflow")}</Button>
      </div>
    );
  }

  const isEditorReady = workflow !== undefined && workflow.id === loadedWorkflowId;

  return (
    <div
      className="flex min-h-0 flex-1 flex-col xl:pr-(--assistant-inset) [@media(min-height:560px)]:min-h-[560px]"
      style={{ "--assistant-inset": isAssistantOpen ? `${assistantWidth}px` : "0px" } as CSSProperties}
    >
      <PageGuide guideKey="workflows" requiresDesktop />
      <div
        inert={runFocused}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-500 ease-out motion-reduce:transition-none",
          runFocused ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <WorkflowToolbar
            workflows={workflows}
            activeWorkflowId={activeWorkflowId}
            isEditorReady={isEditorReady}
            onOpenWorkflow={openWorkflow}
            guardUnsavedChanges={guardUnsavedChanges}
            showsPanelButtons={!showsStepList}
          />
        </div>
      </div>
      <AllowanceBanner />
      <div className="flex min-h-0 flex-1">
        <aside
          inert={runFocused}
          className={cn(
            "hidden shrink-0 overflow-hidden border-r transition-[width,opacity] duration-500 ease-out motion-reduce:transition-none lg:block",
            runFocused ? "w-0 border-r-0 opacity-0" : "w-64 opacity-100"
          )}
        >
          <div className="h-full w-64">
            <NodePalette />
          </div>
        </aside>
        <div className="bg-ink-100/70 relative min-w-0 flex-1">
          {isEditorReady ? (
            showsStepList ? (
              <WorkflowStepList onShowDiagram={() => setShowsDiagram(true)} />
            ) : (
              <>
                <WorkflowCanvas />
                <RunGroupBar />
                {isPhone && (
                  <Button type="button" variant="outline" size="sm" className="bg-card absolute top-3 left-3 z-10" onClick={() => setShowsDiagram(false)}>
                    <ListOrdered aria-hidden="true" />
                    {t("workflowEditor.workspace.stepList")}
                  </Button>
                )}
              </>
            )
          ) : isWorkflowError ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center" role="alert">
              <p className="text-ink-900 font-semibold">{t("workflowEditor.workspace.openError")}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => refetchWorkflow()}>{t("workflowEditor.workspace.tryAgain")}</Button>
            </div>
          ) : (
            <SectionLoading label={t("workflowEditor.workspace.loadingWorkflow")} className="h-full" />
          )}
        </div>
        {showNodePanel ? (
          <div
            inert={runFocused}
            className={cn(
              "flex shrink-0 overflow-hidden transition-[max-width,opacity] duration-500 ease-out motion-reduce:transition-none",
              runFocused ? "max-w-0 opacity-0" : "max-w-[760px] opacity-100"
            )}
          >
          <ResizableAside
            label={t("workflowEditor.workspace.nodePanel")}
            storageKey="apcs.workflows.panel-width"
            defaultWidth={320}
            minWidth={288}
            maxWidth={760}
            reservedWidth={640}
          >
            <NodeConfigPanel />
          </ResizableAside>
          </div>
        ) : null}
      </div>
    </div>
  );
};
