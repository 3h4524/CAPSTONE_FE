import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCanvasShortcuts } from "@/hooks/use-canvas-shortcuts";
import { useWorkflowStore } from "@/stores/workflow";
import { buildWorkflowNode } from "@/test/factories";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReactFlow, ReactFlowProvider } from "@xyflow/react";

vi.mock("@/helpers/toast", () => ({ showWorkflowActionToast: vi.fn() }));

const initialState = useWorkflowStore.getState();
const saveWorkflow = vi.fn();
const nodeTypes = { workflow: () => <div>Video node</div> };

const Shortcuts = () => {
  useCanvasShortcuts({ saveWorkflow });
  return <button type="button">Canvas focus</button>;
};

const Editor = () => {
  const { nodes, edges, onNodesChange, onEdgesChange } = useWorkflowStore();
  return (
    <>
      <ReactFlowProvider>
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} deleteKeyCode={null}>
          <Shortcuts />
        </ReactFlow>
      </ReactFlowProvider>
      <aside>
        <p>Settings help</p>
        <label>Advanced prompt<textarea defaultValue="Showcase" /></label>
        <label>Scene name<input defaultValue="Scene 1" /></label>
        <div contentEditable suppressContentEditableWarning><span data-testid="editable-child">Custom prompt</span></div>
        <button type="button">Panel focus</button>
      </aside>
      <div role="dialog" aria-label="Video settings"><button type="button">Dialog focus</button></div>
    </>
  );
};

const graphIds = () => useWorkflowStore.getState().nodes.map((node) => node.id);

beforeEach(() => {
  useWorkflowStore.setState(initialState, true);
  const nodes = [
    buildWorkflowNode({ id: "video", selected: true }),
    buildWorkflowNode({ id: "listing", selected: false }),
  ];
  const edges = [{ id: "video-listing", source: "video", target: "listing" }];
  useWorkflowStore.setState({ nodes, edges, selectedNodeIds: ["video"], savedGraph: { nodes, edges } });
});

