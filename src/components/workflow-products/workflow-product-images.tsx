"use client";

import { useState } from "react";
import { Loader2, Move } from "lucide-react";
import { useTranslation } from "react-i18next";

import { workflowProductKeys } from "@/api/workflow-products";
import { MockupImageEditDialog } from "@/components/batch-jobs/mockup-image-edit-dialog";
import { WrapEditDialog } from "@/components/batch-jobs/wrap-edit-dialog";
import { ImageLightbox } from "@/components/commons/data-display/image-lightbox";
import { StatusBadge } from "@/components/commons/data-display/status-badge";
import { Button } from "@/components/ui/button";
import { showToast } from "@/helpers/toast";
import { wrapPhotos } from "@/helpers/wrap-places";
import { useStoreEditedMockups } from "@/hooks/mutations/use-workflow-product-listing";
import { useBatchJob } from "@/hooks/queries/use-batch-job";
import { useMockupTemplates } from "@/hooks/queries/use-mockup-templates";
import { useWorkflowProductJobMockups } from "@/hooks/queries/use-workflow-products";
import type { LightboxImage } from "@/types/commons";
import type { GenerateAllMockupsResult, MockupImage } from "@/types/mockup-templates";
import type { WorkflowProductDetail, WorkflowProductMockup } from "@/types/workflow-products";
import { useQueryClient } from "@tanstack/react-query";

/** The job's mock-up a stored one is: the same row once stored, else the one made the same way. */
const jobMockupOf = (mockup: WorkflowProductMockup, images: MockupImage[] | undefined) =>
  images?.find((image) => image.id === mockup.id) ??
  images?.find(
    (image) =>
      image.designImageId === mockup.designImageId &&
      image.mockupTemplateId === mockup.mockupTemplateId &&
      (image.garmentColor ?? null) === (mockup.color ?? null)
  );

type Editing = { image: MockupImage; from: WorkflowProductMockup };

/**
 * The product's design, videos and mock-ups. A mock-up made from a template in a design job can have its design moved
 * with the same dialog the workflow uses; the new picture takes the place of the old one and keeps its approval.
 */
