import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Database,
  FileCode2,
  FolderGit2,
  GitBranch,
  Globe,
  Layers,
  Loader2,
  Network,
  Play,
  ShieldCheck,
  Trash2,
  Upload,
  Workflow,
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

function ArchitecturePreviewVisual() {
  return (
    <div
      aria-hidden="true"
      className="graph-grid relative flex h-full min-h-[300px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-6"
    >
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
          <Network className="h-3.5 w-3.5 text-blue-600" />
          Interactive Map Preview
        </span>
        <span className="font-mono text-[11px] text-slate-400">Entry → Logic → Data</span>
      </div>

      {/* Connected node diagram with animated flow lines */}
      <div className="relative my-4 flex-1">
        <svg
          viewBox="0 0 360 190"
          className="h-full w-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Animated flow connectors */}
          <path
            d="M 102 95 C 128 95, 128 45, 152 45"
            stroke="#2563eb"
            strokeWidth="2"
            strokeDasharray="5 5"
            className="animate-flow-dash"
          />
          <path
            d="M 102 95 C 128 95, 128 145, 152 145"
            stroke="#7c3aed"
            strokeWidth="2"
            strokeDasharray="5 5"
            className="animate-flow-dash"
          />
          <path
            d="M 250 45 C 272 45, 272 95, 290 95"
            stroke="#059669"
            strokeWidth="2"
            strokeDasharray="5 5"
            className="animate-flow-dash"
          />
          <path
            d="M 250 145 C 272 145, 272 95, 290 95"
            stroke="#059669"
            strokeWidth="2"
            strokeDasharray="5 5"
            className="animate-flow-dash"
          />

          {/* Entry Node */}
          <foreignObject x="6" y="65" width="98" height="60">
            <div className="flex h-full flex-col justify-center rounded-xl border border-slate-900 bg-white px-2.5 shadow-xs">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-900">
                <Play className="h-3 w-3 text-blue-600" />
                <span>Entry</span>
              </div>
              <div className="mt-0.5 truncate font-mono text-[9px] text-slate-500">server.ts</div>
            </div>
          </foreignObject>

          {/* Routes Node */}
          <foreignObject x="150" y="15" width="102" height="60">
            <div className="flex h-full flex-col justify-center rounded-xl border border-blue-200 bg-blue-50/70 px-2.5 shadow-xs">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-blue-900">
                <Globe className="h-3 w-3 text-blue-600" />
                <span>Routes</span>
              </div>
              <div className="mt-0.5 truncate font-mono text-[9px] text-blue-700/80">api/routes.ts</div>
            </div>
          </foreignObject>

          {/* Core Logic Node */}
          <foreignObject x="150" y="115" width="102" height="60">
            <div className="flex h-full flex-col justify-center rounded-xl border border-violet-200 bg-violet-50/70 px-2.5 shadow-xs">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold text-violet-900">
                <Layers className="h-3 w-3 text-violet-600" />
                <span>Core Logic</span>
              </div>
              <div className="mt-0.5 truncate font-mono text-[9px] text-violet-700/80">lib/service.ts</div>
            </div>
          </foreignObject>

          {/* Data Node */}
          <foreignObject x="288" y="65" width="66" height="60">
            <div className="flex h-full flex-col justify-center rounded-xl border border-emerald-200 bg-emerald-50/80 px-2 shadow-xs">
              <div className="flex items-center gap-1 text-[10px] font-semibold text-emerald-900">
                <Database className="h-3 w-3 text-emerald-600" />
                <span>Data</span>
              </div>
              <div className="mt-0.5 truncate font-mono text-[9px] text-emerald-700/80">store.ts</div>
            </div>
          </foreignObject>
        </svg>
      </div>

      {/* Onboarding hint strip */}
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2.5 text-xs text-slate-600 backdrop-blur-xs">
        <BookOpen className="h-4 w-4 shrink-0 text-blue-600" />
        <span>
          <span className="font-semibold text-slate-900">Plain-English Guide:</span>{' '}
          Start at <span className="font-mono text-slate-800">server.ts</span> to trace incoming requests.
        </span>
      </div>
    </div>
  );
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
      setValidationError('Enter a public GitHub URL or owner/repo before analyzing.');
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
    <main className="mx-auto w-full max-w-6xl px-6 py-10 md:py-14">
      {/* Split Hero */}
      <section className="grid items-stretch gap-8 lg:grid-cols-[1.2fr_0.9fr]">
        <div className="flex flex-col justify-center animate-fade-up">
          <h1
            className="text-4xl font-semibold tracking-tight text-slate-900 md:text-5xl"
            style={{ textWrap: 'balance', lineHeight: 1.08 }}
          >
            See how any GitHub repo actually works.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600 md:text-[17px]">
            Paste a public GitHub link or drop a zip file. CodeAtlas maps every folder, entry point, and connection into an interactive diagram with a plain-English reading guide.
          </p>

          {/* Primary Analysis Panel */}
          <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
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
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'github'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FolderGit2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>GitHub URL</span>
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
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'zip'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload Zip</span>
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
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 transition-colors hover:text-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Try sample repo</span>
              </button>
            </div>

            {mode === 'github' ? (
              <form onSubmit={handleSubmit} className="mt-5" noValidate>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <div className="flex-1">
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
                      placeholder="https://github.com/owner/repo"
                      disabled={isLoading}
                      className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                    />
                  </div>

                  <div className="sm:w-36">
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
                        placeholder="Branch"
                        disabled={isLoading}
                        className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-50"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition-all hover:bg-blue-700 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Mapping Repository…</span>
                    </>
                  ) : (
                    <>
                      <span>Map &amp; Explain Repository</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>

                <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate-500">
                  <span>Quick examples:</span>
                  {SUGGESTED_REPOS.map((repo, idx) => (
                    <span key={repo} className="inline-flex items-center gap-2.5">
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
              <div className="mt-5">
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center transition-all ${
                    isDragging
                      ? 'border-blue-500 bg-blue-50/70 scale-[1.01]'
                      : 'border-slate-300 bg-slate-50/70 hover:border-slate-400'
                  }`}
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-blue-600 shadow-xs">
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-medium text-slate-900">
                    Drop a repository .zip archive here
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Up to 25 MB compressed · maps up to 400 source files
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
                    className="mt-4 inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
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
                className="animate-fade-up mt-4 flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs font-medium text-blue-900"
              >
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" aria-hidden="true" />
                <span>{loadingStage || 'Fetching archive and mapping file connections...'}</span>
              </div>
            )}

            {activeError && !isLoading && (
              <div
                role="alert"
                className="animate-fade-up mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                <span>{activeError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Visual Preview Diagram */}
        <div className="animate-scale-in">
          <ArchitecturePreviewVisual />
        </div>
      </section>

      {/* What You Get — 3 Clear Cards */}
      <section className="mt-12 grid gap-5 border-t border-slate-200 pt-10 md:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-transform duration-200 hover:-translate-y-0.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Plain-English Guide
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Get a numbered reading order starting with the README, entry points, and core files so you know where to look first.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-transform duration-200 hover:-translate-y-0.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
            <Workflow className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Interactive Map &amp; Flows
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Zoom, filter by folder, highlight connections between files, and trace step-by-step how requests move through the app.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 transition-transform duration-200 hover:-translate-y-0.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Code Audit &amp; Q&amp;A
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Spot circular imports, risky patterns, and bottlenecks — or ask questions tied strictly to the repository source files.
          </p>
        </div>
      </section>

      {/* Saved Local Audits */}
      {recentAudits.length > 0 && (
        <section className="mt-12 border-t border-slate-200 pt-10">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-lg font-semibold text-slate-900">Recent Repositories</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {recentAudits.length} saved locally
            </span>
          </div>

          <div className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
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
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <FileCode2 className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-mono text-sm font-semibold text-slate-900">
                      {item.repoName}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                      <span>{item.source === 'sample' ? 'Sample' : item.source === 'zip' ? 'Zip upload' : 'GitHub'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.stats.analyzedFiles} files</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.stats.totalLines.toLocaleString()} lines</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.findings.length} notes</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(item.analyzedAt)}</span>
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenAudit(item)}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Open</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAudit(item.id)}
                    aria-label={`Delete saved audit ${item.repoName}`}
                    className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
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
