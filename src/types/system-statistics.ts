export interface StatisticsFilterDto {
  timeRange?: string; // "7d" | "30d" | "90d" | "180d" | "year"
  startDate?: string;
  endDate?: string;
}

export interface MetricValueDto {
  value: number;
  previousValue: number;
  growthPercentage: number;
}

export interface StatisticsMetricCardsDto {
  totalBatchJobs: MetricValueDto;
  imagesGenerated: MetricValueDto;
  videosRendered: MetricValueDto;
  listingsGenerated: MetricValueDto;
}

export interface DailyJobsPointDto {
  dateLabel: string;
  count: number;
}

export interface PipelineStageBreakdownDto {
  stageName: string;
  count: number;
  percentage: number;
}

export interface IntegrationStatusDto {
  etsySuccessRate: number;
  etsyTotal: number;
  etsyGrowthPercentage: number;
  printifySuccessRate: number;
  printifyTotal: number;
  printifyGrowthPercentage: number;
  socialMediaSuccessRate: number;
  socialMediaTotal: number;
  socialMediaGrowthPercentage: number;
  failedIntegrationsCount: number;
}

export interface SystemErrorLogDto {
  id: string;
  timestamp: string;
  errorType: string;
  message: string;
  source?: string;
}

export interface JobReliabilityDto {
  finishedJobs: number;
  completedJobs: number;
  partiallyCompletedJobs: number;
  failedJobs: number;
  successRate: number;
  avgProcessingMinutes: number | null;
  totalCostUsd: number;
}

export interface SystemStatisticsOverviewDto {
  metrics: StatisticsMetricCardsDto;
  dailyJobs: DailyJobsPointDto[];
  pipelineStages: PipelineStageBreakdownDto[];
  integrationStatus: IntegrationStatusDto;
  recentErrors: SystemErrorLogDto[];
  reliability: JobReliabilityDto;
  periodStart: string; // yyyy-MM-dd
  periodEnd: string; // yyyy-MM-dd
}

export type ProductWorkflowPeriod = {
  fromUtc: string;
  toUtc: string;
  count: number;
  totalSeconds: number;
  averageSeconds: number | null;
  recordedRetriedCount: number;
  startedCount: number;
  observedCount: number;
  failedProductCount: number;
  recordedFailureRatePercent: number | null;
  unfinishedCount: number;
  topErrors: ProductWorkflowPeriod["errors"];
  errors: {
    nodeType: string;
    errorCode: string | null;
    failureCount: number;
    productCount: number;
  }[];
};

export type ProductWorkflowRow = {
  runId: string;
  productId: string;
  productName: string;
  hasFailure: boolean;
  status: string;
  workflowId: string;
  workflowRevision: number;
  artworkCount: number;
  videoProfile: string | null;
  batchRunId: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationSeconds: number | null;
};

export type ProductWorkflowPerformanceDto = {
  month: string;
  current: ProductWorkflowPeriod;
  previous: ProductWorkflowPeriod;
  improvementPercent: number | null;
  failureRateChangePoints: number | null;
  products: ProductWorkflowRow[];
  rowCount: number;
  pageSize: number;
};

export type ProductWorkflowAttempt = {
  nodeType: string;
  attemptNumber: number;
  trigger: string;
  status: string;
  requestedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  errorCode: string | null;
  failureStage: string | null;
  errorSummary: string | null;
  isNodeSnapshot: boolean;
};
