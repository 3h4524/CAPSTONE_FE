import { getAllowancesRequest } from "@/api/allowances";
import { apiKeyKeys, listApiKeys } from "@/api/api-keys";
import { batchJobKeys, getBatchJob, listBatchJobs } from "@/api/batch-jobs";
import { approveBatch, batchKeys, listBatches, listBatchProducts } from "@/api/batches";
import { designTemplateKeys, getDesignTemplate } from "@/api/design-templates";
import { listMockupTemplates, mockupTemplateKeys } from "@/api/mockup-templates";
import { getEntitlementsRequest } from "@/api/subscription";
import { productLineLabels, productLineOf } from "@/constants/batches";
import { allowanceBlocksRun } from "@/helpers/allowance";
import { missingDesignTextWarning, thinInputWarning } from "@/helpers/design-text";
import { countProductTypes, printifySelectionIssue, productTypeLabel, uncoveredProductTypes } from "@/helpers/mockup-template";
import { featureLimit, hasFeature } from "@/helpers/plan-features";
import { ACTIVE_JOB_STATUSES, narrowMockupSelection, type RunPlan } from "@/helpers/workflow-run";
import { ALLOWANCES_QUERY_KEY } from "@/hooks/queries/use-allowances";
import { ENTITLEMENTS_QUERY_KEY } from "@/hooks/queries/use-entitlements";
import { getCurrentLocale, i18n } from "@/i18n/client";
import type { Product, ProductLine } from "@/types/batches";
import type { Entitlements } from "@/types/subscription";
import type { QueryClient } from "@tanstack/react-query";

// A problem the user can fix; its message is shown as is.
export class RunBlockedError extends Error {}

// Every product of the batch already has its designs. Not a problem when the run only needs to go on to the video.
export class NothingPendingError extends RunBlockedError {}

export type PreparedRun = {
  batchJobId: string;
  /** The batch already had a running job: it is shown instead of starting another (one active job per batch). */
  attached: boolean;
  /** Things worth knowing that do not stop the run, shown as is. */
  warnings: string[];
};

// Why the Seller's plan cannot run this, or null when it can. Mirrors the backend's checks.
export const planBlocksRun = (
  entitlements: Entitlements,
  productCount: number,
  variationCount: number,
  requireApproval: boolean
): string | null => {
  if (entitlements.maxBatchSize >= 0 && productCount > entitlements.maxBatchSize) {
    return `This run has ${productCount} products, but your plan runs up to ${entitlements.maxBatchSize} at a time. Split the batch or upgrade to Pro.`;
  }
  const maxVariations = featureLimit(entitlements, "design_variations");
  if (typeof maxVariations === "number" && variationCount > maxVariations) {
    return `Your plan generates up to ${maxVariations} variation${maxVariations === 1 ? "" : "s"} per product. Lower the variants or upgrade to Pro.`;
  }
  if (!requireApproval && !hasFeature(entitlements, "auto_approval")) {
    return "Automatic design approval is part of Pro. Set Design approval to manual review, or upgrade to Pro.";
  }
  return null;
};

// Why a batch with nothing pending must not be run, or null when it may: a product whose design failed is not
// pending, yet it has no design. Running would otherwise go on to the video as if every design were made.
export const failedProductsBlockRun = (products: Pick<Product, "status">[]): string | null => {
  if (products.some((product) => product.status === "pending")) return null;
  const failed = products.filter((product) => product.status === "failed").length;
  if (failed === 0) return null;
  return `${failed} ${failed === 1 ? "product" : "products"} of this batch failed in an earlier run, so ${failed === 1 ? "it has" : "they have"} no design yet. Open that run under Previous runs in Product input, then choose Retry failed products in Design image.`;
};

