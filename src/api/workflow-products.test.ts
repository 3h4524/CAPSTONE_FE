import { beforeEach, describe, expect, it, vi } from "vitest";

import { getWorkflowProduct, workflowProductKey } from "@/api/workflow-products";

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("@/api/client", () => ({ api: { get: mocks.get } }));

describe("workflow product keys", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.get.mockResolvedValue({ data: {} });
  });

  it("opens a product by its run, or a design never run by the design", () => {
    expect(workflowProductKey({ runId: "run-1", artworkGroupKey: "d9" })).toBe("run-1");
    expect(workflowProductKey({ runId: null, artworkGroupKey: "d9" })).toBe("design-d9");
  });

  it("reads a run's product and a design never run from their own routes", async () => {
    await getWorkflowProduct("run-1");
    await getWorkflowProduct("design-d9");

    expect(mocks.get.mock.calls.map(([url]) => url)).toEqual(["/api/workflow-products/run-1", "/api/workflow-products/designs/d9"]);
  });
});
