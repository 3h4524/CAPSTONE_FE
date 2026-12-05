"use client";

import Image from "next/image";
import { useTranslation } from "react-i18next";

import { Skeleton } from "@/components/ui/skeleton";
import { PreviewStatus } from "@/components/workflows/nodes/preview/preview-status";
import { readString } from "@/helpers/workflow-config";
import { useRunGroup, useRunGroupId } from "@/hooks/queries/use-run-group";
import type { WorkflowNodeData, WorkflowNodeStatus } from "@/types/workflow";

/** Tiles shown at most: the grid of the other run previews holds four. */
const MAX_TILES = 4;
const MIN_TILES = 2;

type MockupApprovalPreviewProps = {
  data: WorkflowNodeData;
  status: WorkflowNodeStatus;
};

/**
 * How many tiles the waiting grid has: one per design of the run (four at most, two at least), made even so the
 * two-column grid has no gap. The mock-ups already there take the first tiles.
 */
export const waitingTileCount = (designs: number, ready: number) => {
  const count = Math.min(MAX_TILES, Math.max(MIN_TILES, designs, ready));
  return count % 2 === 0 ? count : count + 1;
};

/**
 * Beside Mockup Approval while the system works on its own: the mock-ups are being stored as video sources and the
 * model photos made (manual review), or approved by itself (automatic). Skeleton tiles pulse in the place of the
 * mock-ups still to come and each design's mock-up takes its tile as it arrives, so the wait reads as work in progress
 * instead of a step that stopped. Nothing shows once every mock-up is there to review or the step is done.
 */
export const MockupApprovalPreview = ({ data, status }: MockupApprovalPreviewProps) => {
  const { t } = useTranslation("common");
  const groupId = useRunGroupId();
  const { data: group } = useRunGroup(groupId);
  const targets = group?.targets ?? [];
  // A manual Mockup Approval already waits for the seller while the server is still storing the mock-ups: its
  // designs without a mock-up yet are still on their way.
  const stillStoring = group?.preparing === true && (targets.length === 0 || targets.some((target) => !target.previewUrl));
  if (status !== "running" && !stillStoring) return null;

  const automatic = readString(data.config.mode) === "auto";
  const ready = targets
    .filter((target) => target.previewUrl)
    .slice(0, MAX_TILES)
    .map((target) => ({ key: target.key, url: target.previewUrl!, label: target.designLabel || target.productName }));
  const tiles = waitingTileCount(targets.length, ready.length);

  return (
    <div className="grid gap-2" aria-busy="true">
      <div className="text-wf-dim flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase">
        <span>{t("workflowEditor.runView.previewMockups")}</span>
        {targets.length > 0 && <span className="text-wf-faint tabular-nums">{targets.length}</span>}
        <PreviewStatus
          tone="live"
          label={
            automatic ? t("workflowEditor.runView.previewApproving") : t("workflowEditor.runView.previewPreparing")
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {ready.map((item) => (
          <div
            key={item.key}
            className="border-wf-line animate-in fade-in zoom-in-95 relative aspect-square overflow-hidden rounded-md border duration-300"
          >
            <Image src={item.url} alt={item.label} fill sizes="120px" unoptimized className="object-cover" />
            <span className="absolute bottom-1 left-1 line-clamp-1 max-w-[calc(100%-8px)] rounded bg-black/60 px-1 py-0.5 text-[8px] leading-none font-medium text-white">
              {item.label}
            </span>
          </div>
        ))}
        {Array.from({ length: tiles - ready.length }, (_, index) => (
          <Skeleton key={index} className="bg-wf-line/70 aspect-square rounded-md" />
        ))}
      </div>

      <p className="text-wf-faint text-[10px] leading-4">
        {automatic
          ? t("workflowEditor.runView.previewApprovingHint")
          : t("workflowEditor.runView.previewPreparingHint")}
      </p>
    </div>
  );
};
