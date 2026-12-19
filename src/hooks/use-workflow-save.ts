"use client";

import { useCallback, useRef } from "react";

import { getErrorMessage } from "@/helpers/error-message";
import { sameConfig, withoutProductConfigs, withProductConfig } from "@/helpers/product-video-configs";
import { showToast, showWorkflowActionToast } from "@/helpers/toast";
import { reportWorkflowContentIssues } from "@/helpers/workflow-content-issues";
import { toWorkflowDefinition } from "@/helpers/workflow-graph";
import { useUpdateRunGroupDesignConfig } from "@/hooks/mutations/use-run-group-actions";
import { useUpdateWorkflow } from "@/hooks/mutations/use-update-workflow";
import { useWorkflowRunAction } from "@/hooks/mutations/use-workflow-run-action";
import { useRunGroup, useRunGroupId } from "@/hooks/queries/use-run-group";
import { useWorkflowRun } from "@/hooks/queries/use-workflow-run";
import type { WorkflowMetaFormValues } from "@/schemas/workflow";
import { sharedGraphNodes, useWorkflowStore } from "@/stores/workflow";
import { useWorkflowContentIssuesStore } from "@/stores/workflow-content-issues";
import type { GenerateVideoConfig } from "@/types/video-workflow";
import type { SaveWorkflowInput } from "@/types/workflow";
import { useReactFlow } from "@xyflow/react";

type SaveWorkflowOptions = {
  onSaved?: () => void;
};

export const useWorkflowSave = () => {
  const { getViewport } = useReactFlow();
  const markSaved = useWorkflowStore((state) => state.markSaved);
  const markDesignSaved = useWorkflowStore((state) => state.markDesignSaved);
  const setScopeSharedConfig = useWorkflowStore((state) => state.setScopeSharedConfig);
  const groupId = useRunGroupId();
  const { data: group } = useRunGroup(groupId);
  const { mutate: updateWorkflow, isPending: isSaving } = useUpdateWorkflow();
  const { mutate: storeProductConfig, isPending: isStoringProduct } = useUpdateRunGroupDesignConfig();
  const scopeRunId = useWorkflowStore((state) => state.designScope?.runId ?? null);
  const { data: scopeRun } = useWorkflowRun(scopeRunId);
  const { mutate: storeRunConfig, isPending: isStoringRun } = useWorkflowRunAction();
  const saving = useRef(false);

  const buildSaveInput = useCallback(
    (meta?: WorkflowMetaFormValues): SaveWorkflowInput => {
      const state = useWorkflowStore.getState();
      const { name, description, edges, revision } = state;
      return {
        name: meta?.name ?? name,
        description: meta?.description ?? description,
        // A design's own settings shown on Generate Video are stored for that design, never as the workflow's.
        definition: toWorkflowDefinition(sharedGraphNodes(state), edges, getViewport()),
        expectedRevision: revision,
      };
    },
    [getViewport]
  );

  const saveWorkflow = useCallback(
    (meta?: WorkflowMetaFormValues, options?: SaveWorkflowOptions) => {
      const state = useWorkflowStore.getState();
      const { workflowId, isDirty, designScope } = state;
      if (!workflowId) return;
      if (saving.current) return;
      if (!meta && !isDirty) return;

      const fail = (error: unknown) => {
        saving.current = false;
        showToast("error", getErrorMessage(error));
        reportWorkflowContentIssues(error);
      };
      // Capture exactly what this Save sends: edits made while the request is pending stay unsaved.
      let snapshot = state;
      let input = buildSaveInput(meta);
      const writeWorkflow = (storedFor?: string, afterSaved?: () => void) =>
        updateWorkflow(
          { id: workflowId, input },
          {
            onSuccess: (saved) => {
              saving.current = false;
              if (useWorkflowStore.getState().workflowId !== workflowId) return;
              useWorkflowContentIssuesStore.getState().clear();
              markSaved(saved, snapshot);
              afterSaved?.();
              if (!useWorkflowStore.getState().isDirty) options?.onSaved?.();
              showWorkflowActionToast(
                "success",
                useWorkflowStore.getState().isDirty
                  ? `${saved.name} was saved. Newer changes are still unsaved.`
                  : storedFor ? `${saved.name} was saved, with ${storedFor}'s own video settings.` : `${saved.name} was saved.`
              );
            },
            onError: fail,
          }
        );

      const scopedConfig = designScope && state.nodes.find((node) => node.id === designScope.nodeId)?.data.config;
      const markScopedSaved = () => {
        const current = useWorkflowStore.getState();
        if (scopedConfig && current.workflowId === workflowId && current.designScope?.key === designScope?.key &&
          current.designScope?.kind === designScope?.kind && current.designScope?.runId === designScope?.runId)
          markDesignSaved(scopedConfig);
      };
      saving.current = true;

      // Before a run, a product chosen on Generate Video keeps its settings in the workflow, beside the shared ones.
      // Settings that match the shared ones put the product back on them.
      if (designScope?.kind === "product") {
        if (!scopedConfig || sameConfig(scopedConfig, designScope.baseConfig)) {
          writeWorkflow();
          return;
        }
        const { sharedConfig, productId, label } = designScope;
        const follows = sameConfig(scopedConfig, withoutProductConfigs(sharedConfig));
        setScopeSharedConfig(withProductConfig(sharedConfig, productId, follows ? null : scopedConfig));
        snapshot = useWorkflowStore.getState();
        input = buildSaveInput(meta);
        writeWorkflow(follows ? undefined : label, markScopedSaved);
        return;
      }

      if (!designScope || !scopedConfig || sameConfig(scopedConfig, designScope.baseConfig)) {
        writeWorkflow();
        return;
      }

      // Once a design has its own run, Save must send its edited text to that run's guardrail and persistence path.
      // Saving the shared workflow alone would omit the visible edits and leave them dirty despite a success toast.
      if (designScope.runId) {
        if (!scopeRun || scopeRun.id !== designScope.runId || scopeRun.workflowId !== workflowId) {
          saving.current = false;
          showWorkflowActionToast("warning", "The video's run is still loading. Try saving again.");
          return;
        }
        storeRunConfig(
          { runId: scopeRun.id, expectedRevision: scopeRun.revision, action: "save_config", config: scopedConfig as GenerateVideoConfig },
          { onSuccess: () => { markScopedSaved(); writeWorkflow(designScope.label); }, onError: fail }
        );
        return;
      }
      if (!group || group.workflowId !== workflowId) {
        saving.current = false;
        showWorkflowActionToast("warning", "The design's run could not be loaded. Reload it before saving.");
        return;
      }
      storeProductConfig(
        {
          groupId: group.id,
          expectedRevision: group.revision,
          productId: designScope.productId,
          artworkGroupKey: designScope.artworkGroupKey,
          config: scopedConfig as GenerateVideoConfig,
        },
        {
          onSuccess: () => {
            markScopedSaved();
            writeWorkflow(designScope.label);
          },
          onError: fail,
        }
      );
    },
    [buildSaveInput, group, markDesignSaved, markSaved, scopeRun, setScopeSharedConfig, storeProductConfig, storeRunConfig, updateWorkflow]
  );

  return { saveWorkflow, buildSaveInput, isSaving: isSaving || isStoringProduct || isStoringRun };
};
