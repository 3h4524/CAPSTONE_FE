"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AlertTriangle, Check, RotateCcw, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { DesignTextCheckNote } from "@/components/batch-jobs/design-text-check-note";
import { JobProgressCard } from "@/components/batch-jobs/job-progress-card";
import { ImageLightbox } from "@/components/commons/data-display/image-lightbox";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PanelNotice } from "@/components/workflows/config-panel/layout/panel-notice";
import { ScrollStrip } from "@/components/workflows/run/mockup-strip";
import { REVIEW_CARD_CLASSNAME, REVIEW_CARD_FOOTER_CLASSNAME, REVIEW_PRODUCT_CLASSNAME, ReviewActionBar, ReviewFilters } from "@/components/workflows/run/review-ui";
import { getErrorMessage } from "@/helpers/error-message";
import { designLightboxImages } from "@/helpers/lightbox-images";
import { productTypeLabel } from "@/helpers/mockup-template";
import { showWorkflowActionToast } from "@/helpers/toast";
import {
  ACTIVE_JOB_STATUSES,
  countApprovals,
  DESIGNS_READY_STATUSES,
  estimateMockupCount,
  extractMockupSelection,
  FINISHED_JOB_STATUSES,
  productsAwaitingReview,
} from "@/helpers/workflow-run";
import { useRegenerateBatchJobProduct } from "@/hooks/mutations/use-regenerate-batch-job-product";
import { useSetImageApproval } from "@/hooks/mutations/use-set-image-approval";
import { useMockupTemplates } from "@/hooks/queries/use-mockup-templates";
import { applySelectionAndGenerateMockups } from "@/hooks/use-batch-run";
import { useAppQueryClient } from "@/hooks/use-query-client";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowRunStore } from "@/stores/workflow-run";
import type { BatchJobDetail, BatchJobProductResult, ImageApprovalStatus } from "@/types/batch-jobs";
import { cn } from "@/utils/cn";

const STATUS_BADGES: Record<ImageApprovalStatus, { className: string; labelKey: string }> = {
  approved: {
    className: "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    labelKey: "workflowEditor.mockupStrip.approved",
  },
  rejected: {
    className: "bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300",
    labelKey: "workflowEditor.mockupStrip.rejected",
  },
  pending: {
    className: "bg-ink-100 text-ink-600",
    labelKey: "workflowEditor.mockupStrip.toReview",
  },
};

const toStatus = (value: string): ImageApprovalStatus =>
  value === "approved" || value === "rejected" ? value : "pending";

