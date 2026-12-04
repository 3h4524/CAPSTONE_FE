"use client";

import { useTranslation } from "react-i18next";

import { statusDot } from "@/constants/batches";
import { productTypeLabel } from "@/helpers/mockup-template";
import type { Product } from "@/types/batches";
import { cn } from "@/utils/cn";

/** The dot of a product's status, in the colors the Batches page uses. */
const dotOf = (status: string) => {
  if (status === "pending" || status === "queued" || status === "failed") return statusDot[status];
  if (["approved", "exported", "published", "completed"].includes(status)) return statusDot.completed;
  if (status === "review" || status === "image_review_required") return statusDot.review;
  return statusDot.processing;
};

const ProductRow = ({ product }: { product: Product }) => {
  const { t } = useTranslation("common");
  const type = t(`batches.productTypes.${product.productType.toLowerCase()}`, { defaultValue: productTypeLabel(product.productType) });
  const status = t(`workflowConfig.overview.productStatuses.${product.status}`, { defaultValue: product.status.replaceAll("_", " ") });
  return (
    <li className="flex items-center gap-2 px-2.5 py-1.5 text-xs">
      <span className={cn("size-2 shrink-0 rounded-full", dotOf(product.status))} aria-hidden="true" />
      <span className="text-ink-900 min-w-0 flex-1 truncate font-medium" title={product.name}>
        {product.name}
      </span>
      <span className="text-muted-foreground shrink-0">{type}</span>
      <span className="text-ink-700 shrink-0 first-letter:uppercase">{status}</span>
    </li>
  );
};

const Group = ({ title, products }: { title: string; products: Product[] }) => (
  <section className="space-y-1">
    <h4 className="text-ink-600 text-xs font-semibold">{title}</h4>
    <ul className="divide-border bg-card divide-y rounded-lg border">
      {products.map((product) => (
        <ProductRow key={product.id} product={product} />
      ))}
    </ul>
  </section>
);

/**
 * The products of the chosen batch, split into the ones the next run makes (pending) and the ones an earlier run
 * already took, each with its status.
 */
export const BatchProductsStatus = ({ products }: { products: Product[] }) => {
  const { t } = useTranslation("common");
  if (products.length === 0) return null;
  const pending = products.filter((product) => product.status === "pending");
  const ran = products.filter((product) => product.status !== "pending");
  return (
    <div className="max-h-72 space-y-2.5 overflow-y-auto pr-0.5" aria-label={t("workflowConfig.fields.batchProducts")} role="group">
      {pending.length > 0 && <Group title={t("workflowConfig.fields.pendingProducts", { count: pending.length })} products={pending} />}
      {ran.length > 0 && <Group title={t("workflowConfig.fields.ranProducts", { count: ran.length })} products={ran} />}
    </div>
  );
};
