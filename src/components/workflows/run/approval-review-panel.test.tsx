import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApprovalReviewPanel } from "@/components/workflows/run/approval-review-panel";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowRunStore } from "@/stores/workflow-run";
import { buildWorkflowNode } from "@/test/factories";
import { renderWithQuery } from "@/test/render-with-query";
import type { BatchJobDetail } from "@/types/batch-jobs";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({ continue: vi.fn(), approve: vi.fn(), regenerate: vi.fn(), toast: vi.fn(), approving: false }));
vi.mock("@/hooks/use-batch-run", () => ({ applySelectionAndGenerateMockups: mocks.continue }));
vi.mock("@/hooks/mutations/use-set-image-approval", () => ({
  useSetImageApproval: () => ({ mutate: mocks.approve, isPending: mocks.approving }),
}));
vi.mock("@/hooks/queries/use-mockup-templates", () => ({ useMockupTemplates: () => ({ data: [] }) }));
vi.mock("@/hooks/mutations/use-regenerate-batch-job-product", () => ({
  useRegenerateBatchJobProduct: () => ({ mutate: mocks.regenerate, isPending: false }),
}));
vi.mock("@/helpers/toast", () => ({ showWorkflowActionToast: mocks.toast, showToast: vi.fn() }));
vi.mock("@/components/batch-jobs/job-progress-card", () => ({ JobProgressCard: () => null }));

const job = (approvalStatus = "approved"): BatchJobDetail => ({
  id: "job-1", batchId: "batch", batchName: "Review", status: "completed", totalProducts: 1,
  processedProducts: 1, failedProducts: 0, progressPercentage: 100, startedAt: null, completedAt: null,
  variationCount: 1, aspectRatio: "1:1", counters: { pending: 0, processing: 0, completed: 1, failed: 0 }, requireApproval: true,
  products: [{ id: "row", productId: "product", productName: "Tee", productType: "tshirt", sequence: 1,
    status: "image_review_required", errorMessage: null, images: [{ id: "design", imageUrl: "/design.png", variationIndex: 0,
      widthPx: 512, heightPx: 512, approvalStatus }] }],
});
const withTemplates = (templateIds = ["template"]) => useWorkflowStore.setState({ nodes: [buildWorkflowNode({
  id: "mockup", data: { type: "apply-mockup", label: "Apply mock-up", status: "idle", config: { mockupTemplateIds: templateIds } },
})] });

