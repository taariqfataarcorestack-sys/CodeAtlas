/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  BookOpen,
  Compass,
  FileCode2,
  GitBranch,
  Menu,
  MessageSquare,
  Network,
  Plus,
  ShieldAlert,
  Workflow,
  X,
} from 'lucide-react';
import { AuditLauncher } from './components/AuditLauncher';
import { OverviewView } from './components/OverviewView';
import { ArchitectureMapView } from './components/ArchitectureMapView';
import { ExecutionFlowsView } from './components/ExecutionFlowsView';
import { AuditFindingsView } from './components/AuditFindingsView';
import { CodeExplorerView } from './components/CodeExplorerView';
import { AskCodebaseView } from './components/AskCodebaseView';
import {
  deleteSavedAudit,
  loadSavedAudits,
  saveAuditLocally,
} from './lib/auditStorage';
import type { QAMessage, RepoAudit } from './types/audit';

type WorkbenchTab = 'overview' | 'map' | 'flows' | 'findings' | 'explorer' | 'ask';

const NAV_ITEMS: Array<{
  id: WorkbenchTab;
  label: string;
  hint: string;
  Icon: typeof BookOpen;
}> = [
  { id: 'overview', label: 'Onboarding Guide', hint: 'Summary & where to start', Icon: BookOpen },
  { id: 'map', label: 'Interactive Map', hint: 'Visual module connections', Icon: Network },
  { id: 'flows', label: 'Data Flows', hint: 'Step-by-step execution', Icon: Workflow },
  { id: 'findings', label: 'Code Audit', hint: 'Risks & improvements', Icon: ShieldAlert },
  { id: 'explorer', label: 'Files & Code', hint: 'Browse source with context', Icon: FileCode2 },
  { id: 'ask', label: 'Ask Repo', hint: 'Q&A tied to real files', Icon: MessageSquare },
];

