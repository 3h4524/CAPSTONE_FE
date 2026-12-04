import type { ListingContentResult } from "@/types/listing-content";

/** The groups of the status filter; each stands for run states, published for a finished Push to Printify. */
export const workflowProductStatuses = ["in_progress", "needs_action", "completed", "failed", "cancelled", "published", "not_started"] as const;
export type WorkflowProductStatus = (typeof workflowProductStatuses)[number];

export type WorkflowProductFilters = {
  pageNumber: number;
  pageSize: number;
  search?: string;
  batchId?: string;
  workflowId?: string;
  productType?: string;
  status?: WorkflowProductStatus;
};

export type WorkflowProductPublish = {
  /** The Push to Printify step: pending, running, succeeded, failed... */
  status: string;
  stage: string | null;
  printifyProductId: string | null;
  etsyUrl: string | null;
  error: string | null;
  warnings: string[];
};

/** One design of a batch product and the newest run that made it. */
export type WorkflowProductSummary = {
  /** The run that made it; null for an approved design of a workflow's design job never run (runStatus "not_started"). */
  runId: string | null;
  productId: string;
  productName: string;
  productType: string;
  batchId: string;
  batchName: string;
  workflowId: string;
  workflowName: string;
  runGroupId: string | null;
  batchJobId: string | null;
  artworkGroupKey: string | null;
  /** Design 1, 2...; null for photos the seller uploaded. */
  designNumber: number | null;
  previewUrl: string | null;
  mockupCount: number;
  runStatus: string;
  currentStep: string | null;
  runError: string | null;
  listingTitle: string | null;
  hasVideo: boolean;
  printify: WorkflowProductPublish | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type WorkflowProductPage = {
  items: WorkflowProductSummary[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
  totalPages: number;
};

export type WorkflowProductOption = { id: string; name: string; count: number };

export type WorkflowProductFilterOptions = {
  batches: WorkflowProductOption[];
  workflows: WorkflowProductOption[];
  productTypes: string[];
};

export type WorkflowProductMockup = {
  id: string;
  url: string;
  role: string;
  color: string | null;
  approvalStatus: string;
  widthPx: number;
  heightPx: number;
  /** The mock-up as it is now; a review names it, so one changed meanwhile is not approved unseen. */
  revision: number;
  /** "generated" when made from a template: only then can its design be moved. */
  sourceType: string;
  mockupTemplateId: string | null;
  designImageId: string | null;
};

export type WorkflowProductVideo = {
  id: string;
  url: string;
  thumbnailUrl: string | null;
  mode: string;
  approvalStatus: string;
  durationSeconds: number;
  aspectRatio: string;
  createdAt: string | null;
};

export type WorkflowProductStep = {
  nodeType: string;
  status: string;
  stage: string | null;
  progress: number;
  error: string | null;
};

export type WorkflowProductDetail = {
  summary: WorkflowProductSummary;
  design: { id: string; url: string; widthPx: number; heightPx: number; approvalStatus: string } | null;
  mockups: WorkflowProductMockup[];
  videos: WorkflowProductVideo[];
  /** Null when no listing was written; every design of the product shares it. */
  listing: ListingContentResult | null;
  designsSharingListing: number;
  /** The design job whose mock-ups these are (the run group's, else the product's newest); null when none made it. */
  mockupJobId?: string | null;
  steps: WorkflowProductStep[];
  input: {
    description: string;
    designText: string | null;
    keywords: string | null;
    niche: string | null;
    audience: string | null;
    style: string | null;
    colors: string | null;
  };
};
