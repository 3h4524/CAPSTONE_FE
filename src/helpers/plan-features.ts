import { i18n } from "@/i18n/client";
import type { FeatureCatalogItem } from "@/types/feature-catalog";
import type { Entitlements, PlanFeatureFlag } from "@/types/subscription";

export type PlanFeatureCode =
  | "design_images"
  | "design_variations"
  | "auto_approval"
  | "system_keys_only"
  | "system_image_keys"
  | "daily_design_image_cap"
  | "template_mockups"
  | "custom_mockup_templates"
  | "lifestyle_mockup"
  | "daily_lifestyle_cap"
  | "monthly_lifestyle_mockups"
  | "listing_regenerate"
  | "daily_seo_cap"
  | "monthly_seo_evaluations"
  | "monthly_listings"
  | "monthly_design_images"
  | "monthly_mockups"
  | "monthly_standard_videos"
  | "standard_video"
  | "all_video_formats"
  | "ai_video"
  | "system_lite_ai_clips"
  | "daily_ai_clip_cap"
  | "monthly_ai_clips"
  | "studio_keyframe"
  | "system_studio_keyframes"
  | "daily_studio_keyframe_cap"
  | "monthly_studio_keyframes"
  | "daily_mockup_cap"
  | "daily_listing_cap"
  | "daily_video_cap"
  | "daily_zip_cap"
  | "monthly_zip_exports"
  | "workflow_listing"
  | "workflow_publish"
  | "zip_export"
  | "market_radar_full"
  | "daily_opportunity_analysis_cap";

export type PlanFeatureDefinition = {
  code: PlanFeatureCode;
  label: string;
  kind: "flag" | "limit";
  group: string;
  description: string;
};

const marketRadarFeature = (
  code: PlanFeatureCode,
  label: string,
  kind: PlanFeatureDefinition["kind"],
  description: string
): PlanFeatureDefinition => ({ code, label, kind, group: "Market Radar", description });

