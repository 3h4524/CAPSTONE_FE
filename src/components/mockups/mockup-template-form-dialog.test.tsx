import { beforeEach, describe, expect, it, vi } from "vitest";

import { updateMockupTemplate } from "@/api/mockup-templates";
import { MockupTemplateFormDialog } from "@/components/mockups/mockup-template-form-dialog";
import { renderWithQuery } from "@/test/render-with-query";
import type { MockupTemplate } from "@/types/mockup-templates";
import { fireEvent, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ useEntitlements: vi.fn(), previewGarmentMask: vi.fn() }));

vi.mock("@/hooks/queries/use-entitlements", () => ({ useEntitlements: mocks.useEntitlements }));
vi.mock("@/api/mockup-templates", () => ({
  mockupTemplateKeys: { all: ["mockup-templates"] },
  createMockupTemplate: vi.fn(),
  updateMockupTemplate: vi.fn(),
  setMockupTemplateView: vi.fn(),
  previewGarmentMask: mocks.previewGarmentMask,
}));
// The photo editor measures a live image; the tests are about the form around it.
vi.mock("@/components/mockups/print-area-editor", () => ({ PrintAreaEditor: () => null }));
vi.mock("@/helpers/toast", () => ({ showToast: vi.fn() }));

const template = (printify: boolean): MockupTemplate =>
  ({
    id: "t-1",
    name: "Bella Tee",
    productType: "tshirt",
    baseImageUrl: "https://cdn/front.jpg",
    previewImageUrl: null,
    printAreaConfig: JSON.stringify({ x: 500, y: 500, width: 400, height: 400 }),
    outputWidthPx: 2048,
    outputHeightPx: 2048,
    usageCount: 0,
    isSystemTemplate: true,
    isMine: false,
    realisticPrintReady: true,
    allowRecolor: true,
    garmentMaskUrl: "https://cdn/mask.png",
    garmentColor: null,
    kind: "garment",
    printify: printify
      ? { blueprintId: 12, blueprintTitle: "Unisex Jersey Tee", printProviderId: 99, printProviderTitle: "Printify Choice", defaultSizes: ["M"], colors: [] }
      : null,
  }) as MockupTemplate;

