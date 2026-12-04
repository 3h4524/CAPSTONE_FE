"use client";

import { AlertTriangle, ArrowUpRight, CheckCircle2, Circle, CircleDashed, ExternalLink, Layers3, Loader2, Workflow, XCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import { workflowProductKey } from "@/api/workflow-products";
import { StatusBadge } from "@/components/commons/data-display/status-badge";
import { AppLink as Link } from "@/components/commons/layout/app-link";
import { SectionLoading } from "@/components/commons/loading/section-loading";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ListingEditor } from "@/components/workflow-products/listing-editor";
import { WorkflowProductImages } from "@/components/workflow-products/workflow-product-images";
import { batchHref, productStatus, workflowRunHref } from "@/components/workflow-products/workflow-product-links";
import { productTypeLabels } from "@/constants/batches";
import { useWorkflowProduct } from "@/hooks/queries/use-workflow-products";
import type { ProductType } from "@/types/batches";
import type { WorkflowProductDetail, WorkflowProductStep } from "@/types/workflow-products";
import { cn } from "@/utils/cn";

type WorkflowProductSheetProps = {
  /** The run that made the product, or for a design never run the design (see workflowProductKey). */
  productKey: string | null;
  onClose: () => void;
};

/** One workflow product opened beside the list: its pictures, its listing to edit, and the run that made it. */
export const WorkflowProductSheet = ({ productKey, onClose }: WorkflowProductSheetProps) => {
  const { t } = useTranslation("common");
  const { data, isPending, isError, refetch } = useWorkflowProduct(productKey);

  return (
    <Sheet open={productKey !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto p-0 sm:max-w-2xl">
        {isPending || !data ? (
          <>
            <SheetHeader className="sr-only">
              <SheetTitle>{t("workflowProducts.detailTitle")}</SheetTitle>
              <SheetDescription>{t("workflowProducts.loadingProduct")}</SheetDescription>
            </SheetHeader>
            {isError ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                <p className="text-sm">{t("workflowProducts.productLoadFailed")}</p>
                <Button variant="outline" onClick={() => refetch()}>{t("workflowProducts.retry")}</Button>
              </div>
            ) : (
              <SectionLoading label={t("workflowProducts.loadingProduct")} />
            )}
          </>
        ) : (
          <ProductDetail key={workflowProductKey(data.summary)} product={data} />
        )}
      </SheetContent>
    </Sheet>
  );
};

const ProductDetail = ({ product }: { product: WorkflowProductDetail }) => {
  const { t, i18n } = useTranslation("common");
  const { summary } = product;
  const status = productStatus(summary);
  const typeLabel = t(`batches.productTypes.${summary.productType}`, {
    defaultValue: productTypeLabels[summary.productType as ProductType] ?? summary.productType,
  });
  const design = summary.designNumber === null
    ? t("workflowProducts.uploadedPhotos")
    : t("workflowProducts.designNumber", { number: summary.designNumber });

  return (
    <>
      <SheetHeader className="border-b px-5 pt-5 pr-12 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={status}>{t(`workflowProducts.statuses.${status}`, { defaultValue: status.replaceAll("_", " ") })}</StatusBadge>
          <span className="bg-muted rounded-md px-1.5 py-0.5 text-[11px] font-semibold">{typeLabel}</span>
          <span className="text-muted-foreground text-xs">{design}</span>
        </div>
        <SheetTitle className="font-display text-xl leading-tight wrap-anywhere">{summary.productName}</SheetTitle>
        <SheetDescription className="text-xs">
          {t("workflowProducts.madeOn", {
            date: new Date(summary.createdAt).toLocaleString(i18n.language, { dateStyle: "medium", timeStyle: "short" }),
          })}
        </SheetDescription>
        <Provenance product={product} />
      </SheetHeader>

      <Tabs defaultValue="images" className="gap-0 px-5 py-4">
        <TabsList className="mb-4 w-full sm:w-auto">
          <TabsTrigger value="images">{t("workflowProducts.tabs.images")}</TabsTrigger>
          <TabsTrigger value="listing">{t("workflowProducts.tabs.listing")}</TabsTrigger>
          <TabsTrigger value="run">{t("workflowProducts.tabs.run")}</TabsTrigger>
        </TabsList>
        <TabsContent value="images">
          <WorkflowProductImages product={product} />
        </TabsContent>
        <TabsContent value="listing">
          <ListingEditor
            key={`${summary.productId}:${product.listing?.versionNumber ?? 0}`}
            runId={summary.runId}
            productId={summary.productId}
            listing={product.listing}
            designsSharingListing={product.designsSharingListing}
            printify={summary.printify}
          />
        </TabsContent>
        <TabsContent value="run">
          <RunTab product={product} />
        </TabsContent>
      </Tabs>
    </>
  );
};

