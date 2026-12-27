import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Cpu,
  Database,
  FileCode2,
  FlaskConical,
  FolderKanban,
  FolderOpen,
  GitMerge,
  Globe,
  Layout,
  Maximize2,
  Network,
  Play,
  RotateCcw,
  Search,
  Settings,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { computeFitTransform, computeLayeredGraphLayout } from '../lib/graphLayout';
import type { AnalyzedFile, RepoAudit } from '../types/audit';

interface ArchitectureMapViewProps {
  audit: RepoAudit;
  onOpenFile: (path: string) => void;
}

type FileRole = 'cycle' | 'entry' | 'route' | 'ui' | 'data' | 'config' | 'test' | 'logic';

interface RoleMeta {
  role: FileRole;
  label: string;
  stroke: string;
  fill: string;
  selectedFill: string;
  iconBg: string;
  iconColor: string;
  badgeBg: string;
  badgeText: string;
  twIconBg: string;
  twText: string;
  Icon: typeof Play;
}

const ROLE_META: Record<FileRole, RoleMeta> = {
  cycle: {
    role: 'cycle',
    label: 'Loop',
    stroke: '#dc2626',
    fill: '#ffffff',
    selectedFill: '#fef2f2',
    iconBg: '#fee2e2',
    iconColor: '#dc2626',
    badgeBg: '#fee2e2',
    badgeText: '#b91c1c',
    twIconBg: 'bg-red-50 text-red-600',
    twText: 'text-red-700',
    Icon: AlertTriangle,
  },
  entry: {
    role: 'entry',
    label: 'Start',
    stroke: '#0f172a',
    fill: '#ffffff',
    selectedFill: '#f1f5f9',
    iconBg: '#0f172a',
    iconColor: '#ffffff',
    badgeBg: '#0f172a',
    badgeText: '#ffffff',
    twIconBg: 'bg-slate-900 text-white',
    twText: 'text-slate-900',
    Icon: Play,
  },
  route: {
    role: 'route',
    label: 'API',
    stroke: '#2563eb',
    fill: '#ffffff',
    selectedFill: '#eff6ff',
    iconBg: '#dbeafe',
    iconColor: '#2563eb',
    badgeBg: '#dbeafe',
    badgeText: '#1d4ed8',
    twIconBg: 'bg-blue-50 text-blue-600',
    twText: 'text-blue-700',
    Icon: Globe,
  },
  ui: {
    role: 'ui',
    label: 'UI',
    stroke: '#7c3aed',
    fill: '#ffffff',
    selectedFill: '#f5f3ff',
    iconBg: '#ede9fe',
    iconColor: '#7c3aed',
    badgeBg: '#ede9fe',
    badgeText: '#6d28d9',
    twIconBg: 'bg-violet-50 text-violet-600',
    twText: 'text-violet-700',
    Icon: Layout,
  },
  data: {
    role: 'data',
    label: 'Data',
    stroke: '#059669',
    fill: '#ffffff',
    selectedFill: '#ecfdf5',
    iconBg: '#d1fae5',
    iconColor: '#059669',
    badgeBg: '#d1fae5',
    badgeText: '#047857',
    twIconBg: 'bg-emerald-50 text-emerald-600',
    twText: 'text-emerald-700',
    Icon: Database,
  },
  config: {
    role: 'config',
    label: 'Config',
    stroke: '#d97706',
    fill: '#ffffff',
    selectedFill: '#fffbeb',
    iconBg: '#fef3c7',
    iconColor: '#b45309',
    badgeBg: '#fef3c7',
    badgeText: '#92400e',
    twIconBg: 'bg-amber-50 text-amber-600',
    twText: 'text-amber-700',
    Icon: Settings,
  },
  test: {
    role: 'test',
    label: 'Test',
    stroke: '#0284c7',
    fill: '#ffffff',
    selectedFill: '#f0f9ff',
    iconBg: '#e0f2fe',
    iconColor: '#0284c7',
    badgeBg: '#e0f2fe',
    badgeText: '#0369a1',
    twIconBg: 'bg-sky-50 text-sky-600',
    twText: 'text-sky-700',
    Icon: FlaskConical,
  },
  logic: {
    role: 'logic',
    label: 'Module',
    stroke: '#cbd5e1',
    fill: '#ffffff',
    selectedFill: '#eff6ff',
    iconBg: '#f1f5f9',
    iconColor: '#475569',
    badgeBg: '#f1f5f9',
    badgeText: '#475569',
    twIconBg: 'bg-slate-100 text-slate-600',
    twText: 'text-slate-600',
    Icon: Cpu,
  },
};

