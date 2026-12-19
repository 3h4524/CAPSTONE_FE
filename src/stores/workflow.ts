import { create } from "zustand";

import { DUPLICATE_NODE_OFFSET, HISTORY_GROUP_WINDOW_MS, HISTORY_LIMIT, NODE_MOVE_DIRTY_THRESHOLD } from "@/constants/workflow";
import { inferLayoutDirection } from "@/helpers/assistant-canvas-layout";
import { readWaypoints } from "@/helpers/edge-waypoints";
import { duplicateWorkflowSelection, toWorkflowEdges, toWorkflowNodes, withUniqueLabels } from "@/helpers/workflow-graph";
import type {
  WorkflowDetail,
  WorkflowEdge,
  WorkflowNode,
  WorkflowNodeConfig,
  WorkflowNodeData,
  WorkflowNodeStatus,
  WorkflowPosition,
} from "@/types/workflow";
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  type EdgeChange,
  type NodeChange,
  type OnConnect,
} from "@xyflow/react";

const HISTORY_NODE_CHANGES = new Set<NodeChange["type"]>(["remove", "add", "replace"]);
const HISTORY_EDGE_CHANGES = new Set<EdgeChange["type"]>(["remove", "add", "replace"]);

type GraphSnapshot = {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
};

type HistorySnapshot = GraphSnapshot & {
  selectedNodeIds: string[];
};

/** Nodes copied with Ctrl+C, the connections between them, and how often they were pasted since. */
type NodeClipboard = {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  pastes: number;
};

/**
 * One design of a batch video run whose Generate Video settings the canvas shows instead of the workflow's shared
 * ones. The Generate Video node holds the design's settings while it is chosen, so every field of the panel shows and
 * edits them; the shared settings wait here, and Save writes them, never the design's.
 */
export type DesignScope = {
  /**
   * "design": one design of the open batch video run, its settings stored in the run group. "product": before a run,
   * one product of the batch, its settings stored in the workflow (`productConfigs` of the shared settings).
   */
  kind: "design" | "product";
  key: string;
  productId: string;
  artworkGroupKey: string;
  label: string;
  /** The design's run once its video started; its settings then apply when it is re-rendered. */
  runId: string | null;
  nodeId: string;
  /** The workflow's shared Generate Video settings, unsaved changes included: what Save writes and what comes back. */
  sharedConfig: WorkflowNodeConfig;
  /** The shared settings as last saved, so the workflow's own unsaved changes still show once the design is left. */
  sharedSavedConfig: WorkflowNodeConfig;
  /** The design's settings as last stored for it, so its unsaved changes show. */
  baseConfig: WorkflowNodeConfig;
};

export type LayoutDirection = "vertical" | "horizontal";