export const WorkflowProductImages = ({ product }: { product: WorkflowProductDetail }) => {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const { summary } = product;
  // The run group's design job, or for a run of the whole batch the product's newest one.
  const jobId = product.mockupJobId ?? summary.batchJobId;
  const [open, setOpen] = useState<number | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  // A mug's edit opens its print laid flat first; its template and background are a click away.
  const [otherSettings, setOtherSettings] = useState(false);

  const canMove = Boolean(jobId) && product.mockups.some((mockup) => mockup.sourceType === "generated");
  const { data: jobMockups } = useWorkflowProductJobMockups(jobId, canMove);
  const { data: job } = useBatchJob(canMove ? (jobId ?? "") : "");
  const { data: templates } = useMockupTemplates(undefined, canMove);
  const { mutate: storeEdited, isPending: isStoring } = useStoreEditedMockups();

  const images: LightboxImage[] = [
    ...(product.design ? [{ id: product.design.id, url: product.design.url, alt: t("workflowProducts.designImage"), caption: t("workflowProducts.designImage") }] : []),
    ...product.mockups.map((mockup) => ({
      id: mockup.id,
      url: mockup.url,
      alt: mockup.role,
      caption: [t(`workflowProducts.roles.${mockup.role}`, { defaultValue: mockup.role }), mockup.color].filter(Boolean).join(" · "),
    })),
  ];

  const editingImage = editing?.image ?? null;
  const jobProduct = job?.products.find((item) => item.productId === summary.productId);
  const editingDesignUrl =
    jobProduct?.images.find((image) => image.id === editingImage?.designImageId)?.imageUrl ?? product.design?.url ?? null;
  // The product's designs, which a print area such as a sleeve can print instead of the mock-up's own.
  const designOptions = (jobProduct?.images ?? []).map((image, index) => ({
    id: image.id,
    label: t("workflowProducts.designNumber", { number: index + 1 }),
    imageUrl: image.imageUrl,
  }));
  const editingTemplate = editingImage
    ? templates?.find((template) => template.id === editingImage.mockupTemplateId || template.views?.some((side) => side.id === editingImage.mockupTemplateId))
    : undefined;
  const editingWrap = !otherSettings && editingImage?.designImageId && editingTemplate && wrapPhotos(editingTemplate).length > 0 ? editingTemplate : null;

  const closeEdit = () => {
    setEditing(null);
    setOtherSettings(false);
  };
  const saved = (result: GenerateAllMockupsResult, changedCount: number) => {
    const before = new Set((jobMockups?.images ?? []).map((image) => image.id));
    const made = result.images.filter((image) => image.productId === summary.productId && !before.has(image.id)).map((image) => image.id);
    const keepApproved = editing?.from.approvalStatus === "approved";
    if (jobId) queryClient.setQueryData(workflowProductKeys.jobMockups(jobId), result);
    closeEdit();
    const savedMessage = changedCount > 1 ? t("workflowProducts.editedSavedMany", { count: changedCount }) : t("workflowProducts.editedSaved");
    // A design never run lists its job's composites as they are made: nothing to store before the run reaches them.
    if (summary.runId === null) {
      void queryClient.invalidateQueries({ queryKey: workflowProductKeys.all });
      showToast("success", savedMessage);
      return;
    }
    storeEdited(
      { productId: summary.productId, made, keepApproved },
      {
        onSuccess: (stored) =>
          stored.failed > 0
            ? showToast("warning", t("workflowProducts.editedNotStored"))
            : showToast("success", savedMessage),
        onError: () => showToast("warning", t("workflowProducts.editedNotStored")),
      }
    );
  };

  // Template mock-ups the job does not make any more (another design approved in place of this one, or its templates
  // changed): there is nothing to open them with.
  const stranded =
    Boolean(jobMockups) &&
    product.mockups.some((mockup) => mockup.sourceType === "generated" && !jobMockupOf(mockup, jobMockups?.images));
  const strandedNote = product.design && product.design.approvalStatus !== "approved" ? "workflowProducts.notInJob" : "workflowProducts.notInJobOther";

  if (images.length === 0 && product.videos.length === 0)
    return <p className="text-muted-foreground py-8 text-center text-sm">{t("workflowProducts.noImages")}</p>;

  return (
    <div className="space-y-5">
      {product.videos.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t("workflowProducts.videos")}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {product.videos.map((video) => (
              <figure key={video.id} className="overflow-hidden rounded-xl border">
                <video src={video.url} poster={video.thumbnailUrl ?? undefined} controls preload="none" className="bg-ink-950 aspect-video w-full object-contain" />
                <figcaption className="text-muted-foreground flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span>{t(`workflowProducts.videoModes.${video.mode}`, { defaultValue: video.mode })} · {video.durationSeconds}s · {video.aspectRatio}</span>
                  <StatusBadge status={video.approvalStatus} className="px-2 py-0.5 text-[11px]">
                    {t(`workflowProducts.approval.${video.approvalStatus}`, { defaultValue: video.approvalStatus })}
                  </StatusBadge>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {images.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{t("workflowProducts.imagesHeading", { count: images.length })}</h3>
            {isStoring && (
              <span className="text-muted-foreground flex items-center gap-1.5 text-xs" role="status">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                {t("workflowProducts.storingEdited")}
              </span>
            )}
          </div>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {images.map((image, index) => {
              const mockup = product.mockups.find((item) => item.id === image.id);
              const jobMockup = jobId && mockup?.sourceType === "generated" ? jobMockupOf(mockup, jobMockups?.images) : undefined;
              return (
                <li key={image.id} className="bg-card flex flex-col overflow-hidden rounded-xl border">
                  <button
                    type="button"
                    onClick={() => setOpen(index)}
                    className="group bg-muted focus-visible:ring-primary/30 relative block aspect-square w-full overflow-hidden focus-visible:ring-3 focus-visible:outline-none"
                    aria-label={t("workflowProducts.enlarge", { name: image.caption })}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- a signed image link on the image CDN, shown as is */}
                    <img src={image.url} alt="" loading="lazy" className="size-full object-cover transition-transform group-hover:scale-[1.03]" />
                    <span className="from-ink-950/70 absolute inset-x-0 bottom-0 bg-linear-to-t to-transparent px-2 pt-6 pb-1.5 text-left text-[11px] font-medium text-white">
                      {image.caption}
                    </span>
                    {mockup && mockup.approvalStatus !== "approved" && (
                      <span className="bg-card/95 absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-sm">
                        {t(`workflowProducts.approval.${mockup.approvalStatus}`, { defaultValue: mockup.approvalStatus })}
                      </span>
                    )}
                  </button>
                  {mockup && jobMockup && (
                    <div className="p-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 w-full text-xs"
                        disabled={isStoring}
                        onClick={() => setEditing({ image: jobMockup, from: mockup })}
                        aria-label={t("workflowProducts.editNamed", { name: image.caption })}
                      >
                        <Move aria-hidden="true" />
                        {t("workflowProducts.editPosition")}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {stranded && <p className="text-xs text-amber-700 dark:text-amber-300">{t(strandedNote)}</p>}
          <p className="text-muted-foreground text-xs">{t("workflowProducts.editImagesHint")}</p>
        </section>
      )}
      <ImageLightbox images={images} index={open} onIndexChange={setOpen} />

      {jobId && editingImage && editingWrap && jobMockups && (
        <WrapEditDialog
          batchJobId={jobId}
          template={editingWrap}
          designImageId={editingImage.designImageId}
          designUrl={editingDesignUrl}
          productName={summary.productName}
          result={jobMockups}
          onClose={closeEdit}
          onSaved={(result) => saved(result, 1)}
          onOtherSettings={() => setOtherSettings(true)}
        />
      )}
      {jobId && (
        <MockupImageEditDialog
          batchJobId={jobId}
          image={editingWrap ? null : editingImage}
          images={jobMockups?.images ?? []}
          productName={summary.productName}
          productType={summary.productType}
          designImageUrl={editingDesignUrl}
          designOptions={designOptions}
          removedSlots={jobMockups?.removed ?? []}
          onOpenChange={(nextOpen) => !nextOpen && closeEdit()}
          onSaved={saved}
          printifyOnly={summary.printify !== null}
          templatePlacements={jobMockups?.templatePlacements}
        />
      )}
    </div>
  );
};
