import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { extractTarGzBuffer, extractZipBuffer, type RawRepoFile } from './src/lib/archive';
import { parseGitHubRepoInput } from './src/lib/githubUrl';
import { analyzeTextFiles, type StaticAnalysisResult } from './src/lib/staticAnalyzer';
import {
  answerRepoQuestion,
  buildFallbackLayers,
  buildFallbackOnboardingSteps,
  runGeminiAudit,
} from './src/lib/geminiAudit';
import { SAMPLE_REPO_FILES, SAMPLE_REPO_META } from './src/lib/sampleRepo';
import type { RepoAudit } from './src/types/audit';

const PORT = Number(process.env.PORT ?? 3000);
const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024; // 25 MB compressed archive cap
const ALLOWED_ARCHIVE_HOSTS = new Set([
  'api.github.com',
  'codeload.github.com',
  'github.com',
  'objects.githubusercontent.com',
]);

const app = express();
app.use(express.json({ limit: '24mb' }));

function decodeTextFiles(rawFiles: RawRepoFile[]) {
  const decoder = new TextDecoder('utf-8', { fatal: false });
  return rawFiles
    .filter((f) => {
      // Skip files with null bytes in first 1024 bytes (likely binary)
      const checkLen = Math.min(f.data.length, 1024);
      for (let i = 0; i < checkLen; i++) {
        if (f.data[i] === 0) return false;
      }
      return true;
    })
    .map((f) => ({ path: f.path, content: decoder.decode(f.data) }));
}

async function fetchGitHubTarball(owner: string, repo: string, branch?: string): Promise<Uint8Array> {
  const refPath = branch ? `/${encodeURIComponent(branch)}` : '';
  let currentUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/tarball${refPath}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);

  try {
    // Manually follow up to 5 HTTPS redirects restricted to allowlisted GitHub hosts
    for (let hops = 0; hops < 5; hops++) {
      const parsedUrl = new URL(currentUrl);
      if (parsedUrl.protocol !== 'https:' || !ALLOWED_ARCHIVE_HOSTS.has(parsedUrl.hostname.toLowerCase())) {
        throw new Error('Blocked redirect to non-GitHub host.');
      }

      const res = await fetch(currentUrl, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'CodeAtlas-Repo-Auditor/1.0',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) throw new Error('GitHub redirect missing Location header.');
        currentUrl = new URL(location, currentUrl).toString();
        continue;
      }

      if (res.status === 404) {
        throw new Error(
          branch
            ? `Repository ${owner}/${repo} (branch "${branch}") was not found or is private.`
            : `Repository ${owner}/${repo} was not found or is private.`
        );
      }

      if (res.status === 403 || res.status === 429) {
        const remaining = res.headers.get('x-ratelimit-remaining');
        if (remaining === '0') {
          throw new Error('GitHub API rate limit reached for this hour. Try uploading the repository .zip instead.');
        }
        throw new Error('GitHub temporarily refused the download. Try again shortly or upload a .zip.');
      }

      if (!res.ok) {
        throw new Error(`GitHub download failed with status ${res.status}.`);
      }

      const contentLen = Number(res.headers.get('content-length') ?? 0);
      if (contentLen > MAX_DOWNLOAD_BYTES) {
        throw new Error('Repository archive exceeds the 25 MB limit.');
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('Empty response body from GitHub.');

      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;
        total += value.byteLength;
        if (total > MAX_DOWNLOAD_BYTES) {
          throw new Error('Repository archive exceeds the 25 MB limit.');
        }
        chunks.push(value);
      }

      const merged = new Uint8Array(total);
      let offset = 0;
      for (const c of chunks) {
        merged.set(c, offset);
        offset += c.byteLength;
      }
      return merged;
    }

    throw new Error('Too many redirects while fetching repository archive.');
  } finally {
    clearTimeout(timeout);
  }
}

