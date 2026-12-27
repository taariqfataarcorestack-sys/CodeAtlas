import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  FileCode2,
  Folder,
  FolderOpen,
  Globe,
  Play,
  Search,
} from 'lucide-react';
import { tokenizeCodeLine, type TokenKind } from '../lib/syntaxHighlight';
import type { RepoAudit } from '../types/audit';

interface CodeExplorerViewProps {
  audit: RepoAudit;
  selectedPath: string;
  highlightLine?: number;
  onSelectFile: (path: string, line?: number) => void;
}

const TOKEN_CLASSES: Record<TokenKind, string> = {
  plain: 'text-slate-800',
  keyword: 'text-blue-700 font-medium',
  string: 'text-emerald-700',
  comment: 'text-slate-400 italic',
  number: 'text-amber-700',
  type: 'text-indigo-700',
};

export function CodeExplorerView({
  audit,
  selectedPath,
  highlightLine,
  onSelectFile,
}: CodeExplorerViewProps) {
  const [search, setSearch] = useState('');
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(() => new Set());
  const highlightedRowRef = useRef<HTMLTableRowElement>(null);

  const fileMap = useMemo(() => new Map(audit.files.map((f) => [f.path, f])), [audit.files]);
  const activeFile = fileMap.get(selectedPath) ?? audit.files[0];

  const groupedFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    const groups = new Map<string, typeof audit.files>();

    for (const f of audit.files) {
      if (q && !f.path.toLowerCase().includes(q) && !(f.summary ?? '').toLowerCase().includes(q)) {
        continue;
      }
      const list = groups.get(f.folder) ?? [];
      list.push(f);
      groups.set(f.folder, list);
    }

    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [audit.files, search]);

  const importedBy = useMemo(() => {
    if (!activeFile) return [];
    return audit.edges.filter((e) => e.to === activeFile.path).map((e) => e.from);
  }, [audit.edges, activeFile]);

  const codeLines = useMemo(() => {
    if (!activeFile) return [];
    return activeFile.content.split('\n');
  }, [activeFile]);

  useEffect(() => {
    if (highlightLine && highlightedRowRef.current) {
      highlightedRowRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeFile?.path, highlightLine]);

  function toggleFolder(folder: string) {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folder)) next.delete(folder);
      else next.add(folder);
      return next;
    });
  }

  return (
    <div className="grid h-[calc(100vh-140px)] min-h-[560px] gap-4 lg:grid-cols-[290px_1fr]">
      {/* Collapsible File Tree */}
      <aside className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search files..."
              aria-label="Search repository files"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="slim-scroll flex-1 overflow-y-auto p-2">
          {groupedFolders.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-500">No files match "{search}".</p>
          ) : (
            <div className="space-y-1">
              {groupedFolders.map(([folder, files]) => {
                const isCollapsed = collapsedFolders.has(folder) && !search.trim();
                return (
                  <div key={folder}>
                    <button
                      type="button"
                      onClick={() => toggleFolder(folder)}
                      className="flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        )}
                        {isCollapsed ? (
                          <Folder className="h-3.5 w-3.5 shrink-0 text-blue-500" aria-hidden="true" />
                        ) : (
                          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-blue-500" aria-hidden="true" />
                        )}
                        <span className="truncate font-mono">{folder}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                        {files.length}
                      </span>
                    </button>
                    {!isCollapsed && (
                      <ul className="mt-0.5 space-y-0.5 pl-4">
                        {files.map((file) => {
                          const isSelected = activeFile?.path === file.path;
                          return (
                            <li key={file.path}>
                              <button
                                type="button"
                                onClick={() => onSelectFile(file.path)}
                                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-blue-50 font-semibold text-blue-700'
                                    : 'text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-1.5">
                                  {file.isEntryPoint ? (
                                    <Play
                                      className={`h-3 w-3 shrink-0 ${isSelected ? 'text-blue-600' : 'text-slate-900'}`}
                                      aria-hidden="true"
                                    />
                                  ) : file.routes.length > 0 ? (
                                    <Globe
                                      className={`h-3 w-3 shrink-0 ${isSelected ? 'text-blue-600' : 'text-blue-500'}`}
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <FileCode2
                                      className={`h-3.5 w-3.5 shrink-0 ${
                                        isSelected ? 'text-blue-600' : 'text-slate-400'
                                      }`}
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className="truncate font-mono">{file.name}</span>
                                </span>
                                <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                                  {file.lines}L
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* File Details + Source Code Viewer */}
      {activeFile ? (
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {activeFile.isEntryPoint ? (
                  <Play className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                ) : activeFile.routes.length > 0 ? (
                  <Globe className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                ) : (
                  <FileCode2 className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}
                <h2 className="font-mono text-sm font-semibold text-slate-900 break-all">
                  {activeFile.path}
                </h2>
              </div>
              <div className="flex items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                <span>{activeFile.language}</span>
                <span aria-hidden="true">·</span>
                <span>{activeFile.lines} lines</span>
                <span aria-hidden="true">·</span>
                <span>Used by {activeFile.inDegree}</span>
                <span aria-hidden="true">·</span>
                <span>Uses {activeFile.outDegree}</span>
              </div>
            </div>

            {activeFile.summary && (
              <p className="mt-2.5 rounded-xl bg-slate-50 px-3.5 py-2 text-xs leading-relaxed text-slate-700">
                {activeFile.summary}
              </p>
            )}

            {(activeFile.imports.length > 0 || importedBy.length > 0) && (
              <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs">
                {activeFile.imports.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                      <ArrowUpRight className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                      Uses:
                    </span>
                    {activeFile.imports.slice(0, 6).map((imp, idx) => (
                      <span key={imp} className="inline-flex items-center gap-2">
                        {idx > 0 && <span className="text-slate-300">·</span>}
                        <button
                          type="button"
                          onClick={() => onSelectFile(imp)}
                          className="font-mono text-blue-700 hover:underline cursor-pointer"
                        >
                          {imp.split('/').slice(-1)[0]}
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {importedBy.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                      <ArrowDownLeft className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      Used by:
                    </span>
                    {importedBy.slice(0, 6).map((imp, idx) => (
                      <span key={imp} className="inline-flex items-center gap-2">
                        {idx > 0 && <span className="text-slate-300">·</span>}
                        <button
                          type="button"
                          onClick={() => onSelectFile(imp)}
                          className="font-mono text-slate-700 hover:text-blue-700 hover:underline cursor-pointer"
                        >
                          {imp.split('/').slice(-1)[0]}
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* React-Safe Line-Numbered Syntax Highlighted Code */}
          <div className="slim-scroll flex-1 overflow-auto bg-slate-50/60 font-mono text-xs leading-6">
            <table className="w-full border-collapse">
              <tbody>
                {codeLines.map((line, idx) => {
                  const lineNo = idx + 1;
                  const isHighlighted = highlightLine === lineNo;
                  const tokens = tokenizeCodeLine(line, activeFile.language);

                  return (
                    <tr
                      key={lineNo}
                      ref={isHighlighted ? highlightedRowRef : undefined}
                      className={isHighlighted ? 'bg-amber-100/80' : 'hover:bg-slate-100/70'}
                    >
                      <td className="w-12 select-none border-r border-slate-200 px-3 text-right text-[11px] text-slate-400 tabular-nums align-top">
                        {lineNo}
                      </td>
                      <td className="whitespace-pre px-4 align-top">
                        {tokens.map((tok, tIdx) => (
                          <span key={tIdx} className={TOKEN_CLASSES[tok.kind]}>
                            {tok.text}
                          </span>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
