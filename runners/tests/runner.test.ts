import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { GradeReport } from '@bench/grader';
import { startFigmaCacheProxy } from '../src/cache-proxy.js';
import { exportSiteData } from '../src/export-site-data.js';
import { compressFigmaContext } from '../src/figma-compress.js';
import { buildBenchPrompt } from '../src/prompt-builder.js';
import { estimateCostUsd, extractFencedCode } from '../src/providers.js';

test('startFigmaCacheProxy caches GET /v1/files without leaking auth tokens and passes through 429', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'bench-proxy-test-'));
  let upstreamCount = 0;
  const upstream = createServer((req, res) => {
    upstreamCount += 1;
    if (req.url?.includes('rate-limit')) {
      res.writeHead(429, {
        'Content-Type': 'application/json',
        'Retry-After': '30',
        'X-Figma-Rate-Limit-Type': 'low',
      });
      res.end(JSON.stringify({ status: 429, err: 'Rate limit exceeded' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ name: 'MockFile', url: req.url }));
  });

  await new Promise<void>((resolve) => upstream.listen(0, '127.0.0.1', () => resolve()));
  const upAddr = upstream.address();
  assert(upAddr && typeof upAddr !== 'string');

  const proxy = await startFigmaCacheProxy({
    cacheDir: workDir,
    upstreamOrigin: `http://127.0.0.1:${upAddr.port}`,
  });

  try {
    // 1. First request -> MISS
    const res1 = await fetch(`${proxy.baseUrl}/v1/files/abc?depth=2`, {
      headers: { 'X-Figma-Token': 'secret-token-xyz' },
    });
    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get('x-bench-cache'), 'MISS');
    assert.equal(upstreamCount, 1);

    // 2. Identical request -> HIT (upstreamCount stays 1)
    const res2 = await fetch(`${proxy.baseUrl}/v1/files/abc?depth=2`);
    assert.equal(res2.status, 200);
    assert.equal(res2.headers.get('x-bench-cache'), 'HIT');
    assert.equal(upstreamCount, 1);
    assert.deepEqual(proxy.getStats(), { hits: 1, misses: 1 });

    // 3. Cached file must NOT persist X-Figma-Token secret
    const cachedFiles = readdirSync(workDir).filter((f) => f.endsWith('.json'));
    assert.equal(cachedFiles.length, 1);
    const cachedRaw = readFileSync(join(workDir, cachedFiles[0]!), 'utf8');
    assert.equal(cachedRaw.includes('secret-token-xyz'), false);

    // 4. 429 passes headers through and is NOT cached
    const res429 = await fetch(`${proxy.baseUrl}/v1/files/rate-limit`);
    assert.equal(res429.status, 429);
    assert.equal(res429.headers.get('retry-after'), '30');
    assert.equal(res429.headers.get('x-figma-rate-limit-type'), 'low');
    assert.equal(readdirSync(workDir).filter((f) => f.endsWith('.json')).length, 1);

    // 5. Disallowed methods and routes rejected with 403
    const resPost = await fetch(`${proxy.baseUrl}/v1/files/abc`, { method: 'POST' });
    assert.equal(resPost.status, 403);
    const resMe = await fetch(`${proxy.baseUrl}/v1/me`);
    assert.equal(resMe.status, 403);
  } finally {
    await proxy.close();
    upstream.close();
    rmSync(workDir, { recursive: true, force: true });
  }
});