/** Where the product came from: its batch and the workflow run that made it, each a link to open it. */
const Provenance = ({ product }: { product: WorkflowProductDetail }) => {
  const { t } = useTranslation("common");
  const { summary } = product;
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      <Link
        href={batchHref(summary.batchId)}
        className="group hover:border-ink-300 hover:bg-muted/50 flex min-w-0 items-center gap-3 rounded-xl border p-3 transition-colors"
      >
        <span className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-lg">
          <Layers3 className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-muted-foreground block text-[11px] font-semibold tracking-wide uppercase">{t("workflowProducts.fromBatch")}</span>
          <span className="block truncate text-sm font-medium">{summary.batchName}</span>
        </span>
        <ArrowUpRight className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
      </Link>
      <Link
        href={workflowRunHref(summary)}
        className="group hover:border-ink-300 hover:bg-muted/50 flex min-w-0 items-center gap-3 rounded-xl border p-3 transition-colors"
      >
        <span className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-lg">
          <Workflow className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="text-muted-foreground block text-[11px] font-semibold tracking-wide uppercase">{t("workflowProducts.fromWorkflow")}</span>
          <span className="block truncate text-sm font-medium">{summary.workflowName}</span>
        </span>
        <ArrowUpRight className="text-muted-foreground size-4 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
      </Link>
    </div>
  );
};

const stepIcon = (status: string) => {
  switch (status) {
    case "succeeded":
      return <CheckCircle2 className="size-4 text-emerald-600" aria-hidden="true" />;
    case "failed":
      return <XCircle className="text-destructive size-4" aria-hidden="true" />;
    case "running":
      return <Loader2 className="size-4 animate-spin text-indigo-500" aria-hidden="true" />;
    case "waiting_for_review":
    case "waiting_for_input":
      return <AlertTriangle className="size-4 text-amber-500" aria-hidden="true" />;
    case "skipped":
    case "cancelled":
      return <CircleDashed className="text-muted-foreground size-4" aria-hidden="true" />;
    default:
      return <Circle className="text-muted-foreground size-4" aria-hidden="true" />;
  }
};

const RunTab = ({ product }: { product: WorkflowProductDetail }) => {
  const { t } = useTranslation("common");
  const { summary, input } = product;
  const printify = summary.printify;
  const details = [
    [t("workflowProducts.input.description"), input.description],
    [t("workflowProducts.input.designText"), input.designText],
    [t("workflowProducts.input.keywords"), input.keywords],
    [t("workflowProducts.input.niche"), input.niche],
    [t("workflowProducts.input.audience"), input.audience],
    [t("workflowProducts.input.style"), input.style],
    [t("workflowProducts.input.colors"), input.colors],
  ].filter((row): row is [string, string] => Boolean(row[1]?.trim()));

  return (
    <div className="space-y-5">
      {summary.runError && (
        <p className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border p-3 text-sm">{summary.runError}</p>
      )}

      {printify && (
        <section className="space-y-2 rounded-xl border p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{t("workflowProducts.printifyHeading")}</h3>
            <StatusBadge status={printify.status === "succeeded" ? "completed" : printify.status}>
              {t(`workflowProducts.stepStatuses.${printify.status}`, { defaultValue: printify.status })}
            </StatusBadge>
          </div>
          {printify.error && <p className="text-destructive text-sm">{printify.error}</p>}
          {printify.warnings.length > 0 && (
            <ul className="text-muted-foreground list-disc space-y-1 pl-5 text-xs">
              {printify.warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          )}
          {printify.printifyProductId && (
            <p className="text-muted-foreground text-xs">
              {t("workflowProducts.printifyProductId")}{" "}
              <code className="bg-muted text-foreground rounded px-1.5 py-0.5 font-mono text-[11px] select-all">{printify.printifyProductId}</code>
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {printify.etsyUrl && (
              <Button asChild variant="outline" size="sm">
                <a href={printify.etsyUrl} target="_blank" rel="noreferrer">
                  <ExternalLink aria-hidden="true" />
                  {t("workflowProducts.openEtsy")}
                </a>
              </Button>
            )}
          </div>
        </section>
      )}

      {summary.runId === null && (
        <p className="bg-muted text-muted-foreground rounded-lg p-3 text-sm">{t("workflowProducts.notStartedRun")}</p>
      )}

      {product.steps.length > 0 && (
      <section className="space-y-2">
        <h3 className="text-sm font-semibold">{t("workflowProducts.stepsHeading")}</h3>
        <ol className="divide-y rounded-xl border">
          {product.steps.map((step: WorkflowProductStep) => (
            <li key={step.nodeType} className="flex items-start gap-3 px-3 py-2.5">
              <span className="mt-0.5">{stepIcon(step.status)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-sm font-medium">{t(`productWorkflowPerformance.steps.${step.nodeType}`, { defaultValue: step.nodeType })}</span>
                  <span className={cn("text-xs", step.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
                    {t(`workflowProducts.stepStatuses.${step.status}`, { defaultValue: step.status.replaceAll("_", " ") })}
                  </span>
                </div>
                {step.error && <p className="text-destructive mt-1 text-xs wrap-anywhere">{step.error}</p>}
                {!step.error && step.stage && step.status !== "succeeded" && <p className="text-muted-foreground mt-1 text-xs">{step.stage}</p>}
              </div>
            </li>
          ))}
        </ol>
      </section>
      )}

      {details.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t("workflowProducts.inputHeading")}</h3>
          <dl className="divide-y rounded-xl border text-sm">
            {details.map(([label, value]) => (
              <div key={label} className="grid gap-1 px-3 py-2 sm:grid-cols-[9rem_1fr] sm:gap-3">
                <dt className="text-muted-foreground text-xs font-medium sm:pt-0.5">{label}</dt>
                <dd className="wrap-anywhere whitespace-pre-line">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
};
