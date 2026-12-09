import { describe, expect, it } from "vitest";

import { deriveNodeStatuses, followsDesigns, hasServerPart, runsPerDesign, showsInputProduct, supportsBatchVideos, videoRunProducts } from "@/helpers/workflow-run";
import { buildWorkflowNode } from "@/test/factories";
import type { BatchJobDetail } from "@/types/batch-jobs";
import type { WorkflowNodeConfig, WorkflowNodeType } from "@/types/workflow";

const video = (config: WorkflowNodeConfig) =>
  buildWorkflowNode({ id: "video", data: { type: "generate-video", label: "Generate Video", config, status: "idle" } });

const step = (type: WorkflowNodeType) => buildWorkflowNode({ id: type, data: { type, label: type, config: {}, status: "idle" } });

const listing = step("generate-listing");
const approval = step("approval-gate");
const printify = step("publish-printify");

describe("supportsBatchVideos", () => {
  it("accepts Standard settings without scenes", () => {
    expect(supportsBatchVideos([video({ mode: "standard" })])).toBe(true);
  });

  it("accepts a scene list of Standard scenes only", () => {
    expect(supportsBatchVideos([video({ mode: "standard", aiScenes: [{ mode: "standard" }, { mode: "standard" }] })])).toBe(true);
  });

  it("refuses a scene list with an AI scene, whatever the saved mode says", () => {
    expect(supportsBatchVideos([video({ mode: "standard", aiScenes: [{ mode: "standard" }, { mode: "ai" }] })])).toBe(false);
  });

  it("accepts the Product on Model pack, an ordinary scene list", () => {
    expect(supportsBatchVideos([video({ mode: "ai_shot", template: "product_on_model_pack", aiScenes: [{ mode: "ai" }, { mode: "ai" }] })])).toBe(true);
  });

  it("is false without a Generate Video step", () => {
    expect(supportsBatchVideos([])).toBe(false);
  });
});

const gate = (type: WorkflowNodeType, mode: string) => buildWorkflowNode({ id: type, data: { type, label: type, config: { mode }, status: "idle" } });

describe("followsDesigns", () => {
  const design = step("design-image");
  const autoGate = gate("approval-gate", "auto");

  it("starts the run with its designs when both approvals are automatic", () => {
    expect(followsDesigns([design, gate("design-approval", "auto"), autoGate, printify])).toBe(true);
    expect(followsDesigns([design, autoGate, video({ mode: "standard" })])).toBe(true);
  });

  it("waits for the person when either approval is manual", () => {
    expect(followsDesigns([design, gate("design-approval", "manual"), autoGate, printify])).toBe(false);
    expect(followsDesigns([design, gate("approval-gate", "manual"), printify])).toBe(false);
  });

  it("is only for workflows that make designs and go on for each of them", () => {
    expect(followsDesigns([autoGate, printify])).toBe(false);
    expect(followsDesigns([design, autoGate, video({ mode: "ai_shot" })])).toBe(false);
  });
});

describe("deriveNodeStatuses while the run follows its designs", () => {
  const nodes = [step("design-image"), step("design-approval"), step("apply-mockup")];
  const job = (...statuses: string[]) =>
    ({ status: "running", requireApproval: false, products: statuses.map((status) => ({ status })) }) as unknown as BatchJobDetail;
  const statuses = (products: string[], followed: boolean) =>
    deriveNodeStatuses(nodes, { step: "watching", job: job(...products), mockupState: "idle", followed });

  it("shows the steps after the designs at work once the first design is made", () => {
    expect(statuses(["approved", "generating_image"], true)).toMatchObject({ "design-image": "running", "design-approval": "running", "apply-mockup": "running" });
  });

  it("leaves them idle before that, and when the run waits for every design", () => {
    expect(statuses(["generating_image"], true)).toMatchObject({ "design-approval": "idle", "apply-mockup": "idle" });
    expect(statuses(["approved", "generating_image"], false)).toMatchObject({ "design-approval": "idle", "apply-mockup": "idle" });
  });

  it("stops at design when the job fails without running approval or mock-ups", () => {
    const failed = { ...job("failed"), status: "failed" };
    expect(deriveNodeStatuses(nodes, { step: "watching", job: failed, mockupState: "idle" }))
      .toMatchObject({ "design-image": "failed", "design-approval": "idle", "apply-mockup": "idle" });
  });
});

