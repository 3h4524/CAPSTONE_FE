"use client";

import { getBatchJobMockups } from "@/api/mockup-templates";
import { getWorkflowProduct, getWorkflowProductFilters, listWorkflowProducts, workflowProductKeys } from "@/api/workflow-products";
import { useQuery } from "@/hooks/queries/use-query";
import type { WorkflowProductFilters } from "@/types/workflow-products";

export const useWorkflowProducts = (filters: WorkflowProductFilters) =>
  useQuery({
    queryKey: workflowProductKeys.list(filters),
    queryFn: () => listWorkflowProducts(filters),
    placeholderData: (previous) => previous,
  });

export const useWorkflowProductFilters = () =>
  useQuery({
    queryKey: workflowProductKeys.filters(),
    queryFn: () => getWorkflowProductFilters(),
    staleTime: 60_000,
  });

export const useWorkflowProduct = (runId: string | null) =>
  useQuery({
    queryKey: workflowProductKeys.detail(runId ?? ""),
    queryFn: () => getWorkflowProduct(runId ?? ""),
    enabled: Boolean(runId),
  });

/** The job's mock-ups as the edit dialog needs them; none for a product made outside a batch job. */
export const useWorkflowProductJobMockups = (batchJobId: string | null, enabled: boolean) =>
  useQuery({
    queryKey: workflowProductKeys.jobMockups(batchJobId ?? ""),
    queryFn: () => getBatchJobMockups(batchJobId ?? ""),
    enabled: enabled && Boolean(batchJobId),
    suppressErrorToast: true,
  });
