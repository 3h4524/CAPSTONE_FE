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

type PlanFeatureRow =
  `${PlanFeatureCode}\t${string}\t${PlanFeatureDefinition["kind"]}\t${string}\t${string}`;

const defineFeatures = (rows: PlanFeatureRow[]): PlanFeatureDefinition[] =>
  rows.map((row) => {
    const [code, label, kind, group, description] = row.split("\t") as [
      PlanFeatureCode,
      string,
      PlanFeatureDefinition["kind"],
      string,
      string,
    ];

    return { code, label, kind, group, description };
  });

// Mirrors PlanFeatures.All on the backend, in the same order.
// One string row per feature avoids repeating a metadata object shape in this catalog.
export const PLAN_FEATURES = defineFeatures([
  "design_images\tDesign images from prompt\tflag\tDesign images\tGenerate design images from a prompt, on their own or in a workflow.",
  "design_variations\tDesign variations per product\tlimit\tDesign images\tHow many design variations a Seller can generate for one product.",
  "auto_approval\tAutomatic design approval\tflag\tDesign images\tApprove generated designs automatically instead of reviewing each one.",
  "system_keys_only\tPlatform keys only\tflag\tWorkflow\tRun all AI features exclusively on APCS platform keys without using Seller-owned API keys.",
  "system_image_keys\tIdeogram images on the platform\u0027s keys\tflag\tDesign images\tMake Ideogram design images, lifestyle mockups and model photos with the platform\u0027s own keys, so the Seller needs no Ideogram key of their own.",
  "daily_design_image_cap\tDaily AI image safety cap\tlimit\tSafety caps\tMost AI images (designs, lifestyle mockups, model photos) made with the platform\u0027s keys per day. Leave empty for no cap.",
  "template_mockups\tMockups from templates\tflag\tMockups\tRender mockups with the built-in templates.",
  "custom_mockup_templates\tCustom mockup templates\tflag\tMockups\tCreate and edit the Seller\u0027s own mockup templates and garment masks.",
  "lifestyle_mockup\tLifestyle mockups (AI)\tflag\tMockups\tGenerate lifestyle mockups with the Seller\u0027s own Gemini key.",
  "daily_lifestyle_cap\tDaily lifestyle mockup cap\tlimit\tSafety caps\tMost AI lifestyle edits made per UTC day on a system-key plan.",
  "monthly_lifestyle_mockups\tLifestyle mockups per month\tlimit\tMockups\tAI lifestyle edits generated in a UTC calendar month.",
  "listing_regenerate\tListing regeneration and SEO score\tflag\tListing\tRegenerate a listing and score its SEO.",
  "daily_seo_cap\tDaily SEO evaluation cap\tlimit\tSafety caps\tMost listing SEO evaluations scored per UTC day on a system-key plan.",
  "monthly_seo_evaluations\tSEO evaluations per month\tlimit\tListing\tListing SEO evaluations scored in a UTC calendar month.",
  "monthly_listings\tListings per month\tlimit\tListing\tMost listings a Seller can write each calendar month. Leave empty for no limit.",
  "monthly_design_images\tDesign images per month\tlimit\tDesign images\tDesign images generated in a UTC calendar month, including regenerated designs.",
  "monthly_mockups\tTemplate mockups per month\tlimit\tMockups\tTemplate mockups generated in a UTC calendar month.",
  "monthly_standard_videos\tStandard videos per month\tlimit\tVideo\tStandard video renders in a UTC calendar month.",
  "standard_video\tStandard video\tflag\tVideo\tRender standard videos in square and portrait.",
  "all_video_formats\tLandscape video\tflag\tVideo\tRender standard videos in landscape as well as square and portrait.",
  "ai_video\tAI video (Veo)\tflag\tVideo\tBuild videos from AI scenes, billed to the Seller\u0027s own Google key.",
  "system_lite_ai_clips\tIncluded MiniMax H3 Lite clips\tflag\tVideo\tUse the platform\u0027s MiniMax H3 Lite model, with up to six seconds per AI clip.",
  "daily_ai_clip_cap\tDaily AI clip cap\tlimit\tSafety caps\tMost AI video clips generated per UTC day on a system-key plan.",
  "monthly_ai_clips\tAI clips per month\tlimit\tVideo\tAI video clips generated in a UTC calendar month.",
  "studio_keyframe\tAI studio keyframes\tflag\tVideo\tGenerate AI studio start frames for AI video scenes.",
  "system_studio_keyframes\tIncluded studio keyframes\tflag\tVideo\tGenerate studio keyframes with the platform\u0027s Gemini key.",
  "daily_studio_keyframe_cap\tDaily studio keyframe cap\tlimit\tSafety caps\tMost AI studio keyframes generated per UTC day on a system-key plan.",
  "monthly_studio_keyframes\tStudio keyframes per month\tlimit\tVideo\tAI studio keyframes generated in a UTC calendar month.",
  "daily_mockup_cap\tDaily mockup safety cap\tlimit\tSafety caps\tMost mockups rendered per day. Leave empty for no cap.",
  "daily_listing_cap\tDaily listing safety cap\tlimit\tSafety caps\tMost listings generated per day. Leave empty for no cap.",
  "daily_video_cap\tDaily video safety cap\tlimit\tSafety caps\tMost standard videos rendered per day. Leave empty for no cap.",
  "daily_zip_cap\tDaily ZIP export cap\tlimit\tSafety caps\tMost ZIP export packages built per UTC day on a system-key plan.",
  "monthly_zip_exports\tZIP exports per month\tlimit\tWorkflow\tZIP export packages built in a UTC calendar month.",
  "workflow_listing\tListing content\tflag\tWorkflow\tWrite listing titles, tags and descriptions, in a workflow or on their own.",
  "workflow_publish\tPublish to Etsy and Printify\tflag\tWorkflow\tPublish finished products to Etsy and Printify, once those steps are available.",
  "market_radar_full\tFull Market Radar\tflag\tMarket Radar\tEvery opportunity of the radar with its niche\u0027s competitors, keywords, charts, action plan and risks, an on-demand refresh and the AI analysis. Without it a Seller sees the top three opportunities.",
  "daily_opportunity_analysis_cap\tDaily opportunity analyses\tlimit\tMarket Radar\tMost AI analyses of opportunities a Seller asks for per day. An analysis whose evidence has not changed is reused and does not count. Leave empty for no cap.",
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
