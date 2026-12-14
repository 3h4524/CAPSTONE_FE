import { describe, expect, it, vi } from "vitest";

import { BatchProductsStatus } from "@/components/workflows/config-panel/fields/batch-products-status";
import type { Product } from "@/types/batches";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const product = (id: string, name: string, status: string, productType: Product["productType"] = "tote_bag"): Product => ({
  id,
  batchId: "batch-1",
  name,
  productType,
  niche: null,
  keywords: [],
  productDescription: null,
  sourceNotes: null,
  status,
  createdAt: null,
});

describe("BatchProductsStatus", () => {
  it("lists the pending products apart from the ones a run already took, each with its status", () => {
    render(
      <BatchProductsStatus
        products={[
          product("1", "Strawberry Tote", "completed"),
          product("2", "Lemon Tote", "pending"),
          product("3", "Cherry Mug", "failed", "mug"),
        ]}
      />
    );
    const pending = screen.getByRole("heading", { name: "Pending, made by the next run (1)" }).parentElement!;
    expect(within(pending).getByText("Lemon Tote")).toBeInTheDocument();
    expect(within(pending).queryByText("Strawberry Tote")).not.toBeInTheDocument();

    const ran = screen.getByRole("heading", { name: "Already run (2)" }).parentElement!;
    expect(within(ran).getByText("Strawberry Tote")).toBeInTheDocument();
    expect(within(ran).getByText("completed")).toBeInTheDocument();
    expect(within(ran).getByText("Cherry Mug")).toBeInTheDocument();
    expect(within(ran).getByText("failed")).toBeInTheDocument();
  });

  it("leaves out a group with no products", () => {
    render(<BatchProductsStatus products={[product("1", "Strawberry Tote", "completed")]} />);
    expect(screen.queryByRole("heading", { name: /Pending/ })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Already run (1)" })).toBeInTheDocument();
  });

  it("shows nothing for an empty batch", () => {
    const { container } = render(<BatchProductsStatus products={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("prepares only the failed product selected for retry", async () => {
    const onRetry = vi.fn();
    render(<BatchProductsStatus products={[product("1", "Cherry Mug", "failed", "mug"), product("2", "Lemon Tote", "pending")]} onRetry={onRetry} />);

    await userEvent.click(screen.getByRole("button", { name: "Prepare Cherry Mug for retry" }));

    expect(onRetry).toHaveBeenCalledExactlyOnceWith("1");
    expect(screen.queryByRole("button", { name: "Prepare Lemon Tote for retry" })).not.toBeInTheDocument();
  });

  it("disables retry while a run or reset is in progress", () => {
    render(<BatchProductsStatus products={[product("1", "Cherry Mug", "failed", "mug")]} onRetry={vi.fn()} retryDisabled />);
    expect(screen.getByRole("button", { name: "Prepare Cherry Mug for retry" })).toBeDisabled();
  });
});
