import { beforeEach, describe, expect, it, vi } from "vitest";

import { showToast, showWorkflowActionToast } from "@/helpers/toast";
import { useWorkflowStore } from "@/stores/workflow";
import { useWorkflowContentIssuesStore } from "@/stores/workflow-content-issues";
import { buildWorkflowDetail, buildWorkflowNode } from "@/test/factories";
import type { RunGroup, WorkflowRun } from "@/types/video-workflow";
import type { WorkflowNode, WorkflowNodeConfig } from "@/types/workflow";
import { act, renderHook } from "@testing-library/react";

import { useWorkflowSave } from "./use-workflow-save";

const mocks = vi.hoisted(() => ({
  updateWorkflow: vi.fn(),
  storeConfig: vi.fn(),
  storeRunConfig: vi.fn(),
  run: null as WorkflowRun | null,
  group: null as RunGroup | null,
}));

vi.mock("@xyflow/react", () => ({ useReactFlow: () => ({ getViewport: () => ({ x: 0, y: 0, zoom: 1 }) }) }));
vi.mock("@/hooks/mutations/use-update-workflow", () => ({
  useUpdateWorkflow: () => ({ mutate: mocks.updateWorkflow, isPending: false }),
}));
vi.mock("@/hooks/mutations/use-run-group-actions", () => ({
  useUpdateRunGroupDesignConfig: () => ({ mutate: mocks.storeConfig, isPending: false }),
}));
vi.mock("@/hooks/queries/use-run-group", () => ({
  useRunGroupId: () => "group-1",
  useRunGroup: () => ({ data: mocks.group }),
}));
vi.mock("@/hooks/queries/use-workflow-run", () => ({ useWorkflowRun: () => ({ data: mocks.run }) }));
vi.mock("@/hooks/mutations/use-workflow-run-action", () => ({
  useWorkflowRunAction: () => ({ mutate: mocks.storeRunConfig, isPending: false }),
}));
vi.mock("@/helpers/toast", () => ({ showWorkflowActionToast: vi.fn(), showToast: vi.fn() }));

const initialState = useWorkflowStore.getState();
const shared: WorkflowNodeConfig = { mode: "standard", durationSeconds: 6 };
const own: WorkflowNodeConfig = { mode: "standard", durationSeconds: 10 };
const product = { kind: "design" as const, key: "p1:d1", productId: "p1", artworkGroupKey: "d1", label: "June Rose Tee", runId: null };

const video = (config: WorkflowNodeConfig): WorkflowNode =>
  buildWorkflowNode({ id: "video", data: { type: "generate-video", label: "Generate Video", config, status: "idle" } });

const group = (status: RunGroup["status"]): RunGroup =>
  ({ id: "group-1", workflowId: "workflow-1", status, revision: 3, targets: [] }) as unknown as RunGroup;

const savedDefinitionConfig = () =>
  mocks.updateWorkflow.mock.calls[0][0].input.definition.nodes.find((node: { id: string }) => node.id === "video").config;