export type WorkflowEditorState = {
  workflowId: string | null;
  videoRunId: string | null;
  revision: number;
  name: string;
  description: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  savedGraph: GraphSnapshot;
  selectedNodeIds: string[];
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  lastHistoryKind: string | null;
  lastHistoryAt: number;
  isDirty: boolean;
  isRunning: boolean;
  focusRequest: { nodeIds: string[]; token: number } | null;
  layoutDirection: LayoutDirection;
  setLayoutDirection: (direction: LayoutDirection) => void;
  clipboard: NodeClipboard | null;
  loadWorkflow: (workflow: WorkflowDetail) => void;
  onNodesChange: (changes: NodeChange<WorkflowNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<WorkflowEdge>[]) => void;
  connect: OnConnect;
  addNode: (node: WorkflowNode) => void;
  applyGraphPatch: (nodes: WorkflowNode[], edges: WorkflowEdge[], focusNodeIds?: string[]) => void;
  renameNode: (nodeId: string, label: string) => void;
  updateNodeConfig: (nodeId: string, config: WorkflowNodeConfig) => void;
  /**
   * Fills in what a panel works out by itself when it opens (a default output format, default start images...), which
   * the seller did not change. On a workflow with nothing unsaved it is not an unsaved change either: Save would only
   * write what the server already assumes, and asking for it would lock whatever waits for a saved workflow (Continue at
   * Mockup Approval). With something unsaved already, it counts like any other change.
   */
  normalizeNodeConfig: (nodeId: string, config: WorkflowNodeConfig) => void;
  removeNode: (nodeId: string) => void;
  selectNode: (nodeId: string | null) => void;
  selectNodes: (nodeIds: string[]) => void;
  selectAllNodes: () => void;
  clearSelection: () => void;
  removeSelectedNodes: () => void;
  removeSelectedElements: () => void;
  duplicateSelectedNodes: () => void;
  copySelectedNodes: () => void;
  pasteNodes: () => void;
  undo: () => void;
  redo: () => void;
  beginNodeDrag: () => void;
  commitNodeDrag: () => void;
  beginEdgeEdit: () => void;
  setEdgeWaypoints: (edgeId: string, waypoints: WorkflowPosition[]) => void;
  commitEdgeEdit: () => void;
  updateEdgeWaypoints: (edgeId: string, waypoints: WorkflowPosition[]) => void;
  setNodeStatus: (nodeId: string, status: WorkflowNodeStatus) => void;
  setNodeRuntime: (
    nodeId: string,
    runtime: Partial<Pick<WorkflowNodeData, "status" | "stage" | "progress">>
  ) => void;
  resetStatuses: () => void;
  resetProductDependentState: () => void;
  setVideoRunId: (runId: string | null) => void;
  designScope: DesignScope | null;
  /** Shows one design's settings on the Generate Video node (`config`), keeping the shared ones aside. */
  enterDesignScope: (
    design: Omit<DesignScope, "nodeId" | "sharedConfig" | "sharedSavedConfig" | "baseConfig">,
    config: WorkflowNodeConfig
  ) => void;
  /** Puts the shared settings back on the Generate Video node. */
  leaveDesignScope: () => void;
  /** The design's settings were stored for it: they are no longer unsaved. */
  markDesignSaved: (config: WorkflowNodeConfig) => void;
  /** Replaces the shared settings kept aside while a product's or design's settings are shown (what Save writes). */
  setScopeSharedConfig: (config: WorkflowNodeConfig) => void;
  setRunning: (isRunning: boolean) => void;
  markSaved: (workflow: WorkflowDetail, snapshot?: Pick<WorkflowEditorState, "workflowId" | "nodes" | "edges" | "designScope">) => void;
  reset: () => void;
};

const INITIAL_STATE = {
  workflowId: null,
  videoRunId: null,
  designScope: null,
  revision: 0,
  name: "",
  description: "",
  nodes: [],
  edges: [],
  savedGraph: { nodes: [], edges: [] },
  selectedNodeIds: [],
  past: [],
  future: [],
  lastHistoryKind: null,
  lastHistoryAt: 0,
  isDirty: false,
  isRunning: false,
  focusRequest: null,
  layoutDirection: "vertical" as LayoutDirection,
};

let dragSnapshot: HistorySnapshot | null = null;
let edgeSnapshot: HistorySnapshot | null = null;

const takeSnapshot = (state: Pick<WorkflowEditorState, "nodes" | "edges" | "selectedNodeIds">): HistorySnapshot => ({
  nodes: state.nodes,
  edges: state.edges,
  selectedNodeIds: state.selectedNodeIds,
});

const pushSnapshot = (
  state: Pick<WorkflowEditorState, "past">,
  snapshot: HistorySnapshot,
  kind: string
): Partial<WorkflowEditorState> => ({
  past: [...state.past.slice(-(HISTORY_LIMIT - 1)), snapshot],
  future: [],
  lastHistoryKind: kind,
  lastHistoryAt: Date.now(),
});