function classifyFileRole(file: AnalyzedFile | undefined, hasCycle: boolean): RoleMeta {
  if (hasCycle) return ROLE_META.cycle;
  if (!file) return ROLE_META.logic;
  if (file.isEntryPoint) return ROLE_META.entry;
  if (file.routes.length > 0) return ROLE_META.route;
  if (file.isTestFile) return ROLE_META.test;
  if (file.isConfigFile) return ROLE_META.config;

  const p = file.path.toLowerCase();
  if (
    p.includes('/components/') ||
    p.includes('/pages/') ||
    p.includes('/views/') ||
    p.endsWith('.tsx') ||
    p.endsWith('.jsx') ||
    p.endsWith('.vue') ||
    p.endsWith('.svelte')
  ) {
    return ROLE_META.ui;
  }
  if (
    p.includes('store') ||
    p.includes('storage') ||
    p.includes('model') ||
    p.includes('schema') ||
    p.includes('db') ||
    p.includes('database') ||
    p.includes('types/') ||
    p.includes('sample')
  ) {
    return ROLE_META.data;
  }
  return ROLE_META.logic;
}

// Crisp 24x24 Lucide-style inline SVG icon geometry rendered natively inside SVG nodes
function NodeRoleSvgIcon({ role, color }: { role: FileRole; color: string }) {
  const strokeProps = {
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };

  switch (role) {
    case 'entry':
      return <polygon points="8 5 19 12 8 19 8 5" fill={color} stroke="none" />;
    case 'route':
      return (
        <g {...strokeProps}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18" />
          <path d="M12 3a14 14 0 0 1 0 18" />
          <path d="M12 3a14 14 0 0 0 0 18" />
        </g>
      );
    case 'ui':
      return (
        <g {...strokeProps}>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path d="M3 10h18" />
          <path d="M9 10v10" />
        </g>
      );
    case 'data':
      return (
        <g {...strokeProps}>
          <ellipse cx="12" cy="6" rx="8" ry="3" />
          <path d="M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6" />
          <path d="M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
        </g>
      );
    case 'cycle':
      return (
        <g {...strokeProps}>
          <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
          <path d="M12 9v4" />
          <path d="M12 17h.01" />
        </g>
      );
    case 'config':
      return (
        <g {...strokeProps}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" />
        </g>
      );
    case 'test':
      return (
        <g {...strokeProps}>
          <path d="M9 3h6" />
          <path d="M10 3v5.5L5 18a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9.5V3" />
          <path d="M7.5 14h9" />
        </g>
      );
    case 'logic':
    default:
      return (
        <g {...strokeProps}>
          <rect x="6" y="6" width="12" height="12" rx="2" />
          <path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
        </g>
      );
  }
}

function getColumnTitle(index: number, total: number): string {
  if (total <= 1) return 'Modules';
  if (index === 0) return 'Start & Entry';
  if (index === total - 1) return 'Core & Shared';
  if (total === 3 && index === 1) return 'App & Logic';
  if (index === 1) return 'Orchestration';
  if (index === 2) return 'Features & Views';
  return `Layer ${index + 1}`;
}

