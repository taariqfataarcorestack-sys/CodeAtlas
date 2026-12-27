import { GoogleGenAI } from '@google/genai';
import type {
  AnalyzedFile,
  ArchitectureLayer,
  AuditFinding,
  ExecutionFlow,
  QAMessage,
  RepoAudit,
} from '../types/audit';
import type { StaticAnalysisResult } from './staticAnalyzer';

const MODEL = 'gemini-helium';

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export interface GeminiAuditEnrichment {
  executiveSummary: string;
  architectureStyle: string;
  techStack: string[];
  layers: ArchitectureLayer[];
  moduleSummaries: Array<{ path: string; summary: string; responsibility: string; layer: string }>;
  flows: ExecutionFlow[];
  findings: AuditFinding[];
  suggestedQuestions: string[];
}

function buildContextDigest(repoName: string, staticResult: StaticAnalysisResult): string {
  const treeLines = staticResult.files
    .slice(0, 180)
    .map(
      (f) =>
        `${f.path} (${f.language}, ${f.lines}L, in:${f.inDegree}, out:${f.outDegree}${f.isEntryPoint ? ', ENTRY' : ''}${f.routes.length ? `, ${f.routes.length} routes` : ''})`
    )
    .join('\n');

  const edgeLines = staticResult.edges
    .slice(0, 160)
    .map((e) => `${e.from} -> ${e.to}${e.isCycle ? ' [CYCLE]' : ''}`)
    .join('\n');

  const routeLines = staticResult.routes
    .slice(0, 50)
    .map((r) => `${r.method} ${r.path} (${r.filePath}:${r.line})`)
    .join('\n');

  const staticFindingLines = staticResult.findings
    .slice(0, 20)
    .map((f) => `- [${f.severity}] ${f.title} @ ${f.filePath ?? 'repo'}: ${f.evidence}`)
    .join('\n');

  // Pick highest-centrality and entry files for deep code excerpts
  const prioritizedFiles = [...staticResult.files]
    .sort((a, b) => {
      const score = (f: AnalyzedFile) =>
        (f.isEntryPoint ? 100 : 0) +
        (f.routes.length > 0 ? 40 : 0) +
        (f.name.toLowerCase() === 'readme.md' ? 80 : 0) +
        (f.path === 'package.json' ? 70 : 0) +
        (f.inDegree + f.outDegree) * 8 -
        (f.isTestFile ? 50 : 0);
      return score(b) - score(a);
    })
    .slice(0, 18);

  let budget = 55000;
  const excerpts: string[] = [];
  for (const f of prioritizedFiles) {
    if (budget <= 0) break;
    const snippet = f.content.slice(0, Math.min(4000, budget));
    excerpts.push(`### FILE: ${f.path}\n${snippet}`);
    budget -= snippet.length;
  }

  return [
    `Repository: ${repoName}`,
    `Stats: ${staticResult.stats.analyzedFiles} files analyzed (${staticResult.stats.skippedFiles} skipped), ${staticResult.stats.totalLines} lines, ${staticResult.stats.totalEdges} internal import edges, ${staticResult.stats.circularCyclesCount} circular cycles`,
    `Languages: ${staticResult.languages.map((l) => `${l.language} ${l.percent}%`).join(', ')}`,
    `Manifest: ${staticResult.manifest.packageManager ?? 'unknown'} | deps: ${staticResult.manifest.dependencies.slice(0, 25).join(', ') || 'none'}`,
    `Entry points: ${staticResult.entryPoints.join(', ') || 'none detected'}`,
    `\n=== FILE TREE ===\n${treeLines}`,
    routeLines ? `\n=== ROUTES ===\n${routeLines}` : '',
    edgeLines ? `\n=== INTERNAL IMPORTS ===\n${edgeLines}` : '',
    staticFindingLines ? `\n=== STATIC FINDINGS ===\n${staticFindingLines}` : '',
    `\n=== KEY SOURCE EXCERPTS ===\n${excerpts.join('\n\n')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

const AUDIT_SCHEMA = {
  type: 'object',
  properties: {
    executiveSummary: {
      type: 'string',
      description: '2-3 plain-English sentences explaining what this repo does and how it is structured.',
    },
    architectureStyle: {
      type: 'string',
      description: 'Short label like "Layered REST API + React SPA" or "Modular CLI Library".',
    },
    techStack: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 8 primary technologies, frameworks, and libraries detected in the repo.',
    },
    layers: {
      type: 'array',
      description: '3 to 6 architectural layers grouping the repository files.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          files: { type: 'array', items: { type: 'string' } },
        },
        required: ['name', 'description', 'files'],
      },
    },
    moduleSummaries: {
      type: 'array',
      description: 'Concise plain-English role summary for up to 24 important files.',
      items: {
        type: 'object',
        properties: {
          path: { type: 'string' },
          summary: { type: 'string' },
          responsibility: { type: 'string' },
          layer: { type: 'string' },
        },
        required: ['path', 'summary', 'responsibility', 'layer'],
      },
    },
    flows: {
      type: 'array',
      description: '3 to 5 concrete end-to-end execution flows traced through actual file paths in this repository.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          category: { type: 'string' },
          summary: { type: 'string' },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                order: { type: 'integer' },
                title: { type: 'string' },
                filePath: { type: 'string' },
                symbol: { type: 'string' },
                explanation: { type: 'string' },
                actionType: {
                  type: 'string',
                  enum: ['entry', 'route', 'logic', 'data', 'render', 'external'],
                },
              },
              required: ['order', 'title', 'filePath', 'explanation', 'actionType'],
            },
          },
        },
        required: ['id', 'title', 'category', 'summary', 'steps'],
      },
    },
    findings: {
      type: 'array',
      description: 'Up to 10 high-value audit findings grounded strictly in the provided code (do not invent files).',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          category: { type: 'string', enum: ['security', 'architecture', 'maintainability', 'performance'] },
          filePath: { type: 'string' },
          evidence: { type: 'string' },
          description: { type: 'string' },
          recommendation: { type: 'string' },
        },
        required: ['title', 'severity', 'category', 'evidence', 'description', 'recommendation'],
      },
    },
    suggestedQuestions: {
      type: 'array',
      description: '4 concise repo-specific questions to help someone understand this codebase.',
      items: { type: 'string' },
    },
  },
  required: [
    'executiveSummary',
    'architectureStyle',
    'techStack',
    'layers',
    'moduleSummaries',
    'flows',
    'findings',
    'suggestedQuestions',
  ],
};

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runGeminiAudit(
  repoName: string,
  staticResult: StaticAnalysisResult
): Promise<
  | { ok: true; data: GeminiAuditEnrichment }
  | { ok: false; error: string }
> {
  const ai = getClient();
  if (!ai) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY is not configured on the server; showing deterministic static analysis only.',
    };
  }

  const validPaths = new Set(staticResult.files.map((f) => f.path));
  const digest = buildContextDigest(repoName, staticResult);

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: MODEL,
        system_instruction:
          'You are a senior software architect auditing a real codebase snapshot. Only reference file paths, symbols, and behaviors that actually appear in the supplied repository digest. Write clearly, concisely, and practically so an engineer can immediately understand how the code works, how execution flows, and what to improve. Keep descriptions tight and specific.',
        input: `Analyze this repository snapshot and return the structured architecture audit.\n\n${digest}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: AUDIT_SCHEMA,
        },
        store: false,
      }),
      25000,
      'Live AI architectural review'
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return { ok: false, error: 'The AI audit returned an empty response.' };
    }

    const parsed = JSON.parse(rawText) as GeminiAuditEnrichment;

    // Filter out any stray file paths not present in the snapshot
    const cleanLayers = (parsed.layers ?? []).map((layer) => ({
      ...layer,
      files: (layer.files ?? []).filter((p) => validPaths.has(p)),
    })).filter((l) => l.files.length > 0);

    const cleanSummaries = (parsed.moduleSummaries ?? []).filter((s) => validPaths.has(s.path));

    const cleanFlows = (parsed.flows ?? []).map((flow, idx) => ({
      ...flow,
      id: flow.id || `ai-flow-${idx + 1}`,
      steps: (flow.steps ?? [])
        .filter((st) => validPaths.has(st.filePath))
        .map((st, sIdx) => ({ ...st, order: sIdx + 1 })),
    })).filter((fl) => fl.steps.length > 0);

    const cleanFindings: AuditFinding[] = (parsed.findings ?? []).map((f, idx) => ({
      id: `ai-finding-${idx + 1}`,
      title: f.title,
      severity: f.severity,
      category: f.category,
      source: 'ai' as const,
      filePath: f.filePath && validPaths.has(f.filePath) ? f.filePath : undefined,
      evidence: f.evidence,
      description: f.description,
      recommendation: f.recommendation,
    }));

    return {
      ok: true,
      data: {
        executiveSummary: parsed.executiveSummary,
        architectureStyle: parsed.architectureStyle,
        techStack: (parsed.techStack ?? []).slice(0, 8),
        layers: cleanLayers,
        moduleSummaries: cleanSummaries,
        flows: cleanFlows,
        findings: cleanFindings,
        suggestedQuestions: (parsed.suggestedQuestions ?? []).slice(0, 4),
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected Gemini API error';
    return { ok: false, error: message };
  }
}

