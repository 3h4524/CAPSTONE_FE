import { beforeEach, describe, expect, it, vi } from "vitest";

import { AiBackgroundPicker } from "@/components/workflows/config-panel/fields/ai-background-picker";
import type {
  AiVideoBackgroundCatalog,
  AiVideoBackgroundCategory,
  AiVideoSceneOptions,
} from "@/types/video-workflow";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const background = (code: string, name: string, category: AiVideoBackgroundCategory) => ({
  code,
  name,
  category,
  description: `${name} description`,
  thumbnailUrl: `https://res.cloudinary.com/demo/image/upload/${code}-thumb.jpg`,
  previewUrl: `https://res.cloudinary.com/demo/image/upload/${code}.jpg`,
});

const catalog: AiVideoBackgroundCatalog = {
  defaultCode: "white_cyclorama",
  templateCodes: ["fabric_glide_reference", "macro_detail_reference", "cinematic_showcase_reference"],
  backgrounds: [
    background("white_cyclorama", "White Cyclorama", "studio"),
    background("brick_alley", "Brick Alley", "outdoor"),
    background("seaside_boardwalk", "Seaside Boardwalk", "outdoor"),
  ],
};

const mocks = vi.hoisted(() => ({ catalog: undefined as AiVideoBackgroundCatalog | undefined }));

vi.mock("@/hooks/queries/use-ai-video-backgrounds", () => ({
  useAiVideoBackgrounds: () => ({ data: mocks.catalog }),
}));

const scene = (templateCode: string, mode = "ai") => ({ templateCode, mode }) as AiVideoSceneOptions;

describe("AiBackgroundPicker", () => {
  beforeEach(() => {
    mocks.catalog = catalog;
  });

  it("shows the white cyclorama when no background is chosen and counts the reference scenes", () => {
    render(
      <AiBackgroundPicker
        value={null}
        scenes={[scene("fabric_glide_reference"), scene("cinematic_product_showcase"), scene("macro_detail_reference")]}
        disabled={false}
        onChange={vi.fn()}
      />
    );

    expect(screen.getByText("White Cyclorama")).toBeInTheDocument();
    expect(screen.getByText("Used by 2 scenes")).toBeInTheDocument();
  });

  it("chooses another background in the popup only when it is applied", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<AiBackgroundPicker value="white_cyclorama" scenes={[]} disabled={false} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "Change" }));
    const dialog = screen.getByRole("dialog");
    const options = within(dialog).getByRole("radiogroup");
    expect(within(options).getByRole("radio", { name: "White Cyclorama" })).toHaveAttribute("aria-checked", "true");

    await user.click(within(options).getByRole("radio", { name: "Brick Alley" }));
    expect(onChange).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Use this background" }));

    expect(onChange).toHaveBeenCalledWith("brick_alley");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("groups the backgrounds by kind and previews the one being chosen", async () => {
    const user = userEvent.setup();
    render(<AiBackgroundPicker value={null} scenes={[]} disabled={false} onChange={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Change" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: /Studio/ })).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { name: /Outdoors/ })).toBeInTheDocument();
    expect(within(dialog).getByText("Selected: White Cyclorama")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("radio", { name: "Seaside Boardwalk" }));
    expect(within(dialog).getByText("Selected: Seaside Boardwalk")).toBeInTheDocument();
    expect(within(dialog).getByRole("img", { name: "Preview of the Seaside Boardwalk background" })).toBeInTheDocument();
  });

  it("keeps the background when the popup is cancelled", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<AiBackgroundPicker value="seaside_boardwalk" scenes={[]} disabled={false} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "Change" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("radio", { name: "Brick Alley" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Seaside Boardwalk")).toBeInTheDocument();
  });

  it("warns about a background that is no longer offered", () => {
    render(<AiBackgroundPicker value="moon_base" scenes={[]} disabled={false} onChange={vi.fn()} />);

    expect(screen.getByText(/no longer offered/)).toBeInTheDocument();
  });

  it("cannot be opened while the backgrounds load or the settings are locked", () => {
    mocks.catalog = undefined;
    const { rerender } = render(<AiBackgroundPicker value={null} scenes={[]} disabled={false} onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Change" })).toBeDisabled();

    mocks.catalog = catalog;
    rerender(<AiBackgroundPicker value={null} scenes={[]} disabled onChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Change" })).toBeDisabled();
  });
});
