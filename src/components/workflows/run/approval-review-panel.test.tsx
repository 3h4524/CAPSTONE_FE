import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApprovalReviewPanel } from "@/components/workflows/run/approval-review-panel";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowRunStore } from "@/stores/workflow-run";
import { buildWorkflowNode } from "@/test/factories";
import { renderWithQuery } from "@/test/render-with-query";
import type { BatchJobDetail } from "@/types/batch-jobs";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({ continue: vi.fn(), approving: false }));
vi.mock("@/hooks/use-batch-run", () => ({ applySelectionAndGenerateMockups: mocks.continue }));
vi.mock("@/hooks/mutations/use-set-image-approval", () => ({
  useSetImageApproval: () => ({ mutate: vi.fn(), isPending: mocks.approving }),
}));
vi.mock("@/hooks/queries/use-mockup-templates", () => ({ useMockupTemplates: () => ({ data: [] }) }));
vi.mock("@/components/batch-jobs/job-progress-card", () => ({ JobProgressCard: () => null }));

const job = (approvalStatus = "approved"): BatchJobDetail => ({
  id: "job-1", batchId: "batch", batchName: "Review", status: "completed", totalProducts: 1,
  processedProducts: 1, failedProducts: 0, progressPercentage: 100, startedAt: null, completedAt: null,
  variationCount: 1, aspectRatio: "1:1", counters: { pending: 0, processing: 0, completed: 1, failed: 0 }, requireApproval: true,
  products: [{ id: "row", productId: "product", productName: "Tee", productType: "tshirt", sequence: 1,
    status: "completed", errorMessage: null, images: [{ id: "design", imageUrl: "/design.png", variationIndex: 0,
      widthPx: 512, heightPx: 512, approvalStatus }] }],
});
const withTemplates = (templateIds = ["template"]) => useWorkflowStore.setState({ nodes: [buildWorkflowNode({
  id: "mockup", data: { type: "apply-mockup", label: "Apply mock-up", status: "idle", config: { mockupTemplateIds: templateIds } },
})] });

describe("Design approval Continue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.approving = false;
    mocks.continue.mockResolvedValue(undefined);
    useWorkflowRunStore.getState().reset();
    withTemplates();
  });

  it("continues to mockups after a design is approved", async () => {
    const { queryClient } = renderWithQuery(<ApprovalReviewPanel job={job()} />);
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(mocks.continue).toHaveBeenCalledExactlyOnceWith("job-1", queryClient);
  });

  it("enables Continue after approval is saved", () => {
    const { rerender } = renderWithQuery(<ApprovalReviewPanel job={job("pending")} />);
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    rerender(<ApprovalReviewPanel job={job()} />);
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
  });

  it("waits for an in-flight approval and selected mockup templates", () => {
    mocks.approving = true;
    const { rerender } = renderWithQuery(<ApprovalReviewPanel job={job()} />);
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    mocks.approving = false;
    act(() => withTemplates([]));
    rerender(<ApprovalReviewPanel job={job()} />);
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("prevents duplicate Continue requests while mockups start", async () => {
    let finish = () => {};
    const starting = new Promise<void>((resolve) => { finish = resolve; });
    mocks.continue.mockReturnValue(starting);
    renderWithQuery(<ApprovalReviewPanel job={job()} />);
    const button = screen.getByRole("button", { name: "Continue" });
    await userEvent.click(button);
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(mocks.continue).toHaveBeenCalledTimes(1);
    await act(() => { finish(); return starting; });
    await waitFor(() => expect(button).toBeEnabled());
  });
});
