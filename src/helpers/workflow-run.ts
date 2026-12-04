import { BATCH_RUN_NODE_TYPES, PUBLISH_NODE_TYPES, RUNNABLE_NODE_TYPES, VIDEO_RUN_NODE_TYPES } from "@/constants/workflow";
import { backgroundKeys, backgroundsFor, type TemplateBackgrounds } from "@/helpers/mockup-backgrounds";
import { readProductConfigs } from "@/helpers/product-video-configs";
import { readString, readStringArray, readTemplateBackgrounds, readTemplateColors, readTemplatePlacements } from "@/helpers/workflow-config";
import { readTemplateWraps } from "@/helpers/wrap-layout";
import { i18n } from "@/i18n/client";
import { workflowNodeConfigSchemas } from "@/schemas/workflow";
import type { MockupState, RunStep } from "@/stores/workflow-run";
import type { BatchJobDetail, ImageProvider } from "@/types/batch-jobs";
import type { GenerateAllMockupsResult, TemplatePlacements, TemplateWraps } from "@/types/mockup-templates";
import type { WorkflowEdge, WorkflowIssue, WorkflowNode, WorkflowNodeConfig, WorkflowNodeStatus, WorkflowNodeType } from "@/types/workflow";

export const ACTIVE_JOB_STATUSES = ["queued", "running", "paused"];
export const FINISHED_JOB_STATUSES = ["completed", "partially_completed", "failed"];
// Statuses after which every product that could get an image has one.
export const DESIGNS_READY_STATUSES = ["completed", "partially_completed"];

/** What a run sends to the job as its mock-up selection. */
export type MockupSelection = {
  templateIds: string[];
  garmentColors: string[];
  templateColors: Record<string, string[]>;
  templateBackgrounds: TemplateBackgrounds;
  /** Where this workflow puts the design on a template; only the ones moved from the template's own. */
  templatePlacements?: TemplatePlacements;
  /** How the design is arranged on a round product's print; only where it was changed. */
  templateWraps?: TemplateWraps;
};

export type RunPlan = {
  batchId: string;
  designTemplateId: string;
  styleArtPresetId: string | null;
  instructions: string;
  variationCount: number;
  aspectRatio: string;
  imageProvider: ImageProvider;
  mockup: MockupSelection | null;
  /** true when Design approval is set to manual review: mock-ups wait until the designs are approved. */
  requireApproval: boolean;
};

export const isRunnableNode = (type: WorkflowNodeType) => RUNNABLE_NODE_TYPES.includes(type);

/** A step of the part the canvas runs as a batch job: designs, their approval and the mock-ups. */
export const isBatchRunNode = (type: WorkflowNodeType) => BATCH_RUN_NODE_TYPES.includes(type);

/** A step of the part the server runs for one product: mock-up approval, video, video review and the ZIP. */
export const isVideoRunNode = (type: WorkflowNodeType) => VIDEO_RUN_NODE_TYPES.includes(type);

/** A server-executed node that is recorded in a WorkflowRun. */
export const isServerRunNode = (type: WorkflowNodeType) => isVideoRunNode(type) || type === "generate-listing";

export const hasListingSteps = (nodes: WorkflowNode[]) => nodes.some((node) => node.data.type === "generate-listing");

/** The workflow generates designs, so a run starts with a batch job. */
export const hasBatchSteps = (nodes: WorkflowNode[]) =>
  nodes.some((node) => node.data.type === "prompt-synthesis" || node.data.type === "design-image");

/**
 * The products of the batch a run makes videos for. Mirrors the server (`RunCostEstimateService`): a workflow that
 * makes designs runs on the batch's pending products only, so a product finished by an earlier run gets no new video.
 * Once the run has made its designs, nothing is pending any more: the run's own products are the ones, when the run
 * of this batch is known. With none of those, or without design steps, it is every product.
 */
export const videoRunProducts = <T extends { id: string; status: string }>(
  nodes: WorkflowNode[],
  products: T[],
  runProductIds?: ReadonlySet<string> | null
): T[] => {
  const makesDesigns = nodes.some((node) =>
    ["prompt-synthesis", "design-image", "design-approval"].includes(node.data.type)
  );
  if (!makesDesigns) return products;
  const pending = products.filter((product) => product.status === "pending");
  if (pending.length > 0) return pending;
  const inRun = runProductIds ? products.filter((product) => runProductIds.has(product.id)) : [];
  return inRun.length > 0 ? inRun : products;
};

