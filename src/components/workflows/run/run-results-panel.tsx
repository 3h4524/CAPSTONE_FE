"use client";

import { useState } from "react";
import type { TFunction } from "i18next";
import { ImageIcon, Images, Shirt } from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  resetMockupOverride,
  saveMockupOverride,
  saveMockupOverrides,
} from "@/api/mockup-templates";
import {
  GeneratedImagesGrid,
  type MockupPreviewTarget,
  shownInResults,
} from "@/components/batch-jobs/generated-images-grid";
import { JobProgressCard } from "@/components/batch-jobs/job-progress-card";
import { MockupImageEditDialog } from "@/components/batch-jobs/mockup-image-edit-dialog";
import { MockupResultsGrid } from "@/components/batch-jobs/mockup-results-grid";
import { RegenerateProductDialog } from "@/components/batch-jobs/regenerate-product-dialog";
import { WrapEditDialog } from "@/components/batch-jobs/wrap-edit-dialog";
import { AppLink as Link } from "@/components/commons/layout/app-link";
import { SectionLoading } from "@/components/commons/loading/section-loading";
import { MockupGenerateDialog } from "@/components/mockups/mockup-generate-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PanelEmptyState } from "@/components/workflows/config-panel/layout/panel-empty-state";
import { PanelNotice } from "@/components/workflows/config-panel/layout/panel-notice";
import {
  type LifestyleGarment,
  LifestyleMockupForm,
} from "@/components/workflows/media/lifestyle-mockup-form";
import { ApprovalReviewPanel } from "@/components/workflows/run/approval-review-panel";
import { hasFeature } from "@/helpers/plan-features";
import { goesOnAPerson } from "@/helpers/product-person";
import { showToast } from "@/helpers/toast";
import { readNumber, readString, readStringArray } from "@/helpers/workflow-config";
import { effectiveMockupTarget } from "@/helpers/workflow-graph";
import {
  countApprovals,
  DESIGNS_READY_STATUSES,
  FINISHED_JOB_STATUSES,
} from "@/helpers/workflow-run";
import { wrapPhotos } from "@/helpers/wrap-places";
import { useMutation } from "@/hooks/mutations/use-mutation";
import { useRetryFailedBatchJob } from "@/hooks/mutations/use-retry-failed-batch-job";
import { useApiKeys } from "@/hooks/queries/use-api-keys";
import { useEntitlements } from "@/hooks/queries/use-entitlements";
import { useMockupTemplates } from "@/hooks/queries/use-mockup-templates";
import { applySelectionAndGenerateMockups } from "@/hooks/use-batch-run";
import { useAuthStore } from "@/stores/auth";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowRunStore } from "@/stores/workflow-run";
import type { BatchJobProductResult } from "@/types/batch-jobs";
import type {
  GenerateAllMockupsResult,
  MockupImage,
  RemovedMockupSlot,
} from "@/types/mockup-templates";
import type { WorkflowNode } from "@/types/workflow";
import { useQueryClient } from "@tanstack/react-query";

// Columns follow the panel's own width (it can be dragged wider), not the screen's: one column while
// it is narrow so each card keeps room for its button, then two and three as it grows.
const PANEL_GRID = "grid-cols-1 gap-2 @sm:grid-cols-2 @2xl:grid-cols-3";

// The job's mock-ups to dress a person in, named by product and garment color; a name used twice is numbered.
const lifestyleGarmentsOfBatch = (
  images: MockupImage[],
  productNameById: Map<string | null, string>,
  t: TFunction
): LifestyleGarment[] => {
  const seen = new Map<string, number>();
  return images.map((image) => {
    const base = `${productNameById.get(image.productId) ?? t("workflowEditor.runResults.product")}${image.garmentColor ? ` · ${image.garmentColor}` : ""}`;
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return {
      id: image.id,
      productId: image.productId,
      label: count > 1 ? `${base} (${count})` : base,
      imageUrl: image.mockupImageUrl,
    };
  });
};