const reviewJob = (...statuses: string[][]): BatchJobDetail => ({
  ...job(),
  products: statuses.map((images, index) => ({
    ...job().products[0], id: `row-${index}`, productId: `product-${index}`, productName: `Product ${index + 1}`,
    images: images.map((approvalStatus, variationIndex) => ({
      ...job().products[0].images[0], id: `design-${index}-${variationIndex}`, approvalStatus, variationIndex,
    })),
  })),
});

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

  it("approves only single-design products and highlights multiple-design products in separate rows", async () => {
    renderWithQuery(<ApprovalReviewPanel job={reviewJob(["pending", "pending"], ["pending"], ["pending"])} />);
    const multiple = screen.getByRole("region", { name: "Product 1" });
    const single = screen.getByRole("region", { name: "Product 2" });
    expect(within(multiple).getAllByRole("listitem")).toHaveLength(2);
    expect(within(single).getAllByRole("listitem")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: /Approve all remaining/ }));
    expect(mocks.approve).toHaveBeenCalledExactlyOnceWith({
      batchJobId: "job-1", designImageIds: ["design-1-0", "design-2-0"], status: "approved",
    });
    expect(multiple).toHaveAttribute("data-manual-design-choice");
    expect(single).not.toHaveAttribute("data-manual-design-choice");
    expect(within(multiple).getByText("Choose one design for this product. Approving it rejects the other designs.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("highlights every unresolved multiple-design product without sending an empty approval request", async () => {
    renderWithQuery(<ApprovalReviewPanel job={reviewJob(["pending", "pending"], ["pending", "pending", "rejected"])} />);
    await userEvent.click(screen.getByRole("button", { name: /Approve all remaining/ }));
    expect(mocks.approve).not.toHaveBeenCalled();
    for (const name of ["Product 1", "Product 2"])
      expect(screen.getByRole("region", { name })).toHaveAttribute("data-manual-design-choice");
    expect(screen.getByText(/2 products have several designs/)).toBeVisible();
  });

  it("preserves existing decisions while sending only pending single designs for approval", async () => {
    renderWithQuery(<ApprovalReviewPanel job={reviewJob(["approved", "rejected"], ["rejected"], ["approved"], ["pending"], ["pending", "rejected"])} />);
    await userEvent.click(screen.getByRole("button", { name: /Approve all remaining/ }));
    expect(mocks.approve).toHaveBeenCalledExactlyOnceWith({
      batchJobId: "job-1", designImageIds: ["design-3-0"], status: "approved",
    });
    expect(screen.getByRole("region", { name: "Product 1" })).not.toHaveAttribute("data-manual-design-choice");
    expect(screen.getByRole("region", { name: "Product 5" })).toHaveAttribute("data-manual-design-choice");
  });

  it("reveals hidden choices and sends only the design the user manually selects", async () => {
    const { rerender } = renderWithQuery(<ApprovalReviewPanel job={reviewJob(["pending", "pending"], ["pending"])} />);
    const filters = screen.getByRole("group", { name: "Show designs" });
    await userEvent.click(within(filters).getByRole("button", { name: /^Approved/ }));
    expect(screen.getByText("No designs match this filter.")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /Approve all remaining/ }));
    const multiple = screen.getByRole("region", { name: "Product 1" });
    expect(multiple).toBeVisible();
    await userEvent.click(within(multiple).getByRole("button", { name: "Approve Product 1, variation 2" }));
    expect(mocks.approve).toHaveBeenLastCalledWith({
      batchJobId: "job-1", designImageIds: ["design-0-1"], status: "approved",
    });
    rerender(<ApprovalReviewPanel job={reviewJob(["rejected", "approved"], ["approved"])} />);
    expect(multiple).not.toHaveAttribute("data-manual-design-choice");
    expect(screen.queryByText(/product has several designs/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
  });

  it("allows an intentionally rejected product to be left out without requiring a manual choice", () => {
    renderWithQuery(<ApprovalReviewPanel job={reviewJob(["rejected", "rejected"], ["approved"])} />);
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Approve all remaining/ })).toBeDisabled();
    expect(mocks.approve).not.toHaveBeenCalled();
  });

  it("requests one additional design without changing the product settings and shows a skeleton immediately", async () => {
    renderWithQuery(<ApprovalReviewPanel job={job()} />);
    const product = screen.getByRole("list", { name: "Tee" });
    await userEvent.click(within(product).getByRole("button", { name: "Regenerate Tee, variation 1" }));
    expect(mocks.regenerate).toHaveBeenCalledExactlyOnceWith(
      { batchJobId: "job-1", rowId: "row", variationCount: 1 }, expect.objectContaining({ onError: expect.any(Function) })
    );
    expect(within(product).getAllByRole("listitem")).toHaveLength(2);
    expect(within(product).getByRole("img", { name: "Tee, variation 1" })).toBeVisible();
    expect(within(product).getByRole("listitem", { name: "Generating a new design for Tee" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    const button = screen.getByRole("button", { name: "Regenerate Tee, variation 1" });
    expect(button).toBeDisabled();
    await userEvent.click(button);
    expect(mocks.regenerate).toHaveBeenCalledTimes(1);
  });

  it("keeps the old card and skeleton through queued and running states then replaces the skeleton with the new design", async () => {
    const initial = job();
    const { rerender } = renderWithQuery(<ApprovalReviewPanel job={initial} />);
    await userEvent.click(screen.getByRole("button", { name: "Regenerate Tee, variation 1" }));
    for (const status of ["queued", "running"]) {
      rerender(<ApprovalReviewPanel job={{ ...initial, status,
        products: [{ ...initial.products[0], status: "generating_image" }] }} />);
      expect(screen.getByRole("listitem", { name: "Generating a new design for Tee" })).toBeVisible();
      expect(screen.getByRole("img", { name: "Tee, variation 1" })).toBeVisible();
      expect(screen.getByRole("button", { name: "Take back approval of Tee, variation 1" })).toBeDisabled();
    }
    const finished = { ...initial, completedAt: "2026-12-09T14:00:00Z",
      products: [{ ...initial.products[0], images: [...initial.products[0].images,
        { ...initial.products[0].images[0], id: "new-design", imageUrl: "/new-design.png", variationIndex: 1, approvalStatus: "pending" }] }] };
    rerender(<ApprovalReviewPanel job={finished} />);
    expect(screen.queryByRole("listitem", { name: "Generating a new design for Tee" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Tee, variation 1" })).toHaveAttribute("src", "/design.png");
    expect(screen.getByRole("img", { name: "Tee, variation 2" })).toHaveAttribute("src", "/new-design.png");
    expect(screen.getByRole("button", { name: "Approve Tee, variation 2" })).toBeEnabled();
  });

  it("removes the skeleton after a rejected request and lets the user retry without losing existing designs", async () => {
    renderWithQuery(<ApprovalReviewPanel job={job()} />);
    await userEvent.click(screen.getByRole("button", { name: "Regenerate Tee, variation 1" }));
    const options = mocks.regenerate.mock.calls[0][1];
    act(() => options.onError(new Error("Generation quota exceeded")));
    expect(screen.queryByRole("listitem", { name: "Generating a new design for Tee" })).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Tee, variation 1" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Regenerate Tee, variation 1" })).toBeEnabled();
    expect(mocks.toast).toHaveBeenCalledWith("error", "Generation quota exceeded");
  });

  it("shows a server-side generation after reopening the panel and stops the skeleton on worker failure", () => {
    const initial = job();
    const running = { ...initial, status: "running", products: [{ ...initial.products[0], status: "generating_image" }] };
    const { rerender } = renderWithQuery(<ApprovalReviewPanel job={running} />);
    expect(screen.getByRole("listitem", { name: "Generating a new design for Tee" })).toBeVisible();
    rerender(<ApprovalReviewPanel job={{ ...initial, status: "partially_completed", completedAt: "2026-12-09T14:00:00Z",
      products: [{ ...initial.products[0], status: "failed", errorMessage: "The image provider failed." }] }} />);
    expect(screen.queryByRole("listitem", { name: "Generating a new design for Tee" })).not.toBeInTheDocument();
    expect(screen.getByText("The image provider failed.")).toBeVisible();
    expect(screen.getByRole("img", { name: "Tee, variation 1" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Regenerate Tee, variation 1" })).toBeEnabled();
  });
});