/** The workflow makes a video, so a run includes the server's video run. */
export const hasVideoSteps = (nodes: WorkflowNode[]) => nodes.some((node) => node.data.type === "generate-video");

const hasMockupApproval = (nodes: WorkflowNode[]) => nodes.some((node) => node.data.type === "approval-gate");

/**
 * The workflow publishes (Push to Printify, Publish to Etsy) without making a video: Mockup Approval leads straight
 * to the publish steps. The server checks the same.
 */
export const publishesWithoutVideo = (nodes: WorkflowNode[]) =>
  !hasVideoSteps(nodes) && nodes.some((node) => PUBLISH_NODE_TYPES.includes(node.data.type));

/**
 * Without a video, what follows Mockup Approval (publishing, listing content) runs on the server for each design
 * approved there, as a batch run does for videos.
 */
export const continuesWithoutVideo = (nodes: WorkflowNode[]) =>
  !hasVideoSteps(nodes) && hasMockupApproval(nodes) && (publishesWithoutVideo(nodes) || hasListingSteps(nodes));

/** The workflow has a part the server runs after Mockup Approval: a video, publishing or listing content. */
export const hasServerPart = (nodes: WorkflowNode[]) => hasVideoSteps(nodes) || continuesWithoutVideo(nodes);

/**
 * Product input offers its product only to a workflow that writes listing content with no Mockup Approval to choose
 * the designs at. Any other workflow runs for the designs approved there; a video whose settings fit one product
 * only picks it at Mockup Approval ("Product for the video"), which stores the same value.
 */
export const showsInputProduct = (nodes: WorkflowNode[]) =>
  hasListingSteps(nodes) && !hasVideoSteps(nodes) && !hasMockupApproval(nodes);

const findByType = (nodes: WorkflowNode[], type: WorkflowNodeType) => nodes.filter((node) => node.data.type === type);

/**
 * Whether the video settings can make one video for each design of a batch: Standard scenes only, since an AI scene
 * is billed per clip and needs its own consent. Otherwise the video is made for the one product in Product input.
 * The server checks the same.
 */
export const supportsBatchVideos = (nodes: WorkflowNode[]) => {
  const [video] = findByType(nodes, "generate-video");
  if (!video) return false;
  const config = video.data.config;
  // The Product on Model pack is an ordinary scene list too: its scenes with a person use each design's model photo.
  const scenes = Array.isArray(config.aiScenes) ? (config.aiScenes as { mode?: unknown }[]) : [];
  // An AI video maps to every design through its scene list; the legacy single-shot settings name one product's image.
  return (readString(config.mode) || "standard") === "ai_shot"
    ? scenes.length > 0
    : scenes.every((scene) => scene?.mode === "standard");
};

/**
 * Whether a run goes on for each design approved at Mockup Approval (a batch run): with a video whose settings fit
 * every design, or without a video. Only a video whose settings fit one product runs for the product chosen there.
 */
export const runsPerDesign = (nodes: WorkflowNode[]) =>
  hasVideoSteps(nodes) ? supportsBatchVideos(nodes) : continuesWithoutVideo(nodes);

// The server's VideoDurationPolicy (GenerateVideoConfigValidator).
const MIN_VIDEO_SECONDS = 5;
const MAX_VIDEO_SECONDS = 15;
const MIN_AI_SCENE_SECONDS = 4;

const isConfigRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const seconds = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/**
 * Why one Generate Video settings would make a video the server refuses for its length, or null: an AI scene is
 * 4–15 seconds, and the video (its scenes together) 5–15 seconds.
 */
export const videoDurationProblem = (config: WorkflowNodeConfig): string | null => {
  const scenes = Array.isArray(config.aiScenes) ? config.aiScenes.filter(isConfigRecord) : [];
  if (scenes.length > 0) {
    const shortAiScene = scenes.findIndex((scene) => {
      const duration = seconds(scene.durationSeconds);
      return scene.mode !== "standard" && (duration < MIN_AI_SCENE_SECONDS || duration > MAX_VIDEO_SECONDS);
    });
    if (shortAiScene >= 0) return i18n.t("workflowConfig.schema.aiSceneDuration", { scene: shortAiScene + 1 });
  }
  const total = scenes.length > 0
    ? scenes.reduce((sum, scene) => sum + seconds(scene.durationSeconds), 0)
    : seconds(config.durationSeconds);
  if (total < MIN_VIDEO_SECONDS || total > MAX_VIDEO_SECONDS)
    return i18n.t("workflowConfig.checks.videoDuration", { total, min: MIN_VIDEO_SECONDS, max: MAX_VIDEO_SECONDS });
  return null;
};

