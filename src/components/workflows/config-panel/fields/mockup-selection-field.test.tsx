import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { MockupSelectionField } from "@/components/workflows/config-panel/fields/mockup-selection-field";
import type { WorkflowNodeConfig } from "@/types/workflow";
import { render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  counts: { tshirt: 2 } as Record<string, number> | undefined,
  toast: vi.fn(),
}));

vi.mock("@/hooks/use-run-product-types", () => ({
  useRunProductTypeCounts: () => mocks.counts,
  useWorkflowBatchId: () => "batch",
}));
vi.mock("@/hooks/queries/use-mockup-templates", () => ({
  useMockupTemplates: () => ({
    data: [
      { id: "magic-mug", name: "Magic Mug", productType: "mug", usageCount: 1, baseImageUrl: "https://example.com/mug.png", allowRecolor: false, printify: { colors: [{ name: "White", hex: "#ffffff" }] } },
      { id: "tee", name: "Printify Tee", productType: "tshirt", usageCount: 1, baseImageUrl: "https://example.com/tee.png", allowRecolor: true, printify: { colors: [{ name: "White", hex: "#fafafa" }] } },
    ],
    isPending: false,
    isError: false,
  }),
}));
vi.mock("@/helpers/toast", () => ({ showWorkflowActionToast: mocks.toast }));

let saved: WorkflowNodeConfig = {};

// The field as the config panel holds it: the selection itself is a controlled value, the rest lives in the form.
const Field = ({ initialIds, config }: { initialIds: string[]; config: WorkflowNodeConfig }) => {
  const form = useForm<WorkflowNodeConfig>({ defaultValues: config });
  const [ids, setIds] = useState(initialIds);
  saved = { ...form.watch(), mockupTemplateIds: ids };
  return (
    <FormProvider {...form}>
      <MockupSelectionField
        templateColorsName="templateColors"
        templateBackgroundsName="templateBackgrounds"
        templatePlacementsName="templatePlacements"
        templateWrapsName="templateWraps"
        targetName="mockupTarget"
        value={ids}
        onChange={setIds}
      />
    </FormProvider>
  );
};

const renderField = (initialIds: string[], config: WorkflowNodeConfig = { mockupTarget: "printify" }) =>
  render(<Field initialIds={initialIds} config={config} />);

describe("MockupSelectionField", () => {
  beforeEach(() => {
    mocks.counts = { tshirt: 2 };
    mocks.toast.mockReset();
  });

  it("swaps a template left from another batch for one of this batch's product types", async () => {
    renderField(["magic-mug"], { mockupTarget: "printify", templateColors: { "magic-mug": ["#ffffff"] } });

    await waitFor(() => expect(saved.mockupTemplateIds).toEqual(["tee"]));
    expect(saved.templateColors).toEqual({ "magic-mug": ["#ffffff"], tee: ["#fafafa"] });
    expect(screen.getByText("Printify Tee")).toBeInTheDocument();
    expect(screen.queryByText(/not used in this run/)).not.toBeInTheDocument();
    expect(mocks.toast).toHaveBeenCalledTimes(1);
  });

  it("leaves a selection that fits the batch alone", async () => {
    renderField(["tee"]);

    expect(await screen.findByText("Printify Tee")).toBeInTheDocument();
    expect(saved.mockupTemplateIds).toEqual(["tee"]);
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("waits until the batch's product types are known", () => {
    mocks.counts = undefined;
    renderField(["magic-mug"]);

    expect(screen.getByText("Magic Mug")).toBeInTheDocument();
    expect(saved.mockupTemplateIds).toEqual(["magic-mug"]);
  });
});
