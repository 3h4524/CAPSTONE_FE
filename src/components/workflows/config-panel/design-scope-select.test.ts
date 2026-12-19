import { describe, expect, it } from "vitest";

import { videoDesigns } from "@/components/workflows/config-panel/design-scope-select";
import type { RunGroup } from "@/types/video-workflow";

describe("video design selection after stopping", () => {
  it("keeps both stopped runs and selected designs whose videos have not started", () => {
    const group = {
      status: "cancelled",
      targets: [
        { key: "stopped-run", selected: false, runId: "run-1" },
        { key: "not-started", selected: true, runId: null },
        { key: "unselected", selected: false, runId: null },
      ],
    } as RunGroup;

    expect(videoDesigns(group).map((target) => target.key)).toEqual(["stopped-run", "not-started"]);
  });
});
