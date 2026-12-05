import { describe, expect, it } from "vitest";

import { runGroupPollMs } from "@/hooks/queries/use-run-group";
import type { RunGroup } from "@/types/video-workflow";

const group = (status: RunGroup["status"]) => ({ status }) as RunGroup;

describe("runGroupPollMs", () => {
  it("still reads a running batch now and then while the hub is connected, in case an event was missed", () => {
    expect(runGroupPollMs(group("running"), true)).toBe(30_000);
    expect(runGroupPollMs(group("waiting_for_targets"), true)).toBe(30_000);
  });

  it("reads it more often while the hub is down", () => {
    expect(runGroupPollMs(group("running"), false)).toBe(15_000);
  });

  it("stops once the batch is over, or before it has loaded", () => {
    expect(runGroupPollMs(group("completed"), true)).toBe(false);
    expect(runGroupPollMs(group("cancelled"), false)).toBe(false);
    expect(runGroupPollMs(undefined, false)).toBe(false);
  });
});
