import { describe, expect, it } from "vitest";

import { groupOfAnotherBatch, openRunOfAnotherBatch } from "@/helpers/open-run";

describe("openRunOfAnotherBatch", () => {
  it("closes a job of another batch", () => {
    expect(openRunOfAnotherBatch({ batchJobId: "job", job: { batchId: "totes" } }, "mugs", false)).toBe(true);
  });

  it("keeps a job of the batch chosen", () => {
    expect(openRunOfAnotherBatch({ batchJobId: "job", job: { batchId: "mugs" } }, "mugs", true)).toBe(false);
  });

  it("closes runs started per design, shown as a group without a job", () => {
    expect(openRunOfAnotherBatch({ batchJobId: null, job: null }, "mugs", true)).toBe(true);
  });

  it("has nothing to close without a job or a group", () => {
    expect(openRunOfAnotherBatch({ batchJobId: null, job: null }, "mugs", false)).toBe(false);
  });
});

describe("groupOfAnotherBatch", () => {
  it("drops a group left in the link from another batch", () => {
    expect(groupOfAnotherBatch({ batchId: "totes" }, "shirts")).toBe(true);
  });

  it("keeps the group of the batch chosen, and waits for the group and the batch to be known", () => {
    expect(groupOfAnotherBatch({ batchId: "shirts" }, "shirts")).toBe(false);
    expect(groupOfAnotherBatch(undefined, "shirts")).toBe(false);
    expect(groupOfAnotherBatch({ batchId: "totes" }, "")).toBe(false);
  });
});