// Mirrors PlanFeatures.All on the backend, in the same order.
export const PLAN_FEATURES: PlanFeatureDefinition[] = [
  {
    code: "design_images",
    label: "Design images from prompt",
    kind: "flag",
    group: "Design images",
    description: "Generate design images from a prompt, on their own or in a workflow.",
  },
  {
    code: "design_variations",
    label: "Design variations per product",
    kind: "limit",
    group: "Design images",
    description: "How many design variations a Seller can generate for one product.",
  },
  {
    code: "auto_approval",
    label: "Automatic design approval",
    kind: "flag",
    group: "Design images",
    description: "Approve generated designs automatically instead of reviewing each one.",
  },
  {
    code: "system_keys_only",
    label: "Platform keys only",
    kind: "flag",
    group: "Workflow",
    description: "Run all AI features exclusively on APCS platform keys without using Seller-owned API keys.",
  },
  {
    code: "system_image_keys",
    label: "Ideogram images on the platform's keys",
    kind: "flag",
    group: "Design images",
    description:
      "Make Ideogram design images, lifestyle mockups and model photos with the platform's own keys, so the Seller needs no Ideogram key of their own.",
  },
  {
    code: "daily_design_image_cap",
    label: "Daily AI image safety cap",
    kind: "limit",
    group: "Safety caps",
    description:
      "Most AI images (designs, lifestyle mockups, model photos) made with the platform's keys per day. Leave empty for no cap.",
  },
  {
    code: "template_mockups",
    label: "Mockups from templates",
    kind: "flag",
    group: "Mockups",
    description: "Render mockups with the built-in templates.",
  },
  {
    code: "custom_mockup_templates",
    label: "Custom mockup templates",
    kind: "flag",
    group: "Mockups",
    description: "Create and edit the Seller's own mockup templates and garment masks.",
  },
  {
    code: "lifestyle_mockup",
    label: "Lifestyle mockups (AI)",
    kind: "flag",
    group: "Mockups",
    description: "Generate lifestyle mockups with the Seller's own Gemini key.",
  },
  {
    code: "daily_lifestyle_cap",
    label: "Daily lifestyle mockup cap",
    kind: "limit",
    group: "Safety caps",
    description: "Most AI lifestyle edits made per UTC day on a system-key plan.",
  },
  {
    code: "monthly_lifestyle_mockups",
    label: "Lifestyle mockups per month",
    kind: "limit",
    group: "Mockups",
    description: "AI lifestyle edits generated in a UTC calendar month.",
  },
  {
    code: "listing_regenerate",
    label: "Listing regeneration and SEO score",
    kind: "flag",
    group: "Listing",
    description: "Regenerate a listing and score its SEO.",
  },
  {
    code: "daily_seo_cap",
    label: "Daily SEO evaluation cap",
    kind: "limit",
    group: "Safety caps",
    description: "Most listing SEO evaluations scored per UTC day on a system-key plan.",
  },
  {
    code: "monthly_seo_evaluations",
    label: "SEO evaluations per month",
    kind: "limit",
    group: "Listing",
    description: "Listing SEO evaluations scored in a UTC calendar month.",
  },
  {
    code: "monthly_listings",
    label: "Listings per month",
    kind: "limit",
    group: "Listing",
    description: "Most listings a Seller can write each calendar month. Leave empty for no limit.",
  },
  {
    code: "monthly_design_images",
    label: "Design images per month",
    kind: "limit",
    group: "Design images",
    description: "Design images generated in a UTC calendar month, including regenerated designs.",
  },
  {
    code: "monthly_mockups",
    label: "Template mockups per month",
    kind: "limit",
    group: "Mockups",
    description: "Template mockups generated in a UTC calendar month.",
  },
  {
    code: "monthly_standard_videos",
    label: "Standard videos per month",
    kind: "limit",
    group: "Video",
    description: "Standard video renders in a UTC calendar month.",
  },
  {
    code: "standard_video",
    label: "Standard video",
    kind: "flag",
    group: "Video",
    description: "Render standard videos in square and portrait.",
  },
  {
    code: "all_video_formats",
    label: "Landscape video",
    kind: "flag",
    group: "Video",
    description: "Render standard videos in landscape as well as square and portrait.",
  },
  {
    code: "ai_video",
    label: "AI video (Veo)",
    kind: "flag",
    group: "Video",
    description: "Build videos from AI scenes, billed to the Seller's own Google key.",
  },
  {
    code: "system_lite_ai_clips",
    label: "Included MiniMax H3 Lite clips",
    kind: "flag",
    group: "Video",
    description: "Use the platform's MiniMax H3 Lite model, with up to six seconds per AI clip.",
  },
  {
    code: "daily_ai_clip_cap",
    label: "Daily AI clip cap",
    kind: "limit",
    group: "Safety caps",
    description: "Most AI video clips generated per UTC day on a system-key plan.",
  },
  {
    code: "monthly_ai_clips",
    label: "AI clips per month",
    kind: "limit",
    group: "Video",
    description: "AI video clips generated in a UTC calendar month.",
  },
  {
    code: "studio_keyframe",
    label: "AI studio keyframes",
    kind: "flag",
    group: "Video",
    description: "Generate AI studio start frames for AI video scenes.",
  },
  {
    code: "system_studio_keyframes",
    label: "Included studio keyframes",
    kind: "flag",
    group: "Video",
    description: "Generate studio keyframes with the platform's Gemini key.",
  },
  {
    code: "daily_studio_keyframe_cap",
    label: "Daily studio keyframe cap",
    kind: "limit",
    group: "Safety caps",
    description: "Most AI studio keyframes generated per UTC day on a system-key plan.",
  },
  {
    code: "monthly_studio_keyframes",
    label: "Studio keyframes per month",
    kind: "limit",
    group: "Video",
    description: "AI studio keyframes generated in a UTC calendar month.",
  },
  {
    code: "daily_mockup_cap",
    label: "Daily mockup safety cap",
    kind: "limit",
    group: "Safety caps",
    description: "Most mockups rendered per day. Leave empty for no cap.",
  },
  {
    code: "daily_listing_cap",
    label: "Daily listing safety cap",
    kind: "limit",
    group: "Safety caps",
    description: "Most listings generated per day. Leave empty for no cap.",
  },
  {
    code: "daily_video_cap",
    label: "Daily video safety cap",
    kind: "limit",
    group: "Safety caps",
    description: "Most standard videos rendered per day. Leave empty for no cap.",
  },
  {
    code: "daily_zip_cap",
    label: "Daily ZIP export cap",
    kind: "limit",
    group: "Safety caps",
    description: "Most ZIP export packages built per UTC day on a system-key plan.",
  },
  {
    code: "monthly_zip_exports",
    label: "ZIP exports per month",
    kind: "limit",
    group: "Workflow",
    description: "ZIP export packages built in a UTC calendar month.",
  },
  {
    code: "workflow_listing",
    label: "Listing content",
    kind: "flag",
    group: "Workflow",
    description: "Write listing titles, tags and descriptions, in a workflow or on their own.",
  },
  {
    code: "workflow_publish",
    label: "Publish to Etsy and Printify",
    kind: "flag",
    group: "Workflow",
    description: "Publish finished products to Etsy and Printify, once those steps are available.",
  },
  {
    code: "zip_export",
    label: "ZIP export",
    kind: "flag",
    group: "Workflow",
    description: "Download a finished product's files as a ZIP.",
  },
  marketRadarFeature(
    "market_radar_full",
    "Full Market Radar",
    "flag",
    "Every opportunity of the radar with its niche's competitors, keywords, charts, action plan and risks, an on-demand refresh and the AI analysis. Without it a Seller sees the top three opportunities."
  ),
  marketRadarFeature(
    "daily_opportunity_analysis_cap",
    "Daily opportunity analyses",
    "limit",
    "Most AI analyses of opportunities a Seller asks for per day. An analysis whose evidence has not changed is reused and does not count. Leave empty for no cap."
  ),
];

