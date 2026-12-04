import { beforeEach, describe, expect, it, vi } from "vitest";

import { saveDesignWrap } from "@/api/mockup-templates";
import { WrapEditDialog } from "@/components/batch-jobs/wrap-edit-dialog";
import { buildMockupTemplate } from "@/test/factories";
import { renderWithQuery } from "@/test/render-with-query";
import type { GenerateAllMockupsResult, WrapItem, WrapPlace } from "@/types/mockup-templates";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("@/api/mockup-templates", () => ({ saveDesignWrap: vi.fn() }));

const photo = (id: string, place: WrapPlace, x: number) =>
  buildMockupTemplate({
    id,
    productType: "mug",
    printAreaConfig: JSON.stringify({ x: 1, y: 1, width: 4, height: 4, place, curve: { aspect: 0.6 }, printifyBox: { x, y: 0, width: 0.3, height: 1 } }),
  });
const mug = { ...photo("mug", "center", 0.35), views: [photo("left", "left", 0.05), photo("right", "right", 0.65)] };
const at = (x: number): WrapItem => ({ x: x - 0.1, y: 0.3, width: 0.2, height: 0.4, rotation: 0 });
const result = (values: Partial<GenerateAllMockupsResult>): GenerateAllMockupsResult => ({ generatedCount: 0, noDesignImageCount: 0, noCompatibleTemplateCount: 0, errors: [], images: [], ...values });

const show = (values: Partial<GenerateAllMockupsResult>) => {
  const handlers = { onClose: vi.fn(), onSaved: vi.fn(), onOtherSettings: vi.fn() };
  renderWithQuery(<WrapEditDialog batchJobId="job" template={mug} designImageId="d1" designUrl={null} productName="Tea Rex" result={result(values)} {...handlers} />);
  return handlers;
};
const save = () => screen.getByRole("button", { name: "Save changes" });

describe("WrapEditDialog", () => {
  beforeEach(() => {
    vi.mocked(saveDesignWrap).mockReset();
    vi.mocked(saveDesignWrap).mockResolvedValue(result({ generatedCount: 1 }));
  });

  it("starts from the job's arrangement and saves this design's own", async () => {
    const { onSaved } = show({ templateWraps: { mug: [at(0.2)] } });
    expect(save()).toBeDisabled();

    await userEvent.click(screen.getByRole("checkbox", { name: /handle on the right/i }));
    await userEvent.click(save());

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const [jobId, input] = vi.mocked(saveDesignWrap).mock.calls[0];
    expect([jobId, input.designImageId, input.mockupTemplateId]).toEqual(["job", "d1", "mug"]);
    expect(input.items).toHaveLength(2);
  });

  it("follows the job again when it is put back where the job has it", async () => {
    show({ templateWraps: { mug: [at(0.2)] }, designWraps: { d1: { mug: [at(0.5)] } } });

    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await userEvent.click(save());

    await waitFor(() => expect(saveDesignWrap).toHaveBeenCalled());
    expect(vi.mocked(saveDesignWrap).mock.calls[0][1].items).toBeNull();
  });

  it("says why it could not be saved, and opens the other settings", async () => {
    vi.mocked(saveDesignWrap).mockRejectedValue(new Error("The job is running."));
    const { onSaved, onOtherSettings } = show({});

    await userEvent.click(screen.getByRole("checkbox", { name: /handle behind/i }));
    await userEvent.click(save());
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: /Template and background/ }));
    expect(onOtherSettings).toHaveBeenCalled();
  });
});
