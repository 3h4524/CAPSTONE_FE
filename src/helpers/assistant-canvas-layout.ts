import { ASSISTANT_LAYOUT_DEFAULT_NODE_HEIGHT_PX, ASSISTANT_LAYOUT_GAPS } from "@/constants/assistant";
import { NODE_CARD_WIDTHS, RUN_ORDER } from "@/constants/workflow";
import type { AssistantArrangeLayout, AssistantArrangePayload, AssistantArrangeSpacing } from "@/types/assistant";
import type { WorkflowEdge, WorkflowNode } from "@/types/workflow";

type Size = { width: number; height: number };

type Placed = { id: string; x: number; y: number };

const sizeOf = (node: WorkflowNode): Size => ({
  width: node.measured?.width ?? NODE_CARD_WIDTHS[node.data.type],
  height: node.measured?.height ?? ASSISTANT_LAYOUT_DEFAULT_NODE_HEIGHT_PX,
});

const byCurrentPosition = (a: WorkflowNode, b: WorkflowNode) => a.position.y - b.position.y || a.position.x - b.position.x;

const runRank = (node: WorkflowNode) => {
  const index = RUN_ORDER.indexOf(node.data.type);
  return index < 0 ? RUN_ORDER.length : index;
};

const byRunOrder = (a: WorkflowNode, b: WorkflowNode) => runRank(a) - runRank(b) || byCurrentPosition(a, b);

const assignLayers = (nodes: WorkflowNode[], edges: WorkflowEdge[]): Map<string, number> => {
  const ids = new Set(nodes.map((node) => node.id));
  const incoming = new Map<string, string[]>(nodes.map((node) => [node.id, []]));
  edges.forEach((edge) => {
    if (ids.has(edge.source) && ids.has(edge.target)) incoming.get(edge.target)?.push(edge.source);
  });
  const layers = new Map<string, number>();
  const visiting = new Set<string>();
  const layerOf = (id: string): number => {
    const known = layers.get(id);
    if (known !== undefined) return known;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const layer = Math.max(-1, ...(incoming.get(id) ?? []).map(layerOf)) + 1;
    visiting.delete(id);
    layers.set(id, layer);
    return layer;
  };
  nodes.forEach((node) => layerOf(node.id));
  return layers;
};

