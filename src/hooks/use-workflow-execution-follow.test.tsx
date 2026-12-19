import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type * as VideoWorkflowApi from "@/api/video-workflow";
import { useWorkflowExecution } from "@/hooks/use-workflow-execution";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowRunStore } from "@/stores/workflow-run";
import { buildWorkflowNode } from "@/test/factories";
import type { WorkflowRun } from "@/types/video-workflow";
import type { WorkflowNodeType } from "@/types/workflow";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  startGroup: vi.fn(),
  cancelGroup: vi.fn(),
  resumeGroup: vi.fn(),
  getRunGroup: vi.fn(),
  getRun: vi.fn(),
  runAction: vi.fn(),
  closeRun: vi.fn(),
  estimate: vi.fn(),
  batchStart: vi.fn(),
  batchCancel: vi.fn(),
  toast: vi.fn(),
  group: { current: undefined as unknown },
  run: { current: undefined as WorkflowRun | undefined },
  busy: { current: false },
  search: { current: "" },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: (url: string) => {
      mocks.search.current = url.split("?")[1] ?? "";
      window.history.replaceState(null, "", url);
    },
  }),
  useSearchParams: () => new URLSearchParams(mocks.search.current),
}));
vi.mock("@/api/run-groups", () => ({ getRunGroup: mocks.getRunGroup, listRunGroups: vi.fn().mockResolvedValue([]), runGroupKeys: { detail: (id: string) => [id], list: (id: string) => [id] } }));
vi.mock("@/helpers/run-cost", () => ({ confirmRunCost: mocks.estimate }));
vi.mock("@/api/video-workflow", async (importOriginal) => ({
  ...await importOriginal<typeof VideoWorkflowApi>(),
  getWorkflowRun: mocks.getRun,
  actOnWorkflowRun: mocks.runAction,
}));
vi.mock("@/helpers/shop-connections", () => ({ publishConnectionIssue: () => null }));
vi.mock("@/helpers/toast", () => ({ showWorkflowActionToast: mocks.toast }));
vi.mock("@/hooks/mutations/use-run-group-actions", () => ({
  useStartRunGroup: () => ({ mutateAsync: mocks.startGroup, isPending: false }),
  useCancelRunGroup: () => ({ mutate: mocks.cancelGroup, isPending: false }),
  useResumeRunGroup: () => ({ mutateAsync: mocks.resumeGroup, isPending: false }),
}));
vi.mock("@/hooks/queries/use-run-group", () => ({
  ACTIVE_RUN_GROUP_STATUSES: ["waiting_for_targets", "running"],
  useRunGroup: () => ({ data: mocks.group.current }),
}));
vi.mock("@/hooks/queries/use-shop-connections", () => ({ useShopConnections: () => ({}) }));
vi.mock("@/hooks/use-run-group-sync", () => ({ useRunGroupSync: () => {} }));
vi.mock("@/hooks/use-workflow-runtime", () => ({
  VIDEO_RUN_PARAM: "run",
  useVideoRunSync: () => {},
  useWorkflowRuntime: () => ({ run: mocks.run.current, runId: mocks.run.current?.id ?? null, isRunning: false, isPending: false, startRun: vi.fn(), closeRun: mocks.closeRun, cancelRun: vi.fn() }),
}));
vi.mock("@/hooks/use-batch-run", () => ({
  BATCH_JOB_PARAM: "job",
  NEXT_PART_PARAM: "then",
  applySelectionAndGenerateMockups: vi.fn(),
  useBatchRun: () => ({ isBusy: mocks.busy.current, start: mocks.batchStart, cancel: mocks.batchCancel }),
}));

const node = (type: WorkflowNodeType, config: Record<string, unknown> = {}) =>
  buildWorkflowNode({ id: type, data: { type, label: type, config, status: "idle" } });
const started = { id: "group-1", revision: 1, status: "waiting_for_targets", preparing: true, targets: [], batchJobId: "job-1", workflowId: "wf" };

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
const render = () => renderHook(() => useWorkflowExecution("wf", false), { wrapper });
const open = (gateMode: string) =>
  useWorkflowStore.setState({
    workflowId: "wf",
    revision: 3,
    isDirty: false,
    nodes: [node("product-input"), node("design-image"), node("apply-mockup"), node("approval-gate", { mode: gateMode }), node("publish-printify")],
  });

