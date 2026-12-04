import { describe, expect, it } from "vitest";

import {
  DEFAULT_WORKFLOW_DEFINITION,
  DEFAULT_WORKFLOW_NAME,
  DEFAULT_WORKFLOW_POSITIONS,
  LEGACY_EXPORT_WORKFLOW_DEFINITION,
  PREVIOUS_DEFAULT_REVIEW_POSITION,
  WORKFLOW_NODE_DEFINITIONS,
} from "@/constants/workflow";
import {
  createWorkflowNode,
  effectiveMockupTarget,
  getConnectableNodeIds,
  getConnectionIssue,
  getCopyName,
  getExecutionOrder,
  hasPrintifyDownstream,
  isConnectionAllowed,
  resolveActiveWorkflowId,
  sortWorkflowSummaries,
  toWorkflowDefinition,
  toWorkflowEdges,
  toWorkflowNodes,
  toWorkflowSummary,
  uniqueNodeLabel,
  upgradeDefaultWorkflow,
  validateWorkflow,
  withUniqueLabels,
} from "@/helpers/workflow-graph";
import { supportsBatchVideos } from "@/helpers/workflow-run";
import {
  buildWorkflowDetail,
  buildWorkflowEdge,
  buildWorkflowNode,
  buildWorkflowSummary,
} from "@/test/factories";
import type { WorkflowDefinition, WorkflowNodeConfig, WorkflowNodeType } from "@/types/workflow";
import type { Connection, Viewport } from "@xyflow/react";

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const nodeTypes = Object.values(WORKFLOW_NODE_DEFINITIONS).map((definition) => definition.type);

const VIDEO_PRODUCT_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

const VALID_CONFIGS: Record<WorkflowNodeType, WorkflowNodeConfig> = {
  "product-input": { batchId: "batch-1", productId: VIDEO_PRODUCT_ID },
  "prompt-synthesis": {
    designTemplateId: "template-1",
    stylePresetId: "preset-1",
    instructions: "",
  },
  "design-image": { imageProvider: "gemini", variants: 2, aspectRatio: "1:1" },
  "design-approval": { mode: "manual" },
  "approval-gate": { mode: "manual" },
  "apply-mockup": {
    mockupTemplateIds: ["mockup-1"],
    templateColors: {},
    templateBackgrounds: {},
    mockupIds: [],
    artworkGroupKey: "",
  },
  "generate-video": {
    mode: "standard",
    target: "etsy",
    template: "auto",
    durationSeconds: 12,
    assetSelection: "automatic",
    selectedMockupIds: [],
    sceneOrder: [],
    textOverlay: "",
    standardOptions: { motionPreset: "varied", crop: "safe", transition: "fade" },
    fallbackToStandard: true,
    aiScenes: [{ mode: "standard", mockupId: null, templateCode: "cinematic_product_showcase", durationSeconds: 12, framing: "medium", cameraAngle: "three_quarter", cameraMovement: "push_in", subjectMotion: "none", motionIntensity: "subtle", lighting: "soft_studio", extraInstructions: null, rightsConfirmed: false }],
  },
  "review-video": { mode: "manual" },
  "generate-listing": { model: "gpt-4o", tone: "friendly", includeSeoScore: true },
  "export-zip": {},
  "publish-etsy": { listingType: "download", price: 4.99, quantity: 999, taxonomyId: 2078, taxonomyPath: "Digital", whoMade: "i_did", whenMade: "made_to_order", shippingProfileId: null, includeVideo: true },
  "publish-printify": { blueprintId: 145, blueprintTitle: "Tee", printProviderId: 99, printProviderTitle: "Monster Digital", colors: ["White"], sizes: ["M"], targetProfit: 10, designId: null, publishToEtsy: true, addMockups: true },
};

const INVALID_CONFIGS: Array<[WorkflowNodeType, WorkflowNodeConfig, string]> = [
  [
    "product-input",
    { batchId: "", productId: "" },
    "Product input: Choose the batch that feeds this workflow.",
  ],
  [
    "prompt-synthesis",
    { designTemplateId: "", stylePresetId: "", instructions: "" },
    "Prompt synthesis: Choose a design template.",
  ],
  [
    "prompt-synthesis",
    { designTemplateId: "template-1", stylePresetId: "preset-1", instructions: "x".repeat(501) },
    "Prompt synthesis: Keep instructions under 500 characters.",
  ],
  ["design-image", { imageProvider: "gemini", variants: 2 }, "Design image: Choose an aspect ratio."],
  [
    "design-image",
    { imageProvider: "gemini", variants: 9, aspectRatio: "1:1" },
    "Design image: The number of variants cannot exceed 4.",
  ],
  [
    "design-image",
    { imageProvider: "gemini", variants: 2.5, aspectRatio: "1:1" },
    "Design image: The number of variants must be a whole number.",
  ],
  [
    "design-image",
    { imageProvider: "gemini", variants: "2", aspectRatio: "1:1" },
    "Design image: Enter the number of variants.",
  ],
  [
    "design-approval",
    { mode: "unreviewed" },
    "Design approval: Choose how designs are approved.",
  ],
  ["approval-gate", { mode: "unreviewed" }, "Mockup Approval: Choose how mock-ups are approved."],
  [
    "apply-mockup",
    {
      mockupTemplateIds: ["a", "b", "c", "d", "e", "f"],
      templateColors: {},
      templateBackgrounds: {},
      mockupIds: [],
      artworkGroupKey: "",
    },
    "Apply mock-up: Choose up to 5 mock-up templates.",
  ],
  [
    "generate-video",
    {
      mode: "standard",
      target: "etsy",
      template: "auto",
      durationSeconds: 0,
      assetSelection: "automatic",
      selectedMockupIds: [],
      sceneOrder: [],
      textOverlay: "",
      standardOptions: { motionPreset: "varied", crop: "safe", transition: "fade" },
      fallbackToStandard: true,
    },
    "Generate Video: The video duration must be at least 5.",
  ],
  [
    "generate-listing",
    { model: "gpt-4o", tone: "friendly", includeSeoScore: "yes" },
    "Listing content: Invalid input: expected boolean, received string",
  ],
  [
    "publish-etsy",
    { listingType: "download", price: null, quantity: 999, taxonomyId: null, taxonomyPath: null, whoMade: "i_did", whenMade: "made_to_order", shippingProfileId: null, includeVideo: true },
    "Publish to Etsy: Set a price.",
  ],
  [
    "publish-printify",
    { source: "manual", blueprintId: null, blueprintTitle: null, printProviderId: null, printProviderTitle: null, colors: [], sizes: [], targetProfit: 10, designId: null, publishToEtsy: true, addMockups: true },
    "Push to Printify: Choose a product type.",
  ],
];

