import { describe, expect, it, vi } from "vitest";

import type { PrintifyBlueprint } from "@/api/printify";
import { BlueprintPicker } from "@/components/shop/printify-publish-dialog";
import { renderWithQuery } from "@/test/render-with-query";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const blueprint = (values: Partial<PrintifyBlueprint>): PrintifyBlueprint => ({
  id: 1,
  title: "Kids Hoodie",
  brand: "AWDIS",
  model: "JH001J",
  imageUrl: "https://images/1",
  imageUrls: ["https://images/1", "https://images/2"],
  ...values,
});
const show = (items: PrintifyBlueprint[], onChange = vi.fn()) => {
  renderWithQuery(<BlueprintPicker value={null} onChange={onChange} search={() => Promise.resolve(items)} queryKey="test-blueprints" />);
  return onChange;
};

describe("BlueprintPicker", () => {
  it("shows a product's pictures large without choosing it", async () => {
    const onChange = show([blueprint({})]);

    await userEvent.click(await screen.findByRole("button", { name: "View Kids Hoodie larger" }));
    expect(screen.getByRole("heading", { name: "Kids Hoodie · AWDIS JH001J" })).toBeInTheDocument();
    expect(screen.getByText("1 / 2")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Next image" }));
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("shows the one picture an older server gives", async () => {
    show([blueprint({ imageUrls: undefined })]);

    await userEvent.click(await screen.findByRole("button", { name: "View Kids Hoodie larger" }));
    expect(screen.getByRole("img", { name: "Kids Hoodie" })).toHaveAttribute("src", "https://images/1");
    expect(screen.queryByRole("button", { name: "Next image" })).not.toBeInTheDocument();
  });

  it("asks Printify for pictures of the size shown", async () => {
    const url = "https://images.printify.com/66c428ea";
    show([blueprint({ imageUrl: url, imageUrls: [url] })]);

    const thumbnail = await screen.findByRole("button", { name: "View Kids Hoodie larger" });
    expect(thumbnail.querySelector("img")).toHaveAttribute("src", `${url}?s=320`);
    await userEvent.click(thumbnail);
    expect(screen.getByRole("img", { name: "Kids Hoodie" })).toHaveAttribute("src", `${url}?s=1200`);
  });

  it("chooses a product by its name, also one without a picture", async () => {
    const item = blueprint({ imageUrl: null, imageUrls: [] });
    const onChange = show([item]);

    await userEvent.click(await screen.findByRole("button", { name: /Kids Hoodie/ }));
    expect(onChange).toHaveBeenCalledWith(item);
  });
});
