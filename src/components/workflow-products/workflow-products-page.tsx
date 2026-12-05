"use client";

import { type ReactNode, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, PackageOpen, RefreshCw, Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { workflowProductKey } from "@/api/workflow-products";
import { AppLink as Link } from "@/components/commons/layout/app-link";
import { PageHeader } from "@/components/commons/layout/page-header";
import { SectionLoading } from "@/components/commons/loading/section-loading";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { WorkflowProductCard } from "@/components/workflow-products/workflow-product-card";
import { WorkflowProductSheet } from "@/components/workflow-products/workflow-product-sheet";
import { productTypeLabels } from "@/constants/batches";
import {
  useWorkflowProductFilters,
  useWorkflowProducts,
} from "@/hooks/queries/use-workflow-products";
import type { ProductType } from "@/types/batches";
import {
  type WorkflowProductFilters,
  type WorkflowProductStatus,
  workflowProductStatuses,
} from "@/types/workflow-products";

const PAGE_SIZE = 24;
/** The value of a filter's "every one" item: Radix selects take no empty value. */
const ALL = "all";
/** The product opened beside the list, kept in the link so it can be shared or reloaded. */
const PRODUCT_PARAM = "product";

const isStatus = (value: string | null): value is WorkflowProductStatus =>
  workflowProductStatuses.includes(value as WorkflowProductStatus);

/** Everything the seller's workflows made, across batches and workflows, to look through and edit. */
export const WorkflowProductsPage = () => {
  const { t } = useTranslation("common");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const openRunId = searchParams.get(PRODUCT_PARAM);
  const requestedStatus = searchParams.get("status");

  const [searchDraft, setSearchDraft] = useState("");
  const [filters, setFilters] = useState<WorkflowProductFilters>(() => ({
    pageNumber: 1,
    pageSize: PAGE_SIZE,
    batchId: searchParams.get("batch") ?? undefined,
    workflowId: searchParams.get("workflow") ?? undefined,
    status: isStatus(requestedStatus) ? requestedStatus : undefined,
  }));
  const products = useWorkflowProducts(filters);
  const { data: options } = useWorkflowProductFilters();

  // The search waits for a pause in typing, so each key is not a request.
  useEffect(() => {
    const term = searchDraft.trim() || undefined;
    if (term === filters.search) return;
    const timer = window.setTimeout(
      () => setFilters((current) => ({ ...current, search: term, pageNumber: 1 })),
      350
    );
    return () => window.clearTimeout(timer);
  }, [searchDraft, filters.search]);

  const setFilter = (patch: Partial<WorkflowProductFilters>) =>
    setFilters((current) => ({ ...current, ...patch, pageNumber: 1 }));
  const hasFilters = Boolean(
    filters.search || filters.batchId || filters.workflowId || filters.productType || filters.status
  );
  const clearFilters = () => {
    setSearchDraft("");
    setFilters({ pageNumber: 1, pageSize: PAGE_SIZE });
  };

  const setOpenRun = (runId: string | null) => {
    const params = new URLSearchParams(window.location.search);
    if (runId) params.set(PRODUCT_PARAM, runId);
    else params.delete(PRODUCT_PARAM);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const page = products.data;
  const typeLabel = (type: string) =>
    t(`batches.productTypes.${type}`, {
      defaultValue: productTypeLabels[type as ProductType] ?? type,
    });

  return (
    <div className="@container w-full min-w-0 space-y-5 p-4 md:p-6">
      <PageHeader
        eyebrow={t("workflowProducts.eyebrow")}
        title={t("workflowProducts.title")}
        description={t("workflowProducts.description")}
        actions={
          <Button asChild variant="outline">
            <Link href="/workflows">{t("workflowProducts.openWorkflows")}</Link>
          </Button>
        }
      />

      {/* Phones: the search, then the filters two to a row. Wider: the four filters on one row. When the page itself is
          wide enough (the sidebar takes part of the window), all on one row, the search taking what the filters leave. */}
      <section
        className="grid grid-cols-2 gap-2 sm:grid-cols-4 @5xl:grid-cols-[minmax(14rem,1fr)_repeat(4,minmax(0,11rem))_auto]"
        aria-label={t("workflowProducts.filtersLabel")}
      >
        <div className="relative col-span-2 sm:col-span-4 @5xl:col-span-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder={t("workflowProducts.searchPlaceholder")}
            aria-label={t("workflowProducts.searchPlaceholder")}
            className="pl-9"
          />
        </div>
        <FilterSelect
          label={t("workflowProducts.filters.batch")}
          allLabel={t("workflowProducts.filters.allBatches")}
          value={filters.batchId}
          onChange={(value) => setFilter({ batchId: value })}
          items={(options?.batches ?? []).map((batch) => ({
            value: batch.id,
            label: `${batch.name} (${batch.count})`,
          }))}
        />
        <FilterSelect
          label={t("workflowProducts.filters.workflow")}
          allLabel={t("workflowProducts.filters.allWorkflows")}
          value={filters.workflowId}
          onChange={(value) => setFilter({ workflowId: value })}
          items={(options?.workflows ?? []).map((workflow) => ({
            value: workflow.id,
            label: `${workflow.name} (${workflow.count})`,
          }))}
        />
        <FilterSelect
          label={t("workflowProducts.filters.productType")}
          allLabel={t("workflowProducts.filters.allTypes")}
          value={filters.productType}
          onChange={(value) => setFilter({ productType: value })}
          items={(options?.productTypes ?? []).map((type) => ({
            value: type,
            label: typeLabel(type),
          }))}
        />
        <FilterSelect
          label={t("workflowProducts.filters.status")}
          allLabel={t("workflowProducts.filters.allStatuses")}
          value={filters.status}
          onChange={(value) =>
            setFilter({
              status: isStatus(value ?? null) ? (value as WorkflowProductStatus) : undefined,
            })
          }
          items={workflowProductStatuses.map((status) => ({
            value: status,
            label: t(`workflowProducts.filterStatuses.${status}`),
          }))}
        />
        {hasFilters && (
          <Button
            variant="ghost"
            onClick={clearFilters}
            className="col-span-2 justify-self-start px-2.5 sm:col-span-4 @5xl:col-span-1"
          >
            <X aria-hidden="true" />
            {t("workflowProducts.clearFilters")}
          </Button>
        )}
      </section>

      {products.isPending ? (
        <SectionLoading label={t("workflowProducts.loading")} />
      ) : products.isError || !page ? (
        <EmptyState
          title={t("workflowProducts.loadFailedTitle")}
          description={t("workflowProducts.loadFailedDescription")}
          action={
            <Button variant="outline" onClick={() => products.refetch()}>
              <RefreshCw aria-hidden="true" />
              {t("workflowProducts.retry")}
            </Button>
          }
        />
      ) : page.items.length === 0 ? (
        hasFilters ? (
          <EmptyState
            title={t("workflowProducts.noMatchTitle")}
            description={t("workflowProducts.noMatchDescription")}
            action={
              <Button variant="outline" onClick={clearFilters}>
                {t("workflowProducts.clearFilters")}
              </Button>
            }
          />
        ) : (
          <EmptyState
            title={t("workflowProducts.emptyTitle")}
            description={t("workflowProducts.emptyDescription")}
            action={
              <Button asChild>
                <Link href="/workflows">{t("workflowProducts.openWorkflows")}</Link>
              </Button>
            }
          />
        )
      ) : (
        <>
          <ul
            className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-4 2xl:gap-5"
            aria-busy={products.isFetching}
          >
            {page.items.map((product) => (
              <WorkflowProductCard
                key={workflowProductKey(product)}
                product={product}
                selected={workflowProductKey(product) === openRunId}
                onOpen={() => setOpenRun(workflowProductKey(product))}
              />
            ))}
          </ul>
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground text-xs">
              {t("workflowProducts.showing", { shown: page.items.length, total: page.totalCount })}
            </p>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="size-9"
                disabled={page.pageNumber <= 1}
                onClick={() =>
                  setFilters((current) => ({ ...current, pageNumber: current.pageNumber - 1 }))
                }
                aria-label={t("workflowProducts.previousPage")}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <span className="text-muted-foreground min-w-14 text-center text-xs font-medium tabular-nums">
                {page.pageNumber} / {Math.max(1, page.totalPages)}
              </span>
              <Button
                variant="ghost"
                size="icon"
                className="size-9"
                disabled={page.pageNumber >= page.totalPages}
                onClick={() =>
                  setFilters((current) => ({ ...current, pageNumber: current.pageNumber + 1 }))
                }
                aria-label={t("workflowProducts.nextPage")}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          </div>
        </>
      )}

      <WorkflowProductSheet productKey={openRunId} onClose={() => setOpenRun(null)} />
    </div>
  );
};

type FilterSelectProps = {
  label: string;
  allLabel: string;
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  items: { value: string; label: string }[];
};

const FilterSelect = ({ label, allLabel, value, onChange, items }: FilterSelectProps) => (
  <Select value={value ?? ALL} onValueChange={(next) => onChange(next === ALL ? undefined : next)}>
    <SelectTrigger aria-label={label} className="bg-card w-full min-w-0">
      <SelectValue placeholder={label} />
    </SelectTrigger>
    <SelectContent position="popper" className="bg-card max-h-72">
      <SelectItem value={ALL}>{allLabel}</SelectItem>
      {items.map((item) => (
        <SelectItem key={item.value} value={item.value}>
          {item.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

const EmptyState = ({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) => (
  <div className="bg-card flex min-h-72 flex-col items-center justify-center rounded-xl border p-8 text-center">
    <span className="bg-muted flex size-12 items-center justify-center rounded-xl">
      <PackageOpen className="text-muted-foreground size-5" aria-hidden="true" />
    </span>
    <h2 className="font-display mt-4 text-lg font-semibold">{title}</h2>
    <p className="text-muted-foreground mt-1 max-w-md text-sm">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
