import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  FileCode2,
  Loader2,
  MessageSquare,
  Send,
} from 'lucide-react';
import type { QAMessage, RepoAudit } from '../types/audit';

interface AskCodebaseViewProps {
  audit: RepoAudit;
  messages: QAMessage[];
  onSendMessage: (question: string) => Promise<void>;
  isLoading: boolean;
  onOpenFile: (path: string) => void;
}

export function AskCodebaseView({
  audit,
  messages,
  onSendMessage,
  isLoading,
  onOpenFile,
}: AskCodebaseViewProps) {
  const [input, setInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed) {
      setValidationError('Enter a question about the repository first.');
      return;
    }
    setValidationError(null);
    setInput('');
    await onSendMessage(trimmed);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuestion(input);
  }

  return (
    <div className="flex h-[calc(100vh-140px)] min-h-[540px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {/* Message List */}
      <div className="slim-scroll flex-1 overflow-y-auto p-6">
        {messages.length === 0 ? (
          <div className="mx-auto max-w-2xl py-8">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
              <MessageSquare className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="mt-4 text-xl font-semibold text-slate-900">
              Ask anything about {audit.repoName}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Answers are grounded directly in the {audit.stats.analyzedFiles} mapped files and cite exact file paths you can open in one click.
            </p>

            <div className="mt-6">
              <div className="text-xs font-medium text-slate-500">Quick questions to try</div>
              <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                {audit.suggestedQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void submitQuestion(q)}
                    disabled={isLoading}
                    className="group flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-left text-sm text-slate-800 transition-all hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-800 disabled:opacity-50 cursor-pointer"
                  >
                    <span className="leading-snug">{q}</span>
                    <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`animate-fade-up ${
                  msg.role === 'user'
                    ? 'ml-auto max-w-[82%] rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white'
                    : msg.error
                      ? 'rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800'
                      : 'rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3.5 text-sm text-slate-800'
                }`}
              >
                {msg.error && (
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-red-700">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Could not answer right now</span>
                  </div>
                )}
                <div className="whitespace-pre-wrap leading-relaxed">{msg.content}</div>
                {msg.citedFiles && msg.citedFiles.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5">
                    <span className="text-[11px] font-semibold text-slate-500">Referenced files:</span>
                    {msg.citedFiles.map((filePath) => (
                      <button
                        key={filePath}
                        type="button"
                        onClick={() => onOpenFile(filePath)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 cursor-pointer"
                      >
                        <FileCode2 className="h-3 w-3 text-blue-600" aria-hidden="true" />
                        <span>{filePath}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="animate-fade-up flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
                <span>Reading matching files and drafting a plain-English answer…</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-slate-50/70 p-4" noValidate>
        {validationError && (
          <p role="alert" className="mx-auto mb-2 max-w-3xl text-xs text-red-700">
            {validationError}
          </p>
        )}
        <div className="mx-auto flex max-w-3xl gap-2">
          <label htmlFor="ask-repo-input" className="sr-only">
            Ask a question about {audit.repoName}
          </label>
          <input
            id="ask-repo-input"
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="Ask how a feature works, where state lives, or what calls a file..."
            disabled={isLoading}
            className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-100"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition-all hover:bg-blue-700 active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Ask</span>
          </button>
        </div>
      </form>
    </div>
  );
}