function buildStaticAuditPayload(
  meta: {
    repoName: string;
    owner?: string;
    repoUrl?: string;
    branch?: string;
    source: RepoAudit['source'];
  },
  staticResult: StaticAnalysisResult
): RepoAudit {
  const fallbackSummary =
    `${meta.repoName} contains ${staticResult.stats.analyzedFiles} analyzed source files (${staticResult.stats.totalLines.toLocaleString()} lines) connected by ${staticResult.stats.totalEdges} internal import edges.` +
    (staticResult.languages.length > 0
      ? ` Primary language: ${staticResult.languages[0].language} (${staticResult.languages[0].percent}%).`
      : '') +
    (staticResult.stats.circularCyclesCount > 0
      ? ` Static analysis detected ${staticResult.stats.circularCyclesCount} circular dependency cycle${staticResult.stats.circularCyclesCount === 1 ? '' : 's'}.`
      : ' No circular dependencies were detected in static import analysis.');

  const defaultQuestions = [
    `What is the main entry point and how does ${meta.repoName} start up?`,
    'Walk me through the most important data or request flow.',
    'Which files are the core hubs that everything else depends on?',
    'What are the top architectural or security risks to fix first?',
  ];

  return {
    id: `${meta.source}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    repoName: meta.repoName,
    owner: meta.owner,
    repoUrl: meta.repoUrl,
    branch: meta.branch,
    source: meta.source,
    analyzedAt: new Date().toISOString(),
    executiveSummary: fallbackSummary,
    architectureStyle: staticResult.manifest.packageManager
      ? `${staticResult.manifest.packageManager} Project`
      : 'Source Code Repository',
    techStack: Array.from(
      new Set([
        ...staticResult.languages.slice(0, 4).map((l) => l.language),
        ...staticResult.manifest.dependencies.slice(0, 4),
      ])
    ),
    aiStatus: process.env.GEMINI_API_KEY?.trim() ? 'pending' : 'unavailable',
    aiError: process.env.GEMINI_API_KEY?.trim()
      ? undefined
      : 'GEMINI_API_KEY is not configured on the server; showing deterministic static analysis only.',
    stats: staticResult.stats,
    languages: staticResult.languages,
    manifest: staticResult.manifest,
    entryPoints: staticResult.entryPoints,
    hubFiles: staticResult.hubFiles,
    circularCycles: staticResult.circularCycles,
    orphanFiles: staticResult.orphanFiles,
    routes: staticResult.routes,
    layers: buildFallbackLayers(staticResult),
    onboardingSteps: buildFallbackOnboardingSteps(staticResult),
    flows: staticResult.fallbackFlows,
    findings: staticResult.findings,
    suggestedQuestions: defaultQuestions,
    files: staticResult.files,
    edges: staticResult.edges,
  };
}

const githubBodySchema = z.object({
  url: z.string().min(1).max(300),
  branch: z.string().max(120).optional(),
});

app.post('/api/analyze-github', async (req, res) => {
  const parsed = githubBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide a valid GitHub repository URL.' });
  }

  const repoParsed = parseGitHubRepoInput(parsed.data.url, parsed.data.branch);
  if (!repoParsed.ok) {
    return res.status(400).json({ error: repoParsed.error });
  }

  const { owner, repo, branch, canonicalUrl } = repoParsed.value;

  try {
    const tarball = await fetchGitHubTarball(owner, repo, branch);
    const rawFiles = extractTarGzBuffer(tarball);
    if (rawFiles.length === 0) {
      return res.status(422).json({ error: 'No readable source files found in this archive.' });
    }
    const textFiles = decodeTextFiles(rawFiles);
    const staticResult = analyzeTextFiles(textFiles);
    if (staticResult.files.length === 0) {
      return res.status(422).json({ error: 'No supported source files remained after filtering binaries and vendor directories.' });
    }

    return res.json(
      buildStaticAuditPayload(
        { repoName: `${owner}/${repo}`, owner, repoUrl: canonicalUrl, branch, source: 'github' },
        staticResult
      )
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to analyze repository.';
    return res.status(502).json({ error: msg });
  }
});

const zipBodySchema = z.object({
  fileName: z.string().min(1).max(160),
  base64Data: z.string().min(4),
});

app.post('/api/analyze-zip', async (req, res) => {
  const parsed = zipBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Provide a valid .zip file upload.' });
  }

  try {
    const buffer = Buffer.from(parsed.data.base64Data, 'base64');
    if (buffer.byteLength > MAX_DOWNLOAD_BYTES) {
      return res.status(413).json({ error: 'Zip file exceeds the 25 MB upload limit.' });
    }
    const rawFiles = extractZipBuffer(new Uint8Array(buffer));
    if (rawFiles.length === 0) {
      return res.status(422).json({ error: 'No readable files found inside the uploaded .zip archive.' });
    }
    const textFiles = decodeTextFiles(rawFiles);
    const staticResult = analyzeTextFiles(textFiles);
    if (staticResult.files.length === 0) {
      return res.status(422).json({ error: 'No supported source files remained after filtering binaries and vendor directories.' });
    }

    const repoName = parsed.data.fileName.replace(/\.zip$/i, '').slice(0, 80) || 'uploaded-repo';
    return res.json(buildStaticAuditPayload({ repoName, source: 'zip' }, staticResult));
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to read .zip archive.';
    return res.status(422).json({ error: msg });
  }
});

app.post('/api/analyze-sample', (_req, res) => {
  try {
    const staticResult = analyzeTextFiles(SAMPLE_REPO_FILES);
    return res.json(
      buildStaticAuditPayload(
        {
          repoName: `${SAMPLE_REPO_META.owner}/${SAMPLE_REPO_META.repoName}`,
          owner: SAMPLE_REPO_META.owner,
          branch: SAMPLE_REPO_META.branch,
          source: 'sample',
        },
        staticResult
      )
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to analyze sample repository.';
    return res.status(500).json({ error: msg });
  }
});

const enrichBodySchema = z.object({
  repoName: z.string().min(1).max(160),
  files: z.array(
    z.object({
      path: z.string(),
      content: z.string(),
    })
  ).min(1).max(450),
});

app.post('/api/enrich-audit', async (req, res) => {
  const parsed = enrichBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid audit snapshot payload.' });
  }

  const staticResult = analyzeTextFiles(parsed.data.files);
  const aiResult = await runGeminiAudit(parsed.data.repoName, staticResult);

  if (!aiResult.ok) {
    console.warn(`[CodeAtlas] AI enrichment unavailable for ${parsed.data.repoName}:`, aiResult.error);
    return res.json({
      aiStatus: 'unavailable' as const,
      aiError: aiResult.error,
    });
  }

  return res.json({
    aiStatus: 'complete' as const,
    ...aiResult.data,
  });
});

const askBodySchema = z.object({
  question: z.string().min(2).max(800),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(4000),
      })
    )
    .max(20)
    .default([]),
  audit: z.object({
    repoName: z.string(),
    executiveSummary: z.string(),
    architectureStyle: z.string(),
    stats: z.object({
      totalFilesScanned: z.number(),
      analyzedFiles: z.number(),
      skippedFiles: z.number(),
      skippedReasons: z.record(z.string(), z.number()),
      totalLines: z.number(),
      totalBytes: z.number(),
      totalEdges: z.number(),
      circularCyclesCount: z.number(),
      orphanFilesCount: z.number(),
      routeCount: z.number(),
      entryPointCount: z.number(),
    }),
    routes: z.array(
      z.object({
        method: z.string(),
        path: z.string(),
        filePath: z.string(),
        line: z.number(),
      })
    ),
    circularCycles: z.array(z.array(z.string())),
    files: z.array(
      z.object({
        path: z.string(),
        folder: z.string(),
        name: z.string(),
        language: z.string(),
        bytes: z.number(),
        lines: z.number(),
        imports: z.array(z.string()),
        externalImports: z.array(z.string()),
        exports: z.array(z.string()),
        routes: z.array(
          z.object({
            method: z.string(),
            path: z.string(),
            filePath: z.string(),
            line: z.number(),
          })
        ),
        isEntryPoint: z.boolean(),
        isTestFile: z.boolean(),
        isConfigFile: z.boolean(),
        inDegree: z.number(),
        outDegree: z.number(),
        content: z.string(),
        summary: z.string().optional(),
        responsibility: z.string().optional(),
        layer: z.string().optional(),
      })
    ),
  }),
});

app.post('/api/ask', async (req, res) => {
  const parsed = askBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Enter a valid question about the analyzed repository.' });
  }

  const result = await answerRepoQuestion(
    parsed.data.question,
    parsed.data.audit,
    parsed.data.history
  );

  if (!result.ok) {
    return res.status(502).json({ error: result.error });
  }
  return res.json(result);
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CodeAtlas server running on http://localhost:${PORT}`);
  });
}

startServer();
