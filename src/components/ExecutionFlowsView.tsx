import { useState } from 'react';
import {
  ArrowDown,
  Cpu,
  Database,
  ExternalLink,
  FileCode2,
  Globe,
  Layout,
  Play,
  Workflow,
} from 'lucide-react';
import type { ExecutionFlowStep, RepoAudit } from '../types/audit';

interface ExecutionFlowsViewProps {
  audit: RepoAudit;
  onOpenFile: (path: string) => void;
}

const ACTION_META: Record<
  ExecutionFlowStep['actionType'],
  { label: string; bg: string; text: string; Icon: typeof Play }
> = {
  entry: { label: 'Start', bg: 'bg-slate-900', text: 'text-white', Icon: Play },
  route: { label: 'Route', bg: 'bg-blue-50', text: 'text-blue-700', Icon: Globe },
  logic: { label: 'Logic', bg: 'bg-violet-50', text: 'text-violet-700', Icon: Cpu },
  data: { label: 'Data', bg: 'bg-emerald-50', text: 'text-emerald-700', Icon: Database },
  render: { label: 'UI', bg: 'bg-amber-50', text: 'text-amber-700', Icon: Layout },
  external: { label: 'External', bg: 'bg-slate-100', text: 'text-slate-700', Icon: ExternalLink },
};

export function ExecutionFlowsView({ audit, onOpenFile }: ExecutionFlowsViewProps) {
  const [selectedFlowId, setSelectedFlowId] = useState<string>(audit.flows[0]?.id ?? '');
  const activeFlow = audit.flows.find((f) => f.id === selectedFlowId) ?? audit.flows[0];

  if (!activeFlow) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
        <Workflow className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
        <p className="mt-3 text-sm font-semibold text-slate-800">
          No data flows were traced for this repository yet.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Open the Interactive Map or Files &amp; Code tabs to follow imports directly.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[310px_1fr]">
      {/* Flow Selector Rail */}
      <aside className="space-y-2.5">
        <div className="px-1 text-xs font-medium text-slate-500">
          Choose a flow to trace ({audit.flows.length})
        </div>
        <div className="space-y-2">
          {audit.flows.map((flow) => {
            const isActive = flow.id === activeFlow.id;
            return (
              <button
                key={flow.id}
                type="button"
                onClick={() => setSelectedFlowId(flow.id)}
                className={`block w-full rounded-xl border p-4 text-left transition-all cursor-pointer ${
                  isActive
                    ? 'border-blue-300 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className={isActive ? 'font-medium text-blue-700' : ''}>{flow.category}</span>
                  <span className="tabular-nums">{flow.steps.length} steps</span>
                </div>
                <div
                  className={`mt-1 text-sm font-semibold ${
                    isActive ? 'text-blue-900' : 'text-slate-900'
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
      <section
        key={activeFlow.id}
        className="animate-fade-up rounded-2xl border border-slate-200 bg-white p-6"
      >
        <div className="border-b border-slate-100 pb-4">
          <div className="text-xs font-medium text-slate-500">
            {activeFlow.category} · {activeFlow.steps.length} connected steps
          </div>
          <h2 className="mt-1 text-xl font-semibold text-slate-900">{activeFlow.title}</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{activeFlow.summary}</p>
        </div>

        <ol className="mt-6 space-y-0">
          {activeFlow.steps.map((step, idx) => {
            const meta = ACTION_META[step.actionType] ?? ACTION_META.logic;
            const StepIcon = meta.Icon;
            const isLast = idx === activeFlow.steps.length - 1;

            return (
              <li key={`${activeFlow.id}-step-${idx}`}>
                <div className="group flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition-colors hover:border-blue-200 hover:bg-white sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${meta.bg} ${meta.text}`}
                    >
                      <StepIcon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs">
                        <span className="font-mono font-semibold text-slate-400 tabular-nums">
                          {idx + 1}.
                        </span>
                        <span className="font-semibold text-slate-700">{meta.label}</span>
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
                      <div className="mt-2 font-mono text-[11px] font-medium text-blue-700">
                        {step.filePath}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenFile(step.filePath)}
                    className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open code</span>
                  </button>
                </div>

                {!isLast && (
                  <div className="flex items-center justify-start py-1.5 pl-6 text-blue-400" aria-hidden="true">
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
