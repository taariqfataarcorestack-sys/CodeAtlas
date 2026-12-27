import type {
  AnalyzedFile,
  AuditFinding,
  DependencyEdge,
  ExecutionFlow,
  LanguageStat,
  ManifestInfo,
  RouteEndpoint,
  StaticAuditStats,
} from '../types/audit';

export interface TextRepoFile {
  path: string;
  content: string;
}

export interface StaticAnalysisResult {
  files: AnalyzedFile[];
  edges: DependencyEdge[];
  stats: StaticAuditStats;
  languages: LanguageStat[];
  manifest: ManifestInfo;
  entryPoints: string[];
  hubFiles: Array<{ path: string; inDegree: number; outDegree: number; lines: number }>;
  circularCycles: string[][];
  orphanFiles: string[];
  routes: RouteEndpoint[];
  findings: AuditFinding[];
  fallbackFlows: ExecutionFlow[];
}

const MAX_ANALYZED_FILES = 400;
const MAX_DISPLAY_CONTENT_CHARS = 18000;

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  '.next',
  '.nuxt',
  '.svelte-kit',
  'coverage',
  '.cache',
  '.turbo',
  'vendor',
  'target',
  '__pycache__',
  '.venv',
  'venv',
  '.pytest_cache',
  '.idea',
  '.vscode',
  '.gradle',
]);

const IGNORED_FILES = new Set([
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lock',
  'bun.lockb',
  'Cargo.lock',
  'poetry.lock',
  'Gemfile.lock',
  'composer.lock',
  'go.sum',
  '.DS_Store',
]);

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.tiff',
  '.pdf', '.zip', '.gz', '.tar', '.7z', '.rar',
  '.woff', '.woff2', '.ttf', '.eot', '.otf',
  '.mp3', '.mp4', '.wav', '.ogg', '.webm', '.mov', '.avi',
  '.exe', '.dll', '.so', '.dylib', '.bin', '.wasm', '.pyc', '.class', '.jar',
  '.db', '.sqlite', '.sqlite3', '.lock',
]);

const EXTENSION_LANGUAGES: Record<string, { name: string; color: string }> = {
  '.ts': { name: 'TypeScript', color: '#2563eb' },
  '.tsx': { name: 'TSX', color: '#3b82f6' },
  '.mts': { name: 'TypeScript', color: '#2563eb' },
  '.cts': { name: 'TypeScript', color: '#2563eb' },
  '.js': { name: 'JavaScript', color: '#d97706' },
  '.jsx': { name: 'JSX', color: '#f59e0b' },
  '.mjs': { name: 'JavaScript', color: '#d97706' },
  '.cjs': { name: 'JavaScript', color: '#d97706' },
  '.py': { name: 'Python', color: '#16a34a' },
  '.go': { name: 'Go', color: '#0891b2' },
  '.rs': { name: 'Rust', color: '#b45309' },
  '.java': { name: 'Java', color: '#dc2626' },
  '.kt': { name: 'Kotlin', color: '#7c3aed' },
  '.rb': { name: 'Ruby', color: '#be123c' },
  '.php': { name: 'PHP', color: '#4f46e5' },
  '.cs': { name: 'C#', color: '#6d28d9' },
  '.c': { name: 'C', color: '#475569' },
  '.cpp': { name: 'C++', color: '#334155' },
  '.h': { name: 'C/C++ Header', color: '#64748b' },
  '.swift': { name: 'Swift', color: '#ea580c' },
  '.css': { name: 'CSS', color: '#0284c7' },
  '.scss': { name: 'SCSS', color: '#0369a1' },
  '.html': { name: 'HTML', color: '#e11d48' },
  '.vue': { name: 'Vue', color: '#059669' },
  '.svelte': { name: 'Svelte', color: '#ea580c' },
  '.json': { name: 'JSON', color: '#64748b' },
  '.yaml': { name: 'YAML', color: '#64748b' },
  '.yml': { name: 'YAML', color: '#64748b' },
  '.toml': { name: 'TOML', color: '#64748b' },
  '.sql': { name: 'SQL', color: '#0f766e' },
  '.sh': { name: 'Shell', color: '#334155' },
  '.md': { name: 'Markdown', color: '#94a3b8' },
};

