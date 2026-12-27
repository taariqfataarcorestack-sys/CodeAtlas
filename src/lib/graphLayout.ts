import type { AnalyzedFile, DependencyEdge } from '../types/audit';

export interface GraphNodePosition {
  id: string;
  label: string;
  folder: string;
  language: string;
  layer: number;
  x: number;
  y: number;
  width: number;
  height: number;
  inDegree: number;
  outDegree: number;
  lines: number;
  isEntryPoint: boolean;
  hasCycle: boolean;
}

export interface GraphColumnMeta {
  index: number;
  x: number;
  width: number;
  count: number;
}

export interface GraphLayoutResult {
  nodes: GraphNodePosition[];
  edges: DependencyEdge[];
  columns: GraphColumnMeta[];
  width: number;
  height: number;
  layerCount: number;
}

const NODE_WIDTH = 224;
const NODE_HEIGHT = 64;
const COL_GAP = 104;
const ROW_GAP = 24;
const PADDING_X = 56;
const PADDING_TOP = 88;
const PADDING_BOTTOM = 56;

export function computeLayeredGraphLayout(
  files: AnalyzedFile[],
  edges: DependencyEdge[]
): GraphLayoutResult {
  if (files.length === 0) {
    return { nodes: [], edges: [], columns: [], width: 640, height: 320, layerCount: 0 };
  }

  const fileIds = new Set(files.map((f) => f.path));
  const activeEdges = edges.filter((e) => fileIds.has(e.from) && fileIds.has(e.to));

  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  const cycleNodes = new Set<string>();

  for (const f of files) {
    outgoing.set(f.path, []);
    incoming.set(f.path, []);
  }
  for (const e of activeEdges) {
    outgoing.get(e.from)?.push(e.to);
    incoming.get(e.to)?.push(e.from);
    if (e.isCycle) {
      cycleNodes.add(e.from);
      cycleNodes.add(e.to);
    }
  }

  // Assign deterministic topological-ish column (layer) using BFS from roots/entrypoints
  const layerMap = new Map<string, number>();
  const sortedRoots = files
    .filter((f) => f.isEntryPoint || (incoming.get(f.path)?.length ?? 0) === 0)
    .sort((a, b) => Number(b.isEntryPoint) - Number(a.isEntryPoint) || a.path.localeCompare(b.path));

  const queue: string[] = [];
  for (const r of sortedRoots) {
    layerMap.set(r.path, 0);
    queue.push(r.path);
  }

  // Relax depths bounded by max layer to guarantee termination on cycles
  const maxAllowedLayer = Math.min(Math.max(4, Math.ceil(Math.sqrt(files.length)) + 1), 7);
  const visitedCount = new Map<string, number>();

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curLayer = layerMap.get(cur) ?? 0;
    const count = (visitedCount.get(cur) ?? 0) + 1;
    if (count > 3) continue;
    visitedCount.set(cur, count);

    for (const next of outgoing.get(cur) ?? []) {
      const targetLayer = Math.min(curLayer + 1, maxAllowedLayer);
      const prev = layerMap.get(next);
      if (prev === undefined || (prev < targetLayer && count <= 2)) {
        layerMap.set(next, targetLayer);
        queue.push(next);
      }
    }
  }

  // Any isolated cyclic nodes still unassigned get placed neatly by folder
  for (const f of files) {
    if (!layerMap.has(f.path)) {
      layerMap.set(f.path, Math.min(1, maxAllowedLayer));
    }
  }

  // Group nodes by layer
  const columns = new Map<number, AnalyzedFile[]>();
  let maxLayer = 0;
  for (const f of files) {
    const l = layerMap.get(f.path) ?? 0;
    if (l > maxLayer) maxLayer = l;
    const list = columns.get(l) ?? [];
    list.push(f);
    columns.set(l, list);
  }

  // Compact empty columns
  const nonEmptyLayers = Array.from(columns.keys()).sort((a, b) => a - b);

  let maxRows = 0;
  const compactedCols: AnalyzedFile[][] = nonEmptyLayers.map((l) => {
    const col = (columns.get(l) ?? []).sort((a, b) => {
      const fc = a.folder.localeCompare(b.folder);
      return fc !== 0 ? fc : a.name.localeCompare(b.name);
    });
    if (col.length > maxRows) maxRows = col.length;
    return col;
  });

  const colHeight = maxRows * NODE_HEIGHT + Math.max(0, maxRows - 1) * ROW_GAP;
  const width =
    PADDING_X * 2 +
    compactedCols.length * NODE_WIDTH +
    Math.max(0, compactedCols.length - 1) * COL_GAP;
  const height = Math.max(400, PADDING_TOP + colHeight + PADDING_BOTTOM);

  const positioned: GraphNodePosition[] = [];
  const columnMeta: GraphColumnMeta[] = [];

  compactedCols.forEach((col, cIdx) => {
    const thisHeight = col.length * NODE_HEIGHT + Math.max(0, col.length - 1) * ROW_GAP;
    const yStart = PADDING_TOP + Math.round((colHeight - thisHeight) / 2);
    const x = PADDING_X + cIdx * (NODE_WIDTH + COL_GAP);

    columnMeta.push({
      index: cIdx,
      x,
      width: NODE_WIDTH,
      count: col.length,
    });

    col.forEach((f, rIdx) => {
      const y = yStart + rIdx * (NODE_HEIGHT + ROW_GAP);
      positioned.push({
        id: f.path,
        label: f.name,
        folder: f.folder,
        language: f.language,
        layer: cIdx,
        x,
        y,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        inDegree: f.inDegree,
        outDegree: f.outDegree,
        lines: f.lines,
        isEntryPoint: f.isEntryPoint,
        hasCycle: cycleNodes.has(f.path),
      });
    });
  });

  return {
    nodes: positioned,
    edges: activeEdges,
    columns: columnMeta,
    width,
    height,
    layerCount: compactedCols.length,
  };
}

export function computeFitTransform(
  graphWidth: number,
  graphHeight: number,
  viewWidth: number,
  viewHeight: number
): { x: number; y: number; scale: number } {
  if (graphWidth <= 0 || graphHeight <= 0 || viewWidth <= 0 || viewHeight <= 0) {
    return { x: 0, y: 0, scale: 1 };
  }
  const scaleX = (viewWidth - 48) / graphWidth;
  const scaleY = (viewHeight - 48) / graphHeight;
  const scale = Math.max(0.28, Math.min(1.05, Math.min(scaleX, scaleY)));
  const x = Math.round((viewWidth - graphWidth * scale) / 2);
  const y = Math.round((viewHeight - graphHeight * scale) / 2);
  return { x, y, scale };
}
