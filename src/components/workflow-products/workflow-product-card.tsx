"use client";

import { ImageOff, Layers3, Store, Video, Workflow } from "lucide-react";
import { useTranslation } from "react-i18next";

import { StatusBadge } from "@/components/commons/data-display/status-badge";
import { productStatus } from "@/components/workflow-products/workflow-product-links";
import { productTypeLabels } from "@/constants/batches";
import type { ProductType } from "@/types/batches";
import type { WorkflowProductSummary } from "@/types/workflow-products";
import { cn } from "@/utils/cn";

type WorkflowProductCardProps = {
  product: WorkflowProductSummary;
  selected: boolean;
  onOpen: () => void;
};

/** One product a workflow made: its main mock-up, where it came from and how far it got. */
export const WorkflowProductCard = ({ product, selected, onOpen }: WorkflowProductCardProps) => {
  const { t, i18n } = useTranslation("common");
  const status = productStatus(product);
  const typeLabel = t(`batches.productTypes.${product.productType}`, {
    defaultValue: productTypeLabels[product.productType as ProductType] ?? product.productType,
  });
  const design = product.designNumber === null
    ? t("workflowProducts.uploadedPhotos")
    : t("workflowProducts.designNumber", { number: product.designNumber });

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-haspopup="dialog"
        aria-label={t("workflowProducts.openProduct", { name: product.productName, design })}
        className={cn(
          "group bg-card focus-visible:ring-primary/30 flex h-full w-full flex-col overflow-hidden rounded-2xl border text-left shadow-sm transition-[border-color,box-shadow] hover:shadow-md focus-visible:ring-3 focus-visible:outline-none",
          selected ? "border-primary ring-primary/20 ring-2" : "hover:border-ink-300"
        )}
      >
        <div className="bg-muted relative aspect-square w-full overflow-hidden">
          {product.previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- a signed mock-up or design link on the image CDN, shown as is
            <img
              src={product.previewUrl}
              alt=""
              loading="lazy"
              className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="text-muted-foreground flex size-full flex-col items-center justify-center gap-2 text-xs">
              <ImageOff className="size-6" aria-hidden="true" />
              {t("workflowProducts.noImage")}
            </div>
          )}
          <StatusBadge status={status} className="bg-card/95 absolute top-2 left-2 shadow-sm backdrop-blur">
            {t(`workflowProducts.statuses.${status}`, { defaultValue: status.replaceAll("_", " ") })}
          </StatusBadge>
          {product.hasVideo && (
            <span className="bg-card/95 text-ink-700 absolute top-2 right-2 flex size-7 items-center justify-center rounded-full shadow-sm" title={t("workflowProducts.hasVideo")}>
              <Video className="size-3.5" aria-hidden="true" />
              <span className="sr-only">{t("workflowProducts.hasVideo")}</span>
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
          <div className="min-w-0">
            <h3 className="line-clamp-2 text-sm leading-snug font-semibold wrap-anywhere">{product.productName}</h3>
            <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="bg-muted rounded-md px-1.5 py-0.5 text-[11px] font-semibold">{typeLabel}</span>
              <span>{design}</span>
              {product.mockupCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{t("workflowProducts.mockupCount", { count: product.mockupCount })}</span>
                </>
              )}
            </p>
          </div>

          {product.listingTitle && (
            <p className="text-ink-600 line-clamp-2 text-xs max-sm:hidden" title={product.listingTitle}>
              {product.listingTitle}
            </p>
          )}

          <dl className="text-muted-foreground mt-auto space-y-1 border-t pt-2 text-xs">
            <div className="flex min-w-0 items-center gap-1.5" title={t("workflowProducts.fromBatch")}>
              <dt className="shrink-0">
                <Layers3 className="size-3.5" aria-hidden="true" />
                <span className="sr-only">{t("workflowProducts.fromBatch")}</span>
              </dt>
              <dd className="truncate">{product.batchName}</dd>
            </div>
            <div className="flex min-w-0 items-center gap-1.5" title={t("workflowProducts.fromWorkflow")}>
              <dt className="shrink-0">
                <Workflow className="size-3.5" aria-hidden="true" />
                <span className="sr-only">{t("workflowProducts.fromWorkflow")}</span>
              </dt>
              <dd className="truncate">{product.workflowName}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <time dateTime={product.createdAt} className="tabular-nums">
                {new Date(product.createdAt).toLocaleDateString(i18n.language, { dateStyle: "medium" })}
              </time>
              {product.printify?.printifyProductId && (
                <span className="flex items-center gap-1" title={t("workflowProducts.onPrintify")}>
                  <Store className="size-3.5" aria-hidden="true" />
                  {product.printify.etsyUrl ? t("workflowProducts.onEtsy") : t("workflowProducts.onPrintifyShort")}
                </span>
              )}
            </div>
          </dl>
        </div>
      </button>
    </li>
  );
};