const groupIntoLayers = (nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowNode[][] => {
  const ids = new Set(nodes.map((node) => node.id));
  const linked = new Set(
    edges
      .filter((edge) => edge.source !== edge.target && ids.has(edge.source) && ids.has(edge.target))
      .flatMap((edge) => [edge.source, edge.target])
  );
  const connected = nodes.filter((node) => linked.has(node.id));
  const loose = nodes.filter((node) => !linked.has(node.id)).sort(byRunOrder);
  const layerOf = assignLayers(connected, edges);
  const grouped: WorkflowNode[][] = [];
  [...connected].sort(byCurrentPosition).forEach((node) => {
    const layer = layerOf.get(node.id) ?? 0;
    grouped[layer] = [...(grouped[layer] ?? []), node];
  });
  const connectedLayers = orderConnectedLayers(grouped.filter((group) => group !== undefined), edges);
  return [...connectedLayers, ...loose.map((node) => [node])];
};

const barycentreOf = (ids: string[], layer: WorkflowNode[]): number | null => {
  const indexes = ids.map((id) => layer.findIndex((node) => node.id === id)).filter((index) => index >= 0);
  return indexes.length > 0 ? indexes.reduce((total, index) => total + index, 0) / indexes.length : null;
};

const orderConnectedLayers = (layers: WorkflowNode[][], edges: WorkflowEdge[]): WorkflowNode[][] => {
  if (layers.length < 2) return layers;
  const ids = new Set(layers.flatMap((layer) => layer.map((node) => node.id)));
  const parents = new Map<string, string[]>([...ids].map((id) => [id, []]));
  const children = new Map<string, string[]>([...ids].map((id) => [id, []]));
  edges.forEach((edge) => {
    if (ids.has(edge.source) && ids.has(edge.target) && edge.source !== edge.target) {
      parents.get(edge.target)?.push(edge.source);
      children.get(edge.source)?.push(edge.target);
    }
  });
  const ordered = layers.map((layer) => [...layer]);
  for (let sweep = 0; sweep < 3; sweep++) {
    for (let layerIndex = 1; layerIndex < ordered.length; layerIndex++) {
      const previous = ordered[layerIndex - 1] ?? [];
      ordered[layerIndex] = ordered[layerIndex]!
        .map((node, index) => ({ node, index, key: barycentreOf(parents.get(node.id) ?? [], previous) ?? index }))
        .sort((a, b) => a.key - b.key || a.index - b.index)
        .map((item) => item.node);
    }
    for (let layerIndex = ordered.length - 2; layerIndex >= 0; layerIndex--) {
      const next = ordered[layerIndex + 1] ?? [];
      ordered[layerIndex] = ordered[layerIndex]!
        .map((node, index) => ({ node, index, key: barycentreOf(children.get(node.id) ?? [], next) ?? index }))
        .sort((a, b) => a.key - b.key || a.index - b.index)
        .map((item) => item.node);
    }
  }
  return ordered;
};

const layoutByLayers = (layers: WorkflowNode[][], gap: { x: number; y: number }, horizontal: boolean): Placed[] => {
  const mainGap = horizontal ? gap.x : gap.y;
  const crossGap = horizontal ? gap.y : gap.x;
  const main = (size: Size) => (horizontal ? size.width : size.height);
  const cross = (size: Size) => (horizontal ? size.height : size.width);
  const extents = layers.map((layer) => layer.reduce((total, node, index) => total + cross(sizeOf(node)) + (index > 0 ? crossGap : 0), 0));
  const widest = Math.max(0, ...extents);
  let mainOffset = 0;
  return layers.flatMap((layer, layerIndex) => {
    let crossOffset = (widest - (extents[layerIndex] ?? 0)) / 2;
    const thickness = Math.max(...layer.map((node) => main(sizeOf(node))));
    const placed = layer.map((node) => {
      const size = sizeOf(node);
      const position = horizontal ? { x: mainOffset, y: crossOffset } : { x: crossOffset, y: mainOffset };
      crossOffset += cross(size) + crossGap;
      return { id: node.id, ...position };
    });
    mainOffset += thickness + mainGap;
    return placed;
  });
};

const layoutGrid = (layers: WorkflowNode[][], gap: { x: number; y: number }, perRow: number): Placed[] => {
  const ordered = layers.flat();
  const columns = Math.max(1, perRow);
  const chunks = Array.from({ length: Math.ceil(ordered.length / columns) }, (_, row) => ordered.slice(row * columns, (row + 1) * columns));
  const rows = chunks.map((row, rowIndex) => (rowIndex % 2 === 1 ? [...row].reverse() : row));
  const columnWidths = Array.from({ length: columns }, (_, column) =>
    Math.max(0, ...rows.map((row) => (row[column] ? sizeOf(row[column]).width : 0)))
  );
  let y = 0;
  return rows.flatMap((row) => {
    const rowHeight = Math.max(...row.map((node) => sizeOf(node).height));
    const placed = row.map((node, column) => ({
      id: node.id,
      x: columnWidths.slice(0, column).reduce((total, width) => total + width + gap.x, 0),
      y,
    }));
    y += rowHeight + gap.y;
    return placed;
  });
};

export const arrangeNodes = (
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  options: { layout: AssistantArrangeLayout; spacing: AssistantArrangeSpacing; perRow: number }
): WorkflowNode[] => {
  if (nodes.length < 2) return nodes;
  const gap = ASSISTANT_LAYOUT_GAPS[options.spacing];
  const layers = groupIntoLayers(nodes, edges);
  const placed =
    options.layout === "grid"
      ? layoutGrid(layers, gap, options.perRow)
      : layoutByLayers(layers, gap, options.layout === "horizontal");
  const anchorX = Math.min(...nodes.map((node) => node.position.x));
  const anchorY = Math.min(...nodes.map((node) => node.position.y));
  const positions = new Map(placed.map((item) => [item.id, item]));
  return nodes.map((node) => {
    const target = positions.get(node.id);
    return target ? { ...node, position: { x: Math.round(anchorX + target.x), y: Math.round(anchorY + target.y) } } : node;
  });
};

export const inferLayoutDirection = (nodes: WorkflowNode[], edges: WorkflowEdge[]): "horizontal" | "vertical" => {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const centreOf = (node: WorkflowNode) => {
    const size = sizeOf(node);
    return { x: node.position.x + size.width / 2, y: node.position.y + size.height / 2 };
  };
  let across = 0;
  let down = 0;
  edges.forEach((edge) => {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target || source.id === target.id) return;
    const from = centreOf(source);
    const to = centreOf(target);
    across += Math.abs(to.x - from.x);
    down += Math.abs(to.y - from.y);
  });
  return across > down ? "horizontal" : "vertical";
};

const LAYOUT_TEXT: Record<AssistantArrangeLayout, string> = {
  horizontal: "in one left-to-right line",
  vertical: "in one top-to-bottom column",
  grid: "in wrapped rows",
};

export const describeArrangement = (payload: AssistantArrangePayload): string => {
  const layout = payload.layout === "grid" ? `${LAYOUT_TEXT.grid} of ${payload.perRow}` : LAYOUT_TEXT[payload.layout];
  return `Arrange ${payload.nodeCount} nodes ${layout}, ${payload.spacing} spacing`;
};
