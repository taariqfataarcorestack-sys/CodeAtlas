import { GoogleGenAI } from '@google/genai';
import type {
  AnalyzedFile,
  ArchitectureLayer,
  AuditFinding,
  ExecutionFlow,
  OnboardingStep,
  QAMessage,
  RepoAudit,
} from '../types/audit';
import type { StaticAnalysisResult } from './staticAnalyzer';

const PRIMARY_MODEL = 'gemini-helium';
const FAST_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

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
  onboardingSteps: OnboardingStep[];
  moduleSummaries: Array<{ path: string; summary: string; responsibility: string; layer: string }>;
  flows: ExecutionFlow[];
  findings: AuditFinding[];
  suggestedQuestions: string[];
}

function buildContextDigest(repoName: string, staticResult: StaticAnalysisResult): string {
  const treeLines = staticResult.files
    .slice(0, 110)
    .map(
      (f) =>
        `${f.path} (${f.language}, ${f.lines}L, in:${f.inDegree}, out:${f.outDegree}${f.isEntryPoint ? ', ENTRY' : ''}${f.routes.length ? `, ${f.routes.length} routes` : ''})`
    )
    .join('\n');

  const edgeLines = staticResult.edges
    .slice(0, 90)
    .map((e) => `${e.from} -> ${e.to}${e.isCycle ? ' [CYCLE]' : ''}`)
    .join('\n');

  const routeLines = staticResult.routes
    .slice(0, 30)
    .map((r) => `${r.method} ${r.path} (${r.filePath}:${r.line})`)
    .join('\n');

  const staticFindingLines = staticResult.findings
    .slice(0, 10)
    .map((f) => `- [${f.severity}] ${f.title} @ ${f.filePath ?? 'repo'}: ${f.evidence}`)
    .join('\n');

  // Keep digest compact for fast, reliable responses without timeouts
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
    .slice(0, 10);

  let budget = 18000;
  const excerpts: string[] = [];
  for (const f of prioritizedFiles) {
    if (budget <= 0) break;
    const snippet = f.content.slice(0, Math.min(2000, budget));
    excerpts.push(`### ${f.path}\n${snippet}`);
    budget -= snippet.length;
  }

  return [
    `Repository: ${repoName}`,
    `Stats: ${staticResult.stats.analyzedFiles} files analyzed, ${staticResult.stats.totalLines} lines, ${staticResult.stats.totalEdges} import edges, ${staticResult.stats.circularCyclesCount} cycles`,
    `Languages: ${staticResult.languages.slice(0, 5).map((l) => `${l.language} ${l.percent}%`).join(', ')}`,
    `Manifest: ${staticResult.manifest.packageManager ?? 'unknown'} | deps: ${staticResult.manifest.dependencies.slice(0, 16).join(', ') || 'none'}`,
    `Entry points: ${staticResult.entryPoints.slice(0, 8).join(', ') || 'none detected'}`,
    `\n=== FILES ===\n${treeLines}`,
    routeLines ? `\n=== ROUTES ===\n${routeLines}` : '',
    edgeLines ? `\n=== IMPORTS ===\n${edgeLines}` : '',
    staticFindingLines ? `\n=== STATIC CHECKS ===\n${staticFindingLines}` : '',
    `\n=== EXCERPTS ===\n${excerpts.join('\n\n')}`,
  ]
    .filter(Boolean)
    .join('\n');
}