// SRS 3.5.12: where the person looks at every generated design and decides which ones continue to the
// mock-up step. Decisions are saved as they are made; Continue saves the selected templates and makes the mock-ups.
export const ApprovalReviewPanel = ({ job }: { job: BatchJobDetail }) => {
  const { t } = useTranslation("common");
  const approval = useSetImageApproval();
  const regeneration = useRegenerateBatchJobProduct();
  const queryClient = useAppQueryClient();
  const mockupState = useWorkflowRunStore((state) => state.mockupState);
  const [isContinuing, setIsContinuing] = useState(false);
  const nodes = useWorkflowStore((state) => state.nodes);
  const { data: templates } = useMockupTemplates();
  const [viewing, setViewing] = useState<number | null>(null);
  const [filter, setFilter] = useState<"all" | ImageApprovalStatus>("all");
  const [highlightJobId, setHighlightJobId] = useState<string | null>(null);
  const [pendingDesign, setPendingDesign] = useState<{
    jobId: string; rowId: string; imageIds: string[]; completedAt: string | null;
  } | null>(null);

  const designsReady = DESIGNS_READY_STATUSES.includes(job.status);
  // With automatic approval, the products whose designs the content check could not look at wait for the Seller:
  // they are reviewed here like a manual run (approving checks the design again).
  const held = job.requireApproval === false ? productsAwaitingReview(job) : [];
  const manual = job.requireApproval === true || held.length > 0;
  const reviewed = held.length > 0 ? { ...job, products: held } : job;
  const productsWithImages = reviewed.products.filter((product) => product.images.length > 0);
  const pending = pendingDesign?.jobId === job.id ? pendingDesign : null;
  const pendingProduct = job.products.find((product) => product.id === pending?.rowId);
  const hasNewDesign = pendingProduct?.images.some((image) => !pending?.imageIds.includes(image.id)) ?? false;
  const generationFinished = FINISHED_JOB_STATUSES.includes(job.status) && job.completedAt !== pending?.completedAt;
  const waitingForDesign = Boolean(pending && !hasNewDesign && !generationFinished);
  const generating = regeneration.isPending || waitingForDesign || ACTIVE_JOB_STATUSES.includes(job.status);
  const manualChoiceProducts = productsWithImages.filter((product) =>
    product.images.length > 1 &&
    !product.images.some((image) => image.approvalStatus === "approved") &&
    product.images.some((image) => toStatus(image.approvalStatus) === "pending")
  );
  const highlightChoices = highlightJobId === job.id && manualChoiceProducts.length > 0;
  const counts = countApprovals(reviewed);
  const mockupNode = nodes.find((node) => node.data.type === "apply-mockup");
  const selection = mockupNode ? extractMockupSelection(mockupNode.data.config) : null;
  const estimate = selection && templates ? estimateMockupCount(reviewed, selection, templates) : null;
  const makingMockups = isContinuing || mockupState === "running";
  const canContinue = designsReady && counts.approved > 0 && Boolean(selection?.templateIds.length) &&
    !approval.isPending && !makingMockups && !generating && manualChoiceProducts.length === 0;
  const continueToMockups = async () => {
    if (!canContinue) return;
    setIsContinuing(true);
    try {
      await applySelectionAndGenerateMockups(job.id, queryClient);
    } catch (error) {
      showWorkflowActionToast("error", getErrorMessage(error));
    } finally {
      setIsContinuing(false);
    }
  };

  const decide = (designImageIds: string[], status: ImageApprovalStatus) =>
    approval.mutate({ batchJobId: job.id, designImageIds, status });
  const approveRemaining = () => {
    setHighlightJobId(job.id);
    // A status filter must not hide the products that need a manual choice.
    setFilter("all");
    const singleDesignIds = productsWithImages
      .filter((product) => product.images.length === 1 && toStatus(product.images[0].approvalStatus) === "pending")
      .map((product) => product.images[0].id);
    if (singleDesignIds.length > 0) decide(singleDesignIds, "approved");
  };
  const regenerateOne = (product: BatchJobProductResult) => {
    if (generating || approval.isPending || makingMockups || !product.productId) return;
    setFilter("all");
    setPendingDesign({ jobId: job.id, rowId: product.id, imageIds: product.images.map((image) => image.id), completedAt: job.completedAt });
    regeneration.mutate({ batchJobId: job.id, rowId: product.id, variationCount: 1 }, {
      onError: (error) => {
        setPendingDesign(null);
        showWorkflowActionToast("error", getErrorMessage(error));
      },
    });
  };

  if (!manual) {
    return (
      <section
        className="space-y-3 border-t pt-5"
        aria-label={t("workflowEditor.approvalReview.approval")}
      >
        <JobProgressCard job={job} compact />
        <h3 className="text-ink-900 text-sm font-semibold">
          {t("workflowEditor.approvalReview.approval")}
        </h3>
        <PanelNotice tone="info">
          {job.requireApproval === false
            ? t("workflowEditor.approvalReview.autoApproved")
            : t("workflowEditor.approvalReview.startedBeforeReview")}
        </PanelNotice>
      </section>
    );
  }

  if (!designsReady && productsWithImages.length === 0) {
    return (
      <section
        className="space-y-3 border-t pt-5"
        aria-label={t("workflowEditor.approvalReview.approval")}
      >
        <JobProgressCard job={job} compact />
        <h3 className="text-ink-900 text-sm font-semibold">
          {t("workflowEditor.approvalReview.reviewDesigns")}
        </h3>
        <PanelNotice>{t("workflowEditor.approvalReview.stillGenerating")}</PanelNotice>
      </section>
    );
  }

  const gallery = designLightboxImages(productsWithImages);
  const designs = productsWithImages.flatMap((product) => product.images.map((image, position) => ({ product, image, position })));
  const shown = designs.filter(({ image }) => filter === "all" || toStatus(image.approvalStatus) === filter);
  const filters = [
    { value: "all" as const, label: t("workflowEditor.groupVideos.filterAll"), count: designs.length },
    { value: "pending" as const, label: t("workflowEditor.mockupStrip.toReview"), count: counts.pending },
    { value: "approved" as const, label: t("workflowEditor.mockupStrip.approved"), count: counts.approved },
    { value: "rejected" as const, label: t("workflowEditor.mockupStrip.rejected"), count: counts.rejected },
  ];

  return (
    <section className="space-y-4" aria-label={t("workflowEditor.approvalReview.reviewDesigns")}>
      {held.length > 0 && (
        <PanelNotice tone="warning">
          {t("workflowEditor.approvalReview.heldForReview", { count: held.length })}
        </PanelNotice>
      )}
      <ReviewActionBar counts={counts} approving={approval.isPending}
        approveDisabled={generating || !designsReady}
        status={<JobProgressCard job={job} compact />}
        onApproveRemaining={approveRemaining}
        onContinue={() => void continueToMockups()}
        continueDisabled={!canContinue}
        continuing={makingMockups}
        hint={<>
          {!mockupNode
            ? t("workflowEditor.approvalReview.addApplyMockup")
            : (selection?.templateIds.length ?? 0) === 0
              ? t("workflowEditor.approvalReview.chooseTemplates")
              : manualChoiceProducts.length > 0
                ? t("workflowEditor.approvalReview.chooseForProducts", { count: manualChoiceProducts.length })
              : counts.approved === 0
                ? t("workflowEditor.approvalReview.approveOne")
                : estimate !== null
                  ? t("workflowEditor.approvalReview.estimate", {
                      count: estimate,
                      designs: t("workflowEditor.approvalReview.approvedDesigns", {
                        count: counts.approved,
                      }),
                    })
                  : t("workflowEditor.approvalReview.willGoToMockups", {
                      designs: t("workflowEditor.approvalReview.approvedDesigns", {
                        count: counts.approved,
                      }),
                    })}
        </>} />

      {highlightChoices && (
        <div role="status">
          <PanelNotice tone="warning">
            {t("workflowEditor.approvalReview.manualChoices", { count: manualChoiceProducts.length })}
          </PanelNotice>
        </div>
      )}
      <fieldset className="min-w-0 space-y-4" disabled={approval.isPending || makingMockups || generating} aria-label={t("workflowEditor.approvalReview.reviewDesigns")}>
        <header className="space-y-3">
          <div>
            <h3 className="text-base font-semibold">{t("workflowEditor.approvalReview.reviewDesigns")}</h3>
            <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
              {t("workflowEditor.approvalReview.approvedOf", { approved: counts.approved, total: designs.length })}
            </p>
          </div>
          <ReviewFilters options={filters} value={filter} onChange={setFilter} label={t("workflowEditor.approvalReview.showDesigns")} />
        </header>
        {shown.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-xs">
            {t(designs.length === 0 ? "workflowEditor.approvalReview.noDesigns" : "workflowEditor.approvalReview.noMatches")}
          </p>
        ) : (
          productsWithImages.map((product) => {
            const productDesigns = shown.filter((design) => design.product.id === product.id);
            if (productDesigns.length === 0) return null;
            const waiting = product.id === pending?.rowId
              ? waitingForDesign
              : ACTIVE_JOB_STATUSES.includes(job.status) && product.status === "generating_image";
            const needsChoice = highlightChoices && manualChoiceProducts.some((item) => item.id === product.id);
            return (
              <section key={product.id} aria-label={product.productName}
                data-manual-design-choice={needsChoice ? "" : undefined}
                className={cn(REVIEW_PRODUCT_CLASSNAME, needsChoice && "border-amber-400 ring-2 ring-amber-400/30 dark:border-amber-500")}>
                <header className={cn("space-y-2 border-b px-3 py-2.5", needsChoice && "rounded-t-xl bg-amber-50 dark:bg-amber-500/10")}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="min-w-0 truncate text-sm font-medium" title={product.productName}>{product.productName}</h4>
                    <span className="text-muted-foreground text-xs">{t("workflowEditor.runGroup.designCount", { count: product.images.length })}</span>
                  </div>
                  {needsChoice && (
                    <p className="flex items-start gap-1.5 text-xs text-amber-900 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                      {t("workflowEditor.approvalReview.chooseOneDesign")}
                    </p>
                  )}
                </header>
                <div className="pt-3">
                  <ScrollStrip label={product.productName} itemCount={productDesigns.length + (waiting ? 1 : 0)}>
                    {productDesigns.map(({ image, position }) => {
                      const status = toStatus(image.approvalStatus);
                      const badge = STATUS_BADGES[status];
                      const label = t("workflowEditor.approvalReview.variationLabel", {
                        name: product.productName,
                        number: position + 1,
                      });
                      return (
                        <li key={image.id} className="w-44 shrink-0 snap-start">
                          <div
                            className={cn(
                              REVIEW_CARD_CLASSNAME,
                              status === "approved" && "border-emerald-300 dark:border-emerald-500/40",
                              status === "rejected" && "border-rose-300 dark:border-rose-500/40"
                            )}
                          >
                            {/* Opens the design large on the page rather than in a new tab. */}
                            <button
                              type="button"
                              aria-label={t("workflowEditor.approvalReview.viewLarger", { label })}
                              onClick={() => setViewing(gallery.findIndex((item) => item.id === image.id))}
                              className="focus-visible:ring-ring/50 flex flex-1 cursor-zoom-in flex-col text-left focus-visible:ring-[3px] focus-visible:outline-none focus-visible:ring-inset"
                            >
                              <span className="bg-muted relative block aspect-square w-full">
                                <Image
                                  src={image.imageUrl}
                                  alt={label}
                                  fill
                                  sizes="176px"
                                  unoptimized
                                  className="object-contain p-1"
                                />
                              </span>
                              <span className="block w-full min-w-0 p-2 pb-0">
                                <span className="block truncate text-xs font-medium" title={product.productName}>{product.productName}</span>
                                <span className="text-muted-foreground block truncate text-xs">
                                  {[product.productType && productTypeLabel(product.productType), t("workflowEditor.approvalReview.variation", { number: image.variationIndex + 1 })].filter(Boolean).join(" · ")}
                                </span>
                              </span>
                            </button>
                            <div className={REVIEW_CARD_FOOTER_CLASSNAME}>
                              <span
                                className={cn(
                                  "rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
                                  badge.className
                                )}
                              >
                                {t(badge.labelKey)}
                              </span>
                              <div className="flex gap-1.5">
                                <Button
                                  type="button"
                                  variant={status === "approved" ? "default" : "outline"}
                                  size="icon-sm"
                                  aria-label={
                                    status === "approved"
                                      ? t("workflowEditor.approvalReview.takeBackApproval", { label })
                                      : t("workflowEditor.approvalReview.approveLabel", { label })
                                  }
                                  aria-pressed={status === "approved"}
                                  disabled={!designsReady || approval.isPending || makingMockups}
                                  onClick={() =>
                                    decide([image.id], status === "approved" ? "pending" : "approved")
                                  }
                                >
                                  <Check aria-hidden="true" />
                                </Button>
                                <Button
                                  type="button"
                                  variant={status === "rejected" ? "destructive" : "outline"}
                                  size="icon-sm"
                                  aria-label={
                                    status === "rejected"
                                      ? t("workflowEditor.approvalReview.takeBackRejection", { label })
                                      : t("workflowEditor.approvalReview.rejectLabel", { label })
                                  }
                                  aria-pressed={status === "rejected"}
                                  disabled={!designsReady || approval.isPending || makingMockups}
                                  onClick={() =>
                                    decide([image.id], status === "rejected" ? "pending" : "rejected")
                                  }
                                >
                                  <X aria-hidden="true" />
                                </Button>
                                <Button type="button" variant="outline" size="icon-sm"
                                  aria-label={t("workflowEditor.approvalReview.regenerateLabel", { label })}
                                  title={t("batchJobs.regenerate.regenerate")}
                                  disabled={!FINISHED_JOB_STATUSES.includes(job.status) || generating || !product.productId ||
                                    !["image_review_required", "approved", "failed"].includes(product.status)}
                                  onClick={() => regenerateOne(product)}>
                                  <RotateCcw aria-hidden="true" />
                                </Button>
                              </div>
                            </div>
                            <DesignTextCheckNote check={image.textCheck} className="px-2 pb-2" />
                          </div>
                        </li>
                      );
                    })}
                    {waiting && <GeneratingDesignCard name={product.productName} />}
                  </ScrollStrip>
                  {product.status === "failed" && product.errorMessage && (
                    <div className="px-3 pb-3"><PanelNotice tone="warning">{product.errorMessage}</PanelNotice></div>
                  )}
                </div>
              </section>
            );
          })
        )}
      </fieldset>
      <ImageLightbox images={gallery} index={viewing} onIndexChange={setViewing} />
    </section>
  );
};

