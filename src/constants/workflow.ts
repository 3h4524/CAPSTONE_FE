import {
  Archive,
  CheckCircle2,
  FileText,
  Film,
  ImageIcon,
  Layers3,
  Shirt,
  ShoppingBag,
  Store,
  TextCursorInput,
  Send,
} from "lucide-react";

import type {
  WorkflowCategoryDefinition,
  WorkflowDefinition,
  WorkflowNodeDefinition,
  WorkflowNodeType,
  WorkflowPosition,
} from "@/types/workflow";

export const WORKFLOW_DND_MIME = "application/x-apcs-workflow-node";

export const DUPLICATE_NODE_OFFSET = 48;
export const NODE_MOVE_DIRTY_THRESHOLD = 16;

export const HISTORY_LIMIT = 50;

export const HISTORY_GROUP_WINDOW_MS = 1500;

export const WORKFLOW_CANVAS_SHORTCUTS: { action: string; keys: string[] }[] = [
  { action: "Select multiple nodes", keys: ["Ctrl/⌘", "Click"] },
  { action: "Box select nodes", keys: ["Shift", "Drag"] },
  { action: "Select all nodes", keys: ["Ctrl/⌘", "A"] },
  { action: "Copy selected nodes", keys: ["Ctrl/⌘", "C"] },
  { action: "Paste copied nodes", keys: ["Ctrl/⌘", "V"] },
  { action: "Duplicate selected nodes", keys: ["Ctrl/⌘", "D"] },
  { action: "Delete selected nodes", keys: ["Del"] },
  { action: "Undo", keys: ["Ctrl/⌘", "Z"] },
  { action: "Redo", keys: ["Ctrl/⌘", "Y"] },
  { action: "Save workflow", keys: ["Ctrl/⌘", "S"] },
  { action: "Clear selection", keys: ["Esc"] },
];

export const WORKFLOW_MOCK_STORAGE_KEY = "apcs.workflows.mock";

export const DEFAULT_WORKFLOW_NAME = "Etsy POD pipeline";

export const NEW_WORKFLOW_NAME = "Untitled workflow";

export const NODE_CARD_WIDTHS: Record<WorkflowNodeType, number> = {
  "product-input": 240,
  "prompt-synthesis": 240,
  "design-image": 288,
  "design-approval": 240,
  "apply-mockup": 288,
  "approval-gate": 240,
  "generate-video": 288,
  "review-video": 288,
  "generate-listing": 240,
  "export-zip": 240,
  "publish-etsy": 240,
  "publish-printify": 240,
  "publish-instagram": 240,
  "publish-instagram": 240,
};

// The ratios the image-generation API accepts.
const ASPECT_RATIO_OPTIONS = ["1:1", "16:9", "9:16", "4:3", "3:4"].map((ratio) => ({
  value: ratio,
  label: ratio,
}));

// A run has two parts. The canvas drives the first as a batch job: designs, their approval and the
// mock-ups. The server then runs the second for one product: mock-up approval, video, video review
// and the ZIP. The remaining node types are laid out on the canvas but have no backend yet.
export const BATCH_RUN_NODE_TYPES: WorkflowNodeType[] = [
  "product-input",
  "prompt-synthesis",
  "design-image",
  "design-approval",
  "apply-mockup",
];

// The publish steps run on the server after the ZIP: Printify publishes to Etsy, then a direct Etsy listing.
export const PUBLISH_NODE_TYPES: WorkflowNodeType[] = ["publish-printify", "publish-etsy", "publish-instagram"];

export const VIDEO_RUN_NODE_TYPES: WorkflowNodeType[] = [
  "approval-gate",
  "generate-video",
  "review-video",
  "export-zip",
  ...PUBLISH_NODE_TYPES,
];

export const RUNNABLE_NODE_TYPES: WorkflowNodeType[] = [
  ...BATCH_RUN_NODE_TYPES,
  ...VIDEO_RUN_NODE_TYPES,
  "generate-listing",
];

