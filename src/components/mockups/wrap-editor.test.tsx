import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { WrapEditor } from "@/components/mockups/wrap-editor";
import { centerOf } from "@/helpers/wrap-layout";
import { buildMockupTemplate } from "@/test/factories";
import type { WrapItem, WrapPlace } from "@/types/mockup-templates";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const photo = (id: string, place: WrapPlace, x: number) =>
  buildMockupTemplate({
    id,
    name: "Ceramic mug",
    productType: "mug",
    printAreaConfig: JSON.stringify({ x: 1, y: 1, width: 4, height: 4, place, curve: { aspect: 0.6 }, printifyBox: { x, y: 0, width: 0.3, height: 1 } }),
  });
const mug = { ...photo("center", "center", 0.35), views: [photo("left", "left", 0.05), photo("right", "right", 0.65)] };
const at = (x: number): WrapItem => ({ x: x - 0.1, y: 0.3, width: 0.2, height: 0.4, rotation: 0 });

const show = (start: WrapItem[], props: Partial<Parameters<typeof WrapEditor>[0]> = {}) => {
  const last = { items: start };
  const Host = () => {
    const [items, setItems] = useState(start);
    return (
      <WrapEditor
        template={mug}
        items={items}
        onChange={(next) => {
          last.items = next;
          setItems(next);
        }}
        {...props}
      />
    );
  };
  const view = render(<Host />);
  // The print is 1000 by 500 pixels.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 1000, height: 500 } as DOMRect);
  return { last, view };
};
const item = (index: number) => screen.getByTestId(`wrap-item-${index}`);
const place = (name: RegExp) => screen.getByRole("checkbox", { name });
const pointer = (target: HTMLElement, from: [number, number], to: [number, number], init = {}) => {
  fireEvent.pointerDown(target, { button: 0, pointerId: 1, clientX: from[0], clientY: from[1] });
  fireEvent.pointerMove(target, { pointerId: 1, clientX: to[0], clientY: to[1], ...init });
  fireEvent.pointerUp(target, { pointerId: 1 });
};

describe("WrapEditor", () => {
  it("drags the design anywhere on the print, held to it", () => {
    const { last } = show([at(0.2)], { designUrl: "https://cdn/design.png" });

    pointer(item(0), [200, 250], [300, 300]);
    expect(last.items[0]).toMatchObject({ x: 0.2, y: 0.4 });
    pointer(item(0), [300, 300], [2000, 300]);
    expect(last.items[0].x).toBeCloseTo(0.8);
    expect(within(item(0)).getByAltText("")).toHaveAttribute("src", "https://cdn/design.png");
  });

  it("takes it to the middle of a place, unless Alt is held", () => {
    const { last } = show([at(0.2)]);

    pointer(item(0), [200, 250], [495, 250]);
    expect(centerOf(last.items[0]).x).toBeCloseTo(0.5);
    pointer(item(0), [500, 250], [495, 250], { altKey: true });
    expect(centerOf(last.items[0]).x).toBeCloseTo(0.495);
  });

  it("resizes it by a corner and turns it by the round handle", () => {
    const { last } = show([at(0.5)]);

    pointer(within(item(0)).getAllByTestId("wrap-resize")[0], [400, 250], [450, 250]);
    expect(last.items[0]).toMatchObject({ width: 0.1, height: 0.2 });
    pointer(within(item(0)).getByTestId("wrap-turn"), [500, 100], [600, 350]);
    expect(last.items[0].rotation).toBe(135);
  });

  it("adds a copy beside it, and removes one but never the last", async () => {
    const { last } = show([at(0.3)]);
    expect(screen.getByRole("button", { name: "Remove" })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: "Add a copy" }));
    expect(last.items.map((copy) => Math.round(centerOf(copy).x * 100))).toEqual([30, 50]);
    await userEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(last.items).toHaveLength(1);
  });

  it("moves by the arrow keys and removes by Delete", () => {
    const { last } = show([at(0.3), at(0.7)]);

    fireEvent.keyDown(item(1), { key: "ArrowRight" });
    expect(centerOf(last.items[1]).x).toBeCloseTo(0.705);
    fireEvent.keyDown(item(1), { key: "Delete" });
    expect(last.items).toHaveLength(1);
    fireEvent.keyDown(item(0), { key: "Delete" });
    expect(last.items).toHaveLength(1);
  });

  it("prints a place or leaves it out by its mug", async () => {
    const { last } = show([at(0.2), at(0.8)]);
    expect(place(/handle on the left/i)).toBeChecked();
    expect(place(/handle behind/i)).not.toBeChecked();

    await userEvent.click(place(/handle behind/i));
    expect(last.items).toHaveLength(3);
    await userEvent.click(place(/handle on the left/i));
    expect(last.items).toHaveLength(2);
    await userEvent.click(place(/handle behind/i));
    expect(place(/handle on the right/i)).toBeDisabled();
  });

  it("repeats it as a pattern over the whole print", async () => {
    const { last } = show([at(0.5), at(0.8)]);
    expect(screen.queryByTestId("wrap-pattern")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("switch", { name: "Create pattern" }));
    // Of one copy: the others would lie on top of its own.
    expect(last.items).toHaveLength(1);
    expect(last.items[0].pattern).toEqual({ kind: "grid", spacingX: 0, spacingY: 0 });
    expect(screen.getByRole("button", { name: "Add a copy" })).toBeDisabled();
    expect(screen.getByTestId("wrap-pattern").children.length).toBeGreaterThan(4);
    expect(place(/handle on the left/i)).toBeChecked();
    expect(place(/handle on the left/i)).toBeDisabled();

    await userEvent.click(screen.getByRole("radio", { name: "Brick horizontal" }));
    fireEvent.change(screen.getByRole("slider", { name: /gap sideways/i }), { target: { value: "0.5" } });
    expect(last.items[0].pattern).toEqual({ kind: "brick_horizontal", spacingX: 0.5, spacingY: 0 });

    await userEvent.click(screen.getByRole("switch", { name: "Create pattern" }));
    expect(last.items[0].pattern).toBeNull();
  });

  it("centers it up and down, and goes back to the start", async () => {
    const { last } = show([{ ...at(0.5), y: 0 }], { resetTo: [at(0.2)] });

    await userEvent.click(screen.getByRole("button", { name: "Center vertically" }));
    expect(centerOf(last.items[0]).y).toBeCloseTo(0.5);
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(last.items).toEqual([at(0.2)]);
    expect(screen.queryByRole("button", { name: "Reset" })).not.toBeInTheDocument();
  });

  it("changes nothing while it is disabled", () => {
    const { last } = show([at(0.2)], { disabled: true });

    pointer(item(0), [200, 250], [300, 300]);
    fireEvent.keyDown(item(0), { key: "ArrowRight" });
    expect(last.items).toEqual([at(0.2)]);
  });

  it("is nothing for a template without places", () => {
    const { container } = render(<WrapEditor template={buildMockupTemplate({ id: "tee", productType: "tshirt" })} items={[]} onChange={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });
});
