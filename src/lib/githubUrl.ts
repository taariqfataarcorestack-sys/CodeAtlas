export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  branch?: string;
  canonicalUrl: string;
}

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const BRANCH_RE = /^[A-Za-z0-9._/-]{1,120}$/;

export function parseGitHubRepoInput(
  rawInput: string,
  optionalBranch?: string
): { ok: true; value: ParsedGitHubRepo } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a public GitHub URL or owner/repo.' };
  }

  let owner = '';
  let repo = '';
  let branchFromUrl: string | undefined;

  if (/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(trimmed)) {
    const parts = trimmed.split('/');
    owner = parts[0];
    repo = parts[1].replace(/\.git$/i, '');
  } else {
    let url: URL;
    const candidate = trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : trimmed.startsWith('github.com/')
        ? `https://${trimmed}`
        : '';

    if (!candidate) {
      return {
        ok: false,
        error: 'Use a github.com URL (e.g. https://github.com/owner/repo) or owner/repo format.',
      };
    }

    try {
      url = new URL(candidate);
    } catch {
      return { ok: false, error: 'That URL could not be parsed. Check for typos.' };
    }

    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      return { ok: false, error: 'Only https://github.com links are supported.' };
    }

    const host = url.hostname.toLowerCase();
    if (host !== 'github.com' && host !== 'www.github.com') {
      return {
        ok: false,
        error: 'Only public github.com repositories are allowed.',
      };
    }

    const segments = url.pathname.split('/').filter(Boolean);
    if (segments.length < 2) {
      return {
        ok: false,
        error: 'Include both owner and repository name (e.g. github.com/owner/repo).',
      };
    }

    owner = segments[0];
    repo = segments[1].replace(/\.git$/i, '');

    if (segments.length >= 4 && segments[2] === 'tree') {
      branchFromUrl = decodeURIComponent(segments.slice(3).join('/'));
    }
  }

  if (!OWNER_RE.test(owner)) {
    return { ok: false, error: 'Invalid GitHub owner name.' };
  }

  if (!REPO_RE.test(repo) || repo === '.' || repo === '..') {
    return { ok: false, error: 'Invalid GitHub repository name.' };
  }

  const branch = (optionalBranch?.trim() || branchFromUrl || '').trim() || undefined;
  if (branch) {
    if (!BRANCH_RE.test(branch) || branch.includes('..') || branch.startsWith('/')) {
      return { ok: false, error: 'Invalid branch or tag reference.' };
    }
  }

  return {
    ok: true,
    value: {
      owner,
      repo,
      branch,
      canonicalUrl: `https://github.com/${owner}/${repo}`,
    },
  };
}
