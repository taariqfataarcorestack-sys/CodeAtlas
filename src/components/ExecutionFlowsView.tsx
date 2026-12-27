import { useState } from 'react';
import { ArrowDown, FileCode2 } from 'lucide-react';
import type { ExecutionFlowStep, RepoAudit } from '../types/audit';

interface ExecutionFlowsViewProps {
  audit: RepoAudit;
  onOpenFile: (path: string) => void;
}

const ACTION_LABELS: Record<ExecutionFlowStep['actionType'], { label: string; color: string }> = {
  entry: { label: 'Entry', color: 'text-slate-800' },
  route: { label: 'Route', color: 'text-blue-700' },
  logic: { label: 'Logic', color: 'text-indigo-700' },
  data: { label: 'Data', color: 'text-emerald-700' },
  render: { label: 'Render', color: 'text-amber-700' },
  external: { label: 'External', color: 'text-slate-600' },
};

export function ExecutionFlowsView({ audit, onOpenFile }: ExecutionFlowsViewProps) {
  const [selectedFlowId, setSelectedFlowId] = useState<string>(audit.flows[0]?.id ?? '');
  const activeFlow = audit.flows.find((f) => f.id === selectedFlowId) ?? audit.flows[0];

  if (!activeFlow) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm font-medium text-slate-800">
          No execution flows were extracted for this repository.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Use the Architecture Map or Code Explorer to inspect individual file imports.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      {/* Flow Selector Rail */}
      <aside className="space-y-2">
        <div className="px-1 text-xs font-medium text-slate-500">
          Discovered Flows ({audit.flows.length})
        </div>
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {audit.flows.map((flow) => {
            const isActive = flow.id === activeFlow.id;
            return (
              <button
                key={flow.id}
                type="button"
                onClick={() => setSelectedFlowId(flow.id)}
                className={`block w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                  isActive ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>{flow.category}</span>
                  <span className="tabular-nums">{flow.steps.length} steps</span>
                </div>
                <div
                  className={`mt-1 text-sm font-semibold ${
                    isActive ? 'text-blue-700' : 'text-slate-900'
                  }`}
                >
                  {flow.title}
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600">{flow.summary}</p>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Step-by-Step Flow Diagram */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-4">
          <div className="text-xs font-medium text-slate-500">
            {activeFlow.category} · {activeFlow.steps.length} connected steps
          </div>
          <h2 className="mt-1 text-xl font-semibold text-slate-900">{activeFlow.title}</h2>
          <p className="mt-1.5 text-sm text-slate-600">{activeFlow.summary}</p>
        </div>

        <ol className="mt-6 space-y-0">
          {activeFlow.steps.map((step, idx) => {
            const meta = ACTION_LABELS[step.actionType] ?? ACTION_LABELS.logic;
            const isLast = idx === activeFlow.steps.length - 1;

            return (
              <li key={`${activeFlow.id}-step-${idx}`}>
                <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white font-mono text-xs font-semibold text-slate-800 tabular-nums">
                      {idx + 1}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs">
                        <span className={`font-semibold ${meta.color}`}>{meta.label}</span>
                        {step.symbol && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className="font-mono text-slate-600">{step.symbol}</span>
                          </>
                        )}
                      </div>
                      <h3 className="mt-0.5 text-sm font-semibold text-slate-900">
                        {step.title}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {step.explanation}
                      </p>
                      <div className="mt-2 font-mono text-[11px] text-slate-500">
                        {step.filePath}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenFile(step.filePath)}
                    className="inline-flex items-center gap-1.5 self-start rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>View Source</span>
                  </button>
                </div>

                {!isLast && (
                  <div className="flex items-center justify-start py-1.5 pl-6 text-slate-400" aria-hidden="true">
                    <ArrowDown className="h-4 w-4" />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
