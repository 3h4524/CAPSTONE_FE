import { beforeEach, describe, expect, it, vi } from "vitest";

import { WorkflowProductImages } from "@/components/workflow-products/workflow-product-images";
import type { WorkflowProductDetail, WorkflowProductMockup } from "@/types/workflow-products";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

type DialogProps = { batchJobId: string; image: { id: string } | null; onSaved: (result: unknown, changed: number) => void };

const mocks = vi.hoisted(() => ({
  storeEdited: vi.fn(),
  jobMockups: undefined as { images: unknown[] } | undefined,
  jobIds: [] as (string | null)[],
  dialog: null as DialogProps | null,
}));

vi.mock("@/helpers/toast", () => ({ showToast: vi.fn() }));
vi.mock("@/components/commons/data-display/image-lightbox", () => ({ ImageLightbox: () => null }));
vi.mock("@/components/batch-jobs/wrap-edit-dialog", () => ({ WrapEditDialog: () => null }));
vi.mock("@/components/batch-jobs/mockup-image-edit-dialog", () => ({
  MockupImageEditDialog: (props: DialogProps) => {
    mocks.dialog = props;
    return props.image ? <div role="dialog">editing {props.image.id} in {props.batchJobId}</div> : null;
  },
}));
vi.mock("@/hooks/mutations/use-workflow-product-listing", () => ({
  useStoreEditedMockups: () => ({ mutate: mocks.storeEdited, isPending: false }),
}));
vi.mock("@/hooks/queries/use-batch-job", () => ({ useBatchJob: () => ({ data: undefined }) }));
vi.mock("@/hooks/queries/use-mockup-templates", () => ({ useMockupTemplates: () => ({ data: [] }) }));
vi.mock("@/hooks/queries/use-workflow-products", () => ({
  useWorkflowProductJobMockups: (jobId: string | null) => {
    mocks.jobIds.push(jobId);
    return { data: mocks.jobMockups };
  },
}));

const mockup = (overrides: Partial<WorkflowProductMockup>): WorkflowProductMockup => ({
  id: "mockup-1",
  url: "https://img/m1.png",
  role: "Hero",
  color: "#FFFFFF",
  approvalStatus: "approved",
  widthPx: 1000,
  heightPx: 1000,
  revision: 3,
  sourceType: "generated",
  mockupTemplateId: "template-1",
  designImageId: "design-1",
  ...overrides,
});

const jobImage = (id: string) => ({ id, productId: "product-1", designImageId: "design-1", mockupTemplateId: "template-1", garmentColor: "#FFFFFF" });

const product = (
  mockups: WorkflowProductMockup[],
  batchJobId: string | null = "job-1",
  mockupJobId: string | null = batchJobId,
  runId: string | null = "run-1",
  designApproval = "approved"
) =>
  ({
    summary: { runId, productId: "product-1", productName: "Cat tee", productType: "tshirt", batchJobId, printify: null },
    design: { id: "design-1", url: "https://img/d1.png", widthPx: 1000, heightPx: 1000, approvalStatus: designApproval },
    mockups,
    videos: [],
    mockupJobId,
  }) as unknown as WorkflowProductDetail;

const renderImages = (detail: WorkflowProductDetail) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <WorkflowProductImages product={detail} />
    </QueryClientProvider>
  );

describe("WorkflowProductImages", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.jobMockups = undefined;
    mocks.jobIds = [];
    mocks.dialog = null;
  });

  it("offers no approve or reject: only moving the design", () => {
    mocks.jobMockups = { images: [jobImage("mockup-1")] };
    renderImages(product([mockup({})]));

    expect(screen.queryByRole("button", { name: /^Approve|^Reject/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Move the design/ })).toBeEnabled();
  });

  it("opens the job's own mock-up to move the design on it", async () => {
    mocks.jobMockups = { images: [jobImage("mockup-1")] };
    renderImages(product([mockup({})]));

    await userEvent.click(screen.getByRole("button", { name: /Move the design/ }));

    expect(screen.getByRole("dialog")).toHaveTextContent("editing mockup-1 in job-1");
  });

  it("finds the job's mock-up made the same way when the stored one has another id", async () => {
    mocks.jobMockups = { images: [jobImage("composite-9")] };
    renderImages(product([mockup({})]));

    await userEvent.click(screen.getByRole("button", { name: /Move the design/ }));

    expect(mocks.dialog?.image).toMatchObject({ id: "composite-9" });
  });

  it("edits a run of the whole batch with the product's newest design job", async () => {
    mocks.jobMockups = { images: [jobImage("mockup-1")] };
    renderImages(product([mockup({})], null, "job-7"));

    await userEvent.click(screen.getByRole("button", { name: /Move the design/ }));

    expect(mocks.jobIds).toContain("job-7");
    expect(screen.getByRole("dialog")).toHaveTextContent("in job-7");
  });

  it("stores the new mock-ups and keeps the approval of the one moved", async () => {
    mocks.jobMockups = { images: [jobImage("mockup-1"), jobImage("other-1")] };
    renderImages(product([mockup({ approvalStatus: "approved" })]));
    await userEvent.click(screen.getByRole("button", { name: /Move the design/ }));

    act(() => mocks.dialog?.onSaved({ images: [jobImage("new-1"), jobImage("other-1")] }, 1));

    expect(mocks.storeEdited).toHaveBeenCalledWith({ productId: "product-1", made: ["new-1"], keepApproved: true }, expect.anything());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("leaves a moved mock-up unapproved when it was not approved", async () => {
    mocks.jobMockups = { images: [jobImage("mockup-1")] };
    renderImages(product([mockup({ approvalStatus: "pending" })]));
    await userEvent.click(screen.getByRole("button", { name: /Move the design/ }));

    act(() => mocks.dialog?.onSaved({ images: [jobImage("new-1")] }, 1));

    expect(mocks.storeEdited).toHaveBeenCalledWith(expect.objectContaining({ keepApproved: false }), expect.anything());
  });

  it("offers no move for an uploaded mock-up or a product no design job made", () => {
    mocks.jobMockups = { images: [jobImage("mockup-1")] };
    const { unmount } = renderImages(product([mockup({ sourceType: "uploaded" })]));
    expect(screen.queryByRole("button", { name: /Move the design/ })).not.toBeInTheDocument();
    unmount();

    renderImages(product([mockup({})], null, null));
    expect(screen.queryByRole("button", { name: /Move the design/ })).not.toBeInTheDocument();
  });

  it("does not store the mock-ups of a design never run: its job's composites are listed as they are made", async () => {
    mocks.jobMockups = { images: [jobImage("mockup-1")] };
    renderImages(product([mockup({ approvalStatus: "pending" })], "job-1", "job-1", null));
    await userEvent.click(screen.getByRole("button", { name: /Move the design/ }));

    act(() => mocks.dialog?.onSaved({ images: [jobImage("new-1")] }, 1));

    expect(mocks.storeEdited).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("says why a mock-up of a design its job no longer makes cannot be moved", () => {
    mocks.jobMockups = { images: [{ ...jobImage("other"), designImageId: "design-2" }] };
    renderImages(product([mockup({})], "job-1", "job-1", "run-1", "rejected"));

    expect(screen.queryByRole("button", { name: /Move the design/ })).not.toBeInTheDocument();
    expect(screen.getByText(/no longer one its batch job makes mock-ups for/)).toBeInTheDocument();
  });
});