// The features with the labels, groups and order the Admin set in the catalog. Only codes the
// frontend knows are kept, with their kind from PLAN_FEATURES; without a catalog (still loading,
// or unreachable) PLAN_FEATURES is used as is.
export const catalogFeatures = (catalog: FeatureCatalogItem[] | undefined): PlanFeatureDefinition[] => {
  if (!catalog?.length) return PLAN_FEATURES;

  const byCode = new Map(catalog.map((item) => [item.code, item]));
  return PLAN_FEATURES.map((feature, index) => {
    const item = byCode.get(feature.code);
    return {
      definition: item
        ? { ...feature, label: item.label, group: item.group, description: item.description }
        : feature,
      order: item?.sortOrder ?? (index + 1) * 10,
    };
  })
    .sort((a, b) => a.order - b.order)
    .map(({ definition }) => definition);
};

export const isSafetyCap = (code: string) => code.startsWith("daily_");

// A flag with no row is off; a limit with no row has no limit (how the backend reads them).
export const readPlanFeature = (features: PlanFeatureFlag[], code: PlanFeatureCode) => {
  const definition = PLAN_FEATURES.find((feature) => feature.code === code);
  const row = features.find((feature) => feature.featureCode === code);
  if (row) {
    return { isEnabled: row.isEnabled, limitValue: row.limitValue };
  }
  return { isEnabled: definition?.kind === "limit", limitValue: null };
};

export const hasFeature = (entitlements: Entitlements | undefined, code: PlanFeatureCode) =>
  entitlements?.features.find((feature) => feature.code === code)?.isEnabled ?? false;

