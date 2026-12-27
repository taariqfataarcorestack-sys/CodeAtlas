import type { RepoAudit } from '../types/audit';

const STORAGE_KEY = 'codeatlas_audits_v1';
const MAX_STORED_AUDITS = 8;

export interface StoredAuditSummary {
  id: string;
  repoName: string;
  owner?: string;
  repoUrl?: string;
  branch?: string;
  source: RepoAudit['source'];
  analyzedAt: string;
  analyzedFiles: number;
  totalLines: number;
  findingsCount: number;
  aiStatus: RepoAudit['aiStatus'];
}

function compactAuditForStorage(audit: RepoAudit): RepoAudit {
  return {
    ...audit,
    files: audit.files.map((f) => ({
      ...f,
      content: f.content.length > 6000 ? `${f.content.slice(0, 6000)}\n\n// ... trimmed in local history` : f.content,
    })),
  };
}

export function loadSavedAudits(): RepoAudit[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RepoAudit[]) : [];
  } catch {
    return [];
  }
}

export function saveAuditLocally(audit: RepoAudit): RepoAudit[] {
  const existing = loadSavedAudits().filter((a) => a.id !== audit.id);
  const next = [audit, ...existing].slice(0, MAX_STORED_AUDITS);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Fallback: compact file contents and trim count if localStorage quota is tight
    try {
      const compacted = next.slice(0, 4).map(compactAuditForStorage);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compacted));
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }

  return next;
}

export function deleteSavedAudit(id: string): RepoAudit[] {
  const next = loadSavedAudits().filter((a) => a.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage failures
  }
  return next;
}
