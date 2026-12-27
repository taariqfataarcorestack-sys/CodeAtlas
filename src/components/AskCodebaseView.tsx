import { useState, type FormEvent } from 'react';
import { AlertCircle, FileCode2, Loader2, Send } from 'lucide-react';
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
    <div className="flex h-[calc(100vh-140px)] min-h-[520px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Message List */}
      <div className="slim-scroll flex-1 overflow-y-auto p-6">
        {messages.length === 0 ? (
          <div className="mx-auto max-w-xl py-8">
            <h2 className="text-lg font-semibold text-slate-900">
              Ask about {audit.repoName}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Answers are grounded in the {audit.stats.analyzedFiles} files analyzed from this snapshot and cite exact file paths you can open directly.
            </p>

            <div className="mt-6 space-y-2">
              <div className="text-xs font-medium text-slate-500">Suggested questions</div>
              <div className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200">
                {audit.suggestedQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void submitQuestion(q)}
                    disabled={isLoading}
                    className="block w-full px-4 py-3 text-left text-sm text-slate-800 transition-colors hover:bg-slate-50 hover:text-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    {q}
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
                className={
                  msg.role === 'user'
                    ? 'ml-auto max-w-[82%] rounded-xl bg-slate-900 px-4 py-3 text-sm text-white'
                    : msg.error
                      ? 'rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800'
                      : 'rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5 text-sm text-slate-800'
                }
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
                    <span className="text-[11px] font-medium text-slate-500">Sources:</span>
                    {msg.citedFiles.map((filePath) => (
                      <button
                        key={filePath}
                        type="button"
                        onClick={() => onOpenFile(filePath)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-600 cursor-pointer"
                      >
                        <FileCode2 className="h-3 w-3" aria-hidden="true" />
                        <span>{filePath}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
                <span>Searching relevant files and drafting an answer...</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-slate-50/70 p-4" noValidate>
        {validationError && (
          <p role="alert" className="mb-2 text-xs text-red-700">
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
            className="h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 disabled:bg-slate-100"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Ask</span>
          </button>
        </div>
      </form>
    </div>
  );
}