describe("a run that starts with its designs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.group.current = undefined;
    mocks.run.current = undefined;
    mocks.busy.current = false;
    mocks.search.current = "";
    window.history.replaceState(null, "", "/workflows");
    useWorkflowRunStore.getState().reset();
    // As the real one: the job enters the URL with the note that the rest follows.
    mocks.batchStart.mockImplementation(() => {
      useWorkflowRunStore.setState({ batchJobId: "job-1" });
      mocks.search.current = "job=job-1&then=video";
      window.history.replaceState(null, "", "/workflows?job=job-1&then=video");
      return Promise.resolve("started");
    });
    mocks.startGroup.mockResolvedValue(started);
    mocks.resumeGroup.mockResolvedValue({ ...started, status: "running" });
    mocks.estimate.mockResolvedValue(true);
    mocks.getRunGroup.mockResolvedValue({ ...started, revision: 7 });
  });

  it.each(["standard", "ai_shot"])("Run resumes the cancelled group with saved %s settings without estimating or starting a new run", async (mode) => {
    open("manual");
    useWorkflowStore.setState({ nodes: [node("product-input"), node("generate-video", { mode, durationSeconds: 5 })] });
    const cancelled = { ...started, status: "cancelled", preparing: false, revision: 4,
      targets: [{ runId: "run-1", config: { mode }, selected: true, mockupCount: 1 }] };
    mocks.group.current = cancelled;
    mocks.getRunGroup.mockResolvedValue({ ...cancelled, revision: 9 });
    mocks.search.current = "group=group-1&run=run-1";
    window.history.replaceState(null, "", `/workflows?${mocks.search.current}`);
    const { result } = render();

    await act(() => result.current.start());

    expect(mocks.resumeGroup).toHaveBeenCalledExactlyOnceWith({ groupId: "group-1", expectedRevision: 9 });
    expect(mocks.estimate).not.toHaveBeenCalled();
    expect(mocks.startGroup).not.toHaveBeenCalled();
    expect(mocks.batchStart).not.toHaveBeenCalled();
    expect(mocks.closeRun).not.toHaveBeenCalled();
    expect(window.location.search).toBe("?group=group-1&run=run-1");
  });

  it("Run refuses unsaved changes to a cancelled group before any estimate or resume", async () => {
    open("manual");
    useWorkflowStore.setState({ isDirty: true });
    mocks.group.current = { ...started, status: "cancelled", preparing: false };
    const { result } = render();

    await act(() => result.current.start());

    expect(mocks.toast).toHaveBeenCalledWith("warning", "Save your configuration before running.");
    expect(mocks.resumeGroup).not.toHaveBeenCalled();
    expect(mocks.estimate).not.toHaveBeenCalled();
  });

  it("Run keeps the cancelled group when resume fails instead of falling through to a new AI run", async () => {
    open("manual");
    mocks.group.current = { ...started, status: "cancelled", preparing: false };
    mocks.getRunGroup.mockResolvedValue({ ...started, status: "cancelled", revision: 9 });
    mocks.resumeGroup.mockRejectedValueOnce(new Error("Standard video quota reached"));
    const { result } = render();

    await act(() => result.current.start());

    expect(mocks.toast).toHaveBeenCalledWith("error", expect.stringContaining("Standard video quota reached"));
    expect(mocks.estimate).not.toHaveBeenCalled();
    expect(mocks.startGroup).not.toHaveBeenCalled();
    expect(mocks.closeRun).not.toHaveBeenCalled();
  });

  it("Run reads current status and does not resume a group already resumed elsewhere", async () => {
    open("manual");
    mocks.group.current = { ...started, status: "cancelled", preparing: false };
    mocks.getRunGroup.mockResolvedValue({ ...started, status: "running", revision: 10 });
    const { result } = render();

    await act(() => result.current.start());

    expect(mocks.resumeGroup).not.toHaveBeenCalled();
    expect(mocks.estimate).not.toHaveBeenCalled();
    expect(mocks.batchStart).not.toHaveBeenCalled();
  });

  it("Run submits only one resume when clicked twice while reading the cancelled group", async () => {
    open("manual");
    const cancelled = { ...started, status: "cancelled", preparing: false };
    mocks.group.current = cancelled;
    let answer: (group: typeof cancelled) => void = () => {};
    mocks.getRunGroup.mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
    const { result } = render();
    let starting: Promise<void> = Promise.resolve();
    await act(async () => {
      starting = result.current.start();
      await result.current.start();
    });

    await act(async () => { answer(cancelled); await starting; });

    expect(mocks.resumeGroup).toHaveBeenCalledTimes(1);
    expect(mocks.estimate).not.toHaveBeenCalled();
  });

  it("Run resumes a cancelled single video after switching it to Photo motion", async () => {
    open("manual");
    useWorkflowStore.setState({ nodes: [node("product-input", { productId: "product-1" }), node("generate-video", { mode: "standard", durationSeconds: 5 })] });
    const run = { id: "run-1", workflowId: "wf", productId: "product-1", status: "cancelled", revision: 4, nodes: [] } as unknown as WorkflowRun;
    mocks.run.current = run;
    mocks.getRun.mockResolvedValue({ ...run, revision: 8 });
    mocks.runAction.mockResolvedValue({ ...run, status: "running", revision: 9 });
    const { result } = render();

    await act(() => result.current.start());

    expect(mocks.runAction).toHaveBeenCalledExactlyOnceWith({ runId: "run-1", expectedRevision: 8, action: "resume" });
    expect(mocks.estimate).not.toHaveBeenCalled();
    expect(mocks.startGroup).not.toHaveBeenCalled();
    expect(mocks.closeRun).not.toHaveBeenCalled();
  });

  it("restores run focus when a running group loads before the workflow graph", () => {
    open("manual");
    useWorkflowStore.setState({ isRunning: false });
    mocks.group.current = { ...started, status: "running" };
    const { result, rerender } = renderHook((ready) => useWorkflowExecution("wf", ready), {
      wrapper, initialProps: false,
    });
    expect(result.current.isRunning).toBe(true);
    expect(useWorkflowStore.getState().isRunning).toBe(false);

    rerender(true);

    expect(useWorkflowStore.getState().isRunning).toBe(true);
  });

  it("starts the run of the job at once and follows it from the URL", async () => {
    open("auto");
    const { result } = render();

    await act(() => result.current.start());

    expect(mocks.startGroup).toHaveBeenCalledTimes(1);
    expect(mocks.startGroup.mock.calls[0][0]).toMatchObject({ workflowId: "wf", revision: 3, batchJobId: "job-1" });
    const query = new URLSearchParams(window.location.search);
    expect(query.get("job")).toBe("job-1");
    expect(query.get("group")).toBe("group-1");
    expect(query.has("then")).toBe(false);
  });

  it("does not start it twice once the mock-ups are done", async () => {
    open("auto");
    const { result, rerender } = render();
    await act(() => result.current.start());

    act(() => useWorkflowRunStore.setState({ mockupState: "done" }));
    rerender();

    expect(mocks.startGroup).toHaveBeenCalledTimes(1);
  });

  it("starts it after the mock-ups, saying nothing, when the server cannot follow the designs", async () => {
    open("auto");
    mocks.startGroup.mockRejectedValueOnce(new Error("DesignsNotReady"));
    const { result, rerender } = render();
    await act(() => result.current.start());
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(new URLSearchParams(window.location.search).get("then")).toBe("video");

    act(() => useWorkflowRunStore.setState({ mockupState: "done" }));
    rerender();

    await waitFor(() => expect(mocks.startGroup).toHaveBeenCalledTimes(2));
  });

  it("leaves a manual Mockup Approval as it was", async () => {
    open("manual");
    const { result } = render();

    await act(() => result.current.start());

    expect(mocks.startGroup).not.toHaveBeenCalled();
  });

  it("stops the designs and the run together, at the run's current revision", async () => {
    open("auto");
    useWorkflowRunStore.setState({ batchJobId: "job-1" });
    mocks.group.current = started;
    mocks.busy.current = true;
    const { result } = render();

    act(() => result.current.cancel());

    expect(mocks.batchCancel).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(mocks.cancelGroup).toHaveBeenCalledWith({ groupId: "group-1", expectedRevision: 7 }));
  });

  it("stops the run too when it was still being started", async () => {
    open("auto");
    let answer: (group: typeof started) => void = () => {};
    mocks.startGroup.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const { result, rerender } = render();
    let starting: Promise<void> = Promise.resolve();
    await act(async () => {
      starting = result.current.start();
      await Promise.resolve();
    });
    await waitFor(() => expect(mocks.startGroup).toHaveBeenCalled());
    mocks.busy.current = true;
    rerender();

    act(() => result.current.cancel());
    await act(async () => {
      answer(started);
      await starting;
    });

    expect(mocks.cancelGroup).toHaveBeenCalledWith({ groupId: "group-1", expectedRevision: 1 });
  });
});
