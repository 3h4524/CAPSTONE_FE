import { describe, expect, it } from "vitest";

import { isEditableTarget } from "@/components/workflows/media/video-timeline-editor";

const input = (type: string) => Object.assign(document.createElement("input"), { type });

describe("isEditableTarget", () => {
  it("leaves the keys typed in a text field to the field, so a space or Delete edits the text", () => {
    expect(isEditableTarget(document.createElement("textarea"))).toBe(true);
    expect(isEditableTarget(input("text"))).toBe(true);
    expect(isEditableTarget(input("number"))).toBe(true);
    expect(isEditableTarget(document.createElement("select"))).toBe(true);
  });

  it("keeps the editor's shortcuts everywhere else", () => {
    expect(isEditableTarget(document.createElement("div"))).toBe(false);
    expect(isEditableTarget(document.createElement("button"))).toBe(false);
    expect(isEditableTarget(input("range"))).toBe(false);
    expect(isEditableTarget(input("color"))).toBe(false);
    expect(isEditableTarget(window)).toBe(false);
  });
});
