import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileCode2,
  Info,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type { FindingCategory, RepoAudit, Severity } from '../types/audit';

interface AuditFindingsViewProps {
  audit: RepoAudit;
  onOpenFile: (path: string, line?: number) => void;
}

const SEVERITY_META: Record<
  Severity,
  { label: string; colorClass: string; iconBg: string; Icon: typeof ShieldAlert }
> = {
  critical: { label: 'Critical', colorClass: 'text-red-700', iconBg: 'bg-red-50 text-red-600', Icon: ShieldAlert },
  high: { label: 'High', colorClass: 'text-amber-700', iconBg: 'bg-amber-50 text-amber-600', Icon: AlertTriangle },
  medium: { label: 'Medium', colorClass: 'text-blue-700', iconBg: 'bg-blue-50 text-blue-600', Icon: AlertCircle },
  low: { label: 'Low', colorClass: 'text-slate-600', iconBg: 'bg-slate-100 text-slate-600', Icon: Info },
};

const SEVERITY_FILTERS: Array<{ value: Severity | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

export function AuditFindingsView({ audit, onOpenFile }: AuditFindingsViewProps) {
  const [severity, setSeverity] = useState<Severity | 'all'>('all');
  const [category, setCategory] = useState<FindingCategory | 'all'>('all');
  const [source, setSource] = useState<'all' | 'static' | 'ai'>('all');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return audit.findings.filter((f) => {
      if (severity !== 'all' && f.severity !== severity) return false;
      if (category !== 'all' && f.category !== category) return false;
      if (source !== 'all' && f.source !== source) return false;
      if (
        q &&
        !f.title.toLowerCase().includes(q) &&
        !f.description.toLowerCase().includes(q) &&
        !(f.filePath ?? '').toLowerCase().includes(q) &&
        !f.evidence.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [audit.findings, severity, category, source, search]);

  const severityCounts = useMemo(() => {
    const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    for (const f of audit.findings) counts[f.severity]++;
    return counts;
  }, [audit.findings]);

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter findings by severity"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
        >
          {SEVERITY_FILTERS.map((item) => {
            const count =
              item.value === 'all' ? audit.findings.length : severityCounts[item.value];
            const isActive = severity === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => setSeverity(item.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                  isActive
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes..."
              aria-label="Search audit findings"
              className="h-9 w-48 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as FindingCategory | 'all')}
            aria-label="Filter findings by category"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All categories</option>
            <option value="security">Security</option>
            <option value="architecture">Architecture</option>
            <option value="maintainability">Maintainability</option>
            <option value="performance">Performance</option>
          </select>

          <select
            value={source}
            onChange={(e) => setSource(e.target.value as 'all' | 'static' | 'ai')}
            aria-label="Filter findings by source"
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All sources</option>
            <option value="static">Static checks</option>
            <option value="ai">AI review</option>
          </select>
        </div>
      </div>

      {/* Findings List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            {audit.findings.length === 0
              ? 'No issues were flagged in this repository.'
              : 'No notes match your current filters.'}
          </p>
          {audit.findings.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSeverity('all');
                setCategory('all');
                setSource('all');
                setSearch('');
              }}
              className="mt-3 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((finding) => {
            const meta = SEVERITY_META[finding.severity];
            const Icon = meta.Icon;
            return (
              <article
                key={finding.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.iconBg}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                        <span className={`font-semibold ${meta.colorClass}`}>{meta.label}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="capitalize text-slate-600">{finding.category}</span>
                        <span aria-hidden="true" className="text-slate-300">·</span>
                        <span className="text-slate-500">
                          {finding.source === 'static' ? 'Static check' : 'AI review'}
                        </span>
                      </div>

                      <h3 className="mt-1 text-sm font-semibold text-slate-900">
                        {finding.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {finding.description}
                      </p>
                    </div>
                  </div>

                  {finding.filePath && (
                    <button
                      type="button"
                      onClick={() => onOpenFile(finding.filePath!, finding.line)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {finding.filePath.split('/').slice(-1)[0]}
                        {finding.line ? `:${finding.line}` : ''}
                      </span>
                    </button>
                  )}
                </div>

                <div className="mt-3.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs text-slate-800 break-words">
                  {finding.evidence}
                </div>

                <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
                  <span className="font-semibold text-slate-900">Suggested fix: </span>
                  {finding.recommendation}
                </p>
              </article>
            );
          })}
        </div>
      )}

      {/* Exact Circular Dependency Chains */}
      {audit.circularCycles.length > 0 && (
        <section>
          <h3 className="text-base font-semibold text-slate-900">
            Circular Import Loops ({audit.circularCycles.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            These files import each other in a loop, which can make refactoring and bundling harder.
          </p>
          <div className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {audit.circularCycles.map((cycle, idx) => (
              <div
                key={`cycle-${idx}`}
                className="flex flex-wrap items-center gap-x-2 gap-y-1.5 px-4 py-3 font-mono text-xs"
              >
                {cycle.map((p, sIdx) => (
                  <span key={`${p}-${sIdx}`} className="inline-flex items-center gap-2">
                    {sIdx > 0 && (
                      <ArrowRight className="h-3 w-3 text-red-500" aria-hidden="true" />
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenFile(p)}
                      className="text-slate-800 hover:text-blue-600 hover:underline cursor-pointer"
                    >
                      {p}
                    </button>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