describe("runsPerDesign", () => {
  it("runs a video that fits every design for each design approved at Mockup Approval", () => {
    expect(runsPerDesign([approval, video({ mode: "standard" })])).toBe(true);
  });

  it("runs a video that fits one product only for that product", () => {
    // The legacy single-shot AI settings (no scene list) name one product's image.
    expect(runsPerDesign([approval, video({ mode: "ai_shot" })])).toBe(false);
  });

  it("runs publishing or listing content without a video for each design approved at Mockup Approval", () => {
    expect(runsPerDesign([approval, printify])).toBe(true);
    expect(runsPerDesign([approval, listing])).toBe(true);
    expect(hasServerPart([approval, listing])).toBe(true);
  });

  it("has nothing to run per design without Mockup Approval", () => {
    expect(runsPerDesign([listing])).toBe(false);
    expect(runsPerDesign([])).toBe(false);
  });
});

describe("deriveNodeStatuses", () => {
  const started = { step: "watching", job: null, mockupState: "idle" } as const;

  it("leaves a listing written after Mockup Approval to the server's run", () => {
    expect(deriveNodeStatuses([approval, listing, printify], started)).not.toHaveProperty(listing.id);
  });

  it("leaves a listing written beside a video to the server's run", () => {
    expect(deriveNodeStatuses([video({ mode: "standard" }), listing], started)).not.toHaveProperty(listing.id);
  });

  it("skips a listing in a workflow that makes designs and has no server part", () => {
    expect(deriveNodeStatuses([step("design-image"), listing], started)[listing.id]).toBe("skipped");
  });
});

describe("showsInputProduct", () => {
  it("offers the product to a listing-only workflow", () => {
    expect(showsInputProduct([listing])).toBe(true);
  });

  it("hides it once the workflow makes a video, which picks its product at Mockup Approval", () => {
    expect(showsInputProduct([listing, video({ mode: "standard" })])).toBe(false);
    expect(showsInputProduct([video({ mode: "ai_shot" })])).toBe(false);
  });

  it("hides it when the listing follows Mockup Approval, which runs for each approved design", () => {
    expect(showsInputProduct([approval, listing])).toBe(false);
    expect(showsInputProduct([approval, listing, printify])).toBe(false);
  });

  it("hides it when nothing in the workflow uses one product", () => {
    expect(showsInputProduct([])).toBe(false);
  });
});

describe("videoRunProducts", () => {
  const products = [
    { id: "done", status: "approved" },
    { id: "new", status: "pending" },
    { id: "failed", status: "failed" },
  ];

  it("keeps only the pending products when the workflow makes designs", () => {
    expect(videoRunProducts([step("design-image"), video({})], products).map((item) => item.id)).toEqual(["new"]);
  });

  it("keeps every product when nothing is pending", () => {
    const finished = products.filter((item) => item.status !== "pending");
    expect(videoRunProducts([step("design-image"), video({})], finished)).toEqual(finished);
  });

  it("keeps every product when the workflow only makes videos", () => {
    expect(videoRunProducts([video({})], products)).toEqual(products);
  });

  it("keeps the run's own products once its designs are made and nothing is pending", () => {
    const made = products.map((item) => (item.id === "new" ? { ...item, status: "approved" } : item));
    expect(videoRunProducts([step("design-image"), video({})], made, new Set(["new"])).map((item) => item.id)).toEqual(["new"]);
  });

  it("keeps the pending products over the products of a run viewed from before", () => {
    expect(videoRunProducts([step("design-image"), video({})], products, new Set(["done"])).map((item) => item.id)).toEqual(["new"]);
  });

  it("keeps every product when the run's products are not in the batch", () => {
    const finished = products.filter((item) => item.status !== "pending");
    expect(videoRunProducts([step("design-image"), video({})], finished, new Set(["elsewhere"]))).toEqual(finished);
  });
});
