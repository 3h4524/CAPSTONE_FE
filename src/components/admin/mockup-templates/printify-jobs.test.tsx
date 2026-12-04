import { beforeEach, describe, expect, it, vi } from "vitest";

import { dismissPrintifyTemplateJob, listPrintifyTemplateJobs, type PrintifyTemplateJob } from "@/api/admin-mockup-printify";
import { PrintifyJobs } from "@/components/admin/mockup-templates/printify-jobs";
import { renderWithQuery } from "@/test/render-with-query";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/api/admin-mockup-printify", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  listPrintifyTemplateJobs: vi.fn(),
  dismissPrintifyTemplateJob: vi.fn(),
}));
vi.mock("@/helpers/toast", () => ({ showToast: vi.fn() }));

const job = (change: Partial<PrintifyTemplateJob>): PrintifyTemplateJob =>
  ({
    jobId: "job-1",
    status: "done",
    step: null,
    error: null,
    blueprintTitle: "White Ceramic Mug, 11oz",
    printProviderTitle: "Printify Choice",
    sides: [],
    ...change,
  }) as PrintifyTemplateJob;

describe("PrintifyJobs", () => {
  beforeEach(() => {
    vi.mocked(listPrintifyTemplateJobs).mockReset();
    vi.mocked(dismissPrintifyTemplateJob).mockReset();
    vi.mocked(dismissPrintifyTemplateJob).mockResolvedValue(undefined);
  });

  it("leads back to a job whose window was closed, to choose its photo", async () => {
    const done = job({});
    vi.mocked(listPrintifyTemplateJobs).mockResolvedValue([done]);
    const onOpen = vi.fn();
    renderWithQuery(<PrintifyJobs onOpen={onOpen} />);

    await userEvent.click(await screen.findByRole("button", { name: "Choose a photo" }));

    expect(onOpen).toHaveBeenCalledWith(done);
  });

  it("tells what a running job does, which can be followed but not dismissed", async () => {
    vi.mocked(listPrintifyTemplateJobs).mockResolvedValue([job({ status: "running", step: "Reading the mock-ups of the center" })]);
    renderWithQuery(<PrintifyJobs onOpen={vi.fn()} />);

    expect(await screen.findByRole("button", { name: "Follow" })).toBeInTheDocument();
    expect(screen.getByText(/reading printify’s photos \(center\)/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /forget/i })).not.toBeInTheDocument();
  });

  it("shows why a job failed and forgets it", async () => {
    vi.mocked(listPrintifyTemplateJobs).mockResolvedValue([job({ status: "failed", error: "Printify made no mock-ups." })]);
    renderWithQuery(<PrintifyJobs onOpen={vi.fn()} />);

    expect(await screen.findByText("Printify made no mock-ups.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /forget/i }));

    await waitFor(() => expect(dismissPrintifyTemplateJob).toHaveBeenCalled());
    expect(vi.mocked(dismissPrintifyTemplateJob).mock.calls[0][0]).toBe("job-1");
  });

  it("is nothing without jobs", async () => {
    vi.mocked(listPrintifyTemplateJobs).mockResolvedValue([]);
    const { container } = renderWithQuery(<PrintifyJobs onOpen={vi.fn()} />);

    await waitFor(() => expect(listPrintifyTemplateJobs).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