test('compressFigmaContext strips hidden layers, vector subtrees, and reduces payload size', () => {
  const sampleFigma = {
    document: {
      id: '0:1',
      type: 'FRAME',
      name: 'Root',
      absoluteBoundingBox: { x: 0.12345, y: 0.98765, width: 1440.0001, height: 900.499 },
      fills: [{ type: 'SOLID', visible: true, color: { r: 1, g: 1, b: 1, a: 1 } }],
      children: [
        {
          id: '1:1',
          type: 'TEXT',
          visible: false,
          characters: 'Hidden layer',
        },
        {
          id: '1:2',
          type: 'VECTOR',
          name: 'ComplexIcon',
          absoluteBoundingBox: { x: 10, y: 10, width: 20, height: 20 },
          children: [{ id: '1:3', type: 'VECTOR', name: 'SubPath' }],
        },
        {
          id: '1:4',
          type: 'TEXT',
          name: 'Headline',
          characters: 'Pricing Plans',
          absoluteBoundingBox: { x: 24.44, y: 32.66, width: 200, height: 32 },
          style: { fontFamily: 'Inter', fontSize: 24, fontWeight: 700, lineHeightPx: 32 },
        },
      ],
    },
  };

  const result = compressFigmaContext(sampleFigma);
  assert.ok(result.stats.compressedChars < result.stats.rawChars);
  assert.ok(result.stats.reductionRatio > 0);
  const doc = result.compressed.document as Record<string, unknown>;
  const children = (doc.children ?? []) as Array<Record<string, unknown>>;
  assert.equal(children.length, 2);
  assert.equal(children.some((c) => c.id === '1:1'), false);
  const vectorNode = children.find((c) => c.id === '1:2');
  assert.equal(vectorNode?.children, undefined);
  assert.deepEqual(doc.fills, ['#ffffff']);
});

test('buildBenchPrompt builds stack-specific, ds-context-aware, and multi-round prompts', () => {
  const pReact = buildBenchPrompt({
    caseId: 'c01',
    caseName: 'Pricing Card',
    stack: 'react',
    inputMode: 'figma-compressed',
    dsContextMode: 'agents-md',
    round: 1,
    agentsDsMarkdown: '# Tokens\n- bg-surface',
    figmaPayload: '{"id":"0:1"}',
  });
  assert.match(pReact.systemPrompt, /Submission\.tsx/);
  assert.match(pReact.systemPrompt, /bg-surface/);
  assert.match(pReact.userPrompt, /\{"id":"0:1"\}/);

  const pVueRound2 = buildBenchPrompt({
    caseId: 'c01',
    caseName: 'Pricing Card',
    stack: 'vue',
    inputMode: 'screenshot',
    dsContextMode: 'none',
    round: 2,
    previousFeedbackMd: '- Fix hardcoded color',
    previousCode: '<template><div /></template>',
  });
  assert.match(pVueRound2.systemPrompt, /Submission\.vue/);
  assert.equal(pVueRound2.systemPrompt.includes('Project Design System Rules'), false);
  assert.match(pVueRound2.userPrompt, /Fix hardcoded color/);
  assert.match(pVueRound2.userPrompt, /<template><div \/><\/template>/);
});

test('estimateCostUsd and extractFencedCode compute expected pricing and code extraction', () => {
  const gptCost = estimateCostUsd('gpt-4.1', 500_000, 250_000);
  // 0.5 * 2.0 + 0.25 * 8.0 = 1.0 + 2.0 = 3.0
  assert.equal(gptCost, 3);

  const claudeCost = estimateCostUsd('claude-sonnet-4', 1_000_000, 100_000);
  // 1.0 * 3.0 + 0.1 * 15.0 = 4.5
  assert.equal(claudeCost, 4.5);

  assert.equal(estimateCostUsd('unknown-model', 1000, 1000), 0);

  const extracted = extractFencedCode('Here is the code:\n```tsx\nexport function Submission() { return null; }\n```\nDone.');
  assert.equal(extracted, 'export function Submission() { return null; }');
  assert.equal(extractFencedCode('  plain text  '), 'plain text');
});