// The order a run goes through its steps (the backend uses the same order). The steps of the line are connected in
// this order; Push to Printify branches off Apply mock-up or Mockup Approval instead and runs right after Mockup
// Approval, since it takes the design and its approved mock-ups, not the video (see PRINTIFY_SOURCES).
export const RUN_ORDER: WorkflowNodeType[] = [
  "product-input",
  "prompt-synthesis",
  "design-image",
  "design-approval",
  "apply-mockup",
  "approval-gate",
  "publish-printify",
  "generate-video",
  "review-video",
  "export-zip",
  "publish-etsy",
  "publish-instagram",
];

/** The steps Push to Printify may branch off: it publishes the design and its mock-ups, never the video. */
export const PRINTIFY_SOURCES: WorkflowNodeType[] = ["apply-mockup", "approval-gate"];


export const WORKFLOW_CATEGORIES: WorkflowCategoryDefinition[] = [
  {
    id: "trigger",
    label: "Trigger",
    accentClassName: "bg-wf-cat-trigger-soft text-wf-cat-trigger",
    iconClassName: "text-wf-cat-trigger",
  },
  {
    id: "ai",
    label: "AI generation",
    accentClassName: "bg-wf-cat-ai-soft text-wf-cat-ai",
    iconClassName: "text-wf-cat-ai",
  },
  {
    id: "review",
    label: "Review",
    accentClassName: "bg-wf-cat-review-soft text-wf-cat-review",
    iconClassName: "text-wf-cat-review",
  },
  {
    id: "output",
    label: "Output",
    accentClassName: "bg-wf-cat-output-soft text-wf-cat-output",
    iconClassName: "text-wf-cat-output",
  },
];

