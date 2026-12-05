import { beforeEach, describe, expect, it, vi } from "vitest";

import { MockupApprovalPreview, waitingTileCount } from "@/components/workflows/nodes/preview/mockup-approval-preview";
import type { RunGroup } from "@/types/video-workflow";
import type { WorkflowNodeData } from "@/types/workflow";
import { render, screen } from "@testing-library/react";

const group = vi.hoisted(() => ({ value: undefined as RunGroup | undefined }));
vi.mock("@/hooks/queries/use-run-group", () => ({
  useRunGroupId: () => "group-1",
  useRunGroup: () => ({ data: group.value }),
}));

const gate = (mode: "manual" | "auto") =>
  ({ type: "approval-gate", label: "Mockup Approval", config: { mode }, status: "running" }) as unknown as WorkflowNodeData;

const withTargets = (previews: (string | null)[]) => {
  group.value = {
    targets: previews.map((previewUrl, index) => ({
      key: `t${index}`,
      productName: `Product ${index + 1}`,
      designLabel: `Design ${index + 1}`,
      previewUrl,
    })),
  } as unknown as RunGroup;
};

const skeletons = (container: HTMLElement) => container.querySelectorAll('[data-slot="skeleton"]');

describe("waitingTileCount", () => {
  it("has a tile per design, two to four, even", () => {
    expect(waitingTileCount(0, 0)).toBe(2);
    expect(waitingTileCount(1, 0)).toBe(2);
    expect(waitingTileCount(3, 1)).toBe(4);
    expect(waitingTileCount(9, 4)).toBe(4);
  });
});

describe("MockupApprovalPreview", () => {
  beforeEach(() => {
    group.value = undefined;
  });

  it("pulses skeleton tiles while the mock-ups are being prepared", () => {
    const { container } = render(<MockupApprovalPreview data={gate("manual")} status="running" />);
    expect(skeletons(container)).toHaveLength(2);
    expect(screen.getByText("Preparing")).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("aria-busy", "true");
  });

  it("puts each mock-up that arrived in place of a skeleton", () => {
    withTargets(["https://img/m1.png", null, null]);
    const { container } = render(<MockupApprovalPreview data={gate("auto")} status="running" />);
    expect(screen.getByAltText("Design 1")).toBeInTheDocument();
    expect(skeletons(container)).toHaveLength(3);
    expect(screen.getByText("Approving")).toBeInTheDocument();
  });

  it("keeps pulsing at a manual review while the server still stores the mock-ups", () => {
    withTargets([]);
    group.value = { ...group.value!, preparing: true };
    const { container } = render(<MockupApprovalPreview data={gate("manual")} status="waiting_for_input" />);
    expect(skeletons(container)).toHaveLength(2);
    expect(screen.getByText("Preparing")).toBeInTheDocument();
  });

  it("shows nothing once the mock-ups are there to review or the step is done", () => {
    withTargets(["https://img/m1.png"]);
    for (const status of ["waiting_for_input", "success"] as const) {
      const { container, unmount } = render(<MockupApprovalPreview data={gate("manual")} status={status} />);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });
});
