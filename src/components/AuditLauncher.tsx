import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  ArrowRight,
  GitBranch,
  Layers,
  ShieldCheck,
  Trash2,
  Upload,
  Workflow,
  AlertCircle,
  Loader2,
  FolderGit2,
} from 'lucide-react';
import type { RepoAudit } from '../types/audit';

interface AuditLauncherProps {
  onAnalyzeGithub: (url: string, branch?: string) => Promise<void>;
  onAnalyzeZip: (file: File) => Promise<void>;
  onAnalyzeSample: () => Promise<void>;
  isLoading: boolean;
  loadingStage: string;
  error: string | null;
  onClearError: () => void;
  recentAudits: RepoAudit[];
  onOpenAudit: (audit: RepoAudit) => void;
  onDeleteAudit: (id: string) => void;
}

const SUGGESTED_REPOS = [
  'sindresorhus/ky',
  'colinhacks/zod',
  'honojs/hono',
];

function formatRelativeDate(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function AuditLauncher({
  onAnalyzeGithub,
  onAnalyzeZip,
  onAnalyzeSample,
  isLoading,
  loadingStage,
  error,
  onClearError,
  recentAudits,
  onOpenAudit,
  onDeleteAudit,
}: AuditLauncherProps) {
  const [mode, setMode] = useState<'github' | 'zip'>('github');
  const [url, setUrl] = useState('');
  const [branch, setBranch] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeError = validationError ?? error;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setValidationError(null);
    onClearError();

    const trimmed = url.trim();
    if (!trimmed) {
      setValidationError('Enter a public GitHub URL or owner/repo before running an audit.');
      return;
    }
    await onAnalyzeGithub(trimmed, branch.trim() || undefined);
  }

  async function handleSelectedFile(file: File | undefined) {
    if (!file) return;
    setValidationError(null);
    onClearError();

    if (!file.name.toLowerCase().endsWith('.zip')) {
      setValidationError('Upload a .zip archive containing your repository source files.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setValidationError('Archive must be 25 MB or smaller.');
      return;
    }
    await onAnalyzeZip(file);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleSelectedFile(file);
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-12 md:py-16">
      <div className="max-w-2xl">
        <h1
          className="text-4xl font-semibold tracking-tight text-slate-900 md:text-5xl"
          style={{ textWrap: 'balance', lineHeight: 1.08 }}
        >
          Understand any GitHub codebase in minutes.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-600 md:text-lg">
          Point CodeAtlas at a public repository or upload a zip archive. It maps real import dependencies, traces execution flows, and audits code quality so you can read unfamiliar software with confidence.
        </p>
      </div>

      {/* Primary Analysis Panel */}
      <section className="mt-10 rounded-xl border border-slate-200 bg-white p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Repository input mode"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'github'}
              onClick={() => {
                setMode('github');
                setValidationError(null);
                onClearError();
              }}
              className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'github'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              GitHub URL
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'zip'}
              onClick={() => {
                setMode('zip');
                setValidationError(null);
                onClearError();
              }}
              className={`rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'zip'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Upload Zip
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setValidationError(null);
              onClearError();
              void onAnalyzeSample();
            }}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 transition-colors hover:text-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Inspect sample project</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {mode === 'github' ? (
          <form onSubmit={handleSubmit} className="mt-6" noValidate>
            <div className="grid gap-3 md:grid-cols-[1fr_160px_auto]">
              <div>
                <label htmlFor="repo-url" className="sr-only">
                  GitHub repository URL
                </label>
                <input
                  id="repo-url"
                  type="text"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (validationError) setValidationError(null);
                    if (error) onClearError();
                  }}
                  placeholder="https://github.com/owner/repo or owner/repo"
                  disabled={isLoading}
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label htmlFor="repo-branch" className="sr-only">
                  Optional branch or tag
                </label>
                <div className="relative">
                  <GitBranch
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="repo-branch"
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="Default branch"
                    disabled={isLoading}
                    className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-medium text-white transition-colors hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Analyzing</span>
                  </>
                ) : (
                  <span>Analyze Repository</span>
                )}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-500">
              <span>Try a public repo:</span>
              {SUGGESTED_REPOS.map((repo, idx) => (
                <span key={repo} className="inline-flex items-center gap-3">
                  {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                  <button
                    type="button"
                    onClick={() => {
                      setUrl(`https://github.com/${repo}`);
                      setValidationError(null);
                      onClearError();
                    }}
                    disabled={isLoading}
                    className="font-mono text-slate-700 underline-offset-4 transition-colors hover:text-blue-600 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {repo}
                  </button>
                </span>
              ))}
            </div>
          </form>
        ) : (
          <div className="mt-6">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/60'
                  : 'border-slate-300 bg-slate-50/70'
              }`}
            >
              <Upload className="h-6 w-6 text-slate-500" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-900">
                Drop a repository .zip archive here
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Up to 25 MB compressed · analyzes up to 400 prioritized source files
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,application/zip"
                onChange={(e) => void handleSelectedFile(e.target.files?.[0])}
                className="sr-only"
                aria-label="Choose repository zip file"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading}
                className="mt-4 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Choose Zip File
              </button>
            </div>
          </div>
        )}

        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-sm text-blue-900"
          >
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" aria-hidden="true" />
            <span>{loadingStage || 'Fetching archive and running static analysis...'}</span>
          </div>
        )}

        {activeError && !isLoading && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{activeError}</span>
          </div>
        )}
      </section>

      {/* How the Hybrid Audit Works */}
      <section className="mt-12 grid gap-8 border-t border-slate-200 pt-10 md:grid-cols-3">
        <div>
          <Layers className="h-5 w-5 text-slate-700" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            01. Static Dependency Map
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Downloads the repo as a single archive and parses real imports, exports, routes, entry points, and circular dependencies without executing untrusted code.
          </p>
        </div>
        <div>
          <Workflow className="h-5 w-5 text-slate-700" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            02. Execution Flow Traces
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Combines the parsed call structure with live AI analysis to walk step by step through startup paths, API requests, and core domain logic.
          </p>
        </div>
        <div>
          <ShieldCheck className="h-5 w-5 text-slate-700" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-slate-900">
            03. Grounded Code Audit
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Flags security patterns, high-coupling hotspots, oversized files, and unused modules with exact file paths, plus live Q&amp;A tied strictly to the snapshot.
          </p>
        </div>
      </section>

      {/* Saved Local Audits */}
      {recentAudits.length > 0 && (
        <section className="mt-12 border-t border-slate-200 pt-10">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900">Recent Audits</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {recentAudits.length} saved locally
            </span>
          </div>

          <div className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {recentAudits.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-slate-50"
              >
                <button
                  type="button"
                  onClick={() => onOpenAudit(item)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  <FolderGit2 className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="truncate font-mono text-sm font-medium text-slate-900">
                      {item.repoName}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                      <span>{item.source === 'sample' ? 'Sample' : item.source === 'zip' ? 'Zip upload' : 'GitHub'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.stats.analyzedFiles} files</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.stats.totalLines.toLocaleString()} lines</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.findings.length} findings</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(item.analyzedAt)}</span>
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenAudit(item)}
                    className="rounded-md px-3 py-1.5 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAudit(item.id)}
                    aria-label={`Delete saved audit ${item.repoName}`}
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
