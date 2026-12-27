export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type FindingCategory =
  | 'security'
  | 'architecture'
  | 'maintainability'
  | 'performance';

export type AuditSource = 'github' | 'zip' | 'sample';

export interface AnalyzedFile {
  path: string;
  folder: string;
  name: string;
  language: string;
  bytes: number;
  lines: number;
  imports: string[]; // resolved internal repo file paths
  externalImports: string[];
  exports: string[];
  routes: RouteEndpoint[];
  isEntryPoint: boolean;
  isTestFile: boolean;
  isConfigFile: boolean;
  inDegree: number;
  outDegree: number;
  content: string; // full text (up to display cap)
  summary?: string;
  responsibility?: string;
  layer?: string;
}

export interface RouteEndpoint {
  method: string;
  path: string;
  filePath: string;
  line: number;
}

export interface DependencyEdge {
  from: string;
  to: string;
  isCycle: boolean;
}

export interface LanguageStat {
  language: string;
  files: number;
  lines: number;
  bytes: number;
  percent: number;
  color: string;
}

export interface ManifestInfo {
  name?: string;
  description?: string;
  packageManager?: string;
  dependencies: string[];
  devDependencies: string[];
  scripts: Record<string, string>;
}

export interface AuditFinding {
  id: string;
  title: string;
  severity: Severity;
  category: FindingCategory;
  source: 'static' | 'ai';
  filePath?: string;
  line?: number;
  evidence: string;
  description: string;
  recommendation: string;
}

export interface ExecutionFlowStep {
  order: number;
  title: string;
  filePath: string;
  symbol?: string;
  explanation: string;
  actionType: 'entry' | 'route' | 'logic' | 'data' | 'render' | 'external';
}

export interface ExecutionFlow {
  id: string;
  title: string;
  category: string;
  summary: string;
  steps: ExecutionFlowStep[];
}

export interface ArchitectureLayer {
  name: string;
  description: string;
  files: string[];
}

export interface OnboardingStep {
  order: number;
  title: string;
  filePath: string;
  whyRead: string;
}

export interface StaticAuditStats {
  totalFilesScanned: number;
  analyzedFiles: number;
  skippedFiles: number;
  skippedReasons: Record<string, number>;
  totalLines: number;
  totalBytes: number;
  totalEdges: number;
  circularCyclesCount: number;
  orphanFilesCount: number;
  routeCount: number;
  entryPointCount: number;
}

export interface RepoAudit {
  id: string;
  repoName: string;
  owner?: string;
  repoUrl?: string;
  branch?: string;
  source: AuditSource;
  analyzedAt: string;
  executiveSummary: string;
  architectureStyle: string;
  techStack: string[];
  aiStatus: 'pending' | 'complete' | 'partial' | 'unavailable';
  aiError?: string;
  stats: StaticAuditStats;
  languages: LanguageStat[];
  manifest: ManifestInfo;
  entryPoints: string[];
  hubFiles: Array<{ path: string; inDegree: number; outDegree: number; lines: number }>;
  circularCycles: string[][];
  orphanFiles: string[];
  routes: RouteEndpoint[];
  layers: ArchitectureLayer[];
  onboardingSteps?: OnboardingStep[];
  flows: ExecutionFlow[];
  findings: AuditFinding[];
  suggestedQuestions: string[];
  files: AnalyzedFile[];
  edges: DependencyEdge[];
}

export interface QAMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citedFiles?: string[];
  timestamp: string;
  error?: boolean;
}
