import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFitTransform, computeLayeredGraphLayout } from './graphLayout';
import { analyzeTextFiles } from './staticAnalyzer';
import { SAMPLE_REPO_FILES } from './sampleRepo';

test('computeLayeredGraphLayout places all nodes without overlapping boxes', () => {
  const analysis = analyzeTextFiles(SAMPLE_REPO_FILES);
  const layout = computeLayeredGraphLayout(analysis.files, analysis.edges);

  assert.equal(layout.nodes.length, analysis.files.length);
  assert.ok(layout.layerCount >= 2);
  assert.ok(layout.width > 0 && layout.height > 0);

  // Verify no two nodes share overlapping rectangles
  for (let i = 0; i < layout.nodes.length; i++) {
    for (let j = i + 1; j < layout.nodes.length; j++) {
      const a = layout.nodes[i];
      const b = layout.nodes[j];
      const overlaps =
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y;
      assert.equal(overlaps, false, `Nodes ${a.id} and ${b.id} overlap`);
    }
  }
});

test('computeFitTransform keeps scale within safe viewport bounds', () => {
  const fit = computeFitTransform(1400, 900, 900, 600);
  assert.ok(fit.scale >= 0.28 && fit.scale <= 1.05);
  assert.ok(Number.isFinite(fit.x) && Number.isFinite(fit.y));
});