const node = (id: string) => buildWorkflowNode({ id });

const edge = (source: string, target: string) =>
  buildWorkflowEdge({ id: `${source}->${target}`, source, target });

const typedNode = (id: string, type: WorkflowNodeType, config: WorkflowNodeConfig) =>
  buildWorkflowNode({
    id,
    data: { type, label: WORKFLOW_NODE_DEFINITIONS[type].label, config, status: "idle" },
  });

const PIPELINE: Array<[string, WorkflowNodeType]> = [
  ["input", "product-input"],
  ["mockup", "apply-mockup"],
  ["approval", "approval-gate"],
  ["video", "generate-video"],
  ["review", "review-video"],
  ["export", "export-zip"],
];

const PIPELINE_EDGES: Array<[string, string]> = [
  ["input", "mockup"],
  ["mockup", "approval"],
  ["approval", "video"],
  ["video", "review"],
  ["review", "export"],
];

const pipelineNodes = () => PIPELINE.map(([id, type]) => typedNode(id, type, VALID_CONFIGS[type]));

const pipelineEdges = () => PIPELINE_EDGES.map(([source, target]) => edge(source, target));

const connection = (source: string, target: string): Connection => ({
  source,
  target,
  sourceHandle: null,
  targetHandle: null,
});

const VIEWPORT: Viewport = { x: -120, y: 40, zoom: 0.75 };

describe("getExecutionOrder", () => {
  it("returns nodes in dependency order", () => {
    const nodes = [node("c"), node("a"), node("b")];
    const edges = [edge("a", "b"), edge("b", "c")];

    expect(getExecutionOrder(nodes, edges)).toEqual(["a", "b", "c"]);
  });

  it("starts each independent component from its own root", () => {
    const nodes = ["a", "b", "x", "y"].map(node);
    const edges = [edge("a", "b"), edge("x", "y")];

    expect(getExecutionOrder(nodes, edges)).toEqual(["a", "x", "b", "y"]);
  });

  it("runs every branch before the node that joins them", () => {
    const nodes = ["a", "b", "c", "d"].map(node);
    const edges = [edge("a", "b"), edge("a", "c"), edge("b", "d"), edge("c", "d")];

    expect(getExecutionOrder(nodes, edges)).toEqual(["a", "b", "c", "d"]);
  });

  it("returns every node when there are no edges", () => {
    const nodes = [node("a"), node("b")];

    expect(getExecutionOrder(nodes, [])).toEqual(["a", "b"]);
  });
});

describe("isConnectionAllowed", () => {
  it("rejects a connection with an empty endpoint", () => {
    expect(isConnectionAllowed(connection("", "b"), [])).toBe(false);
  });

  it("rejects a self connection", () => {
    expect(isConnectionAllowed(connection("a", "a"), [])).toBe(false);
  });

  it("rejects a duplicate edge", () => {
    expect(isConnectionAllowed(connection("a", "b"), [edge("a", "b")])).toBe(false);
  });

  it("rejects a connection that would create a cycle", () => {
    const edges = [edge("a", "b"), edge("b", "c")];

    expect(isConnectionAllowed(connection("c", "a"), edges)).toBe(false);
  });

  it("accepts a new forward connection", () => {
    expect(isConnectionAllowed(connection("a", "b"), [edge("b", "c")])).toBe(true);
  });

  it("rejects an existing WorkflowEdge reused as a connection", () => {
    const existing = edge("a", "b");

    expect(isConnectionAllowed(existing, [existing])).toBe(false);
  });
});

