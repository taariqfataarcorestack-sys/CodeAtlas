import { AlertTriangle, ExternalLink, FileCode2, GitBranch } from 'lucide-react';
import type { RepoAudit } from '../types/audit';

interface OverviewViewProps {
  audit: RepoAudit;
  onOpenFile: (path: string, line?: number) => void;
  onNavigateTab: (tab: 'map' | 'flows' | 'findings' | 'explorer' | 'ask') => void;
}

const SKIP_LABELS: Record<string, string> = {
  generated_or_vendor: 'vendor or build output',
  lockfile_or_system: 'lockfiles',
  minified_or_sourcemap: 'minified / sourcemaps',
  binary_asset: 'binary assets',
  unsupported_extension: 'other file types',
  size_cap: 'over 400-file cap',
};

export function OverviewView({ audit, onOpenFile, onNavigateTab }: OverviewViewProps) {
  const criticalOrHigh = audit.findings.filter(
    (f) => f.severity === 'critical' || f.severity === 'high'
  ).length;

  return (
    <div className="space-y-8">
      {/* Executive Summary */}
      <section>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-slate-500">
              <span>{audit.architectureStyle}</span>
              <span aria-hidden="true">·</span>
              <span>{audit.source === 'sample' ? 'Built-in sample repo' : audit.source === 'zip' ? 'Zip archive' : 'Public GitHub'}</span>
              {audit.branch && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <GitBranch className="h-3 w-3" aria-hidden="true" />
                    {audit.branch}
                  </span>
                </>
              )}
              {audit.aiStatus === 'complete' ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-700">Static + live AI analysis</span>
                </>
              ) : audit.aiStatus === 'pending' ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-blue-700">Enriching with live AI review…</span>
                </>
              ) : (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700">Static analysis only</span>
                </>
              )}
            </div>

            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              {audit.repoName}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 md:text-[15px]">
              {audit.executiveSummary}
            </p>

            {audit.techStack.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-medium text-slate-700">Stack:</span>
                {audit.techStack.map((tech, idx) => (
                  <span key={tech} className="inline-flex items-center gap-2">
                    {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                    <span>{tech}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          {audit.repoUrl && (
            <a
              href={audit.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <span>View on GitHub</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>

        {audit.aiStatus === 'unavailable' && audit.aiError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <span className="font-medium">Live AI enrichment unavailable:</span>{' '}
              <span>{audit.aiError}</span>{' '}
              <span>
                All dependency maps, routes, cycles, static findings, and source views below come directly from the deterministic analyzer.
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Real Measured Metrics Strip */}
      <section
        aria-label="Repository metrics"
        className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white md:grid-cols-5 md:divide-x md:divide-y-0"
      >
        <div className="p-4">
          <div className="text-xs text-slate-500">Analyzed Files</div>
          <div className="mt-1 font-mono text-2xl font-medium text-slate-900 tabular-nums">
            {audit.stats.analyzedFiles.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {audit.stats.skippedFiles} skipped
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-500">Lines of Code</div>
          <div className="mt-1 font-mono text-2xl font-medium text-slate-900 tabular-nums">
            {audit.stats.totalLines.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {audit.languages[0]?.language ?? 'Mixed'} primary
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('map')}
          className="p-4 text-left transition-colors hover:bg-slate-50 cursor-pointer"
        >
          <div className="text-xs text-slate-500">Import Edges</div>
          <div className="mt-1 font-mono text-2xl font-medium text-slate-900 tabular-nums">
            {audit.stats.totalEdges.toLocaleString()}
          </div>
          <div className="mt-0.5 text-xs text-blue-600">Open graph</div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('map')}
          className="p-4 text-left transition-colors hover:bg-slate-50 cursor-pointer"
        >
          <div className="text-xs text-slate-500">Circular Cycles</div>
          <div
            className={`mt-1 font-mono text-2xl font-medium tabular-nums ${
              audit.stats.circularCyclesCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {audit.stats.circularCyclesCount}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {audit.stats.circularCyclesCount > 0 ? 'Review coupling' : 'Acyclic graph'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('findings')}
          className="col-span-2 p-4 text-left transition-colors hover:bg-slate-50 md:col-span-1 cursor-pointer"
        >
          <div className="text-xs text-slate-500">Audit Findings</div>
          <div
            className={`mt-1 font-mono text-2xl font-medium tabular-nums ${
              criticalOrHigh > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {audit.findings.length}
          </div>
          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {criticalOrHigh} critical/high
          </div>
        </button>
      </section>

      {/* Architecture Layers & Language Breakdown */}
      <div className="grid gap-8 lg:grid-cols-[1.55fr_1fr]">
        <section>
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="text-base font-semibold text-slate-900">Architecture Layers</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('flows')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              Trace execution flows
            </button>
          </div>
          <div className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {audit.layers.map((layer) => (
              <div key={layer.name} className="p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="text-sm font-semibold text-slate-900">{layer.name}</div>
                  <div className="text-xs text-slate-500 tabular-nums shrink-0">
                    {layer.files.length} file{layer.files.length === 1 ? '' : 's'}
                  </div>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {layer.description}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1.5">
                  {layer.files.slice(0, 6).map((filePath) => (
                    <button
                      key={filePath}
                      type="button"
                      onClick={() => onOpenFile(filePath)}
                      className="inline-flex items-center gap-1 font-mono text-xs text-slate-700 underline-offset-4 hover:text-blue-600 hover:underline cursor-pointer"
                    >
                      <FileCode2 className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                      <span>{filePath}</span>
                    </button>
                  ))}
                  {layer.files.length > 6 && (
                    <span className="text-xs text-slate-400">
                      +{layer.files.length - 6} more
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 className="text-base font-semibold text-slate-900">Languages</h3>
          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
            {/* Stacked Bar */}
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              {audit.languages.slice(0, 6).map((lang) => (
                <div
                  key={lang.language}
                  style={{ width: `${Math.max(lang.percent, 1)}%`, backgroundColor: lang.color }}
                  title={`${lang.language}: ${lang.percent}%`}
                />
              ))}
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {audit.languages.slice(0, 8).map((lang) => (
                <div
                  key={lang.language}
                  className="flex items-center justify-between gap-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 text-slate-800">
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: lang.color }}
                      aria-hidden="true"
                    />
                    <span className="font-medium">{lang.language}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-slate-500 tabular-nums">
                    <span>{lang.files} {lang.files === 1 ? 'file' : 'files'}</span>
                    <span className="w-14 text-right">{lang.lines.toLocaleString()}L</span>
                    <span className="w-12 text-right text-slate-800">{lang.percent}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {audit.stats.skippedFiles > 0 && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-900">
                Skipped Files ({audit.stats.skippedFiles.toLocaleString()})
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                {Object.entries(audit.stats.skippedReasons).map(([reason, count]) => (
                  <span key={reason}>
                    {count} {SKIP_LABELS[reason] ?? reason}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Hub Files & API Routes */}
      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h3 className="text-base font-semibold text-slate-900">Most Connected Modules</h3>
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-4 py-2.5 font-medium">File</th>
                  <th className="px-3 py-2.5 text-right font-medium">In</th>
                  <th className="px-3 py-2.5 text-right font-medium">Out</th>
                  <th className="px-4 py-2.5 text-right font-medium">Lines</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {audit.hubFiles.map((hub) => (
                  <tr key={hub.path} className="transition-colors hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={() => onOpenFile(hub.path)}
                        className="font-mono text-slate-800 hover:text-blue-600 hover:underline cursor-pointer"
                      >
                        {hub.path}
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                      {hub.inDegree}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                      {hub.outDegree}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-500 tabular-nums">
                      {hub.lines}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h3 className="text-base font-semibold text-slate-900">
            Detected Endpoints ({audit.routes.length})
          </h3>
          {audit.routes.length > 0 ? (
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="px-4 py-2.5 font-medium">Method</th>
                    <th className="px-3 py-2.5 font-medium">Route</th>
                    <th className="px-4 py-2.5 font-medium">Defined In</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {audit.routes.slice(0, 12).map((r, idx) => (
                    <tr
                      key={`${r.method}-${r.path}-${r.filePath}-${idx}`}
                      className="transition-colors hover:bg-slate-50"
                    >
                      <td className="px-4 py-2.5 font-mono font-medium text-blue-700">
                        {r.method}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-800">{r.path}</td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenFile(r.filePath, r.line)}
                          className="font-mono text-slate-500 hover:text-blue-600 hover:underline tabular-nums cursor-pointer"
                        >
                          {r.filePath}:{r.line}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-5 text-xs leading-relaxed text-slate-500">
              No HTTP route definitions (Express, Next.js App Router, Flask, or FastAPI) were detected in this repository. This is common for libraries, CLI tools, and frontend-only packages.
            </div>
          )}
        </section>
      </div>

      {/* Manifest Dependencies */}
      {audit.manifest.dependencies.length > 0 && (
        <section>
          <h3 className="text-base font-semibold text-slate-900">
            Runtime Dependencies ({audit.manifest.dependencies.length})
          </h3>
          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap gap-x-3 gap-y-1.5 font-mono text-xs text-slate-700">
              {audit.manifest.dependencies.map((dep, idx) => (
                <span key={dep} className="inline-flex items-center gap-3">
                  {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                  <span>{dep}</span>
                </span>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
