import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import {
  Maximize2,
  Search,
  X,
  ZoomIn,
  ZoomOut,
  FileCode2,
  AlertTriangle,
} from 'lucide-react';
import { computeFitTransform, computeLayeredGraphLayout } from '../lib/graphLayout';
import type { RepoAudit } from '../types/audit';

interface ArchitectureMapViewProps {
  audit: RepoAudit;
  onOpenFile: (path: string) => void;
}

export function ArchitectureMapView({ audit, onOpenFile }: ArchitectureMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('all');
  const [cyclesOnly, setCyclesOnly] = useState(false);
  const [connectedOnly, setConnectedOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const [transform, setTransform] = useState({ x: 32, y: 24, scale: 0.9 });
  const dragState = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const folders = useMemo(() => {
    const set = new Set<string>();
    for (const f of audit.files) set.add(f.folder);
    return Array.from(set).sort();
  }, [audit.files]);

  const cycleFileSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of audit.circularCycles) {
      for (const p of c) set.add(p);
    }
    return set;
  }, [audit.circularCycles]);

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return audit.files.filter((f) => {
      if (folderFilter !== 'all' && f.folder !== folderFilter) return false;
      if (cyclesOnly && !cycleFileSet.has(f.path)) return false;
      if (connectedOnly && f.inDegree === 0 && f.outDegree === 0 && !f.isEntryPoint) return false;
      if (q && !f.path.toLowerCase().includes(q) && !(f.summary ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [audit.files, folderFilter, cyclesOnly, connectedOnly, search, cycleFileSet]);

  // Keep graph legible for very large repos by prioritizing connected files
  const displayFiles = useMemo(() => {
    if (filteredFiles.length <= 65) return filteredFiles;
    return [...filteredFiles]
      .sort(
        (a, b) =>
          Number(b.isEntryPoint) - Number(a.isEntryPoint) ||
          b.inDegree + b.outDegree - (a.inDegree + a.outDegree)
      )
      .slice(0, 65);
  }, [filteredFiles]);

  const layout = useMemo(
    () => computeLayeredGraphLayout(displayFiles, audit.edges),
    [displayFiles, audit.edges]
  );

  const nodeMap = useMemo(() => new Map(layout.nodes.map((n) => [n.id, n])), [layout.nodes]);
  const fileMap = useMemo(() => new Map(audit.files.map((f) => [f.path, f])), [audit.files]);

  const activeFocusId = hoveredId ?? selectedId;

  const relatedSet = useMemo(() => {
    if (!activeFocusId) return null;
    const set = new Set<string>([activeFocusId]);
    for (const e of layout.edges) {
      if (e.from === activeFocusId) set.add(e.to);
      if (e.to === activeFocusId) set.add(e.from);
    }
    return set;
  }, [activeFocusId, layout.edges]);

  function fitToViewport() {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setTransform(computeFitTransform(layout.width, layout.height, rect.width, rect.height));
  }

  const hasInspector = Boolean(selectedId);

  useEffect(() => {
    const timer = setTimeout(fitToViewport, 20);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout.width, layout.height, folderFilter, cyclesOnly, connectedOnly, hasInspector]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setTransform(computeFitTransform(layout.width, layout.height, rect.width, rect.height));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [layout.width, layout.height]);

  const selectedFile = selectedId ? fileMap.get(selectedId) : null;
  const incomingFiles = useMemo(() => {
    if (!selectedId) return [];
    return audit.edges.filter((e) => e.to === selectedId).map((e) => e.from);
  }, [audit.edges, selectedId]);

  const outgoingFiles = useMemo(() => {
    if (!selectedId) return [];
    return audit.edges.filter((e) => e.from === selectedId).map((e) => e.to);
  }, [audit.edges, selectedId]);

  function handlePointerDown(e: PointerEvent<SVGSVGElement>) {
    if ((e.target as HTMLElement).closest('[data-node-id]')) return;
    dragState.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: transform.x,
      origY: transform.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: PointerEvent<SVGSVGElement>) {
    if (!dragState.current.active) return;
    setTransform((prev) => ({
      ...prev,
      x: dragState.current.origX + (e.clientX - dragState.current.startX),
      y: dragState.current.origY + (e.clientY - dragState.current.startY),
    }));
  }

  function handlePointerUp(e: PointerEvent<SVGSVGElement>) {
    if (dragState.current.active) {
      dragState.current.active = false;
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function handleWheel(e: WheelEvent<SVGSVGElement>) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setTransform((prev) => ({
      ...prev,
      scale: Math.max(0.25, Math.min(2.0, prev.scale * factor)),
    }));
  }

  return (
    <div className="flex h-[calc(100vh-140px)] min-h-[540px] flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter modules..."
              aria-label="Filter graph modules"
              className="h-9 w-48 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            aria-label="Filter by folder"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All folders ({audit.files.length})</option>
            {folders.map((folder) => (
              <option key={folder} value={folder}>
                {folder}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setConnectedOnly((v) => !v)}
            aria-pressed={connectedOnly}
            className={`h-9 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              connectedOnly
                ? 'border-blue-600 bg-blue-50 text-blue-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Connected only
          </button>

          <button
            type="button"
            onClick={() => setCyclesOnly((v) => !v)}
            aria-pressed={cyclesOnly}
            className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              cyclesOnly
                ? 'border-red-500 bg-red-50 text-red-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {audit.stats.circularCyclesCount > 0 && (
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Cycles ({audit.stats.circularCyclesCount})</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="mr-2 hidden text-xs text-slate-500 tabular-nums lg:inline">
            {layout.nodes.length} nodes · {layout.edges.length} edges
          </span>
          <button
            type="button"
            onClick={() => setTransform((p) => ({ ...p, scale: Math.max(0.25, p.scale * 0.85) }))}
            aria-label="Zoom out"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="w-11 text-center font-mono text-xs text-slate-600 tabular-nums">
            {Math.round(transform.scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setTransform((p) => ({ ...p, scale: Math.min(2.0, p.scale * 1.18) }))}
            aria-label="Zoom in"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={fitToViewport}
            aria-label="Fit graph to view"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Fit</span>
          </button>
        </div>
      </div>

      {/* Main Split: Graph Viewport + Inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div
          ref={containerRef}
          className="graph-grid relative min-w-0 flex-1 overflow-hidden"
          data-testid="architecture-graph-surface"
        >
          {layout.nodes.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-medium text-slate-700">
                No modules match the current filters.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFolderFilter('all');
                  setCyclesOnly(false);
                  setConnectedOnly(false);
                }}
                className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <svg
              className="h-full w-full cursor-grab active:cursor-grabbing select-none"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onWheel={handleWheel}
              role="img"
              aria-label={`Interactive dependency graph showing ${layout.nodes.length} files and ${layout.edges.length} import connections`}
            >
              <defs>
                <marker
                  id="arrow-default"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#94a3b8" />
                </marker>
                <marker
                  id="arrow-active"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#2563eb" />
                </marker>
                <marker
                  id="arrow-cycle"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#dc2626" />
                </marker>
              </defs>

              <g transform={`translate(${transform.x}, ${transform.y}) scale(${transform.scale})`}>
                {/* Edges */}
                {layout.edges.map((edge) => {
                  const source = nodeMap.get(edge.from);
                  const target = nodeMap.get(edge.to);
                  if (!source || !target) return null;

                  const isDirect =
                    activeFocusId !== null &&
                    (edge.from === activeFocusId || edge.to === activeFocusId);
                  const dimmed = activeFocusId !== null && !isDirect;

                  const startX = source.x + source.width;
                  const startY = source.y + source.height / 2;
                  const endX = target.x;
                  const endY = target.y + target.height / 2;
                  const goingBackward = endX <= startX;

                  const pathD = goingBackward
                    ? `M ${source.x + source.width / 2} ${source.y} C ${source.x + source.width / 2} ${Math.min(source.y, target.y) - 42}, ${target.x + target.width / 2} ${Math.min(source.y, target.y) - 42}, ${target.x + target.width / 2} ${target.y}`
                    : `M ${startX} ${startY} C ${startX + Math.max(40, (endX - startX) * 0.48)} ${startY}, ${endX - Math.max(40, (endX - startX) * 0.48)} ${endY}, ${endX} ${endY}`;

                  const stroke = edge.isCycle
                    ? '#dc2626'
                    : isDirect
                      ? '#2563eb'
                      : '#94a3b8';

                  const marker = edge.isCycle
                    ? 'url(#arrow-cycle)'
                    : isDirect
                      ? 'url(#arrow-active)'
                      : 'url(#arrow-default)';

                  return (
                    <path
                      key={`${edge.from}->${edge.to}`}
                      d={pathD}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={isDirect || edge.isCycle ? 2 : 1.25}
                      strokeDasharray={edge.isCycle ? '5 3' : undefined}
                      opacity={dimmed ? 0.14 : isDirect ? 1 : 0.72}
                      markerEnd={marker}
                    />
                  );
                })}

                {/* Nodes */}
                {layout.nodes.map((node) => {
                  const isSelected = selectedId === node.id;
                  const isDimmed = relatedSet !== null && !relatedSet.has(node.id);
                  const strokeColor = isSelected
                    ? '#2563eb'
                    : node.hasCycle
                      ? '#dc2626'
                      : node.isEntryPoint
                        ? '#0f172a'
                        : '#cbd5e1';

                  return (
                    <g
                      key={node.id}
                      data-node-id={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      opacity={isDimmed ? 0.28 : 1}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredId(node.id)}
                      onMouseLeave={() => setHoveredId(null)}
                      onClick={() => setSelectedId(node.id)}
                      role="button"
                      tabIndex={0}
                      aria-label={`Inspect ${node.id}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedId(node.id);
                        }
                      }}
                    >
                      <rect
                        width={node.width}
                        height={node.height}
                        rx="8"
                        fill={isSelected ? '#eff6ff' : '#ffffff'}
                        stroke={strokeColor}
                        strokeWidth={isSelected ? 2 : 1.2}
                      />
                      <text
                        x="12"
                        y="22"
                        fontSize="12"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                        fill="#0f172a"
                      >
                        {node.label.length > 22 ? `${node.label.slice(0, 21)}…` : node.label}
                      </text>
                      <text
                        x="12"
                        y="39"
                        fontSize="10"
                        fontFamily="DM Sans, sans-serif"
                        fill="#64748b"
                      >
                        {node.folder === '(root)' ? 'root' : node.folder.split('/').slice(-1)[0]}
                        {` · ${node.lines}L · ${node.inDegree}↓ ${node.outDegree}↑`}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {/* Compact Legend */}
          <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] text-slate-600 backdrop-blur-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-xs border border-slate-900 bg-white" />
              Entry point
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-blue-600" />
              Direct import
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-red-600" />
              Circular cycle
            </span>
          </div>

          {filteredFiles.length > 65 && (
            <div className="pointer-events-none absolute right-3 top-3 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] text-slate-600">
              Showing top 65 of {filteredFiles.length} modules by connectivity. Filter by folder to inspect more.
            </div>
          )}
        </div>

        {/* Right Node Inspector */}
        {selectedFile && (
          <aside className="slim-scroll absolute inset-y-0 right-0 z-10 flex w-full max-w-xs shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-lg md:static md:w-80 md:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-mono text-sm font-semibold text-slate-900 break-all">
                  {selectedFile.name}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500 break-all">
                  {selectedFile.path}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close module inspector"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
              <span>{selectedFile.language}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedFile.lines} lines</span>
              <span aria-hidden="true">·</span>
              <span>{selectedFile.inDegree} in</span>
              <span aria-hidden="true">·</span>
              <span>{selectedFile.outDegree} out</span>
            </div>

            {selectedFile.summary && (
              <p className="mt-4 text-xs leading-relaxed text-slate-700">
                {selectedFile.summary}
              </p>
            )}

            <button
              type="button"
              onClick={() => onOpenFile(selectedFile.path)}
              className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700 cursor-pointer"
            >
              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Source Code</span>
            </button>

            <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Imports ({outgoingFiles.length})
                </div>
                {outgoingFiles.length === 0 ? (
                  <p className="mt-1 text-xs text-slate-400">No internal imports (leaf module).</p>
                ) : (
                  <ul className="mt-1.5 space-y-1">
                    {outgoingFiles.map((p) => (
                      <li key={p}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(p)}
                          className="w-full truncate text-left font-mono text-xs text-slate-700 hover:text-blue-600 hover:underline cursor-pointer"
                        >
                          → {p}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Imported By ({incomingFiles.length})
                </div>
                {incomingFiles.length === 0 ? (
                  <p className="mt-1 text-xs text-slate-400">Nothing imports this file directly.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1">
                    {incomingFiles.map((p) => (
                      <li key={p}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(p)}
                          className="w-full truncate text-left font-mono text-xs text-slate-700 hover:text-blue-600 hover:underline cursor-pointer"
                        >
                          ← {p}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {selectedFile.exports.length > 0 && (
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Exports ({selectedFile.exports.length})
                  </div>
                  <div className="mt-1.5 font-mono text-[11px] leading-relaxed text-slate-600">
                    {selectedFile.exports.slice(0, 12).join(', ')}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