export default function App() {
  const [recentAudits, setRecentAudits] = useState<RepoAudit[]>(() => loadSavedAudits());
  const [activeAudit, setActiveAudit] = useState<RepoAudit | null>(null);
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('overview');
  const [selectedFilePath, setSelectedFilePath] = useState<string>('');
  const [highlightLine, setHighlightLine] = useState<number | undefined>(undefined);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [loadingStage, setLoadingStage] = useState('');
  const [launchError, setLaunchError] = useState<string | null>(null);

  const [messagesByAudit, setMessagesByAudit] = useState<Record<string, QAMessage[]>>({});
  const [askLoading, setAskLoading] = useState(false);

  useEffect(() => {
    if (activeAudit && !selectedFilePath && activeAudit.files.length > 0) {
      setSelectedFilePath(activeAudit.entryPoints[0] ?? activeAudit.files[0].path);
    }
  }, [activeAudit, selectedFilePath]);

  function openAudit(audit: RepoAudit) {
    setActiveAudit(audit);
    setActiveTab('overview');
    setSelectedFilePath(audit.entryPoints[0] ?? audit.files[0]?.path ?? '');
    setHighlightLine(undefined);
    setLaunchError(null);
    setMobileNavOpen(false);
  }

  function handleNewAudit() {
    setActiveAudit(null);
    setLaunchError(null);
    setMobileNavOpen(false);
  }

  function handleOpenFile(filePath: string, line?: number) {
    setSelectedFilePath(filePath);
    setHighlightLine(line);
    setActiveTab('explorer');
    setMobileNavOpen(false);
  }

  async function enrichAuditWithAi(audit: RepoAudit) {
    const pendingAudit: RepoAudit = { ...audit, aiStatus: 'pending', aiError: undefined };
    setActiveAudit((cur) => (cur?.id === audit.id ? pendingAudit : cur));

    try {
      const res = await fetch('/api/enrich-audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repoName: audit.repoName,
          files: audit.files.map((f) => ({ path: f.path, content: f.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok || data.aiStatus !== 'complete') {
        const fallback: RepoAudit = {
          ...audit,
          aiStatus: 'unavailable',
          aiError: data.aiError || data.error || 'Live AI review unavailable.',
        };
        setActiveAudit((cur) => (cur?.id === audit.id ? fallback : cur));
        setRecentAudits(saveAuditLocally(fallback));
        return;
      }

      const summaryMap = new Map<string, { summary: string; responsibility: string; layer: string }>();
      for (const s of data.moduleSummaries ?? []) {
        summaryMap.set(s.path, {
          summary: s.summary,
          responsibility: s.responsibility,
          layer: s.layer,
        });
      }

      const severityOrder: Record<RepoAudit['findings'][number]['severity'], number> = {
        critical: 0,
        high: 1,
        medium: 2,
        low: 3,
      };
      const aiFindings = (Array.isArray(data.findings) ? data.findings : []) as RepoAudit['findings'];
      const mergedFindings = [
        ...audit.findings.filter((f) => f.source === 'static'),
        ...aiFindings,
      ].sort((a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9));

      const enriched: RepoAudit = {
        ...audit,
        aiStatus: 'complete',
        aiError: undefined,
        executiveSummary: data.executiveSummary || audit.executiveSummary,
        architectureStyle: data.architectureStyle || audit.architectureStyle,
        techStack: data.techStack?.length ? data.techStack : audit.techStack,
        layers: data.layers?.length ? data.layers : audit.layers,
        onboardingSteps: data.onboardingSteps?.length ? data.onboardingSteps : audit.onboardingSteps,
        flows: data.flows?.length ? data.flows : audit.flows,
        suggestedQuestions: data.suggestedQuestions?.length ? data.suggestedQuestions : audit.suggestedQuestions,
        findings: mergedFindings,
        files: audit.files.map((f) => {
          const info = summaryMap.get(f.path);
          return info ? { ...f, ...info } : f;
        }),
      };

      setActiveAudit((cur) => (cur?.id === audit.id ? enriched : cur));
      setRecentAudits(saveAuditLocally(enriched));
    } catch (err) {
      const fallback: RepoAudit = {
        ...audit,
        aiStatus: 'unavailable',
        aiError: err instanceof Error ? err.message : 'Unable to complete live AI review.',
      };
      setActiveAudit((cur) => (cur?.id === audit.id ? fallback : cur));
      setRecentAudits(saveAuditLocally(fallback));
    }
  }

  function commitAudit(audit: RepoAudit) {
    const updated = saveAuditLocally(audit);
    setRecentAudits(updated);
    openAudit(audit);
    if (audit.aiStatus === 'pending') {
      void enrichAuditWithAi(audit);
    }
  }

  async function runGithubAudit(url: string, branch?: string) {
    setIsLoading(true);
    setLaunchError(null);
    setLoadingStage('Downloading repository archive and mapping file connections...');
    try {
      const res = await fetch('/api/analyze-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, branch }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Repository analysis failed.');
      }
      commitAudit(data as RepoAudit);
    } catch (err) {
      setLaunchError(err instanceof Error ? err.message : 'Unable to analyze that repository.');
    } finally {
      setIsLoading(false);
      setLoadingStage('');
    }
  }

  async function runZipAudit(file: File) {
    setIsLoading(true);
    setLaunchError(null);
    setLoadingStage('Unpacking .zip archive and mapping imports...');
    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      const base64Data = btoa(binary);

      const res = await fetch('/api/analyze-zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: file.name, base64Data }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Zip analysis failed.');
      }
      commitAudit(data as RepoAudit);
    } catch (err) {
      setLaunchError(err instanceof Error ? err.message : 'Unable to read that .zip file.');
    } finally {
      setIsLoading(false);
      setLoadingStage('');
    }
  }

  async function runSampleAudit() {
    setIsLoading(true);
    setLaunchError(null);
    setLoadingStage('Building interactive map for the sample project...');
    try {
      const res = await fetch('/api/analyze-sample', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Sample analysis failed.');
      }
      commitAudit(data as RepoAudit);
    } catch (err) {
      setLaunchError(err instanceof Error ? err.message : 'Unable to load sample project.');
    } finally {
      setIsLoading(false);
      setLoadingStage('');
    }
  }

  async function handleAsk(question: string) {
    if (!activeAudit) return;
    const auditId = activeAudit.id;
    const prior = messagesByAudit[auditId] ?? [];

    const userMsg: QAMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    };

    setMessagesByAudit((prev) => ({
      ...prev,
      [auditId]: [...prior, userMsg],
    }));
    setAskLoading(true);

    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          history: prior
            .filter((m) => !m.error)
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content })),
          audit: {
            repoName: activeAudit.repoName,
            executiveSummary: activeAudit.executiveSummary,
            architectureStyle: activeAudit.architectureStyle,
            stats: activeAudit.stats,
            routes: activeAudit.routes,
            circularCycles: activeAudit.circularCycles,
            files: activeAudit.files,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to answer question.');
      }

      const assistantMsg: QAMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.answer,
        citedFiles: data.citedFiles,
        timestamp: new Date().toISOString(),
      };
      setMessagesByAudit((prev) => ({
        ...prev,
        [auditId]: [...(prev[auditId] ?? []), assistantMsg],
      }));
    } catch (err) {
      const errorMsg: QAMessage = {
        id: `e-${Date.now()}`,
        role: 'assistant',
        content: err instanceof Error ? err.message : 'Unable to reach the Q&A service.',
        timestamp: new Date().toISOString(),
        error: true,
      };
      setMessagesByAudit((prev) => ({
        ...prev,
        [auditId]: [...(prev[auditId] ?? []), errorMsg],
      }));
    } finally {
      setAskLoading(false);
    }
  }

  function handleDeleteAudit(id: string) {
    const updated = deleteSavedAudit(id);
    setRecentAudits(updated);
    if (activeAudit?.id === id) {
      setActiveAudit(null);
    }
  }

  const activeMessages = activeAudit ? messagesByAudit[activeAudit.id] ?? [] : [];
  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-6 border-b border-slate-200 bg-white/95 px-5 backdrop-blur-xs md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {activeAudit && (
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 md:hidden cursor-pointer"
            >
              {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          )}
          <button
            type="button"
            onClick={handleNewAudit}
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Compass className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <span>CodeAtlas</span>
          </button>
          {activeAudit && (
            <div className="hidden min-w-0 items-center gap-2 text-xs text-slate-400 sm:flex">
              <span aria-hidden="true">/</span>
              <span className="truncate font-mono font-medium text-slate-700">
                {activeAudit.repoName}
              </span>
              {activeNav && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="whitespace-nowrap text-slate-500">{activeNav.label}</span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {activeAudit && (
            <button
              type="button"
              onClick={handleNewAudit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-all hover:bg-slate-800 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Analyze Another Repo</span>
            </button>
          )}
        </div>
      </header>

      {!activeAudit ? (
        <AuditLauncher
          onAnalyzeGithub={runGithubAudit}
          onAnalyzeZip={runZipAudit}
          onAnalyzeSample={runSampleAudit}
          isLoading={isLoading}
          loadingStage={loadingStage}
          error={launchError}
          onClearError={() => setLaunchError(null)}
          recentAudits={recentAudits}
          onOpenAudit={openAudit}
          onDeleteAudit={handleDeleteAudit}
        />
      ) : (
        <div className="flex min-h-[calc(100vh-56px)]">
          {/* Desktop Sidebar */}
          <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-3.5 md:flex md:flex-col">
            <div className="px-2.5 pb-2 text-[11px] font-medium text-slate-400">
              Explore repository
            </div>
            <nav aria-label="Workspace views" className="space-y-1">
              {NAV_ITEMS.map(({ id, label, hint, Icon }) => {
                const isActive = activeTab === id;
                const badge =
                  id === 'findings' && activeAudit.findings.length > 0
                    ? activeAudit.findings.length
                    : id === 'flows' && activeAudit.flows.length > 0
                      ? activeAudit.flows.length
                      : undefined;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`group flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                          isActive
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200/80 group-hover:text-slate-700'
                        }`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold leading-tight">
                          {label}
                        </span>
                        <span
                          className={`block truncate text-[11px] leading-tight mt-0.5 ${
                            isActive ? 'text-blue-600/80' : 'text-slate-400'
                          }`}
                        >
                          {hint}
                        </span>
                      </span>
                    </span>
                    {badge !== undefined && (
                      <span
                        className={`font-mono text-[11px] tabular-nums shrink-0 ${
                          isActive ? 'font-semibold text-blue-600' : 'text-slate-400'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="mt-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-500">
              <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-slate-800">
                <GitBranch className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="truncate">{activeAudit.repoName}</span>
              </div>
              <div className="mt-1.5 tabular-nums text-[11px]">
                {activeAudit.stats.analyzedFiles} files · {activeAudit.stats.totalLines.toLocaleString()} lines
              </div>
              <div className="mt-0.5 tabular-nums text-[11px]">
                {activeAudit.stats.totalEdges} connections · {activeAudit.stats.circularCyclesCount} loops
              </div>
            </div>
          </aside>

          {/* Mobile Drawer Navigation */}
          {mobileNavOpen && (
            <div className="animate-fade-up fixed inset-x-0 top-14 z-20 border-b border-slate-200 bg-white p-3 shadow-lg md:hidden">
              <nav aria-label="Mobile workspace views" className="grid grid-cols-2 gap-1.5">
                {NAV_ITEMS.map(({ id, label, Icon }) => {
                  const isActive = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveTab(id);
                        setMobileNavOpen(false);
                      }}
                      className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-left text-xs font-medium cursor-pointer ${
                        isActive
                          ? 'bg-blue-50 text-blue-700'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          )}

          {/* Main Workspace Content */}
          <main className="min-w-0 flex-1 p-5 md:p-7">
            <div key={`${activeAudit.id}-${activeTab}`} className="animate-fade-up">
              {activeTab === 'overview' && (
                <OverviewView
                  audit={activeAudit}
                  onOpenFile={handleOpenFile}
                  onNavigateTab={(tab) => setActiveTab(tab)}
                  onRetryAi={() => void enrichAuditWithAi(activeAudit)}
                />
              )}
              {activeTab === 'map' && (
                <ArchitectureMapView
                  audit={activeAudit}
                  onOpenFile={(p) => handleOpenFile(p)}
                />
              )}
              {activeTab === 'flows' && (
                <ExecutionFlowsView
                  audit={activeAudit}
                  onOpenFile={(p) => handleOpenFile(p)}
                />
              )}
              {activeTab === 'findings' && (
                <AuditFindingsView
                  audit={activeAudit}
                  onOpenFile={handleOpenFile}
                />
              )}
              {activeTab === 'explorer' && (
                <CodeExplorerView
                  audit={activeAudit}
                  selectedPath={selectedFilePath}
                  highlightLine={highlightLine}
                  onSelectFile={(p, line) => {
                    setSelectedFilePath(p);
                    setHighlightLine(line);
                  }}
                />
              )}
              {activeTab === 'ask' && (
                <AskCodebaseView
                  audit={activeAudit}
                  messages={activeMessages}
                  onSendMessage={handleAsk}
                  isLoading={askLoading}
                  onOpenFile={(p) => handleOpenFile(p)}
                />
              )}
            </div>
          </main>
        </div>
      )}
    </div>
  );
}