// The feature's limit, or null for no limit. Undefined while entitlements are loading.
export const featureLimit = (entitlements: Entitlements | undefined, code: PlanFeatureCode) =>
  entitlements?.features.find((feature) => feature.code === code)?.limitValue;

export const formatPlanLimit = (value: number) => (value < 0 ? "No limit" : value.toLocaleString());

// Workflow steps a plan must include before they can be added to a workflow.
const NODE_FEATURES: Partial<Record<string, PlanFeatureCode>> = {
  "generate-listing": "workflow_listing",
  "publish-etsy": "workflow_publish",
  "publish-printify": "workflow_publish",
};

// True when the Seller's plan does not include the step. False while entitlements are loading, so a
// step is never shown locked by mistake; the backend refuses it either way.
export const isNodeLocked = (entitlements: Entitlements | undefined, nodeType: string) => {
  const feature = NODE_FEATURES[nodeType];
  return feature !== undefined && entitlements !== undefined && !hasFeature(entitlements, feature);
};

export type PlanIssue = {
  message: string;
  // Config changes that bring the step back within the plan.
  fix?: { label: string; patch: Record<string, unknown> };
};

// What in a workflow step's settings the Seller's plan does not cover. The backend refuses these at
// run time; showing them on the step lets the Seller fix them before running.
export const planIssues = (
  entitlements: Entitlements,
  nodeType: string,
  config: Record<string, unknown>
): PlanIssue[] => {
  const issues: PlanIssue[] = [];
  if (nodeType === "generate-listing" && !hasFeature(entitlements, "workflow_listing")) {
    issues.push({ message: i18n.t("workflowConfig.planLock.listingPro") });
  }
  if ((nodeType === "publish-etsy" || nodeType === "publish-printify") && !hasFeature(entitlements, "workflow_publish")) {
    issues.push({ message: i18n.t("workflowConfig.planLock.publishPro") });
  }
  if (
    nodeType === "apply-mockup" &&
    typeof config.modelPhotos === "object" &&
    config.modelPhotos !== null &&
    Object.keys(config.modelPhotos).length > 0 &&
    !hasFeature(entitlements, "lifestyle_mockup")
  ) {
    issues.push({
      message: i18n.t("workflowConfig.planLock.modelPhotosPro"),
      fix: { label: i18n.t("workflowConfig.planLock.removeModelPhotos"), patch: { modelPhotos: {} } },
    });
  }
  if (nodeType === "design-image") {
    const maxVariations = featureLimit(entitlements, "design_variations");
    if (typeof maxVariations === "number" && Number(config.variants) > maxVariations) {
      issues.push({
        message: i18n.t("workflowConfig.planLock.variationsLimit", { count: maxVariations }),
        fix: { label: i18n.t("workflowConfig.planLock.useCount", { count: maxVariations }), patch: { variants: maxVariations } },
      });
    }
  }
  if (
    nodeType === "design-approval" &&
    config.mode === "auto" &&
    !hasFeature(entitlements, "auto_approval")
  ) {
    issues.push({
      message: i18n.t("workflowConfig.planLock.autoApprovalPro"),
      fix: { label: i18n.t("workflowConfig.planLock.useManualReview"), patch: { mode: "manual" } },
    });
  }
  if (nodeType === "generate-video") {
    if (config.mode === "ai_shot" && !hasFeature(entitlements, "ai_video")) {
      issues.push({
        message: i18n.t("workflowConfig.planLock.aiVideoPro"),
        fix: { label: i18n.t("workflowConfig.planLock.useStandard"), patch: { mode: "standard" } },
      });
    }
    if (
      ["landscape", "classic_landscape", "classic_portrait"].includes(String(config.outputFormat)) &&
      !hasFeature(entitlements, "all_video_formats")
    ) {
      issues.push({
        message: i18n.t("workflowConfig.planLock.landscapePro"),
        fix: { label: i18n.t("workflowConfig.planLock.usePortrait"), patch: { outputFormat: "portrait" } },
      });
    }
  }
  return issues;
};
