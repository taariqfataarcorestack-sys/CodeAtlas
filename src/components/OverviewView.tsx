import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Code2,
  Database,
  ExternalLink,
  FileCode2,
  FolderOpen,
  GitBranch,
  Globe,
  Layers,
  Loader2,
  Network,
  Package,
  RefreshCw,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type { OnboardingStep, RepoAudit } from '../types/audit';

interface OverviewViewProps {
  audit: RepoAudit;
  onOpenFile: (path: string, line?: number) => void;
  onNavigateTab: (tab: 'map' | 'flows' | 'findings' | 'explorer' | 'ask') => void;
  onRetryAi?: () => void;
}

const SKIP_LABELS: Record<string, string> = {
  generated_or_vendor: 'vendor or build output',
  lockfile_or_system: 'lockfiles',
  minified_or_sourcemap: 'minified / sourcemaps',
  binary_asset: 'binary assets',
  unsupported_extension: 'other file types',
  size_cap: 'over 400-file cap',
};

function getLayerVisual(name: string) {
  const n = name.toLowerCase();
  if (n.includes('api') || n.includes('route') || n.includes('server') || n.includes('http')) {
    return { Icon: Globe, bg: 'bg-blue-50', text: 'text-blue-600' };
  }
  if (n.includes('data') || n.includes('db') || n.includes('store') || n.includes('model')) {
    return { Icon: Database, bg: 'bg-emerald-50', text: 'text-emerald-600' };
  }
  if (n.includes('ui') || n.includes('component') || n.includes('view') || n.includes('page')) {
    return { Icon: Layers, bg: 'bg-violet-50', text: 'text-violet-600' };
  }
  if (n.includes('config') || n.includes('root') || n.includes('build')) {
    return { Icon: Wrench, bg: 'bg-amber-50', text: 'text-amber-600' };
  }
  if (n.includes('lib') || n.includes('util') || n.includes('core') || n.includes('service')) {
    return { Icon: Package, bg: 'bg-indigo-50', text: 'text-indigo-600' };
  }
  return { Icon: FolderOpen, bg: 'bg-slate-100', text: 'text-slate-600' };
}

function deriveFallbackSteps(audit: RepoAudit): OnboardingStep[] {
  if (audit.onboardingSteps && audit.onboardingSteps.length > 0) {
    return audit.onboardingSteps;
  }
  const steps: OnboardingStep[] = [];
  const seen = new Set<string>();
  const add = (filePath: string | undefined, title: string, whyRead: string) => {
    if (!filePath || seen.has(filePath)) return;
    seen.add(filePath);
    steps.push({ order: steps.length + 1, title, filePath, whyRead });
  };
  const readme = audit.files.find((f) => f.name.toLowerCase() === 'readme.md');
  add(readme?.path, 'Start with the README', 'Quick overview of what this project does and how to run it.');
  const pkg = audit.files.find((f) => f.path === 'package.json');
  add(pkg?.path, 'Check scripts & libraries', 'Shows build commands and main external packages.');
  add(audit.entryPoints[0], 'Open the entry point', 'Where the application starts running and wires modules together.');
  if (audit.routes[0]) {
    add(audit.routes[0].filePath, 'Inspect API routes', 'Shows how external requests enter the app.');
  }
  for (const hub of audit.hubFiles) {
    if (steps.length >= 4) break;
    add(
      hub.path,
      'Read a central shared module',
      `Used by ${hub.inDegree} other file${hub.inDegree === 1 ? '' : 's'} across the codebase.`
    );
  }
  return steps;
}