export function buildFallbackLayers(staticResult: StaticAnalysisResult): ArchitectureLayer[] {
  const groups = new Map<string, string[]>();
  for (const f of staticResult.files) {
    const parts = f.path.split('/');
    const groupKey =
      parts.length === 1
        ? 'Root & Configuration'
        : parts[0] === 'src' && parts.length > 2
          ? `src/${parts[1]}`
          : parts[0];
    const list = groups.get(groupKey) ?? [];
    list.push(f.path);
    groups.set(groupKey, list);
  }
  return Array.from(groups.entries())
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 6)
    .map(([name, files]) => ({
      name,
      description: `${files.length} file${files.length === 1 ? '' : 's'} grouped in this directory area.`,
      files,
    }));
}

export async function answerRepoQuestion(
  question: string,
  audit: Pick<RepoAudit, 'repoName' | 'executiveSummary' | 'architectureStyle' | 'stats' | 'routes' | 'circularCycles' | 'files'>,
  history: Array<{ role: QAMessage['role']; content: string }>
): Promise<{ ok: true; answer: string; citedFiles: string[] } | { ok: false; error: string }> {
  const ai = getClient();
  if (!ai) {
    return {
      ok: false,
      error: 'GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets to enable live codebase Q&A.',
    };
  }

  const terms = question
    .toLowerCase()
    .split(/[^a-z0-9_.-]+/)
    .filter((t) => t.length >= 3);

  const scoredFiles = [...audit.files].map((f) => {
    const haystack = `${f.path}\n${f.summary ?? ''}\n${f.exports.join(' ')}\n${f.content.slice(0, 2500)}`.toLowerCase();
    let score = f.isEntryPoint ? 4 : 0;
    for (const term of terms) {
      if (f.path.toLowerCase().includes(term)) score += 10;
      if (haystack.includes(term)) score += 3;
    }
    score += Math.min(f.inDegree, 4);
    return { f, score };
  });

  scoredFiles.sort((a, b) => b.score - a.score);
  const selected = scoredFiles.slice(0, 8).map((s) => s.f);

  const contextBlock = [
    `Repository: ${audit.repoName} (${audit.architectureStyle})`,
    `Summary: ${audit.executiveSummary}`,
    `Stats: ${audit.stats.analyzedFiles} files, ${audit.stats.totalLines} lines, ${audit.stats.totalEdges} edges, ${audit.stats.circularCyclesCount} cycles`,
    audit.routes.length > 0
      ? `Routes: ${audit.routes.slice(0, 30).map((r) => `${r.method} ${r.path} (${r.filePath})`).join(', ')}`
      : '',
    audit.circularCycles.length > 0
      ? `Cycles: ${audit.circularCycles.slice(0, 5).map((c) => c.join(' -> ')).join(' | ')}`
      : '',
    `Relevant file list:\n${audit.files.slice(0, 120).map((f) => f.path).join('\n')}`,
    `\nSelected file excerpts:\n${selected
      .map((f) => `### ${f.path}\n${f.content.slice(0, 3200)}`)
      .join('\n\n')}`,
  ]
    .filter(Boolean)
    .join('\n');

  const recentHistory = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n\n');

  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: MODEL,
        system_instruction:
          'You answer questions strictly based on the provided analyzed repository snapshot. Cite exact file paths when explaining behavior. If something is not present in the snapshot, state that plainly rather than guessing. Return concise, structured JSON.',
        input: `${contextBlock}\n\n${recentHistory ? `Prior conversation:\n${recentHistory}\n\n` : ''}Question: ${question}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: {
                type: 'string',
                description: 'Clear, direct plain-text answer referencing specific files, functions, and flows.',
              },
              citedFiles: {
                type: 'array',
                items: { type: 'string' },
                description: 'Exact file paths from the snapshot that support the answer.',
              },
            },
            required: ['answer', 'citedFiles'],
          },
        },
        store: false,
      }),
      20000,
      'Codebase Q&A'
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return { ok: false, error: 'Empty response from Gemini.' };
    }

    const parsed = JSON.parse(rawText) as { answer: string; citedFiles: string[] };
    const validPaths = new Set(audit.files.map((f) => f.path));
    return {
      ok: true,
      answer: parsed.answer,
      citedFiles: (parsed.citedFiles ?? []).filter((p) => validPaths.has(p)).slice(0, 8),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected Gemini API error';
    return { ok: false, error: message };
  }
}