const GeneratingDesignCard = ({ name }: { name: string }) => {
  const { t } = useTranslation("common");
  const card = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const item = card.current;
    const strip = item?.parentElement;
    if (!item || !strip) return;
    const right = item.offsetLeft + item.offsetWidth;
    if (right > strip.scrollLeft + strip.clientWidth)
      strip.scrollTo?.({ left: right - strip.clientWidth, behavior: "instant" });
  }, []);
  return (
    <li ref={card} className={cn(REVIEW_CARD_CLASSNAME, "w-44 shrink-0 snap-start")}
      aria-busy="true" aria-label={t("workflowEditor.approvalReview.generatingDesign", { name })}>
      <Skeleton className="bg-muted aspect-square w-full shrink-0 rounded-none motion-reduce:animate-none" />
      <div className="flex flex-1 flex-col gap-2 p-2">
        <p className="truncate text-xs font-medium" title={name}>{name}</p>
        <Skeleton className="bg-muted h-3 w-24 motion-reduce:animate-none" />
        <p role="status" className="text-muted-foreground text-xs">{t("workflowEditor.approvalReview.generating")}</p>
        <div className="mt-auto flex gap-1.5 pt-1" aria-hidden="true">
          <Skeleton className="bg-muted size-8 motion-reduce:animate-none" />
          <Skeleton className="bg-muted size-8 motion-reduce:animate-none" />
          <Skeleton className="bg-muted size-8 motion-reduce:animate-none" />
        </div>
      </div>
    </li>
  );
};