function getExtension(filePath: string): string {
  const name = filePath.split('/').pop() ?? '';
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

function getFolderAndName(filePath: string): { folder: string; name: string } {
  const idx = filePath.lastIndexOf('/');
  if (idx === -1) return { folder: '(root)', name: filePath };
  return { folder: filePath.slice(0, idx), name: filePath.slice(idx + 1) };
}

export function shouldSkipFile(filePath: string): string | null {
  const parts = filePath.split('/');
  for (const part of parts.slice(0, -1)) {
    if (IGNORED_DIRS.has(part)) return 'generated_or_vendor';
  }
  const name = parts[parts.length - 1];
  if (IGNORED_FILES.has(name)) return 'lockfile_or_system';
  if (name.endsWith('.min.js') || name.endsWith('.min.css') || name.endsWith('.map')) {
    return 'minified_or_sourcemap';
  }
  const ext = getExtension(filePath);
  if (BINARY_EXTENSIONS.has(ext)) return 'binary_asset';
  if (!EXTENSION_LANGUAGES[ext] && name !== 'Dockerfile' && name !== 'Makefile') {
    return 'unsupported_extension';
  }
  return null;
}

function detectLanguage(filePath: string): { name: string; color: string } {
  const ext = getExtension(filePath);
  if (EXTENSION_LANGUAGES[ext]) return EXTENSION_LANGUAGES[ext];
  const base = filePath.split('/').pop() ?? '';
  if (base === 'Dockerfile') return { name: 'Docker', color: '#0284c7' };
  if (base === 'Makefile') return { name: 'Make', color: '#475569' };
  return { name: 'Text', color: '#94a3b8' };
}

function isLikelyTestFile(filePath: string): boolean {
  return /(^|\/)(__tests__|tests?|spec)\//i.test(filePath) ||
    /\.(test|spec)\.[a-z0-9]+$/i.test(filePath) ||
    /_test\.(go|py)$/i.test(filePath) ||
    /test_.*\.py$/i.test(filePath);
}

function isLikelyConfigFile(filePath: string): boolean {
  const name = filePath.split('/').pop() ?? '';
  return /^(tsconfig|vite\.config|next\.config|tailwind\.config|eslint|prettier|vitest|jest|webpack|rollup|babel|postcss|package\.json|requirements\.txt|pyproject\.toml|go\.mod|Cargo\.toml|Dockerfile|docker-compose)/i.test(name) ||
    name.endsWith('.config.ts') ||
    name.endsWith('.config.js') ||
    name.endsWith('.config.mjs') ||
    filePath.endsWith('.yml') ||
    filePath.endsWith('.yaml') ||
    filePath.endsWith('.toml');
}

function isLikelyEntryPoint(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const base = lower.split('/').pop() ?? '';
  if (
    /^(src\/)?(main|index|app|server|cli|entry)\.(ts|tsx|js|jsx|mjs|py|go|rs)$/.test(lower) ||
    lower === 'app/layout.tsx' ||
    lower === 'app/page.tsx' ||
    lower === 'src/app/layout.tsx' ||
    lower === 'src/app/page.tsx' ||
    lower === 'pages/index.tsx' ||
    lower === 'pages/index.js' ||
    lower === 'pages/_app.tsx' ||
    lower === 'cmd/main.go' ||
    lower === 'src/lib.rs' ||
    base === 'manage.py' ||
    base === 'wsgi.py' ||
    base === 'asgi.py'
  ) {
    return true;
  }
  return false;
}

function filePriority(filePath: string): number {
  let score = 0;
  if (isLikelyEntryPoint(filePath)) score += 100;
  if (filePath.startsWith('src/')) score += 40;
  if (filePath.startsWith('app/') || filePath.startsWith('lib/') || filePath.startsWith('server/')) score += 35;
  if (filePath.endsWith('package.json') || filePath.endsWith('README.md') || filePath.endsWith('go.mod') || filePath.endsWith('Cargo.toml') || filePath.endsWith('requirements.txt')) score += 80;
  const ext = getExtension(filePath);
  if (['.ts', '.tsx', '.js', '.jsx', '.py', '.go', '.rs', '.java'].includes(ext)) score += 30;
  if (isLikelyTestFile(filePath)) score -= 20;
  if (ext === '.md' && !filePath.toLowerCase().endsWith('readme.md')) score -= 15;
  if (ext === '.json' && !filePath.endsWith('package.json') && !filePath.endsWith('tsconfig.json')) score -= 15;
  return score;
}

function normalizePosix(baseDir: string, rel: string): string {
  const stack = baseDir === '(root)' ? [] : baseDir.split('/').filter(Boolean);
  for (const part of rel.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return stack.join('/');
}

export function extractRawImports(filePath: string, content: string): string[] {
  const ext = getExtension(filePath);
  const found = new Set<string>();

  if (['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.vue', '.svelte'].includes(ext)) {
    const patterns = [
      /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g,
      /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
      /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    ];
    for (const re of patterns) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(content)) !== null) {
        if (m[1]) found.add(m[1].trim());
      }
    }
  } else if (ext === '.py') {
    const fromRe = /^\s*from\s+(\.{0,3}[A-Za-z0-9_.]*)\s+import\s+/gm;
    const impRe = /^\s*import\s+([A-Za-z0-9_.,\s]+)/gm;
    let m: RegExpExecArray | null;
    while ((m = fromRe.exec(content)) !== null) {
      if (m[1]) found.add(m[1].trim());
    }
    while ((m = impRe.exec(content)) !== null) {
      const parts = m[1].split(',');
      for (const p of parts) {
        const mod = p.trim().split(/\s+as\s+/)[0]?.trim();
        if (mod) found.add(mod);
      }
    }
  } else if (ext === '.go') {
    const singleRe = /^\s*import\s+"([^"]+)"/gm;
    const blockRe = /import\s*\(([\s\S]*?)\)/gm;
    let m: RegExpExecArray | null;
    while ((m = singleRe.exec(content)) !== null) found.add(m[1]);
    while ((m = blockRe.exec(content)) !== null) {
      const lineRe = /"([^"]+)"/g;
      let lm: RegExpExecArray | null;
      while ((lm = lineRe.exec(m[1])) !== null) found.add(lm[1]);
    }
  } else if (ext === '.rs') {
    const useRe = /^\s*(?:pub\s+)?use\s+(?:crate|super|self)::([A-Za-z0-9_:]+)/gm;
    const modRe = /^\s*(?:pub\s+)?mod\s+([A-Za-z0-9_]+)\s*;/gm;
    let m: RegExpExecArray | null;
    while ((m = useRe.exec(content)) !== null) found.add(`rust::${m[1]}`);
    while ((m = modRe.exec(content)) !== null) found.add(`./${m[1]}`);
  }

  return Array.from(found);
}