describe("getConnectableNodeIds", () => {
  const pipeline = toWorkflowNodes(LEGACY_EXPORT_WORKFLOW_DEFINITION);

  it("lists the next step when dragging from an output", () => {
    expect(getConnectableNodeIds("input", "source", pipeline, [])).toEqual(["prompt"]);
  });

  it("lists the previous step when dragging from an input", () => {
    expect(getConnectableNodeIds("design", "target", pipeline, [])).toEqual(["prompt"]);
  });

  it("is empty when dragging from an output of a node that has none", () => {
    expect(getConnectableNodeIds("export", "source", pipeline, [])).toEqual([]);
  });

  it("is empty when the next step is already connected", () => {
    const connected = [buildWorkflowEdge({ id: "input-prompt", source: "input", target: "prompt" })];

    expect(getConnectableNodeIds("input", "source", pipeline, connected)).toEqual([]);
  });

  it("is empty for an unknown node", () => {
    expect(getConnectableNodeIds("missing", "source", pipeline, [])).toEqual([]);
  });
});

describe("getConnectionIssue", () => {
  it("explains an empty endpoint", () => {
    expect(getConnectionIssue(connection("", "b"), [])).toBe("Drop the connection on another node.");
  });

  it("explains a self connection", () => {
    expect(getConnectionIssue(connection("a", "a"), [])).toBe("A node cannot connect to itself.");
  });

  it("explains a duplicate edge", () => {
    expect(getConnectionIssue(connection("a", "b"), [edge("a", "b")])).toBe("These nodes are already connected.");
  });

  it("explains a cycle", () => {
    const edges = [edge("a", "b"), edge("b", "c")];

    expect(getConnectionIssue(connection("c", "a"), edges)).toBe(
      "That connection would create a loop. Workflows run in one direction."
    );
  });

  it("points to the next pipeline step when a connection skips ahead", () => {
    expect(getConnectionIssue(connection("input", "approval"), [], pipelineNodes())).toBe(
      "Steps run in order. Connect Product input to Apply mock-up next."
    );
  });

  describe("Push to Printify", () => {
    const withPrintify = () => [...pipelineNodes(), typedNode("printify", "publish-printify", VALID_CONFIGS["publish-printify"])];

    it.each(["mockup", "approval"])("may follow %s", (source) => {
      expect(getConnectionIssue(connection(source, "printify"), pipelineEdges(), withPrintify())).toBeNull();
    });

    it.each(["input", "video", "review", "export"])("may not follow %s: it publishes the design and mock-ups, not the video", (source) => {
      expect(getConnectionIssue(connection(source, "printify"), pipelineEdges(), withPrintify())).toContain("after Apply mock-up or Mockup Approval");
    });

    it("follows one step only", () => {
      const edges = [...pipelineEdges(), edge("approval", "printify")];

      expect(getConnectionIssue(connection("mockup", "printify"), edges, withPrintify())).toBe("Push to Printify already follows a step.");
    });

    it("ends its branch", () => {
      const nodes = [...withPrintify(), typedNode("etsy", "publish-etsy", VALID_CONFIGS["publish-etsy"])];

      expect(getConnectionIssue(connection("printify", "etsy"), pipelineEdges(), nodes)).toContain("ends its branch");
    });

    it("is not a step the line has to go through", () => {
      const nodes = [...withPrintify(), typedNode("etsy", "publish-etsy", VALID_CONFIGS["publish-etsy"])];

      expect(getConnectionIssue(connection("export", "etsy"), pipelineEdges(), nodes)).toBeNull();
    });
  });

  it("accepts the next pipeline step", () => {
    expect(getConnectionIssue(connection("input", "mockup"), [], pipelineNodes())).toBeNull();
  });

  it("explains that the last pipeline step has no next node", () => {
    expect(getConnectionIssue(connection("export", "input"), [], pipelineNodes())).toBe(
      "Export ZIP is the last step in the workflow, so it has no next node."
    );
  });
});

describe("getCopyName", () => {
  it("appends copy when the base name is free", () => {
    expect(getCopyName("Winter drop", [])).toBe("Winter drop copy");
  });

  it("matches existing names case-insensitively", () => {
    expect(getCopyName("Winter drop", ["winter drop copy"])).toBe("Winter drop copy 2");
  });

  it("skips already taken indexes", () => {
    expect(getCopyName("Winter drop", ["Winter drop copy", "Winter drop copy 2"])).toBe(
      "Winter drop copy 3"
    );
  });
});

describe("sortWorkflowSummaries", () => {
  it("orders by most recently updated first without mutating the input", () => {
    const workflows = [
      buildWorkflowSummary({ id: "old", updatedAt: "2026-01-01T00:00:00Z" }),
      buildWorkflowSummary({ id: "new", updatedAt: "2026-02-01T00:00:00Z" }),
    ];

    expect(sortWorkflowSummaries(workflows).map((item) => item.id)).toEqual(["new", "old"]);
    expect(workflows.map((item) => item.id)).toEqual(["old", "new"]);
  });
});

describe("resolveActiveWorkflowId", () => {
  const workflows = [
    buildWorkflowSummary({ id: "old", updatedAt: "2026-01-01T00:00:00Z" }),
    buildWorkflowSummary({ id: "new", updatedAt: "2026-02-01T00:00:00Z" }),
  ];

  it("keeps the requested id when it exists", () => {
    expect(resolveActiveWorkflowId(workflows, "old")).toBe("old");
  });

  it("falls back to the most recently updated workflow", () => {
    expect(resolveActiveWorkflowId(workflows, "missing")).toBe("new");
  });

  it("returns null when there are no workflows", () => {
    expect(resolveActiveWorkflowId([], "missing")).toBeNull();
  });

  it("falls back to the most recently updated workflow for a null requested id", () => {
    expect(resolveActiveWorkflowId(workflows, null)).toBe("new");
  });
});