const AUDIT_SCHEMA = {
  type: 'object',
  properties: {
    executiveSummary: {
      type: 'string',
      description: '2-3 crisp plain-English sentences explaining what this repo does and how it is organized.',
    },
    architectureStyle: {
      type: 'string',
      description: 'Short label like "React SPA + Express API" or "Modular CLI Library".',
    },
    techStack: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 6 primary technologies and frameworks.',
    },
    onboardingSteps: {
      type: 'array',
      description: '3 to 5 ordered files a new developer should read first to understand the repo quickly.',
      items: {
        type: 'object',
        properties: {
          order: { type: 'integer' },
          title: { type: 'string' },
          filePath: { type: 'string' },
          whyRead: { type: 'string', description: 'One concise plain-English sentence explaining what you will learn.' },
        },
        required: ['order', 'title', 'filePath', 'whyRead'],
      },
    },
    layers: {
      type: 'array',
      description: '3 to 5 architectural layers grouping the repository files.',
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
      description: 'One-sentence plain-English role summary for up to 12 key files.',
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
      description: '2 to 3 end-to-end execution flows traced through actual file paths in this repository.',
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
      description: 'Up to 6 practical audit findings grounded strictly in the provided code.',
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
      description: '4 short repo-specific questions.',
      items: { type: 'string' },
    },
  },
  required: [
    'executiveSummary',
    'architectureStyle',
    'techStack',
    'onboardingSteps',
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

async function createJsonInteraction(
  ai: GoogleGenAI,
  model: string,
  systemInstruction: string,
  input: string,
  schema: Record<string, unknown>,
  timeoutMs: number,
  label: string
) {
  return withTimeout(
    ai.interactions.create({
      model,
      system_instruction: systemInstruction,
      input,
      generation_config: { thinking_level: 'minimal' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
      store: false,
    }),
    timeoutMs,
    label
  );
}

export function buildFallbackOnboardingSteps(staticResult: StaticAnalysisResult): OnboardingStep[] {
  const steps: OnboardingStep[] = [];
  const seen = new Set<string>();

  const pushUnique = (filePath: string | undefined, title: string, whyRead: string) => {
    if (!filePath || seen.has(filePath)) return;
    seen.add(filePath);
    steps.push({ order: steps.length + 1, title, filePath, whyRead });
  };

  const readme = staticResult.files.find((f) => f.name.toLowerCase() === 'readme.md');
  pushUnique(readme?.path, 'Read the project overview', 'Start with the README to learn the repo goal, setup steps, and key commands.');

  const pkg = staticResult.files.find((f) => f.path === 'package.json');
  pushUnique(pkg?.path, 'Check scripts and dependencies', 'Shows how the project runs, builds, and which core libraries power it.');

  const entry = staticResult.entryPoints[0];
  pushUnique(entry, 'Open the main entry point', 'Trace where execution begins and how the rest of the modules wire together.');

  const routeFile = staticResult.routes[0]?.filePath;
  pushUnique(routeFile, 'Inspect the API or route layer', 'See the public endpoints and how incoming requests enter the codebase.');

  for (const hub of staticResult.hubFiles) {
    if (steps.length >= 4) break;
    pushUnique(
      hub.path,
      'Explore a core connected module',
      `Imported by ${hub.inDegree} file${hub.inDegree === 1 ? '' : 's'} — understanding this unlocks much of the codebase.`
    );
  }

  return steps.slice(0, 5);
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
  const systemInstruction =
    'You are a friendly senior software architect onboarding a developer to an unfamiliar codebase. Write concise, plain-English explanations (no fluff). Reference ONLY file paths that appear in the supplied repository digest. Keep every description short (1 sentence where possible) so the output is fast and easy to scan.';
  const prompt = `Analyze this repository snapshot and return a concise architecture audit and onboarding guide.\n\n${digest}`;

  let rawText: string | undefined;
  let lastError: unknown;

  for (const attempt of [
    { model: PRIMARY_MODEL, timeoutMs: 45000 },
    { model: FAST_FALLBACK_MODEL, timeoutMs: 35000 },
  ]) {
    try {
      const interaction = await createJsonInteraction(
        ai,
        attempt.model,
        systemInstruction,
        prompt,
        AUDIT_SCHEMA,
        attempt.timeoutMs,
        'Live AI architectural review'
      );
      rawText = interaction.output_text?.trim();
      if (rawText) break;
    } catch (err) {
      lastError = err;
      console.warn(`[CodeAtlas] ${attempt.model} audit attempt failed:`, err instanceof Error ? err.message : err);
    }
  }

  if (!rawText) {
    const message = lastError instanceof Error ? lastError.message : 'The AI audit returned an empty response.';
    return { ok: false, error: message };
  }

  try {
    const parsed = JSON.parse(rawText) as GeminiAuditEnrichment;

    const cleanLayers = (parsed.layers ?? [])
      .map((layer) => ({
        ...layer,
        files: (layer.files ?? []).filter((p) => validPaths.has(p)),
      }))
      .filter((l) => l.files.length > 0);

    const cleanOnboarding = (parsed.onboardingSteps ?? [])
      .filter((s) => validPaths.has(s.filePath))
      .map((s, idx) => ({ ...s, order: idx + 1 }))
      .slice(0, 5);

    const cleanSummaries = (parsed.moduleSummaries ?? []).filter((s) => validPaths.has(s.path));

    const cleanFlows = (parsed.flows ?? [])
      .map((flow, idx) => ({
        ...flow,
        id: flow.id || `ai-flow-${idx + 1}`,
        steps: (flow.steps ?? [])
          .filter((st) => validPaths.has(st.filePath))
          .map((st, sIdx) => ({ ...st, order: sIdx + 1 })),
      }))
      .filter((fl) => fl.steps.length > 0);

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
        techStack: (parsed.techStack ?? []).slice(0, 6),
        onboardingSteps: cleanOnboarding.length > 0 ? cleanOnboarding : buildFallbackOnboardingSteps(staticResult),
        layers: cleanLayers,
        moduleSummaries: cleanSummaries,
        flows: cleanFlows,
        findings: cleanFindings,
        suggestedQuestions: (parsed.suggestedQuestions ?? []).slice(0, 4),
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to parse AI audit response.';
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

const QA_SCHEMA = {
  type: 'object',
  properties: {
    answer: {
      type: 'string',
      description: 'Clear, direct plain-English answer referencing specific files, functions, and flows.',
    },
    citedFiles: {
      type: 'array',
      items: { type: 'string' },
      description: 'Exact file paths from the snapshot that support the answer.',
    },
  },
  required: ['answer', 'citedFiles'],
};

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
    const haystack = `${f.path}\n${f.summary ?? ''}\n${f.exports.join(' ')}\n${f.content.slice(0, 1800)}`.toLowerCase();
    let score = f.isEntryPoint ? 4 : 0;
    for (const term of terms) {
      if (f.path.toLowerCase().includes(term)) score += 10;
      if (haystack.includes(term)) score += 3;
    }
    score += Math.min(f.inDegree, 4);
    return { f, score };
  });

  scoredFiles.sort((a, b) => b.score - a.score);
  const selected = scoredFiles.slice(0, 6).map((s) => s.f);

  const contextBlock = [
    `Repository: ${audit.repoName} (${audit.architectureStyle})`,
    `Summary: ${audit.executiveSummary}`,
    `Stats: ${audit.stats.analyzedFiles} files, ${audit.stats.totalLines} lines, ${audit.stats.totalEdges} edges, ${audit.stats.circularCyclesCount} cycles`,
    audit.routes.length > 0
      ? `Routes: ${audit.routes.slice(0, 20).map((r) => `${r.method} ${r.path} (${r.filePath})`).join(', ')}`
      : '',
    audit.circularCycles.length > 0
      ? `Cycles: ${audit.circularCycles.slice(0, 4).map((c) => c.join(' -> ')).join(' | ')}`
      : '',
    `Files:\n${audit.files.slice(0, 90).map((f) => f.path).join('\n')}`,
    `\nRelevant excerpts:\n${selected
      .map((f) => `### ${f.path}\n${f.content.slice(0, 2200)}`)
      .join('\n\n')}`,
  ]
    .filter(Boolean)
    .join('\n');

  const recentHistory = history
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n\n');

  const systemInstruction =
    'You answer questions strictly based on the provided repository snapshot. Write clearly in plain English and cite exact file paths. If something is not in the snapshot, say so plainly.';
  const input = `${contextBlock}\n\n${recentHistory ? `Prior conversation:\n${recentHistory}\n\n` : ''}Question: ${question}`;

  let rawText: string | undefined;
  let lastError: unknown;

  for (const attempt of [
    { model: PRIMARY_MODEL, timeoutMs: 30000 },
    { model: FAST_FALLBACK_MODEL, timeoutMs: 25000 },
  ]) {
    try {
      const interaction = await createJsonInteraction(
        ai,
        attempt.model,
        systemInstruction,
        input,
        QA_SCHEMA,
        attempt.timeoutMs,
        'Codebase Q&A'
      );
      rawText = interaction.output_text?.trim();
      if (rawText) break;
    } catch (err) {
      lastError = err;
      console.warn(`[CodeAtlas] ${attempt.model} Q&A attempt failed:`, err instanceof Error ? err.message : err);
    }
  }

  if (!rawText) {
    const message = lastError instanceof Error ? lastError.message : 'Empty response from Gemini.';
    return { ok: false, error: message };
  }

  try {
    const parsed = JSON.parse(rawText) as { answer: string; citedFiles: string[] };
    const validPaths = new Set(audit.files.map((f) => f.path));
    return {
      ok: true,
      answer: parsed.answer,
      citedFiles: (parsed.citedFiles ?? []).filter((p) => validPaths.has(p)).slice(0, 8),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to parse Q&A response.';
    return { ok: false, error: message };
  }
}
