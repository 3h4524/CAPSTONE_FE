import { describe, expect, it } from "vitest";

import { followUpConfirmRequest, listSteps, planFinishedRuns } from "@/helpers/workflow-run-finished";
import type { WorkflowRun } from "@/types/video-workflow";

const run = (id: string, status: string, steps: Record<string, string>): WorkflowRun => ({
  id,
  workflowId: "wf",
  productId: "p",
  status,
  revision: 3,
  workflowRevision: 1,
  createdAt: "2026-12-05T00:00:00Z",
  errorMessage: null,
  nodes: Object.entries(steps).map(([nodeType, stepStatus], index) => ({
    id: `${id}-${index}`,
    nodeId: nodeType,
    nodeType,
    status: stepStatus,
    attempt: 1,
    stage: null,
    progress: 0,
    errorMessage: null,
    output: {},
  })),
});

const done = { "approval-gate": "succeeded", "generate-video": "succeeded", "review-video": "succeeded", "export-zip": "succeeded" };

describe("planFinishedRuns", () => {
  it("has nothing to do when every step succeeded", () => {
    expect(planFinishedRuns([run("a", "completed", { ...done, "publish-instagram": "succeeded" })])).toEqual({ retries: [], videoFailed: 0 });
    expect(planFinishedRuns([])).toEqual({ retries: [], videoFailed: 0 });
  });

  it("retries a failed publish step from where it failed, not from Mockup Approval", () => {
    const plan = planFinishedRuns([run("a", "failed", { ...done, "publish-instagram": "failed" })]);
    expect(plan).toEqual({ retries: [{ runId: "a", expectedRevision: 3, action: "retry", nodeType: "publish-instagram" }], videoFailed: 0 });
  });

  it("retries a failed export and a failed listing", () => {
    const plan = planFinishedRuns([
      run("a", "failed", { ...done, "export-zip": "failed" }),
      run("b", "completed", { ...done, "generate-listing": "failed" }),
    ]);
    expect(plan.retries.map((retry) => [retry.runId, retry.action, retry.nodeType])).toEqual([
      ["a", "retry", "export-zip"],
      ["b", "retry_listing", "generate-listing"],
    ]);
  });

  it("leaves a failed video to Generate Video and skips stopped runs", () => {
    const plan = planFinishedRuns([
      run("a", "failed", { ...done, "generate-video": "failed", "export-zip": "pending" }),
      run("b", "cancelled", { ...done, "publish-etsy": "failed" }),
    ]);
    expect(plan).toEqual({ retries: [], videoFailed: 1 });
  });
});

describe("listSteps", () => {
  it("names one, two and more steps as a sentence", () => {
    expect(listSteps(["Push to Instagram"])).toBe("Push to Instagram");
    expect(listSteps(["Export ZIP", "Publish to Etsy"])).toBe("Export ZIP and Publish to Etsy");
    expect(listSteps(["Listing content", "Export ZIP", "Publish to Etsy"])).toBe("Listing content, Export ZIP and Publish to Etsy");
  });
});

describe("followUpConfirmRequest", () => {
  const label = (type: string) => ({ "publish-instagram": "Push to Instagram", "publish-etsy": "Publish to Etsy" })[type] ?? type;

  it("lists each new step for the designs the run finished, at no cost", () => {
    const request = followUpConfirmRequest(
      { newSteps: ["publish-instagram"], newStepLabels: ["publish-instagram"], runs: 2, leftOut: [], workflowRevision: 5 },
      label
    );

    expect(request.title).toBe("Run the new step");
    expect(request.description).toContain("Push to Instagram was added after this run finished");
    expect(request.description).toContain("2 designs");
    expect(request.lines).toEqual([{ label: "Push to Instagram", detail: "2 designs", amountUsd: 0 }]);
    expect(request.totalUsd).toBe(0);
    expect(request.note).toBeUndefined();
    expect(request.confirmLabel).toBe("Run new step");
  });

  it("says which designs are left out", () => {
    const request = followUpConfirmRequest(
      {
        newSteps: ["publish-instagram", "publish-etsy"],
        newStepLabels: [],
        runs: 1,
        leftOut: ["Second Tee: its run failed, so retry its failed step first."],
        workflowRevision: 5,
      },
      label
    );

    expect(request.title).toBe("Run the new steps");
    expect(request.description).toContain("Push to Instagram and Publish to Etsy were added");
    expect(request.description).toContain("the 1 design the run finished");
    expect(request.note).toBe("Left out: Second Tee: its run failed, so retry its failed step first.");
  });
});