describe("validateWorkflow", () => {
  it("reports no issue for a complete and connected pipeline", () => {
    expect(validateWorkflow(pipelineNodes(), pipelineEdges())).toEqual([]);
  });

  it("needs no product for Standard scenes: every design chosen at Mockup Approval gets a video", () => {
    const nodes = pipelineNodes().map((item) =>
      item.data.type === "product-input" ? { ...item, data: { ...item.data, config: { batchId: "batch-1", productId: "" } } } : item
    );
    expect(validateWorkflow(nodes, pipelineEdges()).filter((issue) => issue.id.startsWith("video-product"))).toEqual([]);
  });

  it("needs no product for AI scenes either: each chosen design gets its own AI video", () => {
    const nodes = pipelineNodes().map((item) =>
      item.data.type === "product-input"
        ? { ...item, data: { ...item.data, config: { batchId: "batch-1", productId: "" } } }
        : item.data.type === "generate-video"
          ? { ...item, data: { ...item.data, config: { ...item.data.config, mode: "ai_shot", aiScenes: [{ mode: "ai" }] } } }
          : item
    );
    expect(validateWorkflow(nodes, pipelineEdges()).filter((issue) => issue.id.startsWith("video-product"))).toEqual([]);
  });

  it("needs the product when the settings make one product's video", () => {
    const nodes = pipelineNodes().map((item) =>
      item.data.type === "product-input"
        ? { ...item, data: { ...item.data, config: { batchId: "batch-1", productId: "" } } }
        : item.data.type === "generate-video"
          ? { ...item, data: { ...item.data, config: { ...item.data.config, mode: "ai_shot", aiScenes: [] } } }
          : item
    );
    expect(validateWorkflow(nodes, pipelineEdges()).map((issue) => issue.id)).toContain("video-product-input");
  });

  it.each(["approval", "mockup"])("lets Push to Printify branch off %s while the video goes on", (source) => {
    const nodes = [...pipelineNodes(), typedNode("printify", "publish-printify", VALID_CONFIGS["publish-printify"])];

    expect(validateWorkflow(nodes, [...pipelineEdges(), edge(source, "printify")])).toEqual([]);
  });

  // Printify takes the design and its mock-ups, not the video.
  it.each(["review", "export"])("says Push to Printify cannot follow %s", (source) => {
    const nodes = [...pipelineNodes(), typedNode("printify", "publish-printify", VALID_CONFIGS["publish-printify"])];

    expect(validateWorkflow(nodes, [...pipelineEdges(), edge(source, "printify")]).map((issue) => issue.id)).toContain("printify-source-printify");
  });

  it("lets Publish to Etsy follow Review Video without Export ZIP, with Push to Printify off Mockup Approval", () => {
    const nodes = [
      ...pipelineNodes().filter((item) => item.data.type !== "export-zip"),
      typedNode("printify", "publish-printify", VALID_CONFIGS["publish-printify"]),
      typedNode("etsy", "publish-etsy", VALID_CONFIGS["publish-etsy"]),
    ];
    const edges = [...pipelineEdges().filter((item) => item.target !== "export"), edge("approval", "printify"), edge("review", "etsy")];

    expect(validateWorkflow(nodes, edges)).toEqual([]);
  });

  it("accepts Export ZIP once at most", () => {
    const nodes = [...pipelineNodes(), typedNode("export-2", "export-zip", VALID_CONFIGS["export-zip"])];

    expect(validateWorkflow(nodes, [...pipelineEdges(), edge("export", "export-2")]).map((issue) => issue.id)).toContain("mvp-pipeline");
  });

  describe("publishing without a video", () => {
    const publishNodes = (productId = VIDEO_PRODUCT_ID) => [
      typedNode("input", "product-input", { batchId: "batch-1", productId }),
      typedNode("mockup", "apply-mockup", VALID_CONFIGS["apply-mockup"]),
      typedNode("approval", "approval-gate", VALID_CONFIGS["approval-gate"]),
      typedNode("printify", "publish-printify", VALID_CONFIGS["publish-printify"]),
    ];
    const publishEdges = () => [edge("input", "mockup"), edge("mockup", "approval"), edge("approval", "printify")];

    it("lets Push to Printify follow Mockup Approval directly", () => {
      expect(validateWorkflow(publishNodes(), publishEdges())).toEqual([]);
    });

    it("says Export ZIP needs the video", () => {
      const nodes = [...publishNodes(), typedNode("export", "export-zip", VALID_CONFIGS["export-zip"])];
      const edges = [edge("input", "mockup"), edge("mockup", "approval"), edge("approval", "export"), edge("export", "printify")];

      expect(validateWorkflow(nodes, edges)).toContainEqual({
        id: "publish-needs-video-export",
        nodeId: "export",
        message: "Export ZIP needs Generate Video. Remove it to publish without a video.",
      });
    });

    it("needs Mockup Approval before publishing", () => {
      const nodes = publishNodes().filter((item) => item.data.type !== "approval-gate");

      expect(validateWorkflow(nodes, [edge("input", "mockup"), edge("mockup", "printify")]).map((issue) => issue.id)).toContain("publish-pipeline");
    });

    it("needs no product chosen beforehand: each design approved at Mockup Approval is published", () => {
      expect(validateWorkflow(publishNodes(""), publishEdges())).toEqual([]);
    });
  });

  it.each(nodeTypes)("accepts a valid %s config", (type) => {
    const issues = validateWorkflow([typedNode("n1", type, VALID_CONFIGS[type])], []);

    expect(issues.filter((issue) => issue.id.startsWith("config-"))).toEqual([]);
  });

  it.each(INVALID_CONFIGS)(
    "reports the zod message for an invalid %s config",
    (type, config, message) => {
      const issues = validateWorkflow([typedNode("n1", type, config)], []);

      expect(issues.filter((issue) => issue.id === "config-n1")).toEqual([
        { id: "config-n1", nodeId: "n1", message },
      ]);
    }
  );

  it("reports both a missing input and a missing output for an empty workflow", () => {
    expect(validateWorkflow([], [])).toEqual([
      {
        id: "missing-input",
        nodeId: null,
        message: "Add a Product input node to start the workflow.",
      },
      {
        id: "missing-output",
        nodeId: null,
        message: "Add at least one output step such as Export ZIP.",
      },
    ]);
  });

  it("reports a missing output when every node is an intermediate step", () => {
    expect(
      validateWorkflow([typedNode("input", "product-input", VALID_CONFIGS["product-input"])], [])
    ).toEqual([
      {
        id: "missing-output",
        nodeId: null,
        message: "Add at least one output step such as Export ZIP.",
      },
    ]);
  });

  it("reports the second product input", () => {
    const nodes = [
      typedNode("input-1", "product-input", VALID_CONFIGS["product-input"]),
      typedNode("input-2", "product-input", VALID_CONFIGS["product-input"]),
      typedNode("export", "export-zip", VALID_CONFIGS["export-zip"]),
    ];
    const issues = validateWorkflow(nodes, [edge("input-1", "export")]);

    expect(issues.filter((issue) => issue.id === "extra-input-input-2")).toEqual([
      {
        id: "extra-input-input-2",
        nodeId: "input-2",
        message: "A workflow can only have one Product input.",
      },
    ]);
  });

  it("reports a node that is not connected to the product input", () => {
    const nodes = [
      typedNode("input", "product-input", VALID_CONFIGS["product-input"]),
      typedNode("export", "export-zip", VALID_CONFIGS["export-zip"]),
    ];

    expect(validateWorkflow(nodes, [])).toEqual([
      {
        id: "unreachable-export",
        nodeId: "export",
        message: "Export ZIP is not connected to the Product input.",
      },
    ]);
  });

  it("does not report unreachable nodes when there is no product input", () => {
    const issues = validateWorkflow(
      [typedNode("export", "export-zip", VALID_CONFIGS["export-zip"])],
      []
    );

    expect(issues.map((issue) => issue.id)).toEqual(["missing-input"]);
  });

  it("requires an upstream approval gate for generate-video", () => {
    const nodes = [
      typedNode("input", "product-input", VALID_CONFIGS["product-input"]),
      typedNode("export", "export-zip", VALID_CONFIGS["export-zip"]),
      typedNode("target", "generate-video", VALID_CONFIGS["generate-video"]),
    ];
    const issues = validateWorkflow(nodes, [edge("input", "target"), edge("target", "export")]);

    expect(issues.filter((issue) => issue.id === "approval-target")).toEqual([
      {
        id: "approval-target",
        nodeId: "target",
        message: `${WORKFLOW_NODE_DEFINITIONS["generate-video"].label} needs a Mockup Approval step before it.`,
      },
    ]);
  });

  it("does not require an approval gate for generate-listing", () => {
    const nodes = [
      typedNode("input", "product-input", VALID_CONFIGS["product-input"]),
      typedNode("export", "export-zip", VALID_CONFIGS["export-zip"]),
      typedNode("target", "generate-listing", VALID_CONFIGS["generate-listing"]),
    ];
    const issues = validateWorkflow(nodes, [edge("input", "target"), edge("target", "export")]);

    expect(issues.filter((issue) => issue.id === "approval-target")).toEqual([]);
  });

  it("accepts the approval gate of the video pipeline", () => {
    expect(validateWorkflow(pipelineNodes(), pipelineEdges())).toEqual([]);
  });

  it("does not treat an approval gate downstream as an upstream gate", () => {
    const nodes = [
      typedNode("input", "product-input", VALID_CONFIGS["product-input"]),
      typedNode("target", "generate-video", VALID_CONFIGS["generate-video"]),
      typedNode("gate", "approval-gate", VALID_CONFIGS["approval-gate"]),
      typedNode("export", "export-zip", VALID_CONFIGS["export-zip"]),
    ];
    const edges = [edge("input", "target"), edge("target", "gate"), edge("gate", "export")];

    expect(validateWorkflow(nodes, edges).map((issue) => issue.id)).toContain("approval-target");
  });

  it("reports every failing rule for one node at once", () => {
    const nodes = [
      typedNode("input", "product-input", VALID_CONFIGS["product-input"]),
      typedNode("target", "generate-video", { template: "slideshow", durationSeconds: 1 }),
    ];

    expect(validateWorkflow(nodes, []).map((issue) => issue.id)).toEqual(
      expect.arrayContaining(["missing-output", "unreachable-target", "config-target", "approval-target"])
    );
  });
});