// What the open run produced, shown beside the canvas for the Design image and Apply mock-up nodes.
export const RunResultsPanel = ({ node }: { node: WorkflowNode }) => {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const { data: keys } = useApiKeys(userId);
  const { data: entitlements } = useEntitlements();
  const retryOwnKey = useRetryFailedBatchJob();
  const [confirmOwnKey, setConfirmOwnKey] = useState(false);
  const job = useWorkflowRunStore((state) => state.job);
  const mockupState = useWorkflowRunStore((state) => state.mockupState);
  const mockupResult = useWorkflowRunStore((state) => state.mockupResult);
  const [previewTarget, setPreviewTarget] = useState<MockupPreviewTarget | null>(null);
  // The mock-up being changed on its own, apart from the job's settings.
  const [editing, setEditing] = useState<MockupImage | null>(null);
  // A mug's Edit opens its print laid flat first; its template and background are a click away.
  const [otherSettings, setOtherSettings] = useState(false);
  const { data: mockupTemplates } = useMockupTemplates();
  // The product whose prompt is being changed before it is generated again.
  const [regenerating, setRegenerating] = useState<BatchJobProductResult | null>(null);
  // The mock-ups show a Printify product when Apply mock-up says so or a Push to Printify step follows it.
  const printifyMockups = useWorkflowStore((state) => {
    const applyNode = state.nodes.find((candidate) => candidate.data.type === "apply-mockup");
    return applyNode
      ? effectiveMockupTarget(applyNode, state.nodes, state.edges) === "printify"
      : false;
  });
  // Generating again starts from the workflow as it is now, which may differ from what the job was started with.
  const designConfig = useWorkflowStore(
    (state) => state.nodes.find((candidate) => candidate.data.type === "design-image")?.data.config
  );
  const promptConfig = useWorkflowStore(
    (state) =>
      state.nodes.find((candidate) => candidate.data.type === "prompt-synthesis")?.data.config
  );
  // Puts back one removed mock-up, or every removed side of one card.
  // A mock-up removed with its own setup comes back with it, so it looks like the sides kept; one removed from the
  // job's settings goes back to them.
  const restore = useMutation<
    GenerateAllMockupsResult,
    { jobId: string; slots: RemovedMockupSlot[] }
  >({
    mutationFn: async ({ jobId, slots }) => {
      const own = slots.flatMap((slot) =>
        slot.override
          ? [
              {
                slotKey: slot.slotKey,
                replacedMockupImageId: null,
                override: { ...slot.override, removed: false },
              },
            ]
          : []
      );
      let result: GenerateAllMockupsResult | null =
        own.length > 1
          ? await saveMockupOverrides(jobId, own)
          : own.length === 1
            ? await saveMockupOverride(jobId, own[0])
            : null;
      for (const slot of slots.filter((item) => !item.override))
        result = await resetMockupOverride(jobId, slot.slotKey);
      return result!;
    },
    onSuccess: (result) => {
      useWorkflowRunStore.getState().setMockupResult(result);
      showToast("success", t("workflowEditor.runResults.mockupRestored"));
    },
  });

  if (!job) {
    return (
      <div className="p-5">
        <PanelEmptyState
          icon={Images}
          title={t("workflowEditor.runResults.emptyTitle")}
          description={t("workflowEditor.runResults.emptyDescription")}
        />
      </div>
    );
  }

  const productNameById = new Map(
    job.products.map((product) => [product.productId, product.productName])
  );
  const productTypeById = new Map(
    job.products.map((product) => [product.productId, product.productType])
  );
  const designsReady = DESIGNS_READY_STATUSES.includes(job.status);
  const showsMockups = node.data.type === "apply-mockup";
  const showsApproval = node.data.type === "design-approval";
  const approvedCount = countApprovals(job).approved;
  const needsApproval = job.requireApproval === true;
  const chosenTemplateCount = readStringArray(node.data.config.mockupTemplateIds).length;

  // Saves what the node currently has chosen first: the job keeps the selection it was last given,
  // so generating without saving would repeat the old templates and change nothing.
  const regenerateMockups = () => applySelectionAndGenerateMockups(job.id, queryClient);
  const editingProduct = editing
    ? job.products.find((product) => product.productId === editing.productId)
    : undefined;
  const editingDesignUrl =
    editingProduct?.images.find((image) => image.id === editing?.designImageId)?.imageUrl ?? null;
  // The product's other designs, which a print area such as a sleeve can print instead of the mock-up's own. Only its
  // own: the product's listing is written for them.
  const designOptions = (editingProduct?.images ?? []).map((image, index) => ({
    id: image.id,
    label: t("workflowEditor.runResults.designNumber", { number: index + 1 }),
    imageUrl: image.imageUrl,
  }));
  const editingTemplate = editing
    ? mockupTemplates?.find((template) => template.id === editing.mockupTemplateId || template.views?.some((side) => side.id === editing.mockupTemplateId))
    : undefined;
  const editingWrap = !otherSettings && editing?.designImageId && editingTemplate && wrapPhotos(editingTemplate).length > 0 ? editingTemplate : null;
  const closeEdit = () => {
    setEditing(null);
    setOtherSettings(false);
  };
  const showEdited = (result: GenerateAllMockupsResult, changedCount: number) => {
    useWorkflowRunStore.getState().setMockupResult(result);
    closeEdit();
    showToast(
      "success",
      changedCount > 1
        ? t("workflowEditor.runResults.mockupsUpdated", { count: changedCount })
        : t("workflowEditor.runResults.mockupUpdated")
    );
  };

  return (
    <ScrollArea className="h-full [&>[data-radix-scroll-area-viewport]>div]:block!">
      <div className="@container space-y-6 p-5">
        {!showsApproval && <JobProgressCard job={job} bare />}
        {showsApproval ? (
          <ApprovalReviewPanel job={job} />
        ) : showsMockups ? (
          <section
            className="space-y-3 border-t pt-5"
            aria-label={t("workflowEditor.runResults.mockups")}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-ink-900 text-sm font-semibold">
                  {t("workflowEditor.runResults.mockups")}
                </h3>
                <p className="text-muted-foreground mt-0.5 text-xs">
                  {t("workflowEditor.runResults.usesTemplates", { count: chosenTemplateCount })}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 shrink-0 px-3 hover:translate-y-0"
                disabled={
                  !designsReady ||
                  mockupState === "running" ||
                  (needsApproval && approvedCount === 0)
                }
                onClick={() => void regenerateMockups()}
              >
                {mockupState === "running"
                  ? t("workflowEditor.runResults.generating")
                  : mockupResult
                    ? t("workflowEditor.runResults.applyRegenerate")
                    : t("workflowEditor.runResults.generate")}
              </Button>
            </div>
            {mockupState === "failed" && (
              <PanelNotice tone="error">
                {t("workflowEditor.runResults.generateFailed")}
              </PanelNotice>
            )}
            {!designsReady && (
              <PanelNotice>{t("workflowEditor.runResults.waitingForDesigns")}</PanelNotice>
            )}
            {designsReady && needsApproval && approvedCount === 0 && (
              <PanelNotice tone="warning">
                {t("workflowEditor.runResults.approveFirst")}
              </PanelNotice>
            )}
            {designsReady && !mockupResult && mockupState === "running" && (
              <SectionLoading
                label={t("workflowEditor.runResults.generatingMockups")}
                className="py-8"
              />
            )}
            {designsReady &&
              !mockupResult &&
              (mockupState === "idle" || mockupState === "done") &&
              !(needsApproval && approvedCount === 0) && (
                <PanelEmptyState
                  icon={Shirt}
                  title={t("workflowEditor.runResults.noMockupsTitle")}
                  description={t("workflowEditor.runResults.noMockupsDescription")}
                />
              )}
            {mockupResult && (
              <MockupResultsGrid
                result={mockupResult}
                productNameById={productNameById}
                strip
                onEdit={designsReady ? setEditing : undefined}
                onRestore={
                  designsReady ? (slots) => restore.mutate({ jobId: job.id, slots }) : undefined
                }
                disabled={mockupState === "running" || restore.isPending}
              />
            )}
            {mockupResult && mockupResult.images.length > 0 && (
              <LifestyleMockupForm
                garments={lifestyleGarmentsOfBatch(
                  mockupResult.images.filter((image) =>
                    goesOnAPerson(productTypeById.get(image.productId))
                  ),
                  productNameById,
                  t
                )}
                showResults
              />
            )}
          </section>
        ) : (
          <section
            className="space-y-3 border-t pt-5"
            aria-label={t("workflowEditor.runResults.generatedImages")}
          >
            <h3 className="text-ink-900 text-sm font-semibold">
              {t("workflowEditor.runResults.generatedImages")}
            </h3>
            {job.products.some(shownInResults) ? (
              <GeneratedImagesGrid
                products={job.products}
                groupRepeatedErrors
                onPreview={setPreviewTarget}
                columnsClassName={PANEL_GRID}
                onRegenerate={setRegenerating}
                // One product at a time: the job has to finish before another can be generated again.
                regenerateDisabled={!FINISHED_JOB_STATUSES.includes(job.status)}
                errorAction={(product) => {
                  if (product.status !== "failed" || !FINISHED_JOB_STATUSES.includes(job.status) || !product.errorMessage?.includes("You can also use your own key; connect one in API Keys if needed.")) return null;
                  if (!keys || !entitlements || !job.imageProvider || (entitlements.usesOnlySystemKeys ?? (!entitlements.isTrial && hasFeature(entitlements, "system_keys_only")))) return null;
                  const connected = keys.items.some((key) => key.provider.toLowerCase().includes(job.imageProvider!) && key.status === "Connected");
                  return connected ? (
                    <Button type="button" size="sm" variant="outline" disabled={retryOwnKey.isPending} onClick={() => setConfirmOwnKey(true)}>{t("batchJobs.images.useOwnKey")}</Button>
                  ) : (
                    <Button asChild size="sm" variant="outline"><Link href="/api-keys">{t("batchJobs.images.connectOwnKey", { provider: job.imageProvider === "gemini" ? "Gemini" : "Ideogram" })}</Link></Button>
                  );
                }}
              />
            ) : (
              <PanelEmptyState
                icon={ImageIcon}
                title={t("workflowEditor.runResults.noImagesTitle")}
                description={t("workflowEditor.runResults.noImagesDescription")}
              />
            )}
          </section>
        )}
      </div>
      <Dialog open={confirmOwnKey} onOpenChange={setConfirmOwnKey}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("batchJobs.images.confirmOwnKeyTitle", { provider: job.imageProvider === "gemini" ? "Gemini" : "Ideogram" })}</DialogTitle><DialogDescription>{t("batchJobs.images.confirmOwnKeyDescription", { provider: job.imageProvider === "gemini" ? "Gemini" : "Ideogram" })}</DialogDescription></DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmOwnKey(false)}>{t("batches.cancel")}</Button>
            <Button type="button" disabled={retryOwnKey.isPending} onClick={() => void retryOwnKey.mutateAsync({ batchJobId: job.id, useOwnKey: true }).then(() => setConfirmOwnKey(false)).catch(() => undefined)}>{t("batchJobs.images.confirmOwnKeyAction")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <MockupGenerateDialog
        open={previewTarget !== null}
        designImageId={previewTarget?.designImageId ?? null}
        designImageUrl={previewTarget?.designImageUrl ?? null}
        productName={previewTarget?.productName ?? ""}
        productType={previewTarget?.productType ?? ""}
        onOpenChange={(nextOpen) => !nextOpen && setPreviewTarget(null)}
      />
      {editing && editingWrap && mockupResult && (
        <WrapEditDialog
          batchJobId={job.id}
          template={editingWrap}
          designImageId={editing.designImageId}
          designUrl={editingDesignUrl}
          productName={editingProduct?.productName ?? t("workflowEditor.runResults.product")}
          result={mockupResult}
          onClose={closeEdit}
          onSaved={(result) => showEdited(result, 1)}
          onOtherSettings={() => setOtherSettings(true)}
        />
      )}
      <MockupImageEditDialog
        batchJobId={job.id}
        image={editingWrap ? null : editing}
        images={mockupResult?.images ?? []}
        productName={editingProduct?.productName ?? t("workflowEditor.runResults.product")}
        productType={editingProduct?.productType ?? ""}
        designImageUrl={editingDesignUrl}
        designOptions={designOptions}
        removedSlots={mockupResult?.removed ?? []}
        onOpenChange={(nextOpen) => !nextOpen && closeEdit()}
        onSaved={showEdited}
        printifyOnly={printifyMockups}
        templatePlacements={mockupResult?.templatePlacements}
      />
      <RegenerateProductDialog
        batchJobId={job.id}
        product={regenerating}
        defaults={{
          variationCount: Math.min(
            4,
            Math.max(1, readNumber(designConfig?.variants) ?? job.variationCount)
          ),
          designTemplateId: readString(promptConfig?.designTemplateId),
          stylePresetId: readString(promptConfig?.stylePresetId),
          instructions: readString(promptConfig?.instructions),
        }}
        onOpenChange={(nextOpen) => !nextOpen && setRegenerating(null)}
      />
    </ScrollArea>
  );
};
