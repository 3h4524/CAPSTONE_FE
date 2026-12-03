import { describe, expect, it, vi } from "vitest";

import { WrapPreview } from "@/components/mockups/wrap-preview";
import { buildMockupTemplate } from "@/test/factories";
import type { WrapItem, WrapPlace } from "@/types/mockup-templates";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const photo = (id: string, place: WrapPlace, x: number) =>
  buildMockupTemplate({
    id,
    productType: "mug",
    baseImageUrl: `https://cdn/${id}.jpg`,
    outputWidthPx: 2048,
    outputHeightPx: 2048,
    printAreaConfig: JSON.stringify({
      x: 632, y: 627, width: 746, height: 935, place,
      curve: { x: 632, y: 627, width: 746, height: 935, angle: 88, topBow: 28, bottomBow: 56, aspect: 0.85 },
      printifyBox: { x, y: 0, width: 0.31, height: 1 },
    }),
  });
const mug = { ...photo("center", "center", 0.345), views: [photo("left", "left", 0.03), photo("right", "right", 0.655)] };
const at = (x: number): WrapItem => ({ x: x - 0.1, y: 0.1, width: 0.2, height: 0.8, rotation: 0 });

describe("WrapPreview", () => {
  it("shows the photo that leads, and the others on demand", async () => {
    const { container } = render(<WrapPreview template={mug} items={[at(0.2), at(0.8)]} />);
    const shown = () => container.querySelector("img")?.getAttribute("src");

    expect(shown()).toBe("https://cdn/right.jpg");
    expect(screen.getByRole("radio", { name: "Right" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Center" })).toHaveAttribute("title", expect.stringContaining("no mock-up"));
    await userEvent.click(screen.getByRole("radio", { name: "Left" }));
    expect(shown()).toBe("https://cdn/left.jpg");
  });

  it("bends the print around the product, column by column", () => {
    const context = { save: vi.fn(), restore: vi.fn(), translate: vi.fn(), rotate: vi.fn(), fillRect: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn() };
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as CanvasRenderingContext2D);

    render(<WrapPreview template={mug} items={[at(0.5), { ...at(0.8), rotation: 90 }]} />);

    expect(context.fillRect).toHaveBeenCalledTimes(2);
    expect(context.rotate).toHaveBeenCalledWith(Math.PI / 2);
    // Right up to the mug's edge, and to the end of the print beside the handle, on a preview 640 pixels wide.
    expect(context.drawImage.mock.calls.length).toBeGreaterThan(270);
    expect(context.drawImage.mock.calls.length).toBeLessThan(300);
    getContext.mockRestore();
  });

  it("is nothing for a template without places", () => {
    const { container } = render(<WrapPreview template={buildMockupTemplate({ id: "tee", productType: "tshirt" })} items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