describe("uniqueNodeLabel", () => {
  it("keeps a free name as it is", () => {
    expect(uniqueNodeLabel("Design image", ["Product input"])).toBe("Design image");
  });

  it("adds the first free number to a used name, ignoring case and spaces", () => {
    expect(uniqueNodeLabel("Design image", [" design IMAGE ", "Design image 1"])).toBe("Design image 2");
  });

  it("reuses a number that became free", () => {
    expect(uniqueNodeLabel("Design image", ["Design image", "Design image 2"])).toBe("Design image 1");
  });
});

describe("withUniqueLabels", () => {
  it("names each added node after its step type, numbering repeats", () => {
    const existing = [createWorkflowNode("design-image", { x: 0, y: 0 })];
    const added = [createWorkflowNode("design-image", { x: 0, y: 0 }), createWorkflowNode("design-image", { x: 0, y: 0 })];

    expect(withUniqueLabels(added, existing).map((node) => node.data.label)).toEqual(["Design image 1", "Design image 2"]);
  });

  it("does not mutate the nodes it is given", () => {
    const added = [createWorkflowNode("design-image", { x: 0, y: 0 })];

    withUniqueLabels(added, [createWorkflowNode("design-image", { x: 0, y: 0 })]);

    expect(added[0]?.data.label).toBe("Design image");
  });
});

