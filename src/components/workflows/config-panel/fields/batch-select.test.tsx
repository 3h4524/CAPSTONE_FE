import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type * as BatchesApi from "@/api/batches";
import type * as MockupTemplatesApi from "@/api/mockup-templates";
import { BatchSelect } from "@/components/workflows/config-panel/fields/batch-select";
import { useWorkflowStore } from "@/stores/workflow";
import { renderWithQuery } from "@/test/render-with-query";
import type { Product } from "@/types/batches";
import { fireEvent, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  products: {} as Record<string, { id: string; productType: string; status: string }[]>,
  toast: vi.fn(),
  reset: vi.fn(),
  displayProducts: undefined as Product[] | undefined,
}));

vi.mock("@/hooks/queries/use-batches", () => ({
  useBatches: () => ({
    data: [
      { id: "mugs", name: "Mugs", productLine: "drinkware", productCount: 1, defaultNiche: null },
      { id: "shirts", name: "Shirts", productLine: "apparel", productCount: 2, defaultNiche: null },
    ],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@/hooks/queries/use-batch-products", () => ({ useBatchProducts: () => ({ data: mocks.displayProducts }) }));
vi.mock("@/hooks/mutations/use-reset-batch-products", () => ({ useResetBatchProducts: () => ({ mutate: mocks.reset, isPending: false }) }));
vi.mock("@/api/batches", async (original) => ({
  ...(await original<typeof BatchesApi>()),
  listBatchProducts: (batchId: string) => Promise.resolve(mocks.products[batchId] ?? []),
}));
vi.mock("@/api/mockup-templates", async (original) => ({
  ...(await original<typeof MockupTemplatesApi>()),
  listMockupTemplates: () => Promise.resolve([
    { id: "magic-mug", name: "Magic Mug", productType: "mug", usageCount: 1, printify: { colors: [{ name: "White", hex: "#ffffff" }] } },
    { id: "tee", name: "Tee", productType: "tshirt", usageCount: 1, printify: { colors: [{ name: "White", hex: "#fafafa" }] } },
  ]),
}));
vi.mock("@/helpers/toast", () => ({ showWorkflowActionToast: mocks.toast }));
// A plain select stands in for the panel's Radix one.
vi.mock("@/components/workflows/config-panel/fields/option-select", () => ({
  OptionSelect: ({ value, options, onChange }: { value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) => (
    <select aria-label="Batch" value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">None</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ),
}));

const node = (id: string, type: string, config: Record<string, unknown>) => ({ id, type: "workflow", position: { x: 0, y: 0 }, data: { type, label: type, config } });

const applyMockupConfig = () => useWorkflowStore.getState().nodes.find((item) => item.data.type === "apply-mockup")?.data.config;

// The form writes the batch to Product Input as it changes, as the config panel does.
const renderSelect = () =>
  renderWithQuery(
    <BatchSelect
      value="mugs"
      placeholder="Choose"
      onChange={(batchId) => {
        const input = useWorkflowStore.getState().nodes.find((item) => item.data.type === "product-input")!;
        useWorkflowStore.getState().updateNodeConfig(input.id, { ...input.data.config, batchId });
      }}
    />
  );

describe("BatchSelect", () => {
  beforeEach(() => {
    mocks.products = {
      mugs: [{ id: "p1", productType: "mug", status: "pending" }],
      shirts: [{ id: "p2", productType: "tshirt", status: "pending" }],
    };
    mocks.toast.mockReset();
    mocks.reset.mockReset();
    mocks.displayProducts = undefined;
    useWorkflowStore.setState({
      nodes: [
        node("input", "product-input", { batchId: "mugs" }),
        node("mockup", "apply-mockup", { mockupTemplateIds: ["magic-mug"], templateColors: { "magic-mug": ["#ffffff"] }, mockupTarget: "printify" }),
      ],
      edges: [],
    } as never);
  });
  afterEach(() => {
    useWorkflowStore.setState(useWorkflowStore.getInitialState(), true);
  });

  it("moves Apply mock-up to templates of the new batch's product types, and says so", async () => {
    const { getByLabelText } = renderSelect();

    fireEvent.change(getByLabelText("Batch"), { target: { value: "shirts" } });

    await waitFor(() => expect(applyMockupConfig()?.mockupTemplateIds).toEqual(["tee"]));
    expect(applyMockupConfig()?.templateColors).toEqual({ "magic-mug": ["#ffffff"], tee: ["#fafafa"] });
    expect(mocks.toast).toHaveBeenCalledWith("info", expect.stringMatching(/match this batch/));
  });

  it("prepares all failed products in the selected batch without resetting pending products", () => {
    mocks.displayProducts = [
      { id: "failed-1", name: "First", status: "failed", productType: "mug" },
      { id: "failed-2", name: "Second", status: "failed", productType: "mug" },
      { id: "pending", name: "Waiting", status: "pending", productType: "mug" },
    ] as Product[];
    const { getByRole } = renderSelect();

    fireEvent.click(getByRole("button", { name: "Prepare all 2 failed products" }));

    expect(mocks.reset).toHaveBeenCalledWith({ batchId: "mugs", productIds: ["failed-1", "failed-2"] });
  });

  it("leaves templates that already fit the batch as they are", async () => {
    mocks.products.shirts = [{ id: "p2", productType: "mug", status: "pending" }];
    const { getByLabelText } = renderSelect();

    fireEvent.change(getByLabelText("Batch"), { target: { value: "shirts" } });

    await waitFor(() => expect(useWorkflowStore.getState().nodes[0].data.config.batchId).toBe("shirts"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(applyMockupConfig()?.mockupTemplateIds).toEqual(["magic-mug"]);
    expect(mocks.toast).not.toHaveBeenCalled();
  });
});