/** The first product of the batch whose own video settings make a video of the wrong length. */
export const findProductVideoDurationIssue = (nodes: WorkflowNode[]): WorkflowIssue | null => {
  const [video] = findByType(nodes, "generate-video");
  if (!video) return null;
  for (const own of Object.values(readProductConfigs(video.data.config))) {
    const problem = videoDurationProblem(own);
    if (problem)
      return {
        id: `video-product-duration-${video.id}`,
        nodeId: video.id,
        message: i18n.t("workflowConfig.checks.configIssue", {
          label: video.data.label,
          issue: i18n.t("workflowConfig.checks.productVideoDuration", { issue: problem }),
        }),
      };
  }
  return null;
};

/**
 * Checked when Run is pressed, before any design is generated: the server only reads the video settings once the
 * mock-ups are made, so a video of the wrong length would otherwise stop the run at Mockup Approval after the designs
 * and mock-ups were already paid for. Covers the shared settings and every product's own.
 */
export const findVideoDurationIssue = (nodes: WorkflowNode[]): WorkflowIssue | null => {
  const [video] = findByType(nodes, "generate-video");
  if (!video) return null;
  const shared = videoDurationProblem(video.data.config);
  if (shared)
    return {
      id: `video-duration-${video.id}`,
      nodeId: video.id,
      message: i18n.t("workflowConfig.checks.configIssue", { label: video.data.label, issue: shared }),
    };
  return findProductVideoDurationIssue(nodes);
};

const reachableFrom = (startId: string, edges: WorkflowEdge[]) => {
  const visited = new Set<string>();
  const stack = [startId];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined || visited.has(current)) continue;
    visited.add(current);
    edges.filter((edge) => edge.source === current).forEach((edge) => stack.push(edge.target));
  }
  return visited;
};

const SINGLE_NODE_LABELS: Partial<Record<WorkflowNodeType, string>> = {
  "product-input": "Product input",
  "prompt-synthesis": "Prompt synthesis",
  "design-image": "Design image",
};