describe("canvas keyboard ownership", () => {
  it("edits the advanced prompt with Backspace and Delete without deleting its node", async () => {
    render(<Editor />);
    const user = userEvent.setup();
    const prompt = screen.getByRole("textbox", { name: "Advanced prompt" });
    await user.click(prompt);
    await user.keyboard("{End}{Backspace}{Home}{Delete}");
    expect(prompt).toHaveValue("howcas");
    expect(graphIds()).toEqual(["video", "listing"]);
    expect(useWorkflowStore.getState().edges).toHaveLength(1);
    expect(useWorkflowStore.getState().isDirty).toBe(false);
  });

  it.each(["Panel focus", "Dialog focus"])("leaves the graph unchanged for shortcuts on %s", async (name) => {
    render(<Editor />);
    act(() => useWorkflowStore.getState().addNode(buildWorkflowNode({ id: "added" })));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name }));
    await user.keyboard("{Backspace}{Delete}{Control>}z{/Control}{Control>}y{/Control}{Control>}a{/Control}{Escape}");
    expect(graphIds()).toEqual(["video", "listing", "added"]);
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["added"]);
  });

  it.each(["Advanced prompt", "Scene name", "editable-child"])("keeps undo and selection inside %s", (name) => {
    render(<Editor />);
    act(() => useWorkflowStore.getState().addNode(buildWorkflowNode({ id: "added" })));
    const target = name === "editable-child" ? screen.getByTestId(name) : screen.getByRole("textbox", { name });
    fireEvent.keyDown(target, { key: "z", ctrlKey: true });
    fireEvent.keyDown(target, { key: "a", ctrlKey: true });
    fireEvent.keyDown(target, { key: "Backspace" });
    expect(graphIds()).toEqual(["video", "listing", "added"]);
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["added"]);
  });

  it.each(["Backspace", "Delete"])("deletes from the canvas with %s and supports undo/redo", async (key) => {
    render(<Editor />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Canvas focus" }));
    await user.keyboard(`{${key}}`);
    await waitFor(() => expect(graphIds()).toEqual(["listing"]));
    expect(useWorkflowStore.getState().edges).toEqual([]);
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect(graphIds()).toEqual(["video", "listing"]);
    expect(useWorkflowStore.getState().edges).toHaveLength(1);
    fireEvent.keyDown(document.body, { key: "y", ctrlKey: true });
    expect(graphIds()).toEqual(["listing"]);
    expect(useWorkflowStore.getState().edges).toEqual([]);
  });

  it("still deletes a selected edge without deleting any node", async () => {
    useWorkflowStore.setState({
      nodes: useWorkflowStore.getState().nodes.map((node) => ({ ...node, selected: false })),
      selectedNodeIds: [],
      edges: [{ id: "video-listing", source: "video", target: "listing", selected: true }],
    });
    render(<Editor />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Canvas focus" }));
    await user.keyboard("{Delete}");
    await waitFor(() => expect(useWorkflowStore.getState().edges).toEqual([]));
    expect(graphIds()).toEqual(["video", "listing"]);
  });

  it("stops body and stale-focus shortcuts after clicking outside the canvas", async () => {
    render(<Editor />);
    await userEvent.click(screen.getByRole("button", { name: "Canvas focus" }));
    fireEvent.pointerDown(screen.getByText("Settings help"));
    fireEvent.keyDown(screen.getByRole("button", { name: "Canvas focus" }), { key: "Delete" });
    fireEvent.keyDown(document.body, { key: "Backspace" });
    fireEvent.keyDown(document.body, { key: "a", ctrlKey: true });
    expect(graphIds()).toEqual(["video", "listing"]);
    expect(useWorkflowStore.getState().selectedNodeIds).toEqual(["video"]);
    expect(useWorkflowStore.getState().isDirty).toBe(false);
  });

  it("restores selected nodes and independent selected edges with one Undo", async () => {
    const state = useWorkflowStore.getState();
    const nodes = [...state.nodes, buildWorkflowNode({ id: "export", selected: false })];
    const edges = [...state.edges, { id: "listing-export", source: "listing", target: "export", selected: true }];
    useWorkflowStore.setState({ nodes, edges, savedGraph: { nodes, edges } });
    render(<Editor />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Canvas focus" }));
    await user.keyboard("{Delete}");
    expect(graphIds()).toEqual(["listing", "export"]);
    expect(useWorkflowStore.getState().edges).toEqual([]);
    await user.keyboard("{Control>}z{/Control}");
    expect(graphIds()).toEqual(["video", "listing", "export"]);
    expect(useWorkflowStore.getState().edges.map((edge) => edge.id)).toEqual(["video-listing", "listing-export"]);
    expect(useWorkflowStore.getState().isDirty).toBe(false);
  });

  it("keeps protected elements and does not dirty an empty deletion", async () => {
    useWorkflowStore.setState({
      nodes: useWorkflowStore.getState().nodes.map((node) => ({ ...node, deletable: false })),
      edges: [{ id: "video-listing", source: "video", target: "listing", selected: true, deletable: false }],
    });
    render(<Editor />);
    await userEvent.click(screen.getByRole("button", { name: "Canvas focus" }));
    await userEvent.keyboard("{Delete}");
    expect(graphIds()).toEqual(["video", "listing"]);
    expect(useWorkflowStore.getState().edges).toHaveLength(1);
    expect(useWorkflowStore.getState().past).toEqual([]);
    expect(useWorkflowStore.getState().isDirty).toBe(false);
  });

  it("ignores IME, handled keys and deletion while running", async () => {
    render(<Editor />);
    const canvas = screen.getByRole("button", { name: "Canvas focus" });
    await userEvent.click(canvas);
    fireEvent.keyDown(canvas, { key: "Delete", isComposing: true });
    fireEvent.keyDown(canvas, { key: "Delete", keyCode: 229 });
    canvas.addEventListener("keydown", (event) => event.preventDefault(), { once: true });
    fireEvent.keyDown(canvas, { key: "Delete" });
    act(() => useWorkflowStore.setState({ isRunning: true }));
    fireEvent.keyDown(canvas, { key: "Backspace" });
    // Flush effects too: React Flow's document-level delete shortcut must stay disabled.
    await act(() => Promise.resolve());
    expect(graphIds()).toEqual(["video", "listing"]);
    expect(useWorkflowStore.getState().edges).toHaveLength(1);
    expect(useWorkflowStore.getState().isDirty).toBe(false);
  });

  it("still saves with Ctrl+S from the prompt but leaves dialogs alone", () => {
    render(<Editor />);
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Advanced prompt" }), { key: "s", ctrlKey: true });
    expect(saveWorkflow).toHaveBeenCalledOnce();
    fireEvent.keyDown(screen.getByRole("button", { name: "Dialog focus" }), { key: "s", ctrlKey: true });
    expect(saveWorkflow).toHaveBeenCalledOnce();
  });
});
