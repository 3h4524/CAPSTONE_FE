import { api } from "@/api/client";
import type { PrintifyProduct } from "@/api/printify";
import type {
  WorkflowProductDetail,
  WorkflowProductFilterOptions,
  WorkflowProductFilters,
  WorkflowProductPage,
} from "@/types/workflow-products";

export const workflowProductKeys = {
  all: ["workflow-products"] as const,
  list: (filters: WorkflowProductFilters) => [...workflowProductKeys.all, "list", filters] as const,
  filters: () => [...workflowProductKeys.all, "filters"] as const,
  detail: (runId: string) => [...workflowProductKeys.all, "detail", runId] as const,
  /** The mock-ups of the batch job a product came from, to move its design on one of them. */
  jobMockups: (batchJobId: string) => [...workflowProductKeys.all, "job-mockups", batchJobId] as const,
};

export const listWorkflowProducts = async (filters: WorkflowProductFilters, signal?: AbortSignal): Promise<WorkflowProductPage> =>
  (await api.get<WorkflowProductPage>("/api/workflow-products", { params: filters, signal })).data;

export const getWorkflowProductFilters = async (signal?: AbortSignal): Promise<WorkflowProductFilterOptions> =>
  (await api.get<WorkflowProductFilterOptions>("/api/workflow-products/filters", { signal })).data;

export const getWorkflowProduct = async (runId: string, signal?: AbortSignal): Promise<WorkflowProductDetail> =>
  (await api.get<WorkflowProductDetail>(`/api/workflow-products/${runId}`, { signal })).data;

/** Sends the product's saved listing to the Printify product the run made, and on to its Etsy listing. */
export const pushWorkflowProductListing = async (runId: string): Promise<PrintifyProduct> =>
  (await api.post<PrintifyProduct>(`/api/workflow-products/${runId}/push-listing`)).data;