// Why a batch's products cannot run as one line, or null when they can. A run makes one product line: its designs
// share one aspect ratio, and its mock-ups, videos and listings are of one kind. Mirrors the backend's ApproveAsync.
export const productLineBlocksRun = (
  line: ProductLine | null,
  pending: Pick<Product, "name" | "productType">[]
): string | null => {
  if (!line) return "This batch has no product line yet. Edit it on the Batches page and choose what it makes, then run it.";
  const outside = pending.filter((product) => productLineOf(product.productType) !== line).map((product) => product.name);
  if (outside.length > 0) {
    return `This is a ${productLineLabels[line].toLowerCase()} batch, but ${outside.slice(0, 5).join(", ")} ${outside.length === 1 ? "is" : "are"} not. Move or delete those pending products on the Batches page.`;
  }
  return null;
};

// Whether the Seller must connect their own key for the image provider. A plan with the platform's keys makes Ideogram
// images on those; the backend still asks for the Seller's key when the platform has none configured.
export const needsOwnImageKey = (entitlements: Entitlements, imageProvider: string): boolean =>
  !(imageProvider === "ideogram" && hasFeature(entitlements, "system_image_keys"));

// Runs every check the backend would make when the job starts, before anything is created, so a
// run that cannot work fails with a clear message and leaves no stray job behind. Then returns the
// draft job to configure: an existing one, or a new one from the batch's pending products.
export const prepareRun = async (plan: RunPlan, queryClient: QueryClient, printifyMockups = false): Promise<PreparedRun> => {
  const fresh = { staleTime: 0 };

  const jobs = await queryClient.fetchQuery({
    queryKey: batchJobKeys.byBatch(plan.batchId),
    queryFn: () => listBatchJobs(plan.batchId),
    ...fresh,
  });
  const active = jobs.find((job) => ACTIVE_JOB_STATUSES.includes(job.status.toLowerCase()));
  if (active) return { batchJobId: active.id, attached: true, warnings: [] };

  // A run generates for the batch's pending products, so a draft job is reused only when it holds
  // exactly those: a draft made earlier misses the products added since, and one whose products were
  // already generated in another job would generate them all again.
  const products = await queryClient.fetchQuery({
    queryKey: batchKeys.products(plan.batchId),
    queryFn: () => listBatchProducts(plan.batchId),
    ...fresh,
  });
  const failed = failedProductsBlockRun(products);
  if (failed) throw new RunBlockedError(failed);
  const pending = products.filter((product) => product.status === "pending");
  if (pending.length === 0) {
    throw new NothingPendingError(
      "This batch has no pending products. Add products to it, or open an earlier run from the Jobs menu on the Batches page."
    );
  }
  const pendingIds = new Set(pending.map((product) => product.id));
  const batches = await queryClient.fetchQuery({ queryKey: batchKeys.all, queryFn: listBatches, ...fresh });
  const lineProblem = productLineBlocksRun(batches.find((batch) => batch.id === plan.batchId)?.productLine ?? null, pending);
  if (lineProblem) throw new RunBlockedError(lineProblem);

  let reusableDraftId: string | null = null;
  for (const draft of jobs.filter((job) => job.status.toLowerCase() === "draft")) {
    const detail = await queryClient.fetchQuery({
      queryKey: batchJobKeys.detail(draft.id),
      queryFn: () => getBatchJob(draft.id),
      ...fresh,
    });
    const draftIds = new Set(detail.products.flatMap((product) => (product.productId ? [product.productId] : [])));
    if (draftIds.size === pendingIds.size && [...pendingIds].every((id) => draftIds.has(id))) {
      reusableDraftId = draft.id;
      break;
    }
  }

  const productTypes = countProductTypes(pending);
  const productCount = pending.length;
  let uncoveredWarning: string | null = null;

  if (plan.mockup) {
    const templates = await queryClient.fetchQuery({
      queryKey: mockupTemplateKeys.list(),
      queryFn: () => listMockupTemplates(),
      ...fresh,
    });
    if (plan.mockup.templateIds.some((id) => !templates.some((template) => template.id === id))) {
      throw new RunBlockedError("A selected mock-up template no longer exists. Choose the templates again.");
    }
    // The run makes mock-ups for the pending products only. A template still chosen for a type whose products
    // were made earlier is simply not used; the run is stopped only when nothing chosen fits what is waiting.
    const usable = narrowMockupSelection(plan.mockup, templates, productTypes);
    if (plan.mockup.templateIds.length > 0 && usable.templateIds.length === 0) {
      const waiting = Object.keys(productTypes).map(productTypeLabel).join(", ");
      throw new RunBlockedError(`None of the chosen mock-up templates is for the products waiting in this batch (${waiting}). Choose a template for them in Apply mock-up.`);
    }
    // A workflow saved earlier may still hold two templates of one type, or one no longer linked to Printify.
    const chosen = templates.filter((template) => usable.templateIds.includes(template.id));
    if (printifyMockups && printifySelectionIssue(chosen)) {
      throw new RunBlockedError("The mock-ups are for a Printify product: choose one Printify template for each product type on Apply mock-up.");
    }
    // The run still goes on for the types that have a template; the seller is told which ones get no mock-up.
    const uncovered = chosen.length > 0 ? uncoveredProductTypes(Object.keys(productTypes), chosen) : [];
    if (uncovered.length > 0) {
      uncoveredWarning = i18n.t("batchSetup.mockup.uncovered", {
        types: uncovered.map((type) => i18n.t(`batches.productTypes.${type}`, { defaultValue: productTypeLabel(type) })).join(", "),
      });
    }
    plan.mockup = usable;
  }

  // The run must fit the permissions and allowances of the current plan.
  const entitlements = await queryClient.fetchQuery({
    queryKey: [...ENTITLEMENTS_QUERY_KEY, getCurrentLocale()],
    queryFn: getEntitlementsRequest,
    ...fresh,
  });

  const systemOnly = entitlements.usesOnlySystemKeys ??
    (!entitlements.isTrial && hasFeature(entitlements, "system_keys_only"));
  if (systemOnly) plan.imageProvider = "ideogram";
  if (!systemOnly && needsOwnImageKey(entitlements, plan.imageProvider)) {
    const keys = await queryClient.fetchQuery({ queryKey: apiKeyKeys.all, queryFn: () => listApiKeys(), ...fresh });
    // The list names each provider for display ("Google Gemini", "Ideogram"), which contains the name the run uses.
    if (!keys.items.some((key) => key.provider.toLowerCase().includes(plan.imageProvider) && key.status === "Connected")) {
      const name = plan.imageProvider === "ideogram" ? "Ideogram" : "Google Gemini";
      throw new RunBlockedError(`Connect a valid ${name} API key on the API Keys page before running.`);
    }
  }

  const blocked = planBlocksRun(entitlements, productCount, plan.variationCount, plan.requireApproval);
  if (blocked) throw new RunBlockedError(blocked);

  // Free and the Pro trial run within their allowances.
  const allowances = await queryClient.fetchQuery({ queryKey: ALLOWANCES_QUERY_KEY, queryFn: getAllowancesRequest, ...fresh });
  const overAllowance = allowanceBlocksRun(allowances, {
    productCount,
    variationCount: plan.variationCount,
    templateCount: plan.mockup?.templateIds.length ?? 0,
  });
  if (overAllowance) throw new RunBlockedError(overAllowance);

  const warnings = [uncoveredWarning, await designTextWarning(plan, pending, queryClient), thinInputWarning(pending, plan.imageProvider)].filter(
    (warning): warning is string => warning !== null
  );

  if (reusableDraftId) return { batchJobId: reusableDraftId, attached: false, warnings };
  const approved = await approveBatch(plan.batchId);
  await queryClient.invalidateQueries({ queryKey: batchKeys.all });
  return { batchJobId: approved.batchJobId, attached: false, warnings };
};

// A lettering template prints each product's design text. A template that cannot be read here is left for the
// server to report when the job starts, so this check never stops a run on its own.
const designTextWarning = async (plan: RunPlan, pending: Product[], queryClient: QueryClient): Promise<string | null> => {
  if (!plan.designTemplateId) return null;
  try {
    const template = await queryClient.fetchQuery({
      queryKey: designTemplateKeys.detail(plan.designTemplateId),
      queryFn: () => getDesignTemplate(plan.designTemplateId),
    });
    return missingDesignTextWarning(template.basePrompt, pending);
  } catch {
    return null;
  }
};
