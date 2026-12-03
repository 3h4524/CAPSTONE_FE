import { api } from "@/api/client";
import type {
  ProductWorkflowAttempt,
  ProductWorkflowPerformanceDto,
  StatisticsFilterDto,
  SystemStatisticsOverviewDto,
} from "@/types/system-statistics";

export const getSystemStatisticsOverview = async (
  params: StatisticsFilterDto
): Promise<SystemStatisticsOverviewDto> =>
  (
    await api.get<SystemStatisticsOverviewDto>("/api/admin/statistics/overview", {
      params,
    })
  ).data;

export const exportSystemStatisticsCsv = async (params: StatisticsFilterDto): Promise<Blob> =>
  (
    await api.get<Blob>("/api/admin/statistics/export", {
      params,
      responseType: "blob",
    })
  ).data;

export async function getProductWorkflowPerformance(
  month: string,
  page: number,
  batchRunId?: string,
  workflowId?: string,
  workflowRevision?: number,
  artworkCount?: number,
  videoProfile?: string,
  status?: string
) {
  const { data } = await api.get<ProductWorkflowPerformanceDto>(
    "/api/admin/statistics/product-workflow-performance",
    {
      params: {
        month: month || undefined,
        page,
        batchRunId,
        workflowId,
        workflowRevision,
        artworkCount,
        videoProfile,
        status,
      },
    }
  );
  return data;
}

export async function getProductWorkflowAttempts(runId: string, productId: string) {
  const { data } = await api.get<ProductWorkflowAttempt[]>(
    `/api/admin/statistics/product-workflow-performance/${runId}/${productId}/attempts`
  );
  return data;
}