describe("createWorkflowNode", () => {
  it.each(nodeTypes)("builds a %s node from its definition", (type) => {
    const created = createWorkflowNode(type, { x: 12, y: -34 });

    expect(created).toEqual({
      id: created.id,
      type: "workflow",
      position: { x: 12, y: -34 },
      data: {
        type,
        label: WORKFLOW_NODE_DEFINITIONS[type].label,
        config: WORKFLOW_NODE_DEFINITIONS[type].defaultConfig,
        status: "idle",
      },
    });
  });

  it.each(nodeTypes)("gives every %s node a fresh v4 uuid", (type) => {
    const ids = Array.from({ length: 25 }, () => createWorkflowNode(type, { x: 0, y: 0 }).id);

    expect(new Set(ids).size).toBe(25);
    ids.forEach((id) => expect(id).toMatch(UUID_V4_PATTERN));
  });

  it("copies the default config instead of sharing the definition object", () => {
    const created = createWorkflowNode("design-image", { x: 0, y: 0 });
    const definitionConfig = WORKFLOW_NODE_DEFINITIONS["design-image"].defaultConfig;

    expect(created.data.config).toEqual(definitionConfig);
    expect(created.data.config).not.toBe(definitionConfig);
  });

  it("keeps the position it was given", () => {
    const position = { x: -5.5, y: 900.25 };

    expect(createWorkflowNode("export-zip", position).position).toEqual(position);
  });
});

describe("toWorkflowNodes", () => {
  it("keeps a saved AI scene list, so the workflow still makes a video per design after a reload and a save", () => {
    const aiScenes = [{ mode: "ai", templateCode: "lifestyle_in_use", durationSeconds: 5 }];
    const nodes = toWorkflowNodes({
      version: 2,
      nodes: [{ id: "video", type: "generate-video", label: "Generate Video", position: { x: 0, y: 0 }, config: { mode: "ai_shot", aiScenes } }],
      edges: [],
      viewport: { x: 0, y: 0, zoom: 1 },
    });

    expect(nodes[0]!.data.config.aiScenes).toEqual(aiScenes);
    expect(supportsBatchVideos(nodes)).toBe(true);
    expect(toWorkflowDefinition(nodes, [], { x: 0, y: 0, zoom: 1 }).nodes[0]!.config.aiScenes).toEqual(aiScenes);
  });

  const definition: WorkflowDefinition = {
    version: 2,
    nodes: [
      {
        id: "design",
        type: "design-image",
        label: "Design image",
        position: { x: 1, y: 2 },
        config: { variants: 4, aspectRatio: "1:1", stray: "dropped" },
      },
      {
        id: "input",
        type: "product-input",
        label: "Product input",
        position: { x: 3, y: 4 },
        config: { batchId: "batch-1" },
      },
    ],
    edges: [{ id: "input->design", source: "input", target: "design" }],
    viewport: { x: 0, y: 0, zoom: 1 },
  };

  it("maps definition nodes to xyflow nodes and normalizes their config", () => {
    expect(toWorkflowNodes(definition)).toEqual([
      {
        id: "design",
        type: "workflow",
        position: { x: 1, y: 2 },
        data: {
          type: "design-image",
          label: "Design image",
          // Design image makes one design per product, whatever an older workflow saved.
          config: { imageProvider: "ideogram", variants: 1, aspectRatio: "1:1" },
          status: "idle",
        },
      },
      {
        id: "input",
        type: "workflow",
        position: { x: 3, y: 4 },
        data: {
          type: "product-input",
          label: "Product input",
          config: { batchId: "batch-1", productId: "" },
          status: "idle",
        },
      },
    ]);
  });

  it("ignores the edges and the viewport of the definition", () => {
    expect(toWorkflowNodes(definition)).toHaveLength(2);
    expect(toWorkflowNodes({ ...definition, nodes: [] })).toEqual([]);
  });

  it("keeps the definition order", () => {
    expect(toWorkflowNodes(definition).map((item) => item.id)).toEqual(["design", "input"]);
  });
});

