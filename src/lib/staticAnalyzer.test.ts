import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGitHubRepoInput } from './githubUrl';
import { sanitizeArchivePath } from './archive';
import { analyzeTextFiles, detectCircularDependencies } from './staticAnalyzer';
import { SAMPLE_REPO_FILES } from './sampleRepo';

test('parseGitHubRepoInput accepts owner/repo and full https URLs', () => {
  const short = parseGitHubRepoInput('honojs/hono');
  assert.equal(short.ok, true);
  if (short.ok) {
    assert.equal(short.value.owner, 'honojs');
    assert.equal(short.value.repo, 'hono');
    assert.equal(short.value.canonicalUrl, 'https://github.com/honojs/hono');
  }

  const withTree = parseGitHubRepoInput('https://github.com/colinhacks/zod/tree/main/src');
  assert.equal(withTree.ok, true);
  if (withTree.ok) {
    assert.equal(withTree.value.owner, 'colinhacks');
    assert.equal(withTree.value.repo, 'zod');
    assert.equal(withTree.value.branch, 'main/src');
  }
});

test('parseGitHubRepoInput rejects non-GitHub hosts and invalid paths', () => {
  assert.equal(parseGitHubRepoInput('https://evil.example.com/a/b').ok, false);
  assert.equal(parseGitHubRepoInput('http://127.0.0.1:8080/a/b').ok, false);
  assert.equal(parseGitHubRepoInput('https://github.com/onlyowner').ok, false);
  assert.equal(parseGitHubRepoInput('').ok, false);
  assert.equal(parseGitHubRepoInput('owner/repo', '../../etc/passwd').ok, false);
});

test('sanitizeArchivePath prevents directory traversal and absolute paths', () => {
  assert.equal(sanitizeArchivePath('../secret.txt'), null);
  assert.equal(sanitizeArchivePath('/etc/passwd'), null);
  assert.equal(sanitizeArchivePath('repo/src/../secrets.env'), null);
  assert.equal(sanitizeArchivePath('repo/src/index.ts'), 'repo/src/index.ts');
});

test('detectCircularDependencies identifies exact cycles', () => {
  const adj = new Map<string, string[]>([
    ['a.ts', ['b.ts']],
    ['b.ts', ['c.ts']],
    ['c.ts', ['a.ts']],
    ['d.ts', []],
  ]);
  const cycles = detectCircularDependencies(['a.ts', 'b.ts', 'c.ts', 'd.ts'], adj);
  assert.equal(cycles.length, 1);
  assert.deepEqual(cycles[0], ['a.ts', 'b.ts', 'c.ts', 'a.ts']);
});

test('analyzeTextFiles extracts edges, cycles, routes, and security signals on sample repo', () => {
  const result = analyzeTextFiles(SAMPLE_REPO_FILES);
  assert.ok(result.stats.analyzedFiles >= 12);
  assert.ok(result.stats.totalEdges >= 10);
  assert.equal(result.stats.circularCyclesCount, 1);
  assert.ok(result.routes.length >= 4);
  assert.ok(result.entryPoints.includes('src/server.ts'));
  assert.ok(result.findings.some((f) => f.category === 'security' && f.filePath === 'src/utils/legacyNotes.ts'));
  assert.ok(result.findings.some((f) => f.category === 'architecture' && f.title.includes('Circular dependency')));
});
