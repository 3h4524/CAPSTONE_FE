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

type PlanFeatureRow = readonly [
  PlanFeatureCode,
  string,
  PlanFeatureDefinition["kind"],
  string,
  string,
];

const defineFeatures = (rows: PlanFeatureRow[]): PlanFeatureDefinition[] =>
  rows.map(([code, label, kind, group, description]) => ({
    code,
    label,
    kind,
    group,
    description,
  }));

// Mirrors PlanFeatures.All on the backend, in the same order.
// Tuples keep the catalog compact and avoid repeating the object shape for every feature.
export const PLAN_FEATURES = defineFeatures([
  [
    "design_images",
    "Design images from prompt",
    "flag",
    "Design images",
    "Generate design images from a prompt, on their own or in a workflow.",
  ],
  [
    "design_variations",
    "Design variations per product",
    "limit",
    "Design images",
    "How many design variations a Seller can generate for one product.",
  ],
  [
    "auto_approval",
    "Automatic design approval",
    "flag",
    "Design images",
    "Approve generated designs automatically instead of reviewing each one.",
  ],
  [
    "system_keys_only",
    "Platform keys only",
    "flag",
    "Workflow",
    "Run all AI features exclusively on APCS platform keys without using Seller-owned API keys.",
  ],
  [
    "system_image_keys",
    "Ideogram images on the platform's keys",
    "flag",
    "Design images",
    "Make Ideogram design images, lifestyle mockups and model photos with the platform's own keys, so the Seller needs no Ideogram key of their own.",
  ],
  [
    "daily_design_image_cap",
    "Daily AI image safety cap",
    "limit",
    "Safety caps",
    "Most AI images (designs, lifestyle mockups, model photos) made with the platform's keys per day. Leave empty for no cap.",
  ],
  [
    "template_mockups",
    "Mockups from templates",
    "flag",
    "Mockups",
    "Render mockups with the built-in templates.",
  ],
  [
    "custom_mockup_templates",
    "Custom mockup templates",
    "flag",
    "Mockups",
    "Create and edit the Seller's own mockup templates and garment masks.",
  ],
  [
    "lifestyle_mockup",
    "Lifestyle mockups (AI)",
    "flag",
    "Mockups",
    "Generate lifestyle mockups with the Seller's own Gemini key.",
  ],
  [
    "daily_lifestyle_cap",
    "Daily lifestyle mockup cap",
    "limit",
    "Safety caps",
    "Most AI lifestyle edits made per UTC day on a system-key plan.",
  ],
  [
    "monthly_lifestyle_mockups",
    "Lifestyle mockups per month",
    "limit",
    "Mockups",
    "AI lifestyle edits generated in a UTC calendar month.",
  ],
  [
    "listing_regenerate",
    "Listing regeneration and SEO score",
    "flag",
    "Listing",
    "Regenerate a listing and score its SEO.",
  ],
  [
    "daily_seo_cap",
    "Daily SEO evaluation cap",
    "limit",
    "Safety caps",
    "Most listing SEO evaluations scored per UTC day on a system-key plan.",
  ],
  [
    "monthly_seo_evaluations",
    "SEO evaluations per month",
    "limit",
    "Listing",
    "Listing SEO evaluations scored in a UTC calendar month.",
  ],
  [
    "monthly_listings",
    "Listings per month",
    "limit",
    "Listing",
    "Most listings a Seller can write each calendar month. Leave empty for no limit.",
  ],
  [
    "monthly_design_images",
    "Design images per month",
    "limit",
    "Design images",
    "Design images generated in a UTC calendar month, including regenerated designs.",
  ],
  [
    "monthly_mockups",
    "Template mockups per month",
    "limit",
    "Mockups",
    "Template mockups generated in a UTC calendar month.",
  ],
  [
    "monthly_standard_videos",
    "Standard videos per month",
    "limit",
    "Video",
    "Standard video renders in a UTC calendar month.",
  ],
  [
    "standard_video",
    "Standard video",
    "flag",
    "Video",
    "Render standard videos in square and portrait.",
  ],
  [
    "all_video_formats",
    "Landscape video",
    "flag",
    "Video",
    "Render standard videos in landscape as well as square and portrait.",
  ],
  [
    "ai_video",
    "AI video (Veo)",
    "flag",
    "Video",
    "Build videos from AI scenes, billed to the Seller's own Google key.",
  ],
  [
    "system_lite_ai_clips",
    "Included MiniMax H3 Lite clips",
    "flag",
    "Video",
    "Use the platform's MiniMax H3 Lite model, with up to six seconds per AI clip.",
  ],
  [
    "daily_ai_clip_cap",
    "Daily AI clip cap",
    "limit",
    "Safety caps",
    "Most AI video clips generated per UTC day on a system-key plan.",
  ],
  [
    "monthly_ai_clips",
    "AI clips per month",
    "limit",
    "Video",
    "AI video clips generated in a UTC calendar month.",
  ],
  [
    "studio_keyframe",
    "AI studio keyframes",
    "flag",
    "Video",
    "Generate AI studio start frames for AI video scenes.",
  ],
  [
    "system_studio_keyframes",
    "Included studio keyframes",
    "flag",
    "Video",
    "Generate studio keyframes with the platform's Gemini key.",
  ],
  [
    "daily_studio_keyframe_cap",
    "Daily studio keyframe cap",
    "limit",
    "Safety caps",
    "Most AI studio keyframes generated per UTC day on a system-key plan.",
  ],
  [
    "monthly_studio_keyframes",
    "Studio keyframes per month",
    "limit",
    "Video",
    "AI studio keyframes generated in a UTC calendar month.",
  ],
  [
    "daily_mockup_cap",
    "Daily mockup safety cap",
    "limit",
    "Safety caps",
    "Most mockups rendered per day. Leave empty for no cap.",
  ],
  [
    "daily_listing_cap",
    "Daily listing safety cap",
    "limit",
    "Safety caps",
    "Most listings generated per day. Leave empty for no cap.",
  ],
  [
    "daily_video_cap",
    "Daily video safety cap",
    "limit",
    "Safety caps",
    "Most standard videos rendered per day. Leave empty for no cap.",
  ],
  [
    "daily_zip_cap",
    "Daily ZIP export cap",
    "limit",
    "Safety caps",
    "Most ZIP export packages built per UTC day on a system-key plan.",
  ],
  [
    "monthly_zip_exports",
    "ZIP exports per month",
    "limit",
    "Workflow",
    "ZIP export packages built in a UTC calendar month.",
  ],
  [
    "workflow_listing",
    "Listing content",
    "flag",
    "Workflow",
    "Write listing titles, tags and descriptions, in a workflow or on their own.",
  ],
  [
    "workflow_publish",
    "Publish to Etsy and Printify",
    "flag",
    "Workflow",
    "Publish finished products to Etsy and Printify, once those steps are available.",
  ],
  ["zip_export", "ZIP export", "flag", "Workflow", "Download a finished product's files as a ZIP."],
  [
    "market_radar_full",
    "Full Market Radar",
    "flag",
    "Market Radar",
    "Every opportunity of the radar with its niche's competitors, keywords, charts, action plan and risks, an on-demand refresh and the AI analysis. Without it a Seller sees the top three opportunities.",
  ],
  [
    "daily_opportunity_analysis_cap",
    "Daily opportunity analyses",
    "limit",
    "Market Radar",
    "Most AI analyses of opportunities a Seller asks for per day. An analysis whose evidence has not changed is reused and does not count. Leave empty for no cap.",
  ],
]);