function extractExports(filePath: string, content: string): string[] {
  const ext = getExtension(filePath);
  const exports = new Set<string>();

  if (['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts'].includes(ext)) {
    const re = /^\s*export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm;
    let m: RegExpExecArray | null;
    while ((m = re.exec(content)) !== null && exports.size < 25) {
      exports.add(m[1]);
    }
  } else if (ext === '.py') {
    const re = /^(?:async\s+)?(?:def|class)\s+([A-Za-z][A-Za-z0-9_]*)/gm;
    let m: RegExpExecArray | null;
    while ((m = re.exec(content)) !== null && exports.size < 25) {
      if (!m[1].startsWith('_')) exports.add(m[1]);
    }
  } else if (ext === '.go') {
    const re = /^func\s+(?:\([^)]+\)\s+)?([A-Z][A-Za-z0-9_]*)\s*\(/gm;
    let m: RegExpExecArray | null;
    while ((m = re.exec(content)) !== null && exports.size < 25) {
      exports.add(m[1]);
    }
  } else if (ext === '.rs') {
    const re = /^\s*pub\s+(?:async\s+)?(?:fn|struct|enum|trait)\s+([A-Za-z_][A-Za-z0-9_]*)/gm;
    let m: RegExpExecArray | null;
    while ((m = re.exec(content)) !== null && exports.size < 25) {
      exports.add(m[1]);
    }
  }

  return Array.from(exports);
}