const pushHistory = (
  state: Pick<WorkflowEditorState, "past" | "lastHistoryKind" | "lastHistoryAt"> & Pick<WorkflowEditorState, "nodes" | "edges" | "selectedNodeIds">,
  kind: string,
  grouped: boolean
): Partial<WorkflowEditorState> => {
  const stamp = { lastHistoryKind: kind, lastHistoryAt: Date.now() };
  if (grouped && state.lastHistoryKind === kind && Date.now() - state.lastHistoryAt < HISTORY_GROUP_WINDOW_MS)
    return stamp;
  return pushSnapshot(state, takeSnapshot(state), kind);
};

const hasNodePositionsChanged = (before: WorkflowNode[], after: WorkflowNode[]) => {
  if (before.length !== after.length) return true;
  return after.some((node, index) => {
    const previous = before[index];
    return (
      !previous ||
      previous.id !== node.id ||
      previous.position.x !== node.position.x ||
      previous.position.y !== node.position.y
    );
  });
};

const configOf = (nodes: WorkflowNode[], nodeId: string) => nodes.find((node) => node.id === nodeId)?.data.config;

const withNodeConfig = (nodes: WorkflowNode[], nodeId: string, config: WorkflowNodeConfig) =>
  nodes.map((node) => (node.id === nodeId ? { ...node, data: { ...node.data, config } } : node));

/** The graph Save writes: the shared Generate Video settings, even while a design's settings are shown. */
export const sharedGraphNodes = (state: Pick<WorkflowEditorState, "nodes" | "designScope">) =>
  state.designScope ? withNodeConfig(state.nodes, state.designScope.nodeId, state.designScope.sharedConfig) : state.nodes;

const edgeSignature = (edge: WorkflowEdge) =>
  `${edge.id}:${edge.source}:${edge.target}:${JSON.stringify(readWaypoints(edge.data))}`;

const hasMeaningfulGraphChanges = (
  before: Pick<WorkflowEditorState, "nodes" | "edges">,
  after: Pick<WorkflowEditorState, "nodes" | "edges">
) => {
  if (before.nodes.length !== after.nodes.length || before.edges.length !== after.edges.length) return true;
  const afterNodes = new Map(after.nodes.map((node) => [node.id, node]));
  const nodesChanged = before.nodes.some((node) => {
    const other = afterNodes.get(node.id);
    return (
      !other ||
      node.type !== other.type ||
      node.data.type !== other.data.type ||
      node.data.label !== other.data.label ||
      Math.hypot(node.position.x - other.position.x, node.position.y - other.position.y) > NODE_MOVE_DIRTY_THRESHOLD ||
      JSON.stringify(node.data.config) !== JSON.stringify(other.data.config)
    );
  });
  if (nodesChanged) return true;
  const afterEdges = new Set(after.edges.map(edgeSignature));
  return before.edges.some((edge) => !afterEdges.has(edgeSignature(edge)));
};

const withEdgeWaypoints = (edges: WorkflowEdge[], edgeId: string, waypoints: WorkflowPosition[]) =>
  edges.map((edge) => (edge.id === edgeId ? { ...edge, data: { ...edge.data, waypoints } } : edge));