// The features with the labels, groups and order the Admin set in the catalog. Only codes the
// frontend knows are kept, with their kind from PLAN_FEATURES; without a catalog (still loading,
// or unreachable) PLAN_FEATURES is used as is.
export const catalogFeatures = (
  catalog: FeatureCatalogItem[] | undefined
): PlanFeatureDefinition[] => {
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
  if (
    (nodeType === "publish-etsy" || nodeType === "publish-printify") &&
    !hasFeature(entitlements, "workflow_publish")
  ) {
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
      fix: {
        label: i18n.t("workflowConfig.planLock.removeModelPhotos"),
        patch: { modelPhotos: {} },
      },
    });
  }
  if (nodeType === "design-image") {
    const maxVariations = featureLimit(entitlements, "design_variations");
    if (typeof maxVariations === "number" && Number(config.variants) > maxVariations) {
      issues.push({
        message: i18n.t("workflowConfig.planLock.variationsLimit", { count: maxVariations }),
        fix: {
          label: i18n.t("workflowConfig.planLock.useCount", { count: maxVariations }),
          patch: { variants: maxVariations },
        },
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
      ["landscape", "classic_landscape", "classic_portrait"].includes(
        String(config.outputFormat)
      ) &&
      !hasFeature(entitlements, "all_video_formats")
    ) {
      issues.push({
        message: i18n.t("workflowConfig.planLock.landscapePro"),
        fix: {
          label: i18n.t("workflowConfig.planLock.usePortrait"),
          patch: { outputFormat: "portrait" },
        },
      });
    }
  }
  return issues;
};
