"use client";

import { ExternalLink } from "lucide-react";
import { useTranslation } from "react-i18next";

import { batchKeys, listBatchProducts } from "@/api/batches";
import { listMockupTemplates, mockupTemplateKeys } from "@/api/mockup-templates";
import { Button } from "@/components/ui/button";
import { BatchProductsStatus } from "@/components/workflows/config-panel/fields/batch-products-status";
import { OptionSelect } from "@/components/workflows/config-panel/fields/option-select";
import { PanelNotice } from "@/components/workflows/config-panel/layout/panel-notice";
import { productLineRatios } from "@/constants/batches";
import { colorsForTemplates, templatesForBatch } from "@/helpers/batch-mockup-templates";
import { countProductTypes } from "@/helpers/mockup-template";
import { productLineName } from "@/helpers/product-lines";
import { showWorkflowActionToast } from "@/helpers/toast";
import { readString, readTemplateColors } from "@/helpers/workflow-config";
import { hasPrintifyDownstream } from "@/helpers/workflow-graph";
import { useResetBatchProducts } from "@/hooks/mutations/use-reset-batch-products";
import { useBatchProducts } from "@/hooks/queries/use-batch-products";
import { useBatches } from "@/hooks/queries/use-batches";
import { useWorkflowStore } from "@/stores/workflow";
import { useQueryClient } from "@tanstack/react-query";

type BatchSelectProps = {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
};

export const BatchSelect = ({ value, placeholder, onChange }: BatchSelectProps) => {
  const { t } = useTranslation("common");
  const queryClient = useQueryClient();
  const { data: batches, isPending, isError, refetch } = useBatches();
  const { data: products } = useBatchProducts(value);
  const resetProducts = useResetBatchProducts();
  const isRunning = useWorkflowStore((state) => state.isRunning);
  const options = (batches ?? []).map((batch) => ({
    value: batch.id,
    label: batch.name,
    hint: `${batch.productLine ? `${productLineName(batch.productLine)} · ` : ""}${t("workflowConfig.fields.productCount", { count: batch.productCount })}${batch.defaultNiche ? ` · ${batch.defaultNiche}` : ""}`,
  }));
  // A run only generates for pending products, so a batch without any is pointed out before the user runs.
  const pendingCount = products?.filter((product) => product.status === "pending").length;
  const failedIds = (products ?? []).filter((product) => product.status === "failed").map((product) => product.id);
  const chosen = batches?.find((batch) => batch.id === value);

  // Apply mock-up follows the batch: a template of a product type the batch has none of gives way to one of a type it
  // has, linked to Printify when the mock-ups are for a Printify product. Its other settings stay for a way back.
  const followBatch = async (batchId: string) => {
    const [products, templates] = await Promise.all([
      queryClient.fetchQuery({ queryKey: batchKeys.products(batchId), queryFn: () => listBatchProducts(batchId) }),
      queryClient.fetchQuery({ queryKey: mockupTemplateKeys.list(), queryFn: () => listMockupTemplates(), staleTime: 5 * 60_000 }),
    ]).catch(() => [null, null] as const);
    const { nodes, edges, updateNodeConfig } = useWorkflowStore.getState();
    // Another batch chosen meanwhile follows on its own.
    if (!products || !templates || nodes.find((node) => node.data.type === "product-input")?.data.config.batchId !== batchId) return;
    const node = nodes.find((item) => item.data.type === "apply-mockup");
    const pending = products.filter((product) => product.status === "pending");
    const types = Object.keys(countProductTypes(pending.length > 0 ? pending : products));
    if (!node || types.length === 0) return;
    const config = node.data.config;
    const chosen = Array.isArray(config.mockupTemplateIds) ? config.mockupTemplateIds.filter((id): id is string => typeof id === "string") : [];
    const printify = config.mockupTarget === "printify" || hasPrintifyDownstream(node.id, nodes, edges);
    const ids = templatesForBatch(templates, chosen, types, printify);
    if (!ids) return;
    updateNodeConfig(node.id, {
      ...config,
      mockupTemplateIds: ids,
      templateColors: colorsForTemplates(templates, ids, readTemplateColors(config.templateColors)),
    });
    showWorkflowActionToast("info", t("workflowConfig.fields.mockupTemplatesFollowBatch"));
  };

  // Choosing a batch moves the design ratio to its product line's closest one; the seller can still pick any other.
  const choose = (batchId: string) => {
    onChange(batchId);
    if (batchId) void followBatch(batchId);
    const line = batches?.find((batch) => batch.id === batchId)?.productLine;
    if (!line) return;
    const { nodes, updateNodeConfig } = useWorkflowStore.getState();
    const design = nodes.find((node) => node.data.type === "design-image");
    const { ratios } = productLineRatios[line];
    if (design && !ratios.includes(readString(design.data.config.aspectRatio))) {
      updateNodeConfig(design.id, { ...design.data.config, aspectRatio: ratios[0] });
    }
  };

  return (
    <div className="min-w-0 space-y-2">
      <OptionSelect
        value={value}
        options={options}
        placeholder={placeholder}
        onChange={choose}
        isLoading={isPending}
        isError={isError}
        onRetry={() => refetch()}
        emptyMessage={t("workflowConfig.fields.noBatches")}
      />
      {chosen && !chosen.productLine && (
        <PanelNotice tone="warning">{t("workflowConfig.fields.batchWithoutLine")}</PanelNotice>
      )}
      {/* The count itself is in the strip at the top of the panel; only an empty batch needs saying here. */}
      {value && pendingCount === 0 && (
        <PanelNotice tone="warning">{t(failedIds.length ? "workflowConfig.fields.noPendingWithFailed" : "workflowConfig.fields.noPendingProducts")}</PanelNotice>
      )}
      {/* Which products the next run makes and which an earlier run already took. */}
      {value && products && <BatchProductsStatus products={products} retryDisabled={isRunning || resetProducts.isPending} onRetry={(productId) => resetProducts.mutate({ batchId: value, productIds: [productId] })} />}
      {value && failedIds.length > 0 && (
        <div className="space-y-2">
          {failedIds.length > 1 && failedIds.length <= 500 && <Button type="button" size="sm" variant="outline" disabled={isRunning || resetProducts.isPending} onClick={() => resetProducts.mutate({ batchId: value, productIds: failedIds })}>{t("workflowConfig.fields.retryAllFailed", { count: failedIds.length })}</Button>}
          <p className="text-muted-foreground text-xs">{t("workflowConfig.fields.retryProductsHint")}</p>
        </div>
      )}
      {/* A new tab keeps this workflow's unsaved edits; the batch list refreshes when this tab is focused again. */}
      <Button asChild type="button" variant="link" size="sm" className="h-auto gap-1 px-0 text-xs font-medium hover:translate-y-0">
        <a href="/batches" target="_blank" rel="noreferrer">
          {t("workflowConfig.fields.manageBatches")}
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </Button>
    </div>
  );
};
