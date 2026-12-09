"use client";

import { useState } from "react";
import { Images, Settings2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PanelHeader } from "@/components/workflows/config-panel/layout/panel-header";
import { MockupApprovalResults } from "@/components/workflows/config-panel/mockup-approval-results";
import { MultiSelectPanel } from "@/components/workflows/config-panel/multi-select-panel";
import { NodeConfigForm } from "@/components/workflows/config-panel/node-config-form";
import { ReviewVideoResults } from "@/components/workflows/config-panel/review-video-results";
import { ValidationIssues } from "@/components/workflows/config-panel/validation-issues";
import { ReviewActionDock } from "@/components/workflows/run/review-ui";
import { RunResultsPanel } from "@/components/workflows/run/run-results-panel";
import { isManualReviewWaiting } from "@/helpers/workflow-review";
import { useRunGroupId } from "@/hooks/queries/use-run-group";
import { useWorkflowRuntime } from "@/hooks/use-workflow-runtime";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowRunStore } from "@/stores/workflow-run";
import type { WorkflowNode, WorkflowNodeType } from "@/types/workflow";
import { cn } from "@/utils/cn";

const RESULT_NODE_TYPES: WorkflowNodeType[] = ["design-image", "design-approval", "apply-mockup"];
/** Steps of the video part whose results are the open video run's (or batch video run's), not the design job's. */
const VIDEO_RESULT_NODE_TYPES: WorkflowNodeType[] = ["approval-gate", "review-video"];

type PanelView = "results" | "settings";

// With a run open, the nodes that produce images show what they produced next to their settings.
const SelectedNodePanel = ({ node }: { node: WorkflowNode }) => {
  const { t } = useTranslation("common");
  const hasJob = useWorkflowRunStore((state) => state.job !== null);
  const groupId = useRunGroupId();
  const { run } = useWorkflowRuntime();
  const selectNode = useWorkflowStore((state) => state.selectNode);
  const [view, setView] = useState<PanelView>("results");
  const waiting = isManualReviewWaiting(node.data);
  const [wasWaiting, setWasWaiting] = useState(waiting);
  if (waiting !== wasWaiting) {
    setWasWaiting(waiting);
    if (waiting) setView("results");
  }
  const isVideoResult = VIDEO_RESULT_NODE_TYPES.includes(node.data.type);
  const hasResults = isVideoResult ? Boolean(groupId || run) : hasJob && RESULT_NODE_TYPES.includes(node.data.type);

  if (!hasResults) return <NodeConfigForm node={node} />;

  return (
    <div className="bg-card flex h-full flex-col">
      <PanelHeader node={node} onClose={() => selectNode(null)}>
        <div className="bg-muted/70 grid grid-cols-2 gap-1 rounded-lg p-1" role="group" aria-label={t("workflowConfig.panel.viewSwitch")}>
          {(["results", "settings"] as const).map((item) => (
            <Button
              key={item}
              type="button"
              size="sm"
              variant="none"
              aria-pressed={view === item}
              onClick={() => setView(item)}
              className={cn(
                "text-ink-600 hover:text-ink-900 h-7 rounded-md px-3 text-xs font-semibold hover:translate-y-0",
                view === item && "bg-card text-ink-900 shadow-sm"
              )}
            >
              {item === "results" ? <Images aria-hidden="true" /> : <Settings2 aria-hidden="true" />}
              {item === "results" ? t("workflowConfig.panel.results") : t("workflowConfig.panel.settings")}
            </Button>
          ))}
        </div>
      </PanelHeader>
      <ReviewActionDock key={view}>
        <div className="min-h-0 flex-1">
          {view === "settings" ? (
            <NodeConfigForm node={node} showHeader={false} showResults={false} />
          ) : isVideoResult ? (
            <ScrollArea className="h-full [&>[data-radix-scroll-area-viewport]>div]:block!">
              {node.data.type === "review-video" ? <ReviewVideoResults className="p-5" /> : <MockupApprovalResults />}
            </ScrollArea>
          ) : (
            <RunResultsPanel node={node} />
          )}
        </div>
      </ReviewActionDock>
    </div>
  );
};

export const NodeConfigPanel = () => {
  const selectedNodeIds = useWorkflowStore((state) => state.selectedNodeIds);
  const nodes = useWorkflowStore((state) => state.nodes);
  const productId = useWorkflowStore((state) => {
    const input = state.nodes.find((node) => node.data.type === "product-input");
    return typeof input?.data.config.productId === "string" ? input.data.config.productId : "";
  });
  const selectedNodes = nodes.filter((node) => selectedNodeIds.includes(node.id));

  if (selectedNodes.length > 1) return <MultiSelectPanel nodes={selectedNodes} />;
  const [activeNode] = selectedNodes;
  return activeNode ? <SelectedNodePanel key={`${activeNode.id}:${productId}`} node={activeNode} /> : <ValidationIssues />;
};