describe("toWorkflowEdges", () => {
  it("maps definition edges to workflow edges", () => {
    expect(
      toWorkflowEdges({
        version: 2,
        nodes: [],
        edges: [
          { id: "a->b", source: "a", target: "b" },
          { id: "b->c", source: "b", target: "c" },
        ],
        viewport: { x: 0, y: 0, zoom: 1 },
      })
    ).toEqual([
      { id: "a->b", source: "a", target: "b" },
      { id: "b->c", source: "b", target: "c" },
    ]);
  });

  it("returns an empty array when the definition has no edges", () => {
    expect(
      toWorkflowEdges({ version: 2, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } })
    ).toEqual([]);
  });
});

describe("toWorkflowDefinition", () => {
  it("rounds every node position and keeps the viewport", () => {
    const nodes = [
      buildWorkflowNode({ id: "input", position: { x: 10.4, y: -0.5 } }),
      buildWorkflowNode({ id: "export", position: { x: -2.6, y: 700.5 } }),
    ];

    expect(toWorkflowDefinition(nodes, [], VIEWPORT)).toEqual({
      version: 2,
      nodes: [
        {
          id: "input",
          type: "product-input",
          label: "Product input",
          position: { x: 10, y: -0 },
          config: { name: "Mug design" },
        },
        {
          id: "export",
          type: "product-input",
          label: "Product input",
          position: { x: -3, y: 701 },
          config: { name: "Mug design" },
        },
      ],
      edges: [],
      viewport: VIEWPORT,
    });
  });

  it("drops the xyflow node type and the runtime status", () => {
    const nodes = [
      buildWorkflowNode({
        id: "input",
        position: { x: 0, y: 0 },
        data: {
          type: "approval-gate",
          label: "Approval gate",
          config: { mode: "auto" },
          status: "failed",
        },
      }),
    ];
    const [definitionNode] = toWorkflowDefinition(nodes, [], VIEWPORT).nodes;

    expect(definitionNode).not.toHaveProperty("type", "workflow");
    expect(definitionNode).not.toHaveProperty("data");
    expect(definitionNode?.config).toEqual({ mode: "auto" });
  });

  it("keeps the edge endpoints and ids", () => {
    expect(toWorkflowDefinition([], [edge("a", "b"), edge("b", "c")], VIEWPORT).edges).toEqual([
      { id: "a->b", source: "a", target: "b" },
      { id: "b->c", source: "b", target: "c" },
    ]);
  });

  it("returns an empty definition for an empty canvas", () => {
    expect(toWorkflowDefinition([], [], VIEWPORT)).toEqual({
      version: 2,
      nodes: [],
      edges: [],
      viewport: VIEWPORT,
    });
  });

  it("round-trips the node identity through toWorkflowNodes", () => {
    const definition = toWorkflowDefinition(pipelineNodes(), pipelineEdges(), VIEWPORT);

    expect(toWorkflowNodes(definition).map((item) => item.id)).toEqual(
      pipelineNodes().map((item) => item.id)
    );
    expect(toWorkflowEdges(definition)).toEqual(pipelineEdges());
  });
});

describe("toWorkflowSummary", () => {
  it("projects the detail fields onto the summary shape", () => {
    const detail = buildWorkflowDetail({
      id: "workflow-9",
      name: "Autumn drop",
      description: "Warm tones only.",
      nodeCount: 7,
      updatedAt: "2026-03-02T10:00:00Z",
    });

    expect(toWorkflowSummary(detail)).toEqual({
      id: "workflow-9",
      name: "Autumn drop",
      description: "Warm tones only.",
      nodeCount: 7,
      revision: 1,
      updatedAt: "2026-03-02T10:00:00Z",
    });
  });

  it("keeps an empty description as an empty string", () => {
    expect(toWorkflowSummary(buildWorkflowDetail({ description: "" })).description).toBe("");
  });
});

