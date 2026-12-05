import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useStoreEditedMockups } from "@/hooks/mutations/use-workflow-product-listing";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ importAll: vi.fn(), review: vi.fn() }));

vi.mock("@/hooks/use-sync-generated-mockups", () => ({ importAllGeneratedMockups: mocks.importAll }));
vi.mock("@/api/video-workflow", () => ({
  reviewMockupAsset: mocks.review,
  videoWorkflowKeys: { assets: (id: string) => ["mockup-assets", id] },
}));

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

const stored = {
  imported: 2,
  failed: 0,
  mockups: [
    { id: "new-1", revision: 1, approvalStatus: "pending" },
    { id: "new-2", revision: 4, approvalStatus: "pending" },
    { id: "older", revision: 2, approvalStatus: "pending" },
  ],
};

describe("useStoreEditedMockups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.importAll.mockResolvedValue(stored);
    mocks.review.mockResolvedValue({});
  });

  it("approves only the new pictures of an approved mock-up, as they are now", async () => {
    const { result } = renderHook(() => useStoreEditedMockups(), { wrapper });

    result.current.mutate({ productId: "product-1", made: ["new-1", "new-2"], keepApproved: true });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.importAll).toHaveBeenCalledWith("product-1");
    expect(mocks.review.mock.calls.map(([request]) => request)).toEqual([
      { id: "new-1", revision: 1, approved: true },
      { id: "new-2", revision: 4, approved: true },
    ]);
  });

  it("approves nothing when the mock-up moved was not approved", async () => {
    const { result } = renderHook(() => useStoreEditedMockups(), { wrapper });

    result.current.mutate({ productId: "product-1", made: ["new-1"], keepApproved: false });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mocks.review).not.toHaveBeenCalled();
  });
});
