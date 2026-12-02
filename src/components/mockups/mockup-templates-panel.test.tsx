import { beforeEach, describe, expect, it, vi } from "vitest";

import { MockupTemplatesPanel } from "@/components/mockups/mockup-templates-panel";
import { buildMockupTemplate } from "@/test/factories";
import { renderWithQuery } from "@/test/render-with-query";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({ useMockupTemplates: vi.fn() }));

vi.mock("@/hooks/queries/use-mockup-templates", () => ({ useMockupTemplates: mocks.useMockupTemplates }));
vi.mock("@/hooks/mutations/use-delete-mockup-template", () => ({ useDeleteMockupTemplate: () => ({ mutate: vi.fn(), isPending: false }) }));
vi.mock("@/components/mockups/mockup-template-form-dialog", () => ({ MockupTemplateFormDialog: () => null }));
vi.mock("@/components/mockups/mockup-template-list-item", () => ({
  MockupTemplateListItem: ({ template }: { template: { name: string } }) => <article>{template.name}</article>,
}));

const templates = Array.from({ length: 30 }, (_, index) =>
  buildMockupTemplate({ id: `t${index}`, name: `Template ${index + 1}`, productType: index < 28 ? "tshirt" : "mug", isSystemTemplate: index % 2 === 0, printify: null })
);
const cards = () => screen.getAllByRole("article").map((card) => card.textContent);
const chips = (name: string) => within(screen.getByRole("group", { name }));

describe("MockupTemplatesPanel", () => {
  beforeEach(() => {
    mocks.useMockupTemplates.mockReturnValue({ data: templates, isPending: false, isError: false, refetch: vi.fn() });
  });

  it("shows a page at a time", async () => {
    renderWithQuery(<MockupTemplatesPanel scope="seller" />);

    expect(cards()).toHaveLength(12);
    expect(screen.getByText("30 of 30 templates")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /next/i }));
    await userEvent.click(screen.getByRole("button", { name: /next/i }));
    expect(cards()).toHaveLength(6);
    expect(screen.getByRole("button", { name: /next/i })).toBeDisabled();
  });

  it("narrows them, from the first page again", async () => {
    renderWithQuery(<MockupTemplatesPanel scope="seller" />);

    await userEvent.click(screen.getByRole("button", { name: /next/i }));
    await userEvent.type(screen.getByRole("searchbox"), "template 1");
    expect(cards()[0]).toBe("Template 1");
    expect(screen.getByText("12 of 30 templates")).toBeInTheDocument();
    // One page is paged too, so the list looks the same however long it is.
    expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /next/i })).toBeDisabled();
  });

  it("narrows them by product and by whose they are", async () => {
    renderWithQuery(<MockupTemplatesPanel scope="seller" />);

    await userEvent.click(chips("Product").getByText("Mug"));
    expect(cards()).toEqual(["Template 29", "Template 30"]);
    await userEvent.click(chips("Source").getByText("Mine"));
    expect(cards()).toEqual(["Template 30"]);
  });

  it("says when none matches, and starts over", async () => {
    renderWithQuery(<MockupTemplatesPanel scope="admin" />);

    expect(screen.queryByRole("group", { name: "Source" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox"), "nothing like it");
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear the filters" }));
    expect(cards()).toHaveLength(12);
  });
});