export function OverviewView({
  audit,
  onOpenFile,
  onNavigateTab,
  onRetryAi,
}: OverviewViewProps) {
  const criticalOrHigh = audit.findings.filter(
    (f) => f.severity === 'critical' || f.severity === 'high'
  ).length;
  const readingSteps = deriveFallbackSteps(audit);

  return (
    <div className="space-y-8">
      {/* Executive Summary Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-slate-500">
              <span>{audit.architectureStyle}</span>
              <span aria-hidden="true">·</span>
              <span>
                {audit.source === 'sample'
                  ? 'Sample project'
                  : audit.source === 'zip'
                    ? 'Zip upload'
                    : 'Public GitHub'}
              </span>
              {audit.branch && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <GitBranch className="h-3 w-3" aria-hidden="true" />
                    {audit.branch}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              {audit.aiStatus === 'complete' ? (
                <span className="text-emerald-700 font-semibold">Full AI guide ready</span>
              ) : audit.aiStatus === 'pending' ? (
                <span className="inline-flex items-center gap-1.5 text-blue-700 font-semibold">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Writing plain-English guide…
                </span>
              ) : (
                <span className="text-amber-700 font-semibold">Static map ready</span>
              )}
            </div>

            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              {audit.repoName}
            </h2>

            {audit.aiStatus === 'pending' ? (
              <div className="mt-3 space-y-2 max-w-2xl" aria-label="Loading summary">
                <div className="animate-shimmer h-4 w-full rounded" />
                <div className="animate-shimmer h-4 w-4/5 rounded" />
              </div>
            ) : (
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600 md:text-[15px]">
                {audit.executiveSummary}
              </p>
            )}

            {audit.techStack.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Built with:</span>
                {audit.techStack.map((tech, idx) => (
                  <span key={tech} className="inline-flex items-center gap-2">
                    {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                    <span className="text-slate-700">{tech}</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab('map')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-all hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Interactive Map</span>
            </button>
            {audit.repoUrl && (
              <a
                href={audit.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <span>GitHub</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {audit.aiStatus === 'unavailable' && audit.aiError && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
              <div className="leading-relaxed">
                <span className="font-semibold">AI summary unavailable:</span>{' '}
                <span>{audit.aiError}</span>{' '}
                <span className="text-amber-800/80">
                  The interactive map, file structure, routes, and code checks below are complete.
                </span>
              </div>
            </div>
            {onRetryAi && (
              <button
                type="button"
                onClick={onRetryAi}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry AI Guide</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Plain-English Metrics Strip */}
      <section aria-label="Repository overview metrics" className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <FileCode2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Files Mapped</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {audit.stats.analyzedFiles.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {audit.stats.skippedFiles} skipped
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Code2 className="h-4 w-4 text-blue-500" aria-hidden="true" />
            <span>Lines of Code</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {audit.stats.totalLines.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            Mostly {audit.languages[0]?.language ?? 'Mixed'}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('map')}
          className="group rounded-xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-blue-300 hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Network className="h-4 w-4 text-violet-500" aria-hidden="true" />
            <span>Connections</span>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {audit.stats.totalEdges.toLocaleString()}
          </div>
          <div className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-600">
            <span>View diagram</span>
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('map')}
          className="group rounded-xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-amber-300 hover:-translate-y-0.5 cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <RefreshCw
              className={`h-4 w-4 ${audit.stats.circularCyclesCount > 0 ? 'text-amber-500' : 'text-emerald-500'}`}
              aria-hidden="true"
            />
            <span>Circular Loops</span>
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              audit.stats.circularCyclesCount > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {audit.stats.circularCyclesCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {audit.stats.circularCyclesCount > 0 ? 'Worth untangling' : 'Clean tree'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('findings')}
          className="group col-span-2 rounded-xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-blue-300 hover:-translate-y-0.5 md:col-span-1 cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <ShieldAlert
              className={`h-4 w-4 ${criticalOrHigh > 0 ? 'text-red-500' : 'text-slate-400'}`}
              aria-hidden="true"
            />
            <span>Audit Notes</span>
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              criticalOrHigh > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {audit.findings.length}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {criticalOrHigh} high priority
          </div>
        </button>
      </section>

      {/* Start Here: Onboarding Reading Guide */}
      {readingSteps.length > 0 && (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <BookOpen className="h-4 w-4 text-blue-600" aria-hidden="true" />
                <span>Start Here: Reading Order</span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Open these files in order to understand how this repository fits together quickly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('flows')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
            >
              <span>See step-by-step data flows</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {readingSteps.slice(0, 4).map((step, idx) => (
              <button
                key={`${step.filePath}-${idx}`}
                type="button"
                onClick={() => onOpenFile(step.filePath)}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-blue-300 hover:-translate-y-0.5 cursor-pointer"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-semibold text-blue-700 tabular-nums">
                      {idx + 1}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-blue-600" aria-hidden="true" />
                  </div>
                  <div className="mt-3 text-sm font-semibold text-slate-900">{step.title}</div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{step.whyRead}</p>
                </div>
                <div className="mt-3 truncate font-mono text-[11px] font-medium text-blue-700">
                  {step.filePath}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Architecture Layers & Language Breakdown */}
      <div className="grid gap-8 lg:grid-cols-[1.55fr_1fr]">
        <section>
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="text-base font-semibold text-slate-900">How Folders &amp; Layers Are Organized</h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {audit.layers.length} {audit.layers.length === 1 ? 'area' : 'areas'}
            </span>
          </div>
          <div className="mt-3 space-y-3">
            {audit.layers.map((layer) => {
              const { Icon, bg, text } = getLayerVisual(layer.name);
              return (
                <div
                  key={layer.name}
                  className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
                >
                  <div className="flex items-start gap-3">
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${bg} ${text}`}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="text-sm font-semibold text-slate-900">{layer.name}</div>
                        <div className="text-xs text-slate-500 tabular-nums shrink-0">
                          {layer.files.length} {layer.files.length === 1 ? 'file' : 'files'}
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
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Languages</h3>
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-4">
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
                      <span className="w-12 text-right text-slate-800 font-medium">{lang.percent}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {audit.stats.skippedFiles > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-900">
                Skipped Automatically ({audit.stats.skippedFiles.toLocaleString()})
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Noise files are excluded so the diagram stays easy to read:
              </p>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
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
          <h3 className="text-base font-semibold text-slate-900">Key Shared Files</h3>
          <p className="mt-0.5 text-xs text-slate-500">Files that the most other modules depend on.</p>
          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-4 py-2.5 font-medium">File</th>
                  <th className="px-3 py-2.5 text-right font-medium">Used by</th>
                  <th className="px-3 py-2.5 text-right font-medium">Uses</th>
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
                    <td className="px-3 py-2.5 text-right font-mono text-slate-700 tabular-nums">
                      {hub.inDegree}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-500 tabular-nums">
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
            API Endpoints ({audit.routes.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">Routes where external requests enter the app.</p>
          {audit.routes.length > 0 ? (
            <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="px-4 py-2.5 font-medium">Method</th>
                    <th className="px-3 py-2.5 font-medium">Path</th>
                    <th className="px-4 py-2.5 font-medium">File</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {audit.routes.slice(0, 12).map((r, idx) => (
                    <tr
                      key={`${r.method}-${r.path}-${r.filePath}-${idx}`}
                      className="transition-colors hover:bg-slate-50"
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold text-blue-700">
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
              No HTTP route definitions were detected. This is normal for libraries, CLI tools, and frontend-only apps.
            </div>
          )}
        </section>
      </div>

      {/* Manifest Dependencies */}
      {audit.manifest.dependencies.length > 0 && (
        <section>
          <h3 className="text-base font-semibold text-slate-900">
            Main Packages Used ({audit.manifest.dependencies.length})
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