test('exportSiteData aggregates paired react/vue summaries, computes parity deltas, and copies assets', () => {
  const workDir = mkdtempSync(join(tmpdir(), 'bench-export-test-'));
  const casesDir = join(workDir, 'cases');
  const resultsDir = join(workDir, 'results');
  const outDir = join(workDir, 'site-data');

  try {
    // Fixture case c01
    const c01RefDir = join(casesDir, 'c01/references');
    mkdirSync(c01RefDir, { recursive: true });
    writeFileSync(join(casesDir, 'c01/case.json'), JSON.stringify({
      id: 'c01',
      slug: 'pricing',
      name: 'Pricing',
      category: 'tokens-components',
      seed3: true,
      darkMode: true,
      viewports: [{ name: 'desktop', width: 1440, height: 900 }],
    }));
    writeFileSync(join(casesDir, 'c01/expected-spec.json'), JSON.stringify({
      components: [{ canonicalName: 'UiButton', minCount: 1 }],
    }));
    writeFileSync(join(c01RefDir, 'desktop-light.png'), Buffer.from([137, 80, 78, 71]));

    const makeReport = (stack: 'react' | 'vue', total: number, mergeReady: boolean): GradeReport => ({
      meta: { graderVersion: '0.1.0', dockerDigest: 'test', stack, caseId: 'c01', timestamp: '2026-01-01T00:00:00Z', durationMs: 120 },
      gate: { passed: true, status: 'PASSED', diagnostics: [], blockedExternalRequests: [] },
      scores: {
        total,
        d1: 95,
        d1Breakdown: { componentReuse: 100, tokenCompliance: 95, layoutHygiene: 90 },
        d2: 90,
        d3: 98,
        d4: 100,
        d4Breakdown: { viewportSafety: 100, dynamicStress: 100, darkMode: 100 },
        mergeReady,
      },
      d1Violations: [],
      d1DynamicUnresolvedCount: 0,
      d2Summary: { matchedCount: 4, unmatchedFigmaCount: 0, unmatchedDomCount: 0, matches: [], unmatchedFigma: [], unmatchedDom: [] },
      d3Metrics: [{ viewport: 'desktop', rawSsim: 0.99, blankBaselineSsim: 0.35, normSsim: 0.985, pixelDiffRatio: 0.01, heightDeltaPx: 0, score: 98 }],
      d4Results: {
        viewports: [{ width: 1440, horizontalOverflowPx: 0, textCollisions: 0, score: 100 }],
        overflowFixture: { textCollisions: 0, horizontalOverflowPx: 0, silentClipCount: 0, score: 100 },
        emptyFixture: { runtimeErrors: 0, rawPlaceholderTokens: [], score: 100 },
        darkMode: {
          rootLuminanceBefore: 0.95,
          rootLuminanceAfter: 0.14,
          luminanceDropped: true,
          contrastFailures: [],
          totalTextChecked: 4,
          score: 100,
        },
      },
      artifacts: {},
    });

    for (const [stack, total, mr] of [['react', 96.2, true], ['vue', 95.4, true]] as const) {
      const rDir = join(resultsDir, 'gold-reference', stack, 'c01');
      mkdirSync(rDir, { recursive: true });
      writeFileSync(join(rDir, 'summary.json'), JSON.stringify({
        runId: `gold-reference--${stack}`,
        label: 'Gold Reference',
        kind: 'synthetic-baseline',
        stack,
        caseId: 'c01',
        inputMode: 'figma-json',
        dsContext: 'agents-md',
        round: 1,
        tokensIn: 0,
        tokensOut: 0,
        costUsd: 0,
        report: makeReport(stack, total, mr),
      }));
      writeFileSync(join(rDir, 'feedback.md'), '# Grade Feedback');
      writeFileSync(join(rDir, 'actual-desktop.png'), Buffer.from([137, 80, 78, 71]));
      writeFileSync(join(rDir, 'diff-desktop.png'), Buffer.from([137, 80, 78, 71]));
    }

    const exported = exportSiteData({ resultsDir, casesDir, outDir });
    assert.equal(exported.cases.length, 1);
    assert.equal(exported.runs.length, 2);
    assert.equal(exported.runs[0]?.mergeReadyRate, 100);
    assert.equal(exported.parity.length, 1);
    assert.equal(exported.parity[0]?.avgAbsDelta, 0.8);
    assert.equal(exported.parity[0]?.maxDeltaCaseId, 'c01');
    assert.ok(existsSync(join(outDir, 'leaderboard.json')));
    assert.ok(existsSync(join(outDir, 'references/c01/desktop-light.png')));
    assert.ok(existsSync(join(outDir, 'artifacts/gold-reference--react/c01/actual-desktop.png')));
    assert.ok(existsSync(join(outDir, 'artifacts/gold-reference--vue/c01/diff-desktop.png')));
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
});