export const useWorkflowStore = create<WorkflowEditorState>((set, get) => ({
  ...INITIAL_STATE,
  // Not part of INITIAL_STATE: opening another workflow keeps it, so copied nodes can be pasted there.
  clipboard: null,

  loadWorkflow: (workflow) => {
    dragSnapshot = null;
    const nodes = toWorkflowNodes(workflow.definition);
    const edges = toWorkflowEdges(workflow.definition);
    set({
      ...INITIAL_STATE,
      workflowId: workflow.id,
      revision: workflow.revision,
      name: workflow.name,
      description: workflow.description,
      nodes,
      edges,
      layoutDirection: inferLayoutDirection(nodes, edges),
      savedGraph: { nodes, edges },
    });
  },

  onNodesChange: (changes) =>
    set((state) => {
      const removedIds = new Set(changes.flatMap((change) => (change.type === "remove" ? [change.id] : [])));
      const nodes = applyNodeChanges(changes, state.nodes);
      const next = {
        nodes,
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges: state.edges }),
        selectedNodeIds: state.selectedNodeIds.filter((id) => !removedIds.has(id)),
      };
      if (!changes.some((change) => HISTORY_NODE_CHANGES.has(change.type))) return next;
      return { ...next, ...pushHistory(state, "structure", false) };
    }),

  onEdgesChange: (changes) =>
    set((state) => {
      const edges = applyEdgeChanges(changes, state.edges);
      const next = {
        edges,
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes: state.nodes, edges }),
      };
      if (!changes.some((change) => HISTORY_EDGE_CHANGES.has(change.type))) return next;
      return { ...next, ...pushHistory(state, "structure", false) };
    }),

  connect: (connection) =>
    set((state) => {
      const edges = addEdge(connection, state.edges);
      if (edges.length === state.edges.length) return state;
      return {
        edges,
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes: state.nodes, edges }),
        ...pushHistory(state, "structure", false),
      };
    }),

  addNode: (node) =>
    set((state) => {
      const [labeled = node] = withUniqueLabels([node], state.nodes);
      const nodes = [...state.nodes.map((item) => ({ ...item, selected: false })), { ...labeled, selected: true }];
      return {
        nodes,
        selectedNodeIds: [node.id],
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges: state.edges }),
        ...pushHistory(state, "structure", false),
      };
    }),

  applyGraphPatch: (nodes, edges, focusNodeIds = []) =>
    set((state) => ({
      nodes,
      edges,
      isDirty: true,
      focusRequest: focusNodeIds.length > 0 ? { nodeIds: focusNodeIds, token: (state.focusRequest?.token ?? 0) + 1 } : null,
      ...pushHistory(state, "assistant", false),
    })),

  updateNodeConfig: (nodeId, config) =>
    set((state) => {
      const target = state.nodes.find((node) => node.id === nodeId);
      if (!target || JSON.stringify(target.data.config) === JSON.stringify(config)) return state;
      const nodes = state.nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, config } } : node
      );
      return {
        nodes,
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges: state.edges }),
        ...pushHistory(state, "config", true),
      };
    }),

  normalizeNodeConfig: (nodeId, config) =>
    set((state) => {
      const target = state.nodes.find((node) => node.id === nodeId);
      if (!target || JSON.stringify(target.data.config) === JSON.stringify(config)) return state;
      const nodes = withNodeConfig(state.nodes, nodeId, config);
      if (state.isDirty) {
        return {
          nodes,
          isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges: state.edges }),
          ...pushHistory(state, "config", true),
        };
      }
      // Nothing was unsaved: the saved graph takes the filled-in settings too, so they stay a part of what is saved. No
      // history step either: undo is for the seller's own changes.
      const savedGraph = { ...state.savedGraph, nodes: withNodeConfig(state.savedGraph.nodes, nodeId, config) };
      const scope = state.designScope?.nodeId === nodeId ? { ...state.designScope, baseConfig: config } : state.designScope;
      return {
        nodes,
        savedGraph,
        designScope: scope,
        isDirty: hasMeaningfulGraphChanges(savedGraph, { nodes, edges: state.edges }),
      };
    }),

  renameNode: (nodeId, label) =>
    set((state) => {
      const target = state.nodes.find((node) => node.id === nodeId);
      if (!target || target.data.label === label) return state;
      const nodes = state.nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, label } } : node
      );
      return {
        nodes,
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges: state.edges }),
        ...pushHistory(state, "rename", false),
      };
    }),

  removeNode: (nodeId) =>
    set((state) => {
      if (!state.nodes.some((node) => node.id === nodeId)) return state;
      const nodes = state.nodes.filter((node) => node.id !== nodeId);
      const edges = state.edges.filter((edge) => edge.source !== nodeId && edge.target !== nodeId);
      return {
        nodes,
        edges,
        selectedNodeIds: state.selectedNodeIds.filter((id) => id !== nodeId),
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges }),
        ...pushHistory(state, "structure", false),
      };
    }),

  selectNode: (nodeId) =>
    set((state) => ({
      selectedNodeIds: nodeId ? [nodeId] : [],
      nodes: state.nodes.map((node) => ({ ...node, selected: node.id === nodeId })),
    })),

  selectNodes: (nodeIds) =>
    set((state) => {
      const nextIds = state.nodes.filter((node) => nodeIds.includes(node.id)).map((node) => node.id);
      const isUnchanged =
        nextIds.length === state.selectedNodeIds.length &&
        nextIds.every((id) => state.selectedNodeIds.includes(id));
      if (isUnchanged) return state;
      return {
        selectedNodeIds: nextIds,
        nodes: state.nodes.map((node) => ({ ...node, selected: nextIds.includes(node.id) })),
      };
    }),

  selectAllNodes: () =>
    set((state) => ({
      selectedNodeIds: state.nodes.map((node) => node.id),
      nodes: state.nodes.map((node) => ({ ...node, selected: true })),
    })),

  clearSelection: () =>
    set((state) => {
      if (state.selectedNodeIds.length === 0) return state;
      return {
        selectedNodeIds: [],
        nodes: state.nodes.map((node) => ({ ...node, selected: false })),
      };
    }),

  removeSelectedNodes: () =>
    set((state) => {
      if (state.selectedNodeIds.length === 0) return state;
      const removedIds = new Set(state.selectedNodeIds);
      const nodes = state.nodes.filter((node) => !removedIds.has(node.id));
      const edges = state.edges.filter((edge) => !removedIds.has(edge.source) && !removedIds.has(edge.target));
      return {
        nodes,
        edges,
        selectedNodeIds: [],
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges }),
        ...pushHistory(state, "structure", false),
      };
    }),

  // Keyboard deletion removes nodes and edges together, so one Undo restores the complete graph.
  removeSelectedElements: () =>
    set((state) => {
      if (state.isRunning) return state;
      const removedIds = new Set(state.nodes.filter((node) => node.selected && node.deletable !== false).map((node) => node.id));
      const nodes = state.nodes.filter((node) => !removedIds.has(node.id));
      const edges = state.edges.filter((edge) => edge.deletable === false ||
        (!edge.selected && !removedIds.has(edge.source) && !removedIds.has(edge.target)));
      if (nodes.length === state.nodes.length && edges.length === state.edges.length) return state;
      return {
        nodes,
        edges,
        selectedNodeIds: state.selectedNodeIds.filter((id) => !removedIds.has(id)),
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges }),
        ...pushHistory(state, "structure", false),
      };
    }),

  duplicateSelectedNodes: () =>
    set((state) => {
      if (state.selectedNodeIds.length === 0) return state;
      const duplicated = duplicateWorkflowSelection(state.nodes, state.edges, state.selectedNodeIds);
      if (duplicated.addedNodeIds.length === 0) return state;
      const nodes = [...state.nodes.map((node) => ({ ...node, selected: false })), ...withUniqueLabels(duplicated.nodes, state.nodes)];
      const edges = [...state.edges, ...duplicated.edges];
      return {
        nodes,
        edges,
        selectedNodeIds: duplicated.addedNodeIds,
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges }),
        ...pushHistory(state, "structure", false),
      };
    }),

  copySelectedNodes: () =>
    set((state) => {
      const copied = new Set(state.selectedNodeIds);
      const nodes = state.nodes.filter((node) => copied.has(node.id));
      if (nodes.length === 0) return state;
      // Only the connections inside the selection come along, as with duplicating.
      const edges = state.edges.filter((edge) => copied.has(edge.source) && copied.has(edge.target));
      return { clipboard: { nodes, edges, pastes: 0 } };
    }),

  pasteNodes: () =>
    set((state) => {
      const { clipboard } = state;
      if (!clipboard || clipboard.nodes.length === 0) return state;
      // Each paste lands one step further than the last, so pasting twice does not stack the copies.
      const pastes = clipboard.pastes + 1;
      const pasted = duplicateWorkflowSelection(clipboard.nodes, clipboard.edges, clipboard.nodes.map((node) => node.id), DUPLICATE_NODE_OFFSET * pastes);
      const nodes = [...state.nodes.map((node) => ({ ...node, selected: false })), ...withUniqueLabels(pasted.nodes, state.nodes)];
      const edges = [...state.edges, ...pasted.edges];
      return {
        nodes,
        edges,
        selectedNodeIds: pasted.addedNodeIds,
        clipboard: { ...clipboard, pastes },
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges }),
        ...pushHistory(state, "structure", false),
      };
    }),

  undo: () =>
    set((state) => {
      if (state.isRunning || state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        nodes: previous.nodes,
        edges: previous.edges,
        selectedNodeIds: previous.selectedNodeIds,
        past: state.past.slice(0, -1),
        future: [...state.future, takeSnapshot(state)],
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, previous),
      };
    }),

  redo: () =>
    set((state) => {
      if (state.isRunning || state.future.length === 0) return state;
      const next = state.future[state.future.length - 1];
      if (!next) return state;
      return {
        nodes: next.nodes,
        edges: next.edges,
        selectedNodeIds: next.selectedNodeIds,
        past: [...state.past.slice(-(HISTORY_LIMIT - 1)), takeSnapshot(state)],
        future: state.future.slice(0, -1),
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, next),
      };
    }),

  beginNodeDrag: () => {
    dragSnapshot = takeSnapshot(get());
  },

  commitNodeDrag: () =>
    set((state) => {
      const stashed = dragSnapshot;
      dragSnapshot = null;
      if (!stashed || !hasNodePositionsChanged(stashed.nodes, state.nodes)) return state;
      return pushSnapshot(state, stashed, "structure");
    }),

  beginEdgeEdit: () => {
    edgeSnapshot = takeSnapshot(get());
  },

  setEdgeWaypoints: (edgeId, waypoints) =>
    set((state) => {
      if (state.isRunning) return state;
      const edges = withEdgeWaypoints(state.edges, edgeId, waypoints);
      return { edges, isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes: state.nodes, edges }) };
    }),

  commitEdgeEdit: () =>
    set((state) => {
      const stashed = edgeSnapshot;
      edgeSnapshot = null;
      if (!stashed || stashed.edges.map(edgeSignature).join("|") === state.edges.map(edgeSignature).join("|"))
        return state;
      return pushSnapshot(state, stashed, "structure");
    }),

  updateEdgeWaypoints: (edgeId, waypoints) =>
    set((state) => {
      if (state.isRunning) return state;
      const edges = withEdgeWaypoints(state.edges, edgeId, waypoints);
      return {
        edges,
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes: state.nodes, edges }),
        ...pushHistory(state, "structure", false),
      };
    }),

  setNodeStatus: (nodeId, status) =>
    set((state) => ({
      nodes: state.nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, status } } : node
      ),
    })),

  setNodeRuntime: (nodeId, runtime) =>
    set((state) => ({
      nodes: state.nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, ...runtime } } : node
      ),
    })),

  resetStatuses: () =>
    set((state) => ({
      nodes: state.nodes.map((node) => ({ ...node, data: { ...node.data, status: "idle", stage: null, progress: 0 } })),
    })),

  resetProductDependentState: () =>
    set((state) => {
      const nodes: WorkflowNode[] = state.nodes.map((node) => {
        if (node.data.type !== "apply-mockup") return { ...node, data: { ...node.data, status: "idle" } };
        return { ...node, data: { ...node.data, status: "idle", config: { ...node.data.config, mockupIds: [], artworkGroupKey: "" } } };
      });
      return {
        nodes,
        isDirty: hasMeaningfulGraphChanges(state.savedGraph, { nodes, edges: state.edges }),
        videoRunId: null,
      };
    }),

  setVideoRunId: (videoRunId) => set({ videoRunId }),

  enterDesignScope: (design, config) =>
    set((state) => {
      const node = state.nodes.find((candidate) => candidate.data.type === "generate-video");
      if (!node) return state;
      const current = state.designScope;
      const sharedConfig = current ? current.sharedConfig : node.data.config;
      const sharedSavedConfig = current
        ? current.sharedSavedConfig
        : (configOf(state.savedGraph.nodes, node.id) ?? node.data.config);
      const nodes = withNodeConfig(state.nodes, node.id, config);
      // The saved graph holds the design's stored settings too, so only the design's own changes count as unsaved.
      const savedGraph = { ...state.savedGraph, nodes: withNodeConfig(state.savedGraph.nodes, node.id, config) };
      return {
        nodes,
        savedGraph,
        designScope: { ...design, nodeId: node.id, sharedConfig, sharedSavedConfig, baseConfig: config },
        isDirty: hasMeaningfulGraphChanges(savedGraph, { nodes, edges: state.edges }),
        // Undo would otherwise step between two designs' settings.
        past: [],
        future: [],
      };
    }),

  leaveDesignScope: () =>
    set((state) => {
      const scope = state.designScope;
      if (!scope) return state;
      const nodes = withNodeConfig(state.nodes, scope.nodeId, scope.sharedConfig);
      const savedGraph = {
        ...state.savedGraph,
        nodes: withNodeConfig(state.savedGraph.nodes, scope.nodeId, scope.sharedSavedConfig),
      };
      return {
        nodes,
        savedGraph,
        designScope: null,
        isDirty: hasMeaningfulGraphChanges(savedGraph, { nodes, edges: state.edges }),
        past: [],
        future: [],
      };
    }),

  markDesignSaved: (config) =>
    set((state) => {
      const scope = state.designScope;
      if (!scope) return state;
      const savedGraph = { ...state.savedGraph, nodes: withNodeConfig(state.savedGraph.nodes, scope.nodeId, config) };
      return {
        savedGraph,
        designScope: { ...scope, baseConfig: config },
        isDirty: hasMeaningfulGraphChanges(savedGraph, { nodes: state.nodes, edges: state.edges }) ||
          JSON.stringify(scope.sharedConfig) !== JSON.stringify(scope.sharedSavedConfig),
      };
    }),

  setScopeSharedConfig: (config) =>
    set((state) => (state.designScope ? { designScope: { ...state.designScope, sharedConfig: config } } : state)),

  setRunning: (isRunning) => set({ isRunning }),

  setLayoutDirection: (layoutDirection) => set({ layoutDirection }),

  markSaved: (workflow, snapshot) =>
    set((state) => {
      if (snapshot && snapshot.workflowId !== state.workflowId) return state;
      const scope = state.designScope;
      const source = snapshot ?? state;
      const sharedNodes = sharedGraphNodes(source);
      if (!scope)
        return {
          name: workflow.name,
          description: workflow.description,
          revision: workflow.revision,
          savedGraph: { nodes: sharedNodes, edges: source.edges },
          isDirty: hasMeaningfulGraphChanges({ nodes: sharedNodes, edges: source.edges }, state),
        };
      // Save wrote the shared settings; the design's unsaved changes are still unsaved.
      const sharedSavedConfig = configOf(sharedNodes, scope.nodeId) ?? scope.sharedSavedConfig;
      const savedGraph = { nodes: withNodeConfig(sharedNodes, scope.nodeId, scope.baseConfig), edges: source.edges };
      return {
        name: workflow.name,
        description: workflow.description,
        revision: workflow.revision,
        savedGraph,
        designScope: { ...scope, sharedSavedConfig },
        isDirty: hasMeaningfulGraphChanges(savedGraph, { nodes: state.nodes, edges: state.edges }) ||
          JSON.stringify(scope.sharedConfig) !== JSON.stringify(sharedSavedConfig),
      };
    }),

  reset: () => {
    dragSnapshot = null;
    set(INITIAL_STATE);
  },
}));