describe("useWorkflowSave with a product chosen on Generate Video", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.group = group("waiting_for_targets");
    mocks.updateWorkflow.mockImplementation((_input, options) => options?.onSuccess?.(buildWorkflowDetail()));
    mocks.storeConfig.mockImplementation((_input, options) => options?.onSuccess?.(mocks.group));
    useWorkflowStore.setState(initialState, true);
    const nodes = [video(shared)];
    useWorkflowStore.setState({ workflowId: "workflow-1", nodes, edges: [], savedGraph: { nodes, edges: [] }, isDirty: false });
  });

  const edit = (config: WorkflowNodeConfig) => {
    const store = useWorkflowStore.getState();
    store.enterDesignScope(product, own);
    store.updateNodeConfig("video", config);
  };

  it("stores the edited settings for that product, then saves the workflow with the shared ones", () => {
    edit({ ...own, durationSeconds: 12 });
    const { result } = renderHook(() => useWorkflowSave());

    act(() => result.current.saveWorkflow());

    expect(mocks.storeConfig).toHaveBeenCalledWith(
      expect.objectContaining({
        groupId: "group-1",
        expectedRevision: 3,
        productId: "p1",
        artworkGroupKey: "d1",
        config: expect.objectContaining({ durationSeconds: 12 }),
      }),
      expect.anything()
    );
    expect(savedDefinitionConfig()).toEqual(shared);
    expect(useWorkflowStore.getState().isDirty).toBe(false);
    expect(useWorkflowStore.getState().designScope?.baseConfig).toMatchObject({ durationSeconds: 12 });
  });

  it("leaves the product alone when only the shared settings changed", () => {
    useWorkflowStore.getState().updateNodeConfig("video", { ...shared, durationSeconds: 8 });
    const { result } = renderHook(() => useWorkflowSave());

    act(() => result.current.saveWorkflow());

    expect(mocks.storeConfig).not.toHaveBeenCalled();
    expect(mocks.updateWorkflow).toHaveBeenCalledOnce();
  });

  it("does not report success when the group refuses the design's settings", () => {
    mocks.group = group("running");
    mocks.storeConfig.mockImplementation((_input, options) => options?.onError?.(new Error("The videos have started.")));
    edit({ ...own, durationSeconds: 12 });
    const { result } = renderHook(() => useWorkflowSave());

    act(() => result.current.saveWorkflow());

    expect(mocks.storeConfig).toHaveBeenCalledOnce();
    expect(mocks.updateWorkflow).not.toHaveBeenCalled();
    expect(showWorkflowActionToast).not.toHaveBeenCalled();
    expect(useWorkflowStore.getState().isDirty).toBe(true);
  });

  it("keeps the workflow unsaved when the product's settings are refused", () => {
    mocks.storeConfig.mockImplementation(() => {});
    edit({ ...own, durationSeconds: 12 });
    const { result } = renderHook(() => useWorkflowSave());

    act(() => result.current.saveWorkflow());

    expect(mocks.updateWorkflow).not.toHaveBeenCalled();
    expect(useWorkflowStore.getState().isDirty).toBe(true);
  });

  it("keeps shared edits made during save unsaved", () => {
    let finish: (() => void) | undefined;
    mocks.updateWorkflow.mockImplementation((_input, options) => { finish = () => options?.onSuccess?.(buildWorkflowDetail()); });
    useWorkflowStore.getState().updateNodeConfig("video", { ...shared, durationSeconds: 8 });
    const onSaved = vi.fn();
    const { result } = renderHook(() => useWorkflowSave());
    act(() => result.current.saveWorkflow(undefined, { onSaved }));
    act(() => useWorkflowStore.getState().updateNodeConfig("video", { ...shared, durationSeconds: 12 }));
    act(() => finish?.());

    expect(savedDefinitionConfig()).toMatchObject({ durationSeconds: 8 });
    expect(useWorkflowStore.getState().savedGraph.nodes[0].data.config).toMatchObject({ durationSeconds: 8 });
    expect(useWorkflowStore.getState().isDirty).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe("saving a design after its video run exists", () => {
  const scope = { ...product, runId: "run-1" };
  const config = { ...own, aiScenes: [{ mode: "ai", customPrompt: "A calm product showcase." }] };
  const blocked = { response: { data: { code: "ContentPolicyViolation", detail: "Content is blocked (in scene 1 custom prompt)." } } };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.group = group("cancelled");
    mocks.run = { id: "run-1", workflowId: "workflow-1", revision: 9, status: "cancelled" } as WorkflowRun;
    mocks.storeRunConfig.mockImplementation((_input, options) => options?.onSuccess?.(mocks.run));
    mocks.updateWorkflow.mockImplementation((_input, options) => options?.onSuccess?.(buildWorkflowDetail({ revision: 5 })));
    useWorkflowStore.setState(initialState, true);
    useWorkflowContentIssuesStore.getState().clear();
    const nodes = [video(shared)];
    useWorkflowStore.setState({ workflowId: "workflow-1", nodes, edges: [], savedGraph: { nodes, edges: [] }, isDirty: false });
    useWorkflowStore.getState().enterDesignScope(scope, own);
    useWorkflowStore.getState().updateNodeConfig("video", config);
  });

  it.each(["cancelled", "failed", "waiting_for_review", "waiting_for_input"])("persists a %s run's edited prompt before reporting it saved", (status) => {
    mocks.run = { ...mocks.run!, status };
    const onSaved = vi.fn();
    const { result } = renderHook(() => useWorkflowSave());
    act(() => result.current.saveWorkflow(undefined, { onSaved }));

    expect(mocks.storeRunConfig).toHaveBeenCalledWith({ runId: "run-1", expectedRevision: 9, action: "save_config", config }, expect.anything());
    expect(mocks.storeConfig).not.toHaveBeenCalled();
    expect(savedDefinitionConfig()).toEqual(shared);
    expect(useWorkflowStore.getState().designScope?.baseConfig).toEqual(config);
    expect(useWorkflowStore.getState().isDirty).toBe(false);
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it("sends a blocked prompt to the run guardrail and keeps it unsaved on refusal", () => {
    mocks.storeRunConfig.mockImplementation((_input, options) => options?.onError?.(blocked));
    useWorkflowStore.getState().updateNodeConfig("video", { ...config, aiScenes: [{ mode: "ai", customPrompt: "giết người" }] });
    const onSaved = vi.fn();
    const { result } = renderHook(() => useWorkflowSave());
    act(() => result.current.saveWorkflow(undefined, { onSaved }));

    expect(mocks.storeRunConfig.mock.calls[0][0].config.aiScenes[0].customPrompt).toBe("giết người");
    expect(mocks.updateWorkflow).not.toHaveBeenCalled();
    expect(showWorkflowActionToast).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith("error", expect.stringContaining("blocked"));
    expect(useWorkflowStore.getState().isDirty).toBe(true);
    expect(useWorkflowContentIssuesStore.getState().issues).toEqual([expect.objectContaining({ nodeId: "video", field: "aiScenes.0.customPrompt" })]);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("can save a corrected prompt after a guardrail refusal", () => {
    mocks.storeRunConfig.mockImplementationOnce((_input, options) => options?.onError?.(blocked));
    const { result } = renderHook(() => useWorkflowSave());
    act(() => result.current.saveWorkflow());
    expect(useWorkflowStore.getState().isDirty).toBe(true);
    act(() => useWorkflowStore.getState().updateNodeConfig("video", { ...config, aiScenes: [{ mode: "ai", customPrompt: "A slow camera pan." }] }));
    act(() => result.current.saveWorkflow());

    expect(mocks.storeRunConfig).toHaveBeenCalledTimes(2);
    expect(useWorkflowStore.getState().isDirty).toBe(false);
    expect(useWorkflowContentIssuesStore.getState().issues).toEqual([]);
  });

  it.each(["StaleRevision", "InvalidCheckpoint", "NetworkError"])("does not report success after a %s failure", (code) => {
    mocks.storeRunConfig.mockImplementation((_input, options) => options?.onError?.({ response: { data: { code, detail: "Save refused." } } }));
    const onSaved = vi.fn();
    const { result } = renderHook(() => useWorkflowSave());
    act(() => result.current.saveWorkflow(undefined, { onSaved }));

    expect(mocks.updateWorkflow).not.toHaveBeenCalled();
    expect(useWorkflowStore.getState().designScope?.baseConfig).toEqual(own);
    expect(useWorkflowStore.getState().isDirty).toBe(true);
    expect(showWorkflowActionToast).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("does not apply a save response to another workflow", () => {
    let finish: (() => void) | undefined;
    mocks.updateWorkflow.mockImplementation((_input, options) => { finish = () => options?.onSuccess?.(buildWorkflowDetail()); });
    const onSaved = vi.fn();
    const { result } = renderHook(() => useWorkflowSave());
    act(() => result.current.saveWorkflow(undefined, { onSaved }));
    act(() => useWorkflowStore.setState({ workflowId: "workflow-2", revision: 22 }));
    act(() => finish?.());

    expect(useWorkflowStore.getState().workflowId).toBe("workflow-2");
    expect(useWorkflowStore.getState().revision).toBe(22);
    expect(showWorkflowActionToast).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("keeps edits made during save dirty and does not auto-run them", () => {
    let finish: (() => void) | undefined;
    mocks.updateWorkflow.mockImplementation((_input, options) => { finish = () => options?.onSuccess?.(buildWorkflowDetail()); });
    const onSaved = vi.fn();
    const { result } = renderHook(() => useWorkflowSave());
    act(() => result.current.saveWorkflow(undefined, { onSaved }));
    act(() => useWorkflowStore.getState().updateNodeConfig("video", { ...config, durationSeconds: 14 }));
    act(() => finish?.());

    expect(useWorkflowStore.getState().designScope?.baseConfig).toEqual(config);
    expect(useWorkflowStore.getState().isDirty).toBe(true);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("does not mark another design saved if the selection changes during save", () => {
    let finish: (() => void) | undefined;
    mocks.storeRunConfig.mockImplementation((_input, options) => { finish = () => options?.onSuccess?.(mocks.run); });
    const { result } = renderHook(() => useWorkflowSave());
    act(() => result.current.saveWorkflow());
    act(() => useWorkflowStore.getState().enterDesignScope({ ...scope, key: "p2:d2", productId: "p2", runId: "run-2" }, own));
    act(() => useWorkflowStore.getState().updateNodeConfig("video", { ...own, durationSeconds: 16 }));
    act(() => finish?.());

    expect(useWorkflowStore.getState().designScope?.key).toBe("p2:d2");
    expect(useWorkflowStore.getState().designScope?.baseConfig).toEqual(own);
    expect(useWorkflowStore.getState().isDirty).toBe(true);
  });

  it("does not claim to save a run whose revision has not loaded", () => {
    mocks.run = null;
    const { result } = renderHook(() => useWorkflowSave());
    act(() => result.current.saveWorkflow());
    expect(mocks.storeRunConfig).not.toHaveBeenCalled();
    expect(mocks.updateWorkflow).not.toHaveBeenCalled();
    expect(useWorkflowStore.getState().isDirty).toBe(true);
    expect(showWorkflowActionToast).toHaveBeenCalledWith("warning", expect.stringContaining("loading"));
  });
});

describe("useWorkflowSave with a product of the batch chosen before a run", () => {
  const before = { kind: "product" as const, key: "product:p1", productId: "p1", artworkGroupKey: "", label: "June Rose Tee", runId: null };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.group = null;
    mocks.updateWorkflow.mockImplementation((_input, options) => options?.onSuccess?.(buildWorkflowDetail()));
    useWorkflowStore.setState(initialState, true);
    const nodes = [video(shared)];
    useWorkflowStore.setState({ workflowId: "workflow-1", nodes, edges: [], savedGraph: { nodes, edges: [] }, isDirty: false });
  });

  it("keeps the product's settings in the workflow, beside the shared ones", () => {
    const store = useWorkflowStore.getState();
    store.enterDesignScope(before, shared);
    store.updateNodeConfig("video", { ...shared, durationSeconds: 12 });
    const { result } = renderHook(() => useWorkflowSave());

    act(() => result.current.saveWorkflow());

    expect(mocks.storeConfig).not.toHaveBeenCalled();
    expect(savedDefinitionConfig()).toEqual({ ...shared, productConfigs: { p1: { ...shared, durationSeconds: 12 } } });
    expect(useWorkflowStore.getState().isDirty).toBe(false);
    expect(useWorkflowStore.getState().designScope?.baseConfig).toMatchObject({ durationSeconds: 12 });
  });

  it("puts the product back on the shared settings when its settings match them again", () => {
    const withOwn = { ...shared, productConfigs: { p1: own } };
    const nodes = [video(withOwn)];
    useWorkflowStore.setState({ nodes, savedGraph: { nodes, edges: [] } });
    const store = useWorkflowStore.getState();
    store.enterDesignScope(before, own);
    store.updateNodeConfig("video", shared);
    const { result } = renderHook(() => useWorkflowSave());

    act(() => result.current.saveWorkflow());

    expect(savedDefinitionConfig()).toEqual(shared);
    expect(useWorkflowStore.getState().isDirty).toBe(false);
  });
});
