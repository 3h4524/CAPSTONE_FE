import { beforeEach, describe, expect, it, vi } from "vitest";

import { createPrintifyTemplate, getPrintifyTemplateJob, type PrintifyTemplateJob } from "@/api/admin-mockup-printify";
import { PrintifyTemplateDialog } from "@/components/admin/mockup-templates/printify-template-dialog";
import { renderWithQuery } from "@/test/render-with-query";
import type { MockupTemplate } from "@/types/mockup-templates";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/api/admin-mockup-printify", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  getPrintifyTemplateJob: vi.fn(),
  createPrintifyTemplate: vi.fn(),
}));
vi.mock("@/helpers/toast", () => ({ showToast: vi.fn() }));

// A Foam Trucker Hat measured through its printed front; the provider embroiders that front too.
const job = (change: Partial<PrintifyTemplateJob> = {}): PrintifyTemplateJob => ({
  jobId: "job-1",
  status: "done",
  step: null,
  error: null,
  blueprintId: 1735,
  blueprintTitle: "Foam Trucker Hat",
  blueprintImageUrl: null,
  printProviderId: 99,
  printProviderTitle: "Printify Choice",
  templateId: null,
  views: ["front"],
  colors: ["White"],
  sides: [
    {
      view: "front",
      position: "front_dtf",
      candidates: [{ camera: "front", photoUrl: "https://example.com/front.jpg", photoWidth: 1000, photoHeight: 1000, x: 300, y: 300, width: 400, height: 180 }],
      problem: null,
    },
  ],
  measuredColors: [],
  warnings: [],
  sizes: ["One size"],
  createdAt: "2026-12-03T00:00:00Z",
  baseColor: "White",
  canPrint: true,
  canEmbroider: true,
  ...change,
});

const renderReview = () => renderWithQuery(<PrintifyTemplateDialog open onOpenChange={vi.fn()} jobId="job-1" />);

describe("PrintifyTemplateDialog, choosing how a cap is made", () => {
  beforeEach(() => {
    vi.mocked(getPrintifyTemplateJob).mockReset();
    vi.mocked(createPrintifyTemplate).mockReset();
    vi.mocked(createPrintifyTemplate).mockResolvedValue({ id: "t-1", name: "Foam Trucker Hat (Printify Choice)" } as MockupTemplate);
  });

  it("asks whether a provider that prints and embroiders the front makes it embroidered, and sends the answer", async () => {
    vi.mocked(getPrintifyTemplateJob).mockResolvedValue(job());
    renderReview();

    expect(await screen.findByText(/can print or embroider the front/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("combobox", { name: "How it is made" }));
    await userEvent.click(await screen.findByRole("option", { name: "Embroidered" }));
    await userEvent.click(screen.getByRole("combobox", { name: "Product type" }));
    await userEvent.click(await screen.findByRole("option", { name: "Cap" }));
    await userEvent.click(screen.getByRole("button", { name: "Create template" }));

    await waitFor(() => expect(createPrintifyTemplate).toHaveBeenCalled());
    expect(vi.mocked(createPrintifyTemplate).mock.calls[0][1]).toMatchObject({ embroidered: true, productType: "cap" });
  });

  it("says a provider that only embroiders makes it embroidered", async () => {
    vi.mocked(getPrintifyTemplateJob).mockResolvedValue(job({ canPrint: false }));
    renderReview();

    expect(await screen.findByText(/only embroiders the front/i)).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "How it is made" })).not.toBeInTheDocument();
  });

  it("asks nothing of a product that is only printed", async () => {
    vi.mocked(getPrintifyTemplateJob).mockResolvedValue(job({ canEmbroider: false }));
    renderReview();

    expect(await screen.findByRole("button", { name: "Create template" })).toBeInTheDocument();
    expect(screen.queryByText("How it is made")).not.toBeInTheDocument();
  });
});