describe("default workflow layout", () => {
  const vertical = [0, 220, 420, 720, 930, 1210, 1410, 1690, 1930].map((y) => [0, y]);
  const compact = [[0, 0], [320, 0], [640, 0], [640, 320], [320, 320], [0, 320], [0, 640], [320, 640], [640, 640]];

  const withPositions = (positions: number[][]): WorkflowDefinition => ({
    ...LEGACY_EXPORT_WORKFLOW_DEFINITION,
    nodes: LEGACY_EXPORT_WORKFLOW_DEFINITION.nodes.map((node, index) => {
      const [x, y] = positions[index];
      return { ...node, position: { x, y } };
    }),
  });

  it("uses the reference graph with more room below Generate Video", () => {
    expect(DEFAULT_WORKFLOW_POSITIONS).toEqual({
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
    });
    expect(DEFAULT_WORKFLOW_DEFINITION.nodes.map(({ type }) => type)).toEqual([
      "product-input", "prompt-synthesis", "design-image", "design-approval", "apply-mockup",
      "approval-gate", "publish-printify", "generate-listing", "generate-video", "review-video",
    ]);
    expect(DEFAULT_WORKFLOW_DEFINITION.edges.map(({ source, target }) => [source, target])).toEqual([
      ["input", "prompt"], ["prompt", "design"], ["design", "design-approval"],
      ["design-approval", "mockup"], ["mockup", "approval"], ["approval", "printify"],
      ["approval", "listing"], ["approval", "video"], ["video", "review"],
    ]);
  });

  it.each([
    { layout: "vertical", positions: vertical },
    { layout: "compact", positions: compact },
  ])("updates an untouched $layout default layout", ({ positions }) => {
    const definition = withPositions(positions);
    const workflow = buildWorkflowDetail({ name: DEFAULT_WORKFLOW_NAME, definition });
    const result = upgradeDefaultWorkflow(workflow);

    expect(result.definition).toEqual(DEFAULT_WORKFLOW_DEFINITION);
    expect(result.nodeCount).toBe(10);
    expect(upgradeDefaultWorkflow(result)).toBe(result);
  });

  it("updates the earlier vertical export preview", () => {
    const workflow = buildWorkflowDetail({ name: DEFAULT_WORKFLOW_NAME, definition: LEGACY_EXPORT_WORKFLOW_DEFINITION });

    expect(upgradeDefaultWorkflow(workflow).definition).toEqual(DEFAULT_WORKFLOW_DEFINITION);
  });

  it("opens the earlier branched default with more room below Generate Video", () => {
    const definition = {
      ...DEFAULT_WORKFLOW_DEFINITION,
      nodes: DEFAULT_WORKFLOW_DEFINITION.nodes.map((node) =>
        node.id === "review" ? { ...node, position: PREVIOUS_DEFAULT_REVIEW_POSITION } : node
      ),
    };
    const workflow = buildWorkflowDetail({ name: DEFAULT_WORKFLOW_NAME, definition });

    expect(upgradeDefaultWorkflow(workflow).definition).toEqual(DEFAULT_WORKFLOW_DEFINITION);
  });

  it("keeps a manually positioned node in a default-named workflow", () => {
    const definition = withPositions(vertical);
    definition.nodes[2].position = { x: 333, y: 481 };
    const workflow = buildWorkflowDetail({ name: DEFAULT_WORKFLOW_NAME, definition });

    expect(upgradeDefaultWorkflow(workflow)).toBe(workflow);
  });

  it("keeps a layout with hand-routed edges", () => {
    const definition = withPositions(compact);
    definition.edges = [
      { ...definition.edges[0], waypoints: [{ x: 120, y: 180 }] },
      ...definition.edges.slice(1),
    ];
    const workflow = buildWorkflowDetail({ name: DEFAULT_WORKFLOW_NAME, definition });

    expect(upgradeDefaultWorkflow(workflow)).toBe(workflow);
  });

  it("keeps an export workflow that has seller configuration", () => {
    const definition = withPositions(compact);
    definition.nodes[0].config = { ...definition.nodes[0].config, batchId: "seller-batch" };
    const workflow = buildWorkflowDetail({ name: DEFAULT_WORKFLOW_NAME, definition });

    expect(upgradeDefaultWorkflow(workflow)).toBe(workflow);
  });

  it("leaves a differently named workflow alone", () => {
    const workflow = buildWorkflowDetail({ definition: withPositions(compact) });

    expect(upgradeDefaultWorkflow(workflow)).toBe(workflow);
  });
});

describe("Printify mock-ups", () => {
  const withPrintify = (mockupConfig: WorkflowNodeConfig, connected = true) => {
    const nodes = pipelineNodes().map((item) =>
      item.id === "mockup" ? typedNode("mockup", "apply-mockup", mockupConfig) : item
    );
    nodes.push(typedNode("printify", "publish-printify", VALID_CONFIGS["publish-printify"]));
    const edges = connected ? [...pipelineEdges(), edge("export", "printify")] : pipelineEdges();
    return { nodes, edges, mockup: nodes.find((item) => item.id === "mockup")! };
  };

  it("are for the ZIP unless the node or a Push to Printify step after it says otherwise", () => {
    const zip = withPrintify(VALID_CONFIGS["apply-mockup"], false);
    expect(hasPrintifyDownstream("mockup", zip.nodes, zip.edges)).toBe(false);
    expect(effectiveMockupTarget(zip.mockup, zip.nodes, zip.edges)).toBe("zip");

    const chosen = withPrintify({ ...VALID_CONFIGS["apply-mockup"], mockupTarget: "printify" }, false);
    expect(effectiveMockupTarget(chosen.mockup, chosen.nodes, chosen.edges)).toBe("printify");
  });

  it("follow a connected Push to Printify step, whatever the node stored", () => {
    const { nodes, edges, mockup } = withPrintify({ ...VALID_CONFIGS["apply-mockup"], mockupTarget: "zip" });

    expect(hasPrintifyDownstream("mockup", nodes, edges)).toBe(true);
    expect(effectiveMockupTarget(mockup, nodes, edges)).toBe("printify");
  });

  it("need a template, and may have one for each product type", () => {
    const one = withPrintify(VALID_CONFIGS["apply-mockup"]);
    expect(validateWorkflow(one.nodes, one.edges).filter((issue) => issue.id === "printify-template-mockup")).toEqual([]);

    // A T-shirt template and a hoodie template; the types are checked where the templates are loaded.
    const two = withPrintify({ ...VALID_CONFIGS["apply-mockup"], mockupTemplateIds: ["mockup-1", "mockup-2"] });
    expect(validateWorkflow(two.nodes, two.edges).filter((issue) => issue.id === "printify-template-mockup")).toEqual([]);

    const none = withPrintify({ ...VALID_CONFIGS["apply-mockup"], mockupTemplateIds: [] });
    expect(validateWorkflow(none.nodes, none.edges).filter((issue) => issue.id === "printify-template-mockup")).toEqual([
      { id: "printify-template-mockup", nodeId: "mockup", message: "Apply mock-up: choose one Printify template for each product type." },
    ]);
  });
});