export function ArchitectureMapView({ audit, onOpenFile }: ArchitectureMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<'graph' | 'folders'>('graph');
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('all');
  const [lens, setLens] = useState<'all' | 'connected' | 'cycles'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [traceChain, setTraceChain] = useState(false);

  const [transform, setTransform] = useState({ x: 32, y: 24, scale: 0.9 });
  const [isDragging, setIsDragging] = useState(false);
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
      if (lens === 'cycles' && !cycleFileSet.has(f.path)) return false;
      if (lens === 'connected' && f.inDegree === 0 && f.outDegree === 0 && !f.isEntryPoint) {
        return false;
      }
      if (q && !f.path.toLowerCase().includes(q) && !(f.summary ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [audit.files, folderFilter, lens, search, cycleFileSet]);

  const folderGroups = useMemo(() => {
    const map = new Map<string, typeof filteredFiles>();
    for (const f of filteredFiles) {
      const list = map.get(f.folder) ?? [];
      list.push(f);
      map.set(f.folder, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [filteredFiles]);

  const maxConnections = useMemo(
    () => Math.max(1, ...audit.files.map((f) => f.inDegree + f.outDegree)),
    [audit.files]
  );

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

  // Trace full downstream chain when toggled on a selected node
  const tracedSets = useMemo(() => {
    if (!activeFocusId) return null;
    if (traceChain && selectedId && activeFocusId === selectedId) {
      const visitedNodes = new Set<string>([selectedId]);
      const visitedEdges = new Set<string>();
      const queue = [selectedId];
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const e of layout.edges) {
          if (e.from === cur) {
            visitedEdges.add(`${e.from}->${e.to}`);
            if (!visitedNodes.has(e.to)) {
              visitedNodes.add(e.to);
              queue.push(e.to);
            }
          }
        }
      }
      return { nodes: visitedNodes, edges: visitedEdges, mode: 'chain' as const };
    }

    const directNodes = new Set<string>([activeFocusId]);
    const directEdges = new Set<string>();
    for (const e of layout.edges) {
      if (e.from === activeFocusId) {
        directNodes.add(e.to);
        directEdges.add(`${e.from}->${e.to}`);
      }
      if (e.to === activeFocusId) {
        directNodes.add(e.from);
        directEdges.add(`${e.from}->${e.to}`);
      }
    }
    return { nodes: directNodes, edges: directEdges, mode: 'direct' as const };
  }, [activeFocusId, layout.edges, traceChain, selectedId]);

  const fitToViewport = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setTransform(computeFitTransform(layout.width, layout.height, rect.width, rect.height));
  }, [layout.width, layout.height]);

  const focusNode = useCallback(
    (nodeId: string) => {
      setSelectedId(nodeId);
      setTraceChain(false);
      if (viewMode !== 'graph') return;
      const node = nodeMap.get(nodeId);
      const el = containerRef.current;
      if (!node || !el) return;
      const rect = el.getBoundingClientRect();
      const targetScale = Math.max(0.75, Math.min(1.05, transform.scale));
      setTransform({
        scale: targetScale,
        x: Math.round(rect.width / 2 - (node.x + node.width / 2) * targetScale),
        y: Math.round(rect.height / 2 - (node.y + node.height / 2) * targetScale),
      });
    },
    [nodeMap, transform.scale, viewMode]
  );

  const hasInspector = Boolean(selectedId);

  useEffect(() => {
    if (viewMode !== 'graph') return;
    const timer = setTimeout(fitToViewport, 30);
    return () => clearTimeout(timer);
  }, [viewMode, layout.width, layout.height, folderFilter, lens, hasInspector, fitToViewport]);

  useEffect(() => {
    if (viewMode !== 'graph') return;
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
  }, [viewMode, layout.width, layout.height]);

  const selectedFile = selectedId ? fileMap.get(selectedId) : null;
  const focusedFile = activeFocusId ? fileMap.get(activeFocusId) : null;
  const selectedRole = selectedFile
    ? classifyFileRole(selectedFile, cycleFileSet.has(selectedFile.path))
    : null;

  const incomingFiles = useMemo(() => {
    if (!selectedId) return [];
    return audit.edges.filter((e) => e.to === selectedId).map((e) => e.from);
  }, [audit.edges, selectedId]);

  const outgoingFiles = useMemo(() => {
    if (!selectedId) return [];
    return audit.edges.filter((e) => e.from === selectedId).map((e) => e.to);
  }, [audit.edges, selectedId]);

  const primaryEntryId = useMemo(() => {
    const entry = layout.nodes.find((n) => n.isEntryPoint);
    return entry?.id ?? layout.nodes[0]?.id ?? null;
  }, [layout.nodes]);

  function handlePointerDown(e: PointerEvent<SVGSVGElement>) {
    if ((e.target as HTMLElement).closest('[data-node-id]')) return;
    setIsDragging(true);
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
      setIsDragging(false);
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function handleWheel(e: WheelEvent<SVGSVGElement>) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setTransform((prev) => ({
      ...prev,
      scale: Math.max(0.25, Math.min(2.0, prev.scale * factor)),
    }));
  }

  const hasActiveFilters = search.trim() !== '' || folderFilter !== 'all' || lens !== 'all';

  return (
    <div className="flex h-[calc(100vh-140px)] min-h-[580px] flex-col gap-3.5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Switch */}
          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setViewMode('graph')}
              aria-pressed={viewMode === 'graph'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'graph'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Flow Map</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('folders')}
              aria-pressed={viewMode === 'folders'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'folders'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Folder Map</span>
            </button>
          </div>

          {/* Search */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a file..."
              aria-label="Filter graph modules"
              className="h-9 w-44 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/10"
            />
          </div>

          {/* Folder Filter */}
          <select
            value={folderFilter}
            onChange={(e) => setFolderFilter(e.target.value)}
            aria-label="Filter by folder"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All folders ({audit.files.length})</option>
            {folders.map((folder) => (
              <option key={folder} value={folder}>
                {folder}
              </option>
            ))}
          </select>

          {/* Lens Segmented Control */}
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setLens('all')}
              aria-pressed={lens === 'all'}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lens === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setLens('connected')}
              aria-pressed={lens === 'connected'}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lens === 'connected'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Connected
            </button>
            <button
              type="button"
              onClick={() => setLens('cycles')}
              aria-pressed={lens === 'cycles'}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                lens === 'cycles'
                  ? 'bg-red-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {audit.stats.circularCyclesCount > 0 && (
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              )}
              <span>Loops ({audit.stats.circularCyclesCount})</span>
            </button>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFolderFilter('all');
                setLens('all');
              }}
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {viewMode === 'graph' && (
          <div className="flex items-center gap-1.5">
            {primaryEntryId && (
              <button
                type="button"
                onClick={() => focusNode(primaryEntryId)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Compass className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                <span>Start Here</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setTransform((p) => ({ ...p, scale: Math.max(0.25, p.scale * 0.84) }))}
              aria-label="Zoom out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="w-11 text-center font-mono text-xs font-medium text-slate-600 tabular-nums">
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
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Fit</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Split: Interactive Canvas / Folder Map + Slide-In Inspector */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-white">
        {viewMode === 'graph' ? (
          <div
            ref={containerRef}
            className="graph-grid relative min-w-0 flex-1 overflow-hidden"
            data-testid="architecture-graph-surface"
          >
            {layout.nodes.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <Network className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-slate-800">
                  No files match the current view.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Try switching back to All files or clearing your search.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFolderFilter('all');
                    setLens('all');
                  }}
                  className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Show All Files
                </button>
              </div>
            ) : (
              <svg
                className={`h-full w-full select-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onClick={(e) => {
                  if (!(e.target as HTMLElement).closest('[data-node-id]')) {
                    setSelectedId(null);
                    setTraceChain(false);
                  }
                }}
                onWheel={handleWheel}
                role="img"
                aria-label={`Interactive architecture map showing ${layout.nodes.length} files and ${layout.edges.length} connections`}
              >
                <defs>
                  <filter id="node-shadow" x="-12%" y="-18%" width="124%" height="145%">
                    <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="#0f172a" floodOpacity="0.06" />
                  </filter>
                  <filter id="node-shadow-active" x="-16%" y="-24%" width="132%" height="160%">
                    <feDropShadow dx="0" dy="6" stdDeviation="9" floodColor="#2563eb" floodOpacity="0.18" />
                  </filter>
                  <marker id="arrow-muted" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#94a3b8" />
                  </marker>
                  <marker id="arrow-out" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#2563eb" />
                  </marker>
                  <marker id="arrow-in" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#059669" />
                  </marker>
                  <marker id="arrow-cycle" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#dc2626" />
                  </marker>
                </defs>

                <g
                  style={{
                    transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
                    transformOrigin: '0 0',
                    transition: isDragging
                      ? 'none'
                      : 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
                  }}
                >
                  {/* Column Swimlanes & Plain-English Layer Headers */}
                  {layout.columns.map((col, idx) => {
                    const title = getColumnTitle(idx, layout.columns.length);
                    const laneX = col.x - 16;
                    const laneW = col.width + 32;
                    return (
                      <g key={`lane-${col.index}`}>
                        <rect
                          x={laneX}
                          y={20}
                          width={laneW}
                          height={layout.height - 44}
                          rx="16"
                          fill={idx % 2 === 0 ? 'rgba(241, 245, 249, 0.52)' : 'rgba(255, 255, 255, 0.45)'}
                          stroke="rgba(203, 213, 225, 0.55)"
                          strokeWidth="1"
                        />
                        <rect
                          x={laneX + 12}
                          y={32}
                          width={laneW - 24}
                          height={30}
                          rx="9"
                          fill="#ffffff"
                          stroke="#e2e8f0"
                          strokeWidth="1"
                        />
                        <text
                          x={laneX + 24}
                          y={51}
                          fontSize="11.5"
                          fontWeight="600"
                          fontFamily="Bricolage Grotesque, DM Sans, sans-serif"
                          fill="#0f172a"
                        >
                          {idx + 1}. {title}
                        </text>
                        <text
                          x={laneX + laneW - 22}
                          y={51}
                          fontSize="10.5"
                          fontWeight="600"
                          fontFamily="JetBrains Mono, monospace"
                          textAnchor="end"
                          fill="#64748b"
                        >
                          {col.count}
                        </text>
                        {idx < layout.columns.length - 1 && (
                          <path
                            d={`M ${laneX + laneW + 18} 47 L ${laneX + laneW + 46} 47 M ${laneX + laneW + 40} 42 L ${laneX + laneW + 46} 47 L ${laneX + laneW + 40} 52`}
                            stroke="#94a3b8"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                          />
                        )}
                      </g>
                    );
                  })}

                  {/* Connection Edges with Direction Colors + Live Flowing Particles */}
                  {layout.edges.map((edge, edgeIdx) => {
                    const source = nodeMap.get(edge.from);
                    const target = nodeMap.get(edge.to);
                    if (!source || !target) return null;

                    const edgeKey = `${edge.from}->${edge.to}`;
                    const inActiveSet = tracedSets?.edges.has(edgeKey) ?? false;
                    const isOutgoing = activeFocusId === edge.from;
                    const isIncoming = activeFocusId === edge.to;
                    const isHighlighted =
                      inActiveSet && (isOutgoing || isIncoming || tracedSets?.mode === 'chain');
                    const dimmed = tracedSets !== null && !inActiveSet;

                    const startX = source.x + source.width;
                    const startY = source.y + source.height / 2;
                    const endX = target.x;
                    const endY = target.y + target.height / 2;
                    const goingBackward = endX <= startX;

                    const pathD = goingBackward
                      ? `M ${source.x + source.width / 2} ${source.y} C ${source.x + source.width / 2} ${Math.min(source.y, target.y) - 54}, ${target.x + target.width / 2} ${Math.min(source.y, target.y) - 54}, ${target.x + target.width / 2} ${target.y}`
                      : `M ${startX} ${startY} C ${startX + Math.max(46, (endX - startX) * 0.48)} ${startY}, ${endX - Math.max(46, (endX - startX) * 0.48)} ${endY}, ${endX} ${endY}`;

                    const stroke = edge.isCycle
                      ? '#dc2626'
                      : isHighlighted
                        ? isIncoming && tracedSets?.mode === 'direct'
                          ? '#059669'
                          : '#2563eb'
                        : '#94a3b8';

                    const marker = edge.isCycle
                      ? 'url(#arrow-cycle)'
                      : isHighlighted
                        ? isIncoming && tracedSets?.mode === 'direct'
                          ? 'url(#arrow-in)'
                          : 'url(#arrow-out)'
                        : 'url(#arrow-muted)';

                    const showParticle = isHighlighted || (edge.isCycle && tracedSets === null);

                    return (
                      <g key={edgeKey}>
                        {/* Subtle wide glow underlay for active links */}
                        {isHighlighted && (
                          <path
                            d={pathD}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={6}
                            strokeLinecap="round"
                            opacity={0.14}
                          />
                        )}
                        <path
                          d={pathD}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={isHighlighted ? 2.2 : edge.isCycle ? 1.8 : 1.35}
                          strokeDasharray={isHighlighted ? '6 6' : edge.isCycle ? '5 4' : undefined}
                          className={
                            isHighlighted
                              ? 'animate-flow-dash'
                              : edge.isCycle
                                ? 'animate-flow-dash-slow'
                                : undefined
                          }
                          opacity={dimmed ? 0.08 : isHighlighted ? 1 : 0.62}
                          markerEnd={marker}
                          style={{ transition: 'opacity 180ms ease, stroke 180ms ease' }}
                        />
                        {/* Animated signal particle flowing from source -> target */}
                        {showParticle && (
                          <circle r={edge.isCycle ? 3 : 3.5} fill={stroke}>
                            <animateMotion
                              dur={`${1.5 + (edgeIdx % 5) * 0.16}s`}
                              repeatCount="indefinite"
                              path={pathD}
                            />
                          </circle>
                        )}
                      </g>
                    );
                  })}

                  {/* Nodes */}
                  {layout.nodes.map((node, idx) => {
                    const isSelected = selectedId === node.id;
                    const isHovered = hoveredId === node.id;
                    const isActive = isSelected || isHovered;
                    const isDimmed = tracedSets !== null && !tracedSets.nodes.has(node.id);
                    const file = fileMap.get(node.id);
                    const roleMeta = classifyFileRole(file, node.hasCycle);

                    const folderLabel =
                      node.folder === '(root)' ? 'root' : node.folder.split('/').slice(-1)[0];

                    const hasIncomingActive =
                      activeFocusId === node.id && node.inDegree > 0;
                    const hasOutgoingActive =
                      activeFocusId === node.id && node.outDegree > 0;

                    return (
                      <g
                        key={node.id}
                        data-node-id={node.id}
                        transform={`translate(${node.x}, ${node.y})`}
                        opacity={isDimmed ? 0.2 : 1}
                        className="animate-node-pop cursor-pointer"
                        style={{
                          animationDelay: `${Math.min(idx * 16, 260)}ms`,
                          transition: 'opacity 180ms ease',
                        }}
                        onMouseEnter={() => setHoveredId(node.id)}
                        onMouseLeave={() => setHoveredId(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(node.id);
                          setTraceChain(false);
                        }}
                        role="button"
                        tabIndex={0}
                        aria-label={`Inspect ${node.id} (${roleMeta.label})`}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId(node.id);
                            setTraceChain(false);
                          }
                        }}
                      >
                        {/* Animated halo around user-selected node */}
                        {isSelected && (
                          <rect
                            x="-2"
                            y="-2"
                            width={node.width + 4}
                            height={node.height + 4}
                            rx="14"
                            fill="none"
                            stroke={roleMeta.role === 'cycle' ? '#dc2626' : '#2563eb'}
                            className="animate-selection-ring"
                          />
                        )}

                        {/* Card Surface */}
                        <rect
                          width={node.width}
                          height={node.height}
                          rx="12"
                          fill={isActive ? roleMeta.selectedFill : roleMeta.fill}
                          stroke={isActive ? '#2563eb' : roleMeta.stroke}
                          strokeWidth={isActive ? 2 : roleMeta.role === 'logic' ? 1.2 : 1.5}
                          filter={isActive ? 'url(#node-shadow-active)' : 'url(#node-shadow)'}
                        />

                        {/* Role Icon Tile */}
                        <rect
                          x="11"
                          y="14"
                          width="36"
                          height="36"
                          rx="10"
                          fill={roleMeta.iconBg}
                        />
                        <g transform="translate(20, 23) scale(0.75)">
                          <NodeRoleSvgIcon role={roleMeta.role} color={roleMeta.iconColor} />
                        </g>

                        {/* Filename */}
                        <text
                          x="56"
                          y="27"
                          fontSize="12"
                          fontWeight="600"
                          fontFamily="JetBrains Mono, monospace"
                          fill="#0f172a"
                        >
                          {node.label.length > 15 ? `${node.label.slice(0, 14)}…` : node.label}
                        </text>

                        {/* Role Badge */}
                        <g transform={`translate(${node.width - 48}, 12)`}>
                          <rect width="38" height="16" rx="5" fill={roleMeta.badgeBg} />
                          <text
                            x="19"
                            y="11.2"
                            fontSize="8.5"
                            fontWeight="700"
                            fontFamily="DM Sans, sans-serif"
                            textAnchor="middle"
                            fill={roleMeta.badgeText}
                          >
                            {roleMeta.label}
                          </text>
                        </g>

                        {/* Folder & Connection Summary */}
                        <text
                          x="56"
                          y="45"
                          fontSize="10.2"
                          fontFamily="DM Sans, sans-serif"
                          fill="#64748b"
                        >
                          {folderLabel.length > 10 ? `${folderLabel.slice(0, 9)}…` : folderLabel}
                          {` · ${node.inDegree} in · ${node.outDegree} out`}
                        </text>

                        {/* Incoming & Outgoing Port Connectors */}
                        {node.inDegree > 0 && (
                          <circle
                            cx="0"
                            cy={node.height / 2}
                            r={hasIncomingActive ? 5 : 3.5}
                            fill={hasIncomingActive ? '#059669' : '#ffffff'}
                            stroke={hasIncomingActive ? '#ffffff' : '#64748b'}
                            strokeWidth="1.8"
                          />
                        )}
                        {node.outDegree > 0 && (
                          <circle
                            cx={node.width}
                            cy={node.height / 2}
                            r={hasOutgoingActive ? 5 : 3.5}
                            fill={hasOutgoingActive ? '#2563eb' : '#ffffff'}
                            stroke={hasOutgoingActive ? '#ffffff' : '#64748b'}
                            strokeWidth="1.8"
                          />
                        )}
                      </g>
                    );
                  })}
                </g>
              </svg>
            )}

            {/* Live Plain-English Relationship Bar */}
            <div className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-xs text-slate-700 shadow-xs backdrop-blur-xs">
              {focusedFile ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 tabular-nums">
                    <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    {focusedFile.inDegree} {focusedFile.inDegree === 1 ? 'file uses' : 'files use'}
                  </span>
                  <span className="font-mono font-semibold text-slate-900">{focusedFile.name}</span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-blue-700 tabular-nums">
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    uses {focusedFile.outDegree} {focusedFile.outDegree === 1 ? 'file' : 'files'}
                  </span>
                  {traceChain && selectedId === focusedFile.path && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-semibold text-blue-700">Full chain highlighted</span>
                    </>
                  )}
                </>
              ) : (
                <>
                  <Compass className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold text-slate-900">Flow runs left to right.</strong>{' '}
                    Hover or click any file to watch connections animate.
                  </span>
                </>
              )}
            </div>

            {/* Clean Icon Legend */}
            <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-[11px] text-slate-600 shadow-xs backdrop-blur-xs">
              <span className="inline-flex items-center gap-1.5">
                <Play className="h-3 w-3 text-slate-900" aria-hidden="true" />
                Start
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Globe className="h-3 w-3 text-blue-600" aria-hidden="true" />
                API
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Layout className="h-3 w-3 text-violet-600" aria-hidden="true" />
                UI
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                Data
              </span>
              <span className="h-3 w-px bg-slate-200" aria-hidden="true" />
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-3.5 bg-emerald-600" />
                Used by
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-3.5 bg-blue-600" />
                Uses
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0.5 w-3.5 border-t-2 border-dashed border-red-600" />
                Loop
              </span>
            </div>

            {filteredFiles.length > 65 && (
              <div className="pointer-events-none absolute right-3 top-3 rounded-xl border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-slate-600 shadow-xs">
                Top 65 of {filteredFiles.length} files shown — filter by folder for more.
              </div>
            )}
          </div>
        ) : (
          /* Visual Folder Map View */
          <div className="slim-scroll min-w-0 flex-1 overflow-y-auto bg-slate-50/50 p-5">
            {folderGroups.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center p-8 text-center">
                <FolderOpen className="h-8 w-8 text-slate-300" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-slate-700">
                  No folders match your filter.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {folderGroups.map(([folder, files], groupIdx) => (
                  <div
                    key={folder}
                    className="animate-fade-up rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
                    style={{ animationDelay: `${Math.min(groupIdx * 35, 250)}ms` }}
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                          <FolderOpen className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <span className="truncate font-mono text-xs font-semibold text-slate-900">
                          {folder}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                        {files.length} {files.length === 1 ? 'file' : 'files'}
                      </span>
                    </div>
                    <ul className="mt-2.5 space-y-1.5">
                      {files.map((f) => {
                        const isSelected = selectedId === f.path;
                        const role = classifyFileRole(f, cycleFileSet.has(f.path));
                        const RoleIcon = role.Icon;
                        const heatPct = Math.min(100, Math.round(((f.inDegree + f.outDegree) / maxConnections) * 100));

                        return (
                          <li key={f.path}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedId(f.path);
                                setTraceChain(false);
                              }}
                              className={`w-full rounded-xl p-2 text-left transition-all cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-50 ring-1 ring-blue-300'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="flex min-w-0 items-center gap-2">
                                  <span
                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${role.twIconBg}`}
                                  >
                                    <RoleIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                  </span>
                                  <span className="min-w-0">
                                    <span className="block truncate font-mono text-xs font-semibold text-slate-900">
                                      {f.name}
                                    </span>
                                    <span className="block text-[10px] text-slate-500">
                                      {role.label} · {f.lines} lines
                                    </span>
                                  </span>
                                </span>
                                <span className="shrink-0 font-mono text-[10px] text-slate-500 tabular-nums">
                                  {f.inDegree}↓ {f.outDegree}↑
                                </span>
                              </div>
                              {f.inDegree + f.outDegree > 0 && (
                                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className="h-full rounded-full bg-blue-500/75 transition-all duration-300"
                                    style={{ width: `${Math.max(heatPct, 8)}%` }}
                                  />
                                </div>
                              )}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Right Node Inspector */}
        {selectedFile && selectedRole && (
          <aside className="animate-slide-in-right slim-scroll absolute inset-y-0 right-0 z-10 flex w-full max-w-xs shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-xl md:static md:w-80 md:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${selectedRole.twIconBg}`}
                >
                  <selectedRole.Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="font-mono text-sm font-semibold text-slate-900 break-all">
                    {selectedFile.name}
                  </div>
                  <div className={`mt-0.5 text-[11px] font-semibold ${selectedRole.twText}`}>
                    {selectedRole.label} · {selectedFile.language}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  setTraceChain(false);
                }}
                aria-label="Close module inspector"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-2 font-mono text-[11px] text-slate-500 break-all">
              {selectedFile.path}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-center text-xs tabular-nums">
              <div>
                <div className="font-mono text-sm font-semibold text-emerald-700">
                  {selectedFile.inDegree}
                </div>
                <div className="text-[10px] text-slate-500">Used by</div>
              </div>
              <div>
                <div className="font-mono text-sm font-semibold text-blue-700">
                  {selectedFile.outDegree}
                </div>
                <div className="text-[10px] text-slate-500">Uses</div>
              </div>
              <div>
                <div className="font-mono text-sm font-semibold text-slate-800">
                  {selectedFile.lines}
                </div>
                <div className="text-[10px] text-slate-500">Lines</div>
              </div>
            </div>

            <p className="mt-3.5 text-xs leading-relaxed text-slate-700">
              {selectedFile.summary
                ? selectedFile.summary
                : selectedFile.isEntryPoint
                  ? 'This is an entry point where execution starts and connects to the rest of the project.'
                  : selectedFile.routes.length > 0
                    ? `Defines ${selectedFile.routes.length} API route${selectedFile.routes.length === 1 ? '' : 's'} that handle incoming requests.`
                    : 'Click Open Source Code below to read this file directly.'}
            </p>

            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onOpenFile(selectedFile.path)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 cursor-pointer"
              >
                <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Open Source Code</span>
              </button>
              {viewMode === 'graph' && outgoingFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTraceChain((v) => !v)}
                  aria-pressed={traceChain}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    traceChain
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{traceChain ? 'Showing Full Chain' : 'Trace Full Chain'}</span>
                </button>
              )}
            </div>

            <div className="mt-5 space-y-4 border-t border-slate-100 pt-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <ArrowUpRight className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                  <span>Uses these files ({outgoingFiles.length})</span>
                </div>
                {outgoingFiles.length === 0 ? (
                  <p className="mt-1 text-xs text-slate-400">Standalone file — no internal imports.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1">
                    {outgoingFiles.map((p) => (
                      <li key={p}>
                        <button
                          type="button"
                          onClick={() => focusNode(p)}
                          className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left font-mono text-xs text-slate-700 transition-colors hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                        >
                          <span className="truncate">{p}</span>
                          <ArrowRight className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Used by these files ({incomingFiles.length})</span>
                </div>
                {incomingFiles.length === 0 ? (
                  <p className="mt-1 text-xs text-slate-400">Nothing imports this file directly.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1">
                    {incomingFiles.map((p) => (
                      <li key={p}>
                        <button
                          type="button"
                          onClick={() => focusNode(p)}
                          className="group flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left font-mono text-xs text-slate-700 transition-colors hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer"
                        >
                          <span className="truncate">{p}</span>
                          <ArrowRight className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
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