function extractRoutes(filePath: string, content: string): RouteEndpoint[] {
  const routes: RouteEndpoint[] = [];
  const lines = content.split('\n');

  // Next.js App Router API routes
  const nextMatch = filePath.match(/(?:^|\/)app\/(api\/.+)\/route\.(ts|js|tsx|jsx)$/);
  if (nextMatch) {
    const routePath = `/${nextMatch[1]}`;
    lines.forEach((line, idx) => {
      const m = line.match(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\b/);
      if (m) {
        routes.push({ method: m[1], path: routePath, filePath, line: idx + 1 });
      }
    });
  }

  // Express / Fastify / Hono style
  const expressRe = /\b(?:app|router|server|api)\.(get|post|put|patch|delete|all)\s*\(\s*['"`]([^'"`]+)['"`]/i;
  // Python Flask / FastAPI style
  const pyRe = /@(?:app|router|bp)\.(get|post|put|patch|delete|route)\s*\(\s*['"]([^'"]+)['"]/i;

  lines.forEach((line, idx) => {
    const em = line.match(expressRe);
    if (em) {
      routes.push({ method: em[1].toUpperCase(), path: em[2], filePath, line: idx + 1 });
      return;
    }
    const pm = line.match(pyRe);
    if (pm) {
      routes.push({ method: pm[1].toUpperCase() === 'ROUTE' ? 'ROUTE' : pm[1].toUpperCase(), path: pm[2], filePath, line: idx + 1 });
    }
  });

  return routes.slice(0, 40);
}

function resolveInternalImport(
  fromPath: string,
  specifier: string,
  allPaths: Set<string>
): string | null {
  const { folder } = getFolderAndName(fromPath);
  const ext = getExtension(fromPath);

  const candidates: string[] = [];

  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    const clean = specifier.split('?')[0].split('#')[0];
    const base = normalizePosix(folder, clean);
    candidates.push(base);
    // Support TS imports referencing .js pointing to .ts
    if (base.endsWith('.js')) {
      candidates.push(base.slice(0, -3) + '.ts', base.slice(0, -3) + '.tsx');
    } else if (base.endsWith('.jsx')) {
      candidates.push(base.slice(0, -4) + '.tsx');
    }
    const tryExts = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.py', '.go', '.rs', '.vue', '.svelte', '.css'];
    for (const te of tryExts) {
      candidates.push(`${base}${te}`);
      candidates.push(`${base}/index${te}`);
    }
    if (ext === '.rs') {
      candidates.push(`${base}/mod.rs`);
    }
  } else if (specifier.startsWith('@/')) {
    const rel = specifier.slice(2);
    const bases = [rel, `src/${rel}`];
    for (const b of bases) {
      candidates.push(b);
      for (const te of ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.css']) {
        candidates.push(`${b}${te}`, `${b}/index${te}`);
      }
    }
  } else if (ext === '.py' && specifier.startsWith('.')) {
    const dotCount = specifier.match(/^\.+/)?.[0].length ?? 1;
    const remainder = specifier.slice(dotCount).replace(/\./g, '/');
    const up = dotCount > 1 ? '../'.repeat(dotCount - 1) : './';
    const base = normalizePosix(folder, `${up}${remainder}`);
    candidates.push(`${base}.py`, `${base}/__init__.py`);
  } else if (ext === '.py') {
    const asPath = specifier.replace(/\./g, '/');
    candidates.push(`${asPath}.py`, `${asPath}/__init__.py`, `src/${asPath}.py`, `src/${asPath}/__init__.py`);
  } else if (specifier.startsWith('rust::')) {
    const modPath = specifier.slice(6).replace(/::/g, '/');
    candidates.push(`src/${modPath}.rs`, `src/${modPath}/mod.rs`);
    const parts = modPath.split('/');
    if (parts.length > 1) {
      const parent = parts.slice(0, -1).join('/');
      candidates.push(`src/${parent}.rs`, `src/${parent}/mod.rs`);
    }
  }

  for (const c of candidates) {
    if (allPaths.has(c) && c !== fromPath) {
      return c;
    }
  }
  return null;
}

export function detectCircularDependencies(
  nodes: string[],
  adj: Map<string, string[]>
): string[][] {
  const cycles: string[][] = [];
  const seenKeys = new Set<string>();
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const stack: string[] = [];

  function canonicalCycleKey(cycle: string[]): string {
    const ring = cycle.slice(0, -1);
    if (ring.length === 0) return '';
    let minIdx = 0;
    for (let i = 1; i < ring.length; i++) {
      if (ring[i] < ring[minIdx]) minIdx = i;
    }
    const rotated = [...ring.slice(minIdx), ...ring.slice(0, minIdx)];
    return rotated.join(' -> ');
  }

  function dfs(node: string) {
    if (cycles.length >= 25) return;
    visiting.add(node);
    stack.push(node);

    const neighbors = adj.get(node) ?? [];
    for (const next of neighbors) {
      if (visiting.has(next)) {
        const startIdx = stack.indexOf(next);
        if (startIdx >= 0) {
          const cycle = [...stack.slice(startIdx), next];
          const key = canonicalCycleKey(cycle);
          if (key && !seenKeys.has(key)) {
            seenKeys.add(key);
            cycles.push(cycle);
          }
        }
      } else if (!visited.has(next)) {
        dfs(next);
      }
    }

    stack.pop();
    visiting.delete(node);
    visited.add(node);
  }

  const sortedNodes = [...nodes].sort();
  for (const n of sortedNodes) {
    if (!visited.has(n)) dfs(n);
  }

  return cycles;
}

function parseManifest(rawFiles: TextRepoFile[]): ManifestInfo {
  const pkg = rawFiles.find((f) => f.path === 'package.json');
  if (pkg) {
    try {
      const parsed = JSON.parse(pkg.content) as {
        name?: string;
        description?: string;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        scripts?: Record<string, string>;
      };
      return {
        name: typeof parsed.name === 'string' ? parsed.name : undefined,
        description: typeof parsed.description === 'string' ? parsed.description : undefined,
        packageManager: 'npm / Node.js',
        dependencies: Object.keys(parsed.dependencies ?? {}).sort(),
        devDependencies: Object.keys(parsed.devDependencies ?? {}).sort(),
        scripts: parsed.scripts && typeof parsed.scripts === 'object' ? parsed.scripts : {},
      };
    } catch {
      // fall through
    }
  }

  const req = rawFiles.find((f) => f.path === 'requirements.txt');
  if (req) {
    const deps = req.content
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => l.split(/[=<>!~[\s]/)[0])
      .filter(Boolean);
    return {
      packageManager: 'pip / Python',
      dependencies: Array.from(new Set(deps)).sort(),
      devDependencies: [],
      scripts: {},
    };
  }

  const gomod = rawFiles.find((f) => f.path === 'go.mod');
  if (gomod) {
    const modMatch = gomod.content.match(/^module\s+(\S+)/m);
    const deps: string[] = [];
    const reqRe = /^\s*([A-Za-z0-9._/-]+\.[A-Za-z0-9._/-]+)\s+v[\d.]+/gm;
    let m: RegExpExecArray | null;
    while ((m = reqRe.exec(gomod.content)) !== null) deps.push(m[1]);
    return {
      name: modMatch?.[1],
      packageManager: 'Go modules',
      dependencies: Array.from(new Set(deps)).sort(),
      devDependencies: [],
      scripts: {},
    };
  }

  return {
    dependencies: [],
    devDependencies: [],
    scripts: {},
  };
}

function runStaticChecks(
  files: AnalyzedFile[],
  cycles: string[][],
  orphanFiles: string[]
): AuditFinding[] {
  const findings: AuditFinding[] = [];
  let seq = 1;

  for (const cycle of cycles.slice(0, 10)) {
    findings.push({
      id: `static-cycle-${seq++}`,
      title: `Circular dependency (${cycle.length - 1} files)`,
      severity: cycle.length > 3 ? 'high' : 'medium',
      category: 'architecture',
      source: 'static',
      filePath: cycle[0],
      evidence: cycle.join(' → '),
      description: 'These modules directly or indirectly import each other, which can cause initialization bugs, harder refactoring, and brittle module boundaries.',
      recommendation: 'Extract shared types or helpers into a separate leaf module so dependencies flow in one direction.',
    });
  }

  const patternRules: Array<{
    title: string;
    severity: AuditFinding['severity'];
    category: AuditFinding['category'];
    regex: RegExp;
    description: string;
    recommendation: string;
  }> = [
    {
      title: 'Raw HTML injection sink detected',
      severity: 'high',
      category: 'security',
      regex: /\b(dangerouslySetInnerHTML|innerHTML\s*=|outerHTML\s*=|document\.write\s*\()/,
      description: 'Directly writing HTML strings into the DOM can expose users to cross-site scripting (XSS) if untrusted data reaches this sink.',
      recommendation: 'Render data with safe framework bindings or sanitize strictly with a vetted sanitizer before injecting HTML.',
    },
    {
      title: 'Dynamic code evaluation detected',
      severity: 'critical',
      category: 'security',
      regex: /(^|[^.\w])(eval\s*\(|new\s+Function\s*\()/,
      description: 'Evaluating strings as executable code introduces remote code execution and injection risk, and blocks static optimization.',
      recommendation: 'Replace dynamic evaluation with structured parsing, explicit dispatch maps, or safe configuration schemas.',
    },
    {
      title: 'Potential hardcoded credential pattern',
      severity: 'critical',
      category: 'security',
      regex: /(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{30,}|AIza[0-9A-Za-z_-]{32,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----)/,
      description: 'A string matching a known API key, token, or private key format appears inside source code.',
      recommendation: 'Move secrets into environment variables or a secret manager and rotate the exposed credential immediately.',
    },
    {
      title: 'Shell command execution usage',
      severity: 'medium',
      category: 'security',
      regex: /\b(child_process|execSync\s*\(|os\.system\s*\(|subprocess\.Popen\s*\([^)]*shell\s*=\s*True)/,
      description: 'Running shell commands from application code requires strict input sanitization to prevent command injection.',
      recommendation: 'Use argument-array APIs (execFile / spawn without shell: true) and validate any user-derived parameters.',
    },
    {
      title: 'Synchronous blocking filesystem call',
      severity: 'low',
      category: 'performance',
      regex: /\b(readFileSync|writeFileSync|appendFileSync)\s*\(/,
      description: 'Synchronous filesystem operations block the Node.js event loop while waiting on disk I/O.',
      recommendation: 'Prefer async fs/promises methods inside request handlers or hot execution paths.',
    },
  ];

  for (const f of files) {
    if (f.isTestFile || f.language === 'Markdown' || f.language === 'JSON') continue;
    const lines = f.content.split('\n');

    for (const rule of patternRules) {
      const idx = lines.findIndex((l) => rule.regex.test(l));
      if (idx >= 0) {
        findings.push({
          id: `static-rule-${seq++}`,
          title: rule.title,
          severity: rule.severity,
          category: rule.category,
          source: 'static',
          filePath: f.path,
          line: idx + 1,
          evidence: lines[idx].trim().slice(0, 140),
          description: rule.description,
          recommendation: rule.recommendation,
        });
      }
    }

    if (f.lines >= 450) {
      findings.push({
        id: `static-size-${seq++}`,
        title: `Large module (${f.lines} lines)`,
        severity: f.lines >= 800 ? 'high' : 'medium',
        category: 'maintainability',
        source: 'static',
        filePath: f.path,
        evidence: `${f.path} has ${f.lines} lines, ${f.imports.length} internal imports, and ${f.inDegree} dependents.`,
        description: 'Very large files tend to mix multiple responsibilities, making changes slower to review and easier to break.',
        recommendation: 'Split distinct concerns (data transforms, handlers, UI sections) into focused cohesive modules.',
      });
    }

    if (f.outDegree >= 10) {
      findings.push({
        id: `static-fanout-${seq++}`,
        title: `High coupling fan-out (${f.outDegree} imports)`,
        severity: 'medium',
        category: 'architecture',
        source: 'static',
        filePath: f.path,
        evidence: `${f.path} directly depends on ${f.outDegree} other files in this repository.`,
        description: 'This file coordinates many internal modules, so upstream signature changes frequently ripple through it.',
        recommendation: 'Group related collaborators behind smaller facade modules or pass narrow interfaces.',
      });
    }
  }

  if (orphanFiles.length >= 3) {
    findings.push({
      id: `static-orphans-${seq++}`,
      title: `${orphanFiles.length} unreferenced source files detected`,
      severity: 'low',
      category: 'maintainability',
      source: 'static',
      filePath: orphanFiles[0],
      evidence: orphanFiles.slice(0, 6).join(', ') + (orphanFiles.length > 6 ? ` (+${orphanFiles.length - 6} more)` : ''),
      description: 'These non-entry, non-test files have no incoming static imports. They may be dynamically loaded, standalone scripts, or unused code.',
      recommendation: 'Confirm whether they are dynamically referenced or safe to remove to reduce codebase surface area.',
    });
  }

  const order: Record<AuditFinding['severity'], number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };
  return findings.sort((a, b) => order[a.severity] - order[b.severity]).slice(0, 40);
}

function buildFallbackFlows(
  files: AnalyzedFile[],
  routes: RouteEndpoint[],
  entryPoints: string[]
): ExecutionFlow[] {
  const flows: ExecutionFlow[] = [];
  const fileMap = new Map(files.map((f) => [f.path, f]));

  if (entryPoints.length > 0) {
    const start = fileMap.get(entryPoints[0]);
    if (start) {
      const steps: ExecutionFlow['steps'] = [
        {
          order: 1,
          title: `Bootstrap ${start.name}`,
          filePath: start.path,
          symbol: start.exports[0],
          explanation: `Primary entry point importing ${start.imports.length} internal ${start.imports.length === 1 ? 'module' : 'modules'} and ${start.externalImports.length} external ${start.externalImports.length === 1 ? 'package' : 'packages'}.`,
          actionType: 'entry',
        },
      ];
      start.imports.slice(0, 4).forEach((imp, idx) => {
        const target = fileMap.get(imp);
        if (!target) return;
        steps.push({
          order: idx + 2,
          title: `Load ${target.name}`,
          filePath: target.path,
          symbol: target.exports[0],
          explanation: `Imported by ${start.name}. Contains ${target.lines} lines${target.exports.length ? ` exporting ${target.exports.slice(0, 3).join(', ')}` : ''}.`,
          actionType: target.routes.length > 0 ? 'route' : target.language === 'TSX' || target.language === 'JSX' ? 'render' : 'logic',
        });
      });
      flows.push({
        id: 'flow-startup',
        title: 'Application startup & module wiring',
        category: 'Startup',
        summary: `Static trace starting from ${start.path} into its primary imported modules.`,
        steps,
      });
    }
  }

  if (routes.length > 0) {
    const grouped = new Map<string, RouteEndpoint[]>();
    for (const r of routes) {
      const list = grouped.get(r.filePath) ?? [];
      list.push(r);
      grouped.set(r.filePath, list);
    }
    const [routeFile, fileRoutes] = Array.from(grouped.entries())[0];
    const rf = fileMap.get(routeFile);
    if (rf) {
      const steps: ExecutionFlow['steps'] = [
        {
          order: 1,
          title: `Receive ${fileRoutes[0].method} ${fileRoutes[0].path}`,
          filePath: routeFile,
          symbol: `${fileRoutes[0].method} ${fileRoutes[0].path}`,
          explanation: `Handler defined at line ${fileRoutes[0].line} (${fileRoutes.length} route${fileRoutes.length > 1 ? 's' : ''} in this module).`,
          actionType: 'route',
        },
      ];
      rf.imports.slice(0, 4).forEach((imp, idx) => {
        const target = fileMap.get(imp);
        if (!target) return;
        steps.push({
          order: idx + 2,
          title: `Delegate to ${target.name}`,
          filePath: target.path,
          symbol: target.exports[0],
          explanation: `Internal collaborator imported by ${rf.name} (${target.lines} lines).`,
          actionType: 'logic',
        });
      });
      flows.push({
        id: 'flow-api',
        title: 'API request handling path',
        category: 'API',
        summary: `Static request trace from ${routeFile} through its imported helpers.`,
        steps,
      });
    }
  }

  return flows;
}

export function analyzeTextFiles(rawFiles: TextRepoFile[]): StaticAnalysisResult {
  const skippedReasons: Record<string, number> = {};
  const eligible: TextRepoFile[] = [];

  for (const f of rawFiles) {
    const reason = shouldSkipFile(f.path);
    if (reason) {
      skippedReasons[reason] = (skippedReasons[reason] ?? 0) + 1;
      continue;
    }
    eligible.push(f);
  }

  // Sort by priority so large repos keep core entrypoints & src files
  const prioritized = [...eligible].sort((a, b) => {
    const diff = filePriority(b.path) - filePriority(a.path);
    return diff !== 0 ? diff : a.path.localeCompare(b.path);
  });

  const selected = prioritized.slice(0, MAX_ANALYZED_FILES);
  const cappedCount = prioritized.length - selected.length;
  if (cappedCount > 0) {
    skippedReasons.size_cap = cappedCount;
  }

  const allPaths = new Set(selected.map((f) => f.path));
  const manifest = parseManifest(eligible);

  // Build analyzed file records
  const analyzed: AnalyzedFile[] = selected.map((f) => {
    const lang = detectLanguage(f.path);
    const { folder, name } = getFolderAndName(f.path);
    const bytes = new TextEncoder().encode(f.content).byteLength;
    const lines = f.content ? f.content.split('\n').length : 0;
    const rawImports = extractRawImports(f.path, f.content);
    const internalImportsSet = new Set<string>();
    const externalImportsSet = new Set<string>();

    for (const spec of rawImports) {
      const resolved = resolveInternalImport(f.path, spec, allPaths);
      if (resolved) {
        internalImportsSet.add(resolved);
      } else if (!spec.startsWith('./') && !spec.startsWith('../') && !spec.startsWith('rust::')) {
        externalImportsSet.add(spec);
      }
    }

    return {
      path: f.path,
      folder,
      name,
      language: lang.name,
      bytes,
      lines,
      imports: Array.from(internalImportsSet).sort(),
      externalImports: Array.from(externalImportsSet).sort().slice(0, 25),
      exports: extractExports(f.path, f.content),
      routes: extractRoutes(f.path, f.content),
      isEntryPoint: isLikelyEntryPoint(f.path),
      isTestFile: isLikelyTestFile(f.path),
      isConfigFile: isLikelyConfigFile(f.path),
      inDegree: 0,
      outDegree: internalImportsSet.size,
      content: f.content.length > MAX_DISPLAY_CONTENT_CHARS
        ? `${f.content.slice(0, MAX_DISPLAY_CONTENT_CHARS)}\n\n// ... truncated for display (${f.content.length.toLocaleString()} chars total)`
        : f.content,
    };
  });

  const fileMap = new Map(analyzed.map((f) => [f.path, f]));
  const adj = new Map<string, string[]>();
  const edges: DependencyEdge[] = [];

  for (const f of analyzed) {
    adj.set(f.path, f.imports);
    for (const target of f.imports) {
      const targetFile = fileMap.get(target);
      if (targetFile) targetFile.inDegree += 1;
      edges.push({ from: f.path, to: target, isCycle: false });
    }
  }

  const circularCycles = detectCircularDependencies(
    analyzed.map((f) => f.path),
    adj
  );

  // Mark cycle edges
  const cycleEdgeSet = new Set<string>();
  for (const cycle of circularCycles) {
    for (let i = 0; i < cycle.length - 1; i++) {
      cycleEdgeSet.add(`${cycle[i]}->${cycle[i + 1]}`);
    }
  }
  for (const e of edges) {
    if (cycleEdgeSet.has(`${e.from}->${e.to}`)) {
      e.isCycle = true;
    }
  }

  // Language distribution
  const langTotals = new Map<string, { files: number; lines: number; bytes: number; color: string }>();
  let totalLines = 0;
  let totalBytes = 0;
  for (const f of analyzed) {
    totalLines += f.lines;
    totalBytes += f.bytes;
    const color = detectLanguage(f.path).color;
    const cur = langTotals.get(f.language) ?? { files: 0, lines: 0, bytes: 0, color };
    cur.files += 1;
    cur.lines += f.lines;
    cur.bytes += f.bytes;
    langTotals.set(f.language, cur);
  }

  const languages: LanguageStat[] = Array.from(langTotals.entries())
    .map(([language, v]) => ({
      language,
      files: v.files,
      lines: v.lines,
      bytes: v.bytes,
      percent: totalLines > 0 ? Math.round((v.lines / totalLines) * 1000) / 10 : 0,
      color: v.color,
    }))
    .sort((a, b) => b.lines - a.lines);

  const entryPoints = analyzed.filter((f) => f.isEntryPoint).map((f) => f.path);

  const orphanFiles = analyzed
    .filter(
      (f) =>
        f.inDegree === 0 &&
        !f.isEntryPoint &&
        !f.isTestFile &&
        !f.isConfigFile &&
        !['Markdown', 'JSON', 'YAML', 'TOML', 'HTML', 'CSS', 'SCSS', 'Docker', 'Make'].includes(f.language) &&
        f.routes.length === 0
    )
    .map((f) => f.path);

  const hubFiles = [...analyzed]
    .sort((a, b) => b.inDegree + b.outDegree - (a.inDegree + a.outDegree))
    .slice(0, 8)
    .map((f) => ({
      path: f.path,
      inDegree: f.inDegree,
      outDegree: f.outDegree,
      lines: f.lines,
    }));

  const routes = analyzed.flatMap((f) => f.routes);
  const findings = runStaticChecks(analyzed, circularCycles, orphanFiles);
  const fallbackFlows = buildFallbackFlows(analyzed, routes, entryPoints);

  const skippedTotal = Object.values(skippedReasons).reduce((s, n) => s + n, 0);

  return {
    files: analyzed.sort((a, b) => a.path.localeCompare(b.path)),
    edges,
    stats: {
      totalFilesScanned: rawFiles.length,
      analyzedFiles: analyzed.length,
      skippedFiles: skippedTotal,
      skippedReasons,
      totalLines,
      totalBytes,
      totalEdges: edges.length,
      circularCyclesCount: circularCycles.length,
      orphanFilesCount: orphanFiles.length,
      routeCount: routes.length,
      entryPointCount: entryPoints.length,
    },
    languages,
    manifest,
    entryPoints,
    hubFiles,
    circularCycles,
    orphanFiles,
    routes,
    findings,
    fallbackFlows,
  };
}