// The batch part of a run drives one batch job: Product input -> Prompt synthesis -> Design image, then
// optionally Design approval -> Apply mock-up. This checks the graph has exactly that shape and valid
// settings; the video steps are checked by the server when its run starts, and the rest are skipped.
export const validateRunnable = (nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowIssue[] => {
  const issues: WorkflowIssue[] = [];

  const listingOnly = hasListingSteps(nodes) && !hasBatchSteps(nodes) && !hasVideoSteps(nodes);
  if (listingOnly) {
    const inputs = findByType(nodes, "product-input");
    const listings = findByType(nodes, "generate-listing");
    if (inputs.length !== 1) issues.push({ id: "run-missing-product-input", nodeId: null, message: "Add one Product input node to run the workflow." });
    if (listings.length !== 1) issues.push({ id: "run-missing-generate-listing", nodeId: null, message: "Add one Listing content node to run the workflow." });
    if (issues.length > 0) return issues;
    if (!readString(inputs[0].data.config.productId)) issues.push({ id: "run-product", nodeId: inputs[0].id, message: "Choose a product in Product input." });
    if (!reachableFrom(inputs[0].id, edges).has(listings[0].id)) issues.push({ id: "run-listing-link", nodeId: listings[0].id, message: "Connect Listing content after Product input." });
    return issues;
  }

  (Object.keys(SINGLE_NODE_LABELS) as WorkflowNodeType[]).forEach((type) => {
    const found = findByType(nodes, type);
    if (found.length === 0) {
      issues.push({ id: `run-missing-${type}`, nodeId: null, message: `Add a ${SINGLE_NODE_LABELS[type]} node to run the workflow.` });
    }
    found.slice(1).forEach((node) =>
      issues.push({ id: `run-extra-${node.id}`, nodeId: node.id, message: `A run supports one ${SINGLE_NODE_LABELS[type]} node.` })
    );
  });
  (["design-approval", "apply-mockup"] as WorkflowNodeType[]).forEach((type) => {
    findByType(nodes, type)
      .slice(1)
      .forEach((node) => issues.push({ id: `run-extra-${node.id}`, nodeId: node.id, message: `A run supports one ${node.data.label} node.` }));
  });
  if (issues.length > 0) return issues;

  nodes
    .filter((node) => isBatchRunNode(node.data.type))
    .forEach((node) => {
      const parsed = workflowNodeConfigSchemas[node.data.type].safeParse(node.data.config);
      if (!parsed.success) {
        const [first] = parsed.error.issues;
        issues.push({ id: `run-config-${node.id}`, nodeId: node.id, message: `${node.data.label}: ${first?.message ?? "check its settings."}` });
      }
    });

  const [input] = findByType(nodes, "product-input");
  const [prompt] = findByType(nodes, "prompt-synthesis");
  const [design] = findByType(nodes, "design-image");
  const [mockup] = findByType(nodes, "apply-mockup");
  if (!reachableFrom(input.id, edges).has(prompt.id)) {
    issues.push({ id: "run-prompt-link", nodeId: prompt.id, message: "Connect Prompt synthesis after the Product input." });
  }
  if (!reachableFrom(prompt.id, edges).has(design.id)) {
    issues.push({ id: "run-design-link", nodeId: design.id, message: "Connect Design image after Prompt synthesis." });
  }
  if (mockup && !reachableFrom(design.id, edges).has(mockup.id)) {
    issues.push({ id: "run-mockup-link", nodeId: mockup.id, message: "Connect Apply mock-up after Design image." });
  }
  const missingTemplates = findMissingMockupTemplates(nodes);
  if (missingTemplates) issues.push(missingTemplates);
  return issues;
};

// The mock-ups of generated designs need a template to be placed on. (A workflow that only makes a video
// from uploaded mock-ups has no designs to place, so its Apply mock-up node may stay empty.)
export const findMissingMockupTemplates = (nodes: WorkflowNode[]): WorkflowIssue | null => {
  const [mockup] = findByType(nodes, "apply-mockup");
  if (!mockup || !hasBatchSteps(nodes) || readStringArray(mockup.data.config.mockupTemplateIds).length > 0) return null;
  return { id: `run-templates-${mockup.id}`, nodeId: mockup.id, message: i18n.t("workflowRun.validation.chooseMockupTemplate", { label: mockup.data.label }) };
};

// Reads the settings of an already validated graph.
export const extractRunPlan = (nodes: WorkflowNode[]): RunPlan => {
  const config = (type: WorkflowNodeType) => findByType(nodes, type)[0]?.data.config ?? {};
  const prompt = config("prompt-synthesis");
  const design = config("design-image");
  const mockup = findByType(nodes, "apply-mockup")[0]?.data.config;
  return {
    batchId: readString(config("product-input").batchId),
    designTemplateId: readString(prompt.designTemplateId),
    styleArtPresetId: readString(prompt.stylePresetId) || null,
    instructions: readString(prompt.instructions).trim(),
    // One design per product: more are made with Regenerate on the product.
    variationCount: 1,
    aspectRatio: readString(design.aspectRatio) || "1:1",
    imageProvider: readString(design.imageProvider) === "ideogram" ? "ideogram" : "gemini",
    mockup: mockup
      ? extractMockupSelection(mockup)
      : null,
    // Without a Design approval step the designs flow straight through, exactly as with Auto-approve.
    requireApproval: findByType(nodes, "design-approval").length > 0 && readString(config("design-approval").mode) === "manual",
  };
};

/** `followed`: the run after the designs started with them, so each product goes on as soon as its own design is made. */
export type RunSnapshot = { step: RunStep; job: BatchJobDetail | null; mockupState: MockupState; followed?: boolean };

/**
 * Whether the run goes on by itself from the designs to the steps after Mockup Approval, for each design: then it
 * starts with the designs, and each product goes on as soon as its own design is made. The server decides whether it
 * can (its plan and the number of products); when it cannot, the run starts once every mock-up is made.
 */
export const followsDesigns = (nodes: WorkflowNode[]) =>
  hasBatchSteps(nodes) &&
  runsPerDesign(nodes) &&
  nodes.some((node) => node.data.type === "approval-gate" && node.data.config.mode === "auto") &&
  !nodes.some((node) => node.data.type === "design-approval" && node.data.config.mode === "manual");

// The statuses the batch part of a run gives its nodes: from the job on the server once it exists, from
// the runner's own step before that. Nodes no backend can run are skipped as soon as a run exists.
// The video steps are left out: the server's video run reports those. So is a listing the server writes after Mockup
// Approval; Listing content shows as skipped only in a workflow that never reaches that part.
export const deriveNodeStatuses = (nodes: WorkflowNode[], run: RunSnapshot): Record<string, WorkflowNodeStatus> => {
  const hasRun = run.step !== "idle" || run.job !== null;
  const status = run.job?.status ?? "";
  const designsReady = DESIGNS_READY_STATUSES.includes(status);
  const hasMockupNode = nodes.some((node) => node.data.type === "apply-mockup");
  // The first products are already past their design while the others are being made.
  const underWay =
    run.followed === true && ACTIVE_JOB_STATUSES.includes(status) && run.job?.products.some((product) => product.status === "approved") === true;

  const statusOf = (type: WorkflowNodeType): WorkflowNodeStatus => {
    if (!hasRun) return "idle";
    if (!isRunnableNode(type)) return "skipped";

    switch (type) {
      case "product-input":
        return run.step === "preparing-job" ? "running" : "success";
      case "prompt-synthesis":
        if (run.step === "preparing-job" || run.step === "saving-mockups") return "idle";
        if (run.step === "starting") return "running";
        return status === "draft" ? "idle" : "success";
      case "design-image":
        if (ACTIVE_JOB_STATUSES.includes(status)) return "running";
        if (designsReady) return "success";
        if (status === "failed") return "failed";
        return run.step === "watching" && !run.job ? "running" : "idle";
      case "design-approval":
        if (designsReady) {
          // Paused until the person approves designs and asks for the mock-ups (or, with no mock-up step, has reviewed them all).
          const waiting = run.job?.requireApproval === true && run.mockupState === "idle" && (hasMockupNode || countApprovals(run.job).pending > 0);
          // Automatic approval left some designs for the Seller: their content check could not run.
          const held = run.job?.requireApproval === false && productsAwaitingReview(run.job).length > 0;
          return waiting || held ? "waiting_for_review" : "success";
        }
        if (underWay) return "running";
        return status === "failed" ? "skipped" : "idle";
      case "apply-mockup":
        if (status === "failed") return "skipped";
        if (!designsReady) return underWay ? "running" : "idle";
        if (run.mockupState === "running") return "running";
        if (run.mockupState === "done") return "success";
        return run.mockupState === "failed" ? "failed" : "idle";
      default:
        return "skipped";
    }
  };

  const serverWritesListing = hasServerPart(nodes);
  return Object.fromEntries(
    nodes
      .filter((node) => !isVideoRunNode(node.data.type) && !(node.data.type === "generate-listing" && serverWritesListing))
      .map((node) => [node.id, statusOf(node.data.type)])
  );
};

export const isRunBusy = (run: RunSnapshot) =>
  (run.step !== "idle" && run.step !== "watching") ||
  (run.step === "watching" && run.job === null) ||
  ACTIVE_JOB_STATUSES.includes(run.job?.status ?? "") ||
  run.mockupState === "running";

// The mock-up selection of an Apply mock-up node: its templates, the colors each template was given and the
// shared list older workflows were saved with, and the background each template is put on. What belongs to a
// template that is no longer selected is left out, since the backend rejects it.
export const extractMockupSelection = (config: WorkflowNodeConfig): MockupSelection => {
  const templateIds = readStringArray(config.mockupTemplateIds);
  const templateColors = Object.fromEntries(
    Object.entries(readTemplateColors(config.templateColors)).filter(([id, colors]) => templateIds.includes(id) && colors.length > 0)
  );
  // Written out for the garment colors the template has now, so a color that was unticked takes no background along.
  const templateBackgrounds = Object.fromEntries(
    Object.entries(readTemplateBackgrounds(config.templateBackgrounds))
      .filter(([id]) => templateIds.includes(id))
      .map(([id, byColor]) => [id, backgroundsFor(byColor, backgroundKeys(templateColors[id] ?? []))] as const)
      .filter(([, byColor]) => Object.keys(byColor).length > 0)
  );
  // A position may be one of a template's other side, which only the templates themselves tell (see
  // narrowMockupSelection); the backend leaves out any the selected templates have no photo for.
  const templatePlacements = templateIds.length > 0 ? readTemplatePlacements(config.templatePlacements) : {};
  const templateWraps = Object.fromEntries(
    Object.entries(readTemplateWraps(config.templateWraps)).filter(([id]) => templateIds.includes(id))
  );
  return {
    templateIds,
    garmentColors: [],
    templateColors,
    templateBackgrounds,
    ...(Object.keys(templatePlacements).length > 0 ? { templatePlacements } : {}),
    ...(Object.keys(templateWraps).length > 0 ? { templateWraps } : {}),
  };
};

// A template is only ever used for products of its own type, and the backend refuses one that no product of
// the job can use. So the templates chosen for other types (their products were made in an earlier run, or
// are not in this job) are left out of what the job is given. On the node they stay until the templates are
// chosen again, when the picker drops them.
export const narrowMockupSelection = (
  selection: MockupSelection,
  templates: { id: string; productType: string; views?: { id: string }[] | null }[],
  productTypes: Record<string, number>
): MockupSelection => {
  const templateIds = selection.templateIds.filter((id) => {
    const type = templates.find((template) => template.id === id)?.productType.toLowerCase();
    // A template that is not known here is kept, so the backend still reports it as missing.
    return type === undefined || type in productTypes;
  });
  const kept = <T>(byTemplate: Record<string, T>) => Object.fromEntries(Object.entries(byTemplate).filter(([id]) => templateIds.includes(id)));
  // A template's positions are its own and those of its other sides.
  const photoIds = templateIds.flatMap((id) => [id, ...(templates.find((template) => template.id === id)?.views ?? []).map((view) => view.id)]);
  const keptPlacements = (byPhoto: TemplatePlacements) => Object.fromEntries(Object.entries(byPhoto).filter(([id]) => photoIds.includes(id)));
  return {
    ...selection,
    templateIds,
    templateColors: kept(selection.templateColors),
    templateBackgrounds: kept(selection.templateBackgrounds),
    ...(selection.templatePlacements ? { templatePlacements: keptPlacements(selection.templatePlacements) } : {}),
    ...(selection.templateWraps ? { templateWraps: kept(selection.templateWraps) } : {}),
  };
};

export type ApprovalCounts = { pending: number; approved: number; rejected: number };

// How the generated designs of a job stand: waiting for a decision, approved, or rejected.
export const countApprovals = (job: BatchJobDetail): ApprovalCounts => {
  const counts: ApprovalCounts = { pending: 0, approved: 0, rejected: 0 };
  job.products.forEach((product) =>
    product.images.forEach((image) => {
      if (image.approvalStatus === "approved") counts.approved += 1;
      else if (image.approvalStatus === "rejected") counts.rejected += 1;
      else counts.pending += 1;
    })
  );
  return counts;
};

/**
 * The products still waiting for the Seller: designs to review and none approved. With automatic approval these are the
 * ones whose content check could not run (Gemini timed out or failed), which are never approved without the Seller.
 */
export const productsAwaitingReview = (job: BatchJobDetail) =>
  job.products.filter(
    (product) =>
      product.images.some((image) => image.approvalStatus !== "approved" && image.approvalStatus !== "rejected") &&
      !product.images.some((image) => image.approvalStatus === "approved")
  );

type EstimatedTemplate = { id: string; productType: string; allowRecolor: boolean };

// How many mock-ups the approved designs would make: each approved design on every selected template of its
// product type, once per color picked for a recolorable template. The backend has the final say (a template whose
// photo was not analyzed yet makes one), so this is an estimate.
export const estimateMockupCount = (job: BatchJobDetail, selection: MockupSelection, templates: EstimatedTemplate[]): number => {
  const approvedByType: Record<string, number> = {};
  job.products.forEach((product) => {
    const approved = product.images.filter((image) => image.approvalStatus === "approved").length;
    const type = product.productType.toLowerCase();
    approvedByType[type] = (approvedByType[type] ?? 0) + approved;
  });

  return templates
    .filter((template) => selection.templateIds.includes(template.id))
    .reduce((total, template) => {
      const colors = template.allowRecolor ? Math.max(1, (selection.templateColors[template.id] ?? []).length) : 1;
      return total + (approvedByType[template.productType.toLowerCase()] ?? 0) * colors;
    }, 0);
};

// The status the server's video run gives a step, as the canvas shows it.
export const toCanvasStatus = (status: string): WorkflowNodeStatus => {
  switch (status) {
    case "running": return "running";
    case "succeeded": return "success";
    case "failed": return "failed";
    case "waiting_for_input": return "waiting_for_input";
    case "waiting_for_review": return "waiting_for_review";
    case "cancelled": return "cancelled";
    case "skipped": return "skipped";
    default: return "idle";
  }
};

export const getJobImageUrls = (job: BatchJobDetail | null) =>
  job?.products.flatMap((product) => product.images.map((image) => image.imageUrl)) ?? [];

export const getMockupImageUrls = (result: GenerateAllMockupsResult | null) =>
  result?.images.map((image) => image.mockupImageUrl) ?? [];