describe("MockupTemplateFormDialog", () => {
  beforeEach(() => {
    mocks.useEntitlements.mockReset();
    mocks.useEntitlements.mockReturnValue({ data: { features: [{ code: "custom_mockup_templates", isEnabled: true }] } });
  });

  it("does not read a seller's plan for an admin's shared template", () => {
    renderWithQuery(<MockupTemplateFormDialog open template={template(false)} onClose={() => undefined} scope="admin" />);

    expect(mocks.useEntitlements).toHaveBeenCalledWith(false);
    expect(screen.queryByText("Custom mock-up templates are part of Pro.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  describe("a round product", () => {
    const mug = (printify: boolean, curve: object | null): MockupTemplate => ({
      ...template(printify),
      productType: "mug",
      printAreaConfig: JSON.stringify({ x: 500, y: 500, width: 400, height: 400, ...(curve ? { curve } : {}) }),
    });
    const curve = { x: 500, y: 500, width: 400, height: 400, angle: 110, topBow: 12, bottomBow: 12 };

    beforeEach(() => {
      vi.mocked(updateMockupTemplate).mockReset();
      vi.mocked(updateMockupTemplate).mockResolvedValue(mug(false, curve));
    });

    it("saves how round the mug on the photo is", async () => {
      renderWithQuery(<MockupTemplateFormDialog open template={mug(false, curve)} onClose={() => undefined} scope="admin" />);

      expect(screen.getByRole("checkbox", { name: "Round product" })).toBeChecked();
      fireEvent.change(screen.getByRole("slider", { name: /covers 110/i }), { target: { value: "90" } });
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(updateMockupTemplate).toHaveBeenCalled());
      expect(vi.mocked(updateMockupTemplate).mock.calls[0][1].roundness).toEqual({ angle: 90, bow: 0.03 });
    });

    it("makes it flat again when the box is unticked", async () => {
      renderWithQuery(<MockupTemplateFormDialog open template={mug(false, curve)} onClose={() => undefined} scope="admin" />);

      fireEvent.click(screen.getByRole("checkbox", { name: "Round product" }));
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(updateMockupTemplate).toHaveBeenCalled());
      expect(vi.mocked(updateMockupTemplate).mock.calls[0][1].roundness).toEqual({ angle: 0, bow: 0 });
    });

    it("is not offered on a t-shirt, nor on a Printify mug, whose curve is measured", async () => {
      const { unmount } = renderWithQuery(<MockupTemplateFormDialog open template={template(false)} onClose={() => undefined} scope="admin" />);
      expect(screen.queryByRole("checkbox", { name: "Round product" })).not.toBeInTheDocument();
      unmount();

      renderWithQuery(<MockupTemplateFormDialog open template={mug(true, curve)} onClose={() => undefined} scope="admin" />);
      expect(screen.queryByRole("checkbox", { name: "Round product" })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(updateMockupTemplate).toHaveBeenCalled());
      expect(vi.mocked(updateMockupTemplate).mock.calls[0][1].roundness).toBeUndefined();
    });
  });

  describe("a mug measured on Printify", () => {
    const photo = (id: string, view: string, place: string): MockupTemplate => ({
      ...template(true),
      id,
      name: "Mug",
      productType: "mug",
      allowRecolor: false,
      printAreaConfig: JSON.stringify({ x: 500, y: 500, width: 400, height: 400, view, place, printifyBox: { x: 0.3, y: 0, width: 0.3, height: 1 } }),
    });
    const mug = { ...photo("c", "front", "center"), views: [photo("l", "left", "left"), photo("r", "right", "right")] };

    it("has its places, from left to right, and no other side to add", () => {
      renderWithQuery(<MockupTemplateFormDialog open template={mug} onClose={() => undefined} scope="admin" />);

      expect(screen.getAllByRole("tab").map((tab) => tab.getAttribute("aria-label"))).toEqual(["Left", "Center", "Right"]);
      // The photo it is pictured by, its handle in sight.
      expect(screen.getByRole("tab", { name: "Right" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("region", { name: "Right photo" })).toBeInTheDocument();
      expect(screen.queryByText(/sleeve|garment/i)).not.toBeInTheDocument();
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    });

    it("keeps its places' names when saved", async () => {
      vi.mocked(updateMockupTemplate).mockReset();
      vi.mocked(updateMockupTemplate).mockResolvedValue(mug);
      renderWithQuery(<MockupTemplateFormDialog open template={mug} onClose={() => undefined} scope="admin" />);

      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

      await waitFor(() => expect(updateMockupTemplate).toHaveBeenCalledTimes(3));
      expect(vi.mocked(updateMockupTemplate).mock.calls.map(([, input]) => input.name)).toEqual(["Mug", "Mug - Left", "Mug - Right"]);
    });

    it("has no strip when it was made with one photo", () => {
      renderWithQuery(<MockupTemplateFormDialog open template={{ ...photo("c", "front", ""), views: [] }} onClose={() => undefined} scope="admin" />);

      expect(screen.queryByRole("tab")).not.toBeInTheDocument();
      expect(screen.getByRole("region", { name: "Main photo photo" })).toBeInTheDocument();
    });
  });

  it("keeps a Printify template's photo and print area as Printify's", () => {
    renderWithQuery(<MockupTemplateFormDialog open template={template(true)} onClose={() => undefined} scope="admin" />);

    expect(screen.getByText("The photos and Printify's print area stay as they are while the template is linked to Printify: place the design inside it. Measure a side again, or unlink it, in Printify settings.")).toBeInTheDocument();
    expect(screen.queryByText("Replace photo")).not.toBeInTheDocument();
  });

  it("places a Printify template's design inside Printify's print area", () => {
    const linked = template(true);
    linked.printAreaConfig = JSON.stringify({ x: 550, y: 520, width: 200, height: 150, printifyFrame: { x: 500, y: 500, width: 400, height: 400 } });
    renderWithQuery(<MockupTemplateFormDialog open template={linked} onClose={() => undefined} scope="admin" />);

    expect(screen.getByText(/The green dashed box is Printify's print area/)).toBeInTheDocument();
    const x = screen.getByRole("spinbutton", { name: "X" });
    expect(x).toBeEnabled();
    fireEvent.change(x, { target: { value: "650" } });
    expect(x).toHaveValue(650);
    // Past the frame's left edge: moved back inside it.
    fireEvent.change(x, { target: { value: "100" } });
    expect(x).toHaveValue(500);
  });

  it("offers a Printify template only its Printify colors", () => {
    const linked = template(true);
    linked.printify!.colors = [{ name: "Maroon", hex: "#5B1A2B" }];
    renderWithQuery(<MockupTemplateFormDialog open template={linked} onClose={() => undefined} scope="admin" />);

    expect(screen.getByRole("button", { name: /Maroon/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Navy/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add color" })).not.toBeInTheDocument();
  });

  it("lets a seller replace the photo of their own template", () => {
    renderWithQuery(<MockupTemplateFormDialog open template={{ ...template(false), isSystemTemplate: false, isMine: true }} onClose={() => undefined} />);

    expect(mocks.useEntitlements).toHaveBeenCalledWith(true);
    expect(screen.getByText("Replace photo")).toBeInTheDocument();
  });
});