export const WORKFLOW_NODE_DEFINITIONS: Record<WorkflowNodeType, WorkflowNodeDefinition> = {
  "product-input": {
    type: "product-input",
    label: "Product input",
    description: "Start the workflow with the pending products of a batch.",
    icon: Layers3,
    category: "trigger",
    hasInput: false,
    hasOutput: true,
    defaultConfig: { batchId: "", productId: "" },
    fields: [
      { kind: "source-select", name: "batchId", label: "Batch", source: "batches" },
      {
        kind: "product-select",
        name: "productId",
        label: "Product",
        description: "The product Listing content writes for.",
      },
    ],
  },
  "prompt-synthesis": {
    type: "prompt-synthesis",
    label: "Prompt synthesis",
    description: "Combine a design template and art style into a design prompt.",
    icon: TextCursorInput,
    category: "ai",
    hasInput: true,
    hasOutput: true,
    defaultConfig: { designTemplateId: "", stylePresetId: "", instructions: "" },
    fields: [
      {
        kind: "source-select",
        name: "designTemplateId",
        label: "Design template",
        source: "design-templates",
        description: "Not used for products with their own image prompt.",
      },
      {
        kind: "source-select",
        name: "stylePresetId",
        label: "Art style",
        source: "style-presets",
        optional: true,
        noneLabel: "No style",
        description:
          "Not used for products with their own image prompt: the prompt sets the style.",
      },
      {
        kind: "textarea",
        name: "instructions",
        label: "Extra instructions",
        placeholder: "Anything the prompt should always include or avoid.",
        description: "Added to every design prompt this step writes.",
        maxLength: 500,
      },
    ],
  },
  "design-image": {
    type: "design-image",
    label: "Design image",
    description: "Generate design variations for every product.",
    icon: ImageIcon,
    category: "ai",
    hasInput: true,
    hasOutput: true,
    // One design per product; more come from Regenerate on the product. `variants` stays 1 (older workflows saved more).
    defaultConfig: { imageProvider: "ideogram", variants: 1, aspectRatio: "1:1" },
    fields: [
      {
        kind: "select",
        name: "imageProvider",
        label: "Image model",
        display: "cards",
        options: [
          {
            value: "ideogram",
            label: "Ideogram 4.0",
            description:
              "About $0.03 per 2K image. Draws apparel designs on a transparent background. Needs an Ideogram key with credits.",
          },
          {
            value: "gemini",
            label: "Gemini (Nano Banana 2)",
            description:
              "About $0.067 per image. Fills in detail from short prompts; the white backdrop is cut out afterwards.",
          },
        ],
      },
      {
        kind: "select",
        name: "aspectRatio",
        label: "Aspect ratio",
        options: ASPECT_RATIO_OPTIONS,
        display: "ratios",
      },
    ],
  },
  "design-approval": {
    type: "design-approval",
    label: "Design approval",
    description: "Only approved designs get mock-ups.",
    icon: CheckCircle2,
    category: "review",
    hasInput: true,
    hasOutput: true,
    defaultConfig: { mode: "manual" },
    fields: [
      {
        kind: "select",
        name: "mode",
        label: "Approval mode",
        display: "cards",
        options: [
          {
            value: "manual",
            label: "Manual review",
            description: "The run pauses so you can approve or reject each design.",
          },
          {
            value: "auto",
            label: "Approve automatically",
            description: "Every generated design goes straight to the mock-ups.",
          },
        ],
      },
    ],
  },
  "apply-mockup": {
    type: "apply-mockup",
    label: "Apply mock-up",
    description: "Place approved designs onto product mock-up templates.",
    icon: Shirt,
    category: "ai",
    hasInput: true,
    hasOutput: true,
    // Colors are chosen per template in `templateColors`; a template without any is made in its own color.
    // (Workflows saved with the old shared `garmentColors` list lose it when they load.)
    // `templateBackgrounds` holds the background color of the templates that do not keep their photo's own.
    // `mockupIds` and `artworkGroupKey` are the video's choice among the finished mock-ups, made at Mockup Approval.
    // `mockupTarget` says what the mock-ups are for: "zip" (export only) or "printify" (one Printify template per
    // product type, in its Printify colors). A Push to Printify step after this node makes it "printify" whatever is stored.
    defaultConfig: {
      mockupTemplateIds: [],
      templateColors: {},
      templateBackgrounds: {},
      mockupTarget: "zip",
      mockupIds: [],
      artworkGroupKey: "",
      // Per product type, the model photo AI dresses in each design's main mock-up (one per design); none by default.
      modelPhotos: {},
    },
    fields: [
      {
        kind: "mockup-selection",
        name: "mockupTemplateIds",
        templateColorsName: "templateColors",
        templateBackgroundsName: "templateBackgrounds",
        templatePlacementsName: "templatePlacements",
        templateWrapsName: "templateWraps",
        targetName: "mockupTarget",
        label: "Mock-up templates",
      },
      { kind: "model-photo-selection", name: "modelPhotos", label: "Model photos (AI)" },
    ],
  },
  "approval-gate": {
    type: "approval-gate",
    label: "Mockup Approval",
    description: "Review each mockup at its current revision before rendering.",
    icon: CheckCircle2,
    category: "review",
    hasInput: true,
    hasOutput: true,
    defaultConfig: { mode: "manual" },
    fields: [
      {
        kind: "select",
        name: "mode",
        label: "Approval mode",
        display: "cards",
        options: [
          {
            value: "manual",
            label: "Manual review",
            description: "The video waits until you approve the mock-ups it may use.",
          },
          {
            value: "auto",
            label: "Approve automatically",
            description:
              "Every mock-up waiting for review is approved and the video starts. Rejected ones stay out; AI scenes start within the cost you confirmed on Run.",
          },
        ],
      },
    ],
  },
  "generate-video": {
    type: "generate-video",
    label: "Generate Video",
    description: "Build a video from scenes configured individually for AI or Standard motion.",
    icon: Film,
    category: "ai",
    hasInput: true,
    hasOutput: true,
    defaultConfig: {
      mode: "standard",
      aiVideoModelKey: "minimax_h3_lite",
      target: "etsy",
      template: "auto",
      templateVersion: 2,
      outputFormat: "square",
      durationSeconds: 5,
      assetSelection: "automatic",
      selectedMockupIds: [],
      sceneOrder: [],
      sceneMotionPresets: [],
      standardScenes: [],
      textOverlay: "",
      standardOptions: { motionPreset: "varied", crop: "safe", transition: "none" },
      fallbackToStandard: true,
      aiCharacterModelId: null,
      sharedMockupId: null,
      aiStudioMode: "direct",
      aiStudioLayout: "hanging_window",
      aiStudioSourceMockupId: null,
      aiStudioFrameId: null,
    },
    fields: [
      { kind: "video-formats", name: "outputFormat", label: "Output format" },
      {
        kind: "textarea",
        name: "textOverlay",
        label: "Text overlay",
        placeholder: "Optional short caption (120 characters)",
      },
      {
        kind: "select",
        name: "standardOptions.transition",
        label: "Transition",
        options: [
          { value: "none", label: "None" },
          { value: "fade", label: "Fade" },
          { value: "swipe", label: "Swipe" },
          { value: "zoom", label: "Zoom" },
          { value: "flash", label: "Flash" },
          { value: "whip_pan", label: "Whip pan" },
          { value: "blur", label: "Blur" },
        ],
      },
    ],
  },
  "review-video": {
    type: "review-video",
    label: "Review Video",
    description: "Approve the exact video version before export.",
    icon: CheckCircle2,
    category: "review",
    hasInput: true,
    hasOutput: true,
    defaultConfig: { mode: "manual" },
    fields: [
      {
        kind: "select",
        name: "mode",
        label: "Approval mode",
        display: "cards",
        options: [
          {
            value: "manual",
            label: "Manual review",
            description: "The run pauses so you can watch each video and approve or reject it before export.",
          },
          {
            value: "auto",
            label: "Approve automatically",
            description:
              "Every finished video is approved and exported. A video that fails one of Etsy's required checks still waits for you.",
          },
        ],
      },
    ],
  },
  "generate-listing": {
    type: "generate-listing",
    label: "Listing content",
    description: "Write the SEO title, 13 tags and description for each product.",
    icon: FileText,
    category: "ai",
    hasInput: true,
    hasOutput: true,
    defaultConfig: { model: "gemini-3.5-flash-lite", tone: "friendly", includeSeoScore: true },
    fields: [
      {
        kind: "select",
        name: "model",
        label: "Language model",
        options: [
          { value: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash Lite" },
          { value: "gemini-3.5-flash", label: "Gemini 3.5 Flash" },
        ],
      },
      {
        kind: "select",
        name: "tone",
        label: "Tone",
        options: [
          { value: "friendly", label: "Friendly" },
          { value: "professional", label: "Professional" },
          { value: "playful", label: "Playful" },
        ],
      },
      {
        kind: "switch",
        name: "includeSeoScore",
        label: "SEO score",
        description: "Score each listing from 0 to 100 with improvement tips.",
      },
    ],
  },
  "export-zip": {
    type: "export-zip",
    label: "Export ZIP",
    description: "Package the final assets into a ready-to-upload ZIP file.",
    icon: Archive,
    category: "output",
    hasInput: true,
    // Push to Printify or Publish to Etsy may follow the ZIP.
    hasOutput: true,
    // The video of every scene is always packaged. The final video is made (in the background) only when this is on.
    defaultConfig: { includeFinalVideo: true },
    fields: [
      {
        kind: "switch",
        name: "includeFinalVideo",
        label: "Render the final video",
        description:
          "Turn off for a faster export: the ZIP then has the video of each scene only, without the final video.",
      },
    ],
  },
  "publish-etsy": {
    type: "publish-etsy",
    label: "Publish to Etsy",
    description: "Create an Etsy draft listing. A digital download delivers the approved designs.",
    icon: Store,
    category: "output",
    hasInput: true,
    hasOutput: false,
    defaultConfig: {
      listingType: "download",
      price: null,
      quantity: 999,
      taxonomyId: null,
      taxonomyPath: null,
      whoMade: "i_did",
      whenMade: "made_to_order",
      shippingProfileId: null,
      includeVideo: true,
      madeBy: null,
      productionPartnerIds: [],
    },
    fields: [],
  },
  "publish-printify": {
    type: "publish-printify",
    label: "Push to Printify",
    description: "Create the product on Printify, which publishes it to Etsy and prints each order.",
    icon: ShoppingBag,
    category: "output",
    hasInput: true,
    hasOutput: true,
    defaultConfig: {
      blueprintId: null,
      blueprintTitle: null,
      printProviderId: null,
      printProviderTitle: null,
      colors: [],
      sizes: [],
      targetProfit: 10,
      designId: null,
      publishToEtsy: true,
      addMockups: true,
    },
    fields: [],
  },
  "publish-instagram": {
    type: "publish-instagram",
    label: "Push to Instagram",
    description: "Push approved media to Instagram. Add the system-user token before running.",
    icon: Send,
    category: "output",
    hasInput: true,
    hasOutput: false,
    defaultConfig: { caption: null, includeVideo: true },
    fields: [
      { kind: "textarea", name: "caption", label: "Caption", placeholder: "Write an Instagram caption…", maxLength: 2200 },
      { kind: "switch", name: "includeVideo", label: "Include video", description: "Use the approved final video when one is available." },
    ],
  },
};

export const DEFAULT_WORKFLOW_POSITIONS: Record<string, WorkflowPosition> = {
  input: { x: -237, y: 20 },
  prompt: { x: -235, y: 275 },
  design: { x: -259, y: 561 },
  "design-approval": { x: -237, y: 781 },
  mockup: { x: -261, y: 987 },
  approval: { x: -237, y: 1148 },
  printify: { x: -565, y: 1332 },
  listing: { x: 178, y: 1346 },
  video: { x: -261, y: 1485 },
  review: { x: -238, y: 1852 },
};

export const PREVIOUS_DEFAULT_REVIEW_POSITION: WorkflowPosition = { x: -238, y: 1752 };

const pipelineNode = (id: string, type: WorkflowNodeType, position: WorkflowPosition) => ({
  id,
  type,
  label: WORKFLOW_NODE_DEFINITIONS[type].label,
  position,
  config: { ...WORKFLOW_NODE_DEFINITIONS[type].defaultConfig },
});

export const DEFAULT_WORKFLOW_DEFINITION: WorkflowDefinition = {
  version: 2,
  nodes: [
    pipelineNode("input", "product-input", DEFAULT_WORKFLOW_POSITIONS.input),
    pipelineNode("prompt", "prompt-synthesis", DEFAULT_WORKFLOW_POSITIONS.prompt),
    pipelineNode("design", "design-image", DEFAULT_WORKFLOW_POSITIONS.design),
    pipelineNode(
      "design-approval",
      "design-approval",
      DEFAULT_WORKFLOW_POSITIONS["design-approval"]
    ),
    pipelineNode("mockup", "apply-mockup", DEFAULT_WORKFLOW_POSITIONS.mockup),
    pipelineNode("approval", "approval-gate", DEFAULT_WORKFLOW_POSITIONS.approval),
    pipelineNode("printify", "publish-printify", DEFAULT_WORKFLOW_POSITIONS.printify),
    pipelineNode("listing", "generate-listing", DEFAULT_WORKFLOW_POSITIONS.listing),
    pipelineNode("video", "generate-video", DEFAULT_WORKFLOW_POSITIONS.video),
    pipelineNode("review", "review-video", DEFAULT_WORKFLOW_POSITIONS.review),
  ],
  edges: [
    { id: "input-prompt", source: "input", target: "prompt" },
    { id: "prompt-design", source: "prompt", target: "design" },
    { id: "design-design-approval", source: "design", target: "design-approval" },
    { id: "design-approval-mockup", source: "design-approval", target: "mockup" },
    { id: "mockup-approval", source: "mockup", target: "approval" },
    { id: "approval-printify", source: "approval", target: "printify" },
    { id: "approval-listing", source: "approval", target: "listing" },
    { id: "approval-video", source: "approval", target: "video" },
    { id: "video-review", source: "video", target: "review" },
  ],
  viewport: { x: 460.9999242059803, y: 117.59925212607487, zoom: 0.5030537553609876 },
};

export const LEGACY_EXPORT_WORKFLOW_DEFINITION: WorkflowDefinition = {
  version: 2,
  nodes: [
    ...DEFAULT_WORKFLOW_DEFINITION.nodes
      .filter(({ id }) => id !== "printify" && id !== "listing")
      .map((node) => node.id === "review" ? { ...node, position: PREVIOUS_DEFAULT_REVIEW_POSITION } : node),
    pipelineNode("export", "export-zip", { x: -238, y: 2019 }),
  ],
  edges: [
    ...DEFAULT_WORKFLOW_DEFINITION.edges.filter(({ target }) => target !== "printify" && target !== "listing"),
    { id: "review-export", source: "review", target: "export" },
  ],
  viewport: { x: 0, y: 0, zoom: 1 },
};

export const STARTER_WORKFLOW_DEFINITION: WorkflowDefinition = {
  version: 2,
  nodes: [pipelineNode("input", "product-input", { x: 0, y: 0 })],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
};
