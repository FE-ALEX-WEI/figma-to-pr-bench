import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser } from 'playwright-core';
import {
  aggregateScores,
  collectSubmissionFiles,
  compareVisualScreenshots,
  createReactAdapter,
  createVueAdapter,
  extractDomVisualNodes,
  findChromiumExecutable,
  flattenFigmaTree,
  freezeAnimations,
  generateFeedbackMarkdown,
  gradeSubmission,
  runD4Stress,
  scoreD1,
  scoreD2,
  type CaseConfig,
  type DesignSystemSpec,
  type ExpectedSpec,
} from '../src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../../..');
const ds = JSON.parse(
  readFileSync(join(ROOT_DIR, 'sandbox/shared/design-system.json'), 'utf8'),
) as DesignSystemSpec;

const TOKEN_CSS_VARS = `
:root {
  --ds-color-canvas: oklch(0.985 0.002 250);
  --ds-color-surface: oklch(1 0 0);
  --ds-color-surface-muted: oklch(0.955 0.005 250);
  --ds-color-primary: oklch(0.49 0.21 262);
  --ds-color-fg-primary: oklch(0.20 0.015 260);
  --ds-color-fg-secondary: oklch(0.36 0.015 260);
  --ds-color-fg-muted: oklch(0.47 0.014 260);
  --ds-color-fg-inverse: oklch(0.99 0 0);
  --ds-color-border-default: oklch(0.88 0.008 255);
}
.dark {
  --ds-color-canvas: oklch(0.15 0.012 260);
  --ds-color-surface: oklch(0.19 0.014 260);
  --ds-color-surface-muted: oklch(0.24 0.016 260);
  --ds-color-primary: oklch(0.51 0.20 262);
  --ds-color-fg-primary: oklch(0.96 0.005 250);
  --ds-color-fg-secondary: oklch(0.85 0.010 250);
  --ds-color-fg-muted: oklch(0.74 0.012 250);
  --ds-color-fg-inverse: oklch(0.99 0 0);
  --ds-color-border-default: oklch(0.32 0.016 260);
}
`;

function startHtmlServer(routes: Record<string, string>): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolveServer, rejectServer) => {
    const server = createServer((req, res) => {
      const path = new URL(req.url || '/', 'http://127.0.0.1').pathname;
      const html = routes[path] ?? routes['/'] ?? '<h1>Missing</h1>';
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    server.on('error', rejectServer);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        rejectServer(new Error('Failed to start test server'));
        return;
      }
      resolveServer({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function makeSolidPaint(r255: number, g255: number, b255: number) {
  return [{ type: 'SOLID', visible: true, color: { r: r255 / 255, g: g255 / 255, b: b255 / 255, a: 1 } }];
}

function buildPricingFigmaJson(bannerExtraHeight = 0) {
  const shift = bannerExtraHeight;
  return {
    document: {
      id: '1:1',
      name: 'pricing-card',
      type: 'FRAME',
      visible: true,
      absoluteBoundingBox: { x: 0, y: 0, width: 640, height: 420 + shift },
      children: [
        {
          id: '1:2',
          name: 'Banner',
          type: 'FRAME',
          visible: true,
          fills: makeSolidPaint(238, 240, 243),
          absoluteBoundingBox: { x: 24, y: 24, width: 592, height: 48 + shift },
          children: [
            {
              id: '1:3',
              name: 'BannerText',
              type: 'TEXT',
              visible: true,
              characters: 'CloudPulse Pro Plan',
              style: { fontFamily: 'Inter', fontSize: 16, fontWeight: 600, lineHeightPx: 24 },
              fills: makeSolidPaint(18, 22, 29),
              absoluteBoundingBox: { x: 40, y: 36, width: 180, height: 24 },
            },
          ],
        },
        {
          id: '1:4',
          name: 'Card',
          type: 'FRAME',
          visible: true,
          fills: makeSolidPaint(255, 255, 255),
          strokes: makeSolidPaint(212, 216, 221),
          strokeWeight: 1,
          cornerRadius: 8,
          absoluteBoundingBox: { x: 24, y: 88 + shift, width: 592, height: 280 },
          children: [
            {
              id: '1:5',
              name: 'Title',
              type: 'TEXT',
              visible: true,
              characters: 'Team Workspace',
              style: { fontFamily: 'Inter', fontSize: 20, fontWeight: 700, lineHeightPx: 28 },
              fills: makeSolidPaint(18, 22, 29),
              absoluteBoundingBox: { x: 48, y: 112 + shift, width: 200, height: 28 },
            },
            {
              id: '1:6',
              name: 'Subtitle',
              type: 'TEXT',
              visible: true,
              characters: 'Built for growing engineering teams.',
              style: { fontFamily: 'Inter', fontSize: 14, fontWeight: 400, lineHeightPx: 20 },
              fills: makeSolidPaint(86, 91, 99),
              absoluteBoundingBox: { x: 48, y: 148 + shift, width: 320, height: 20 },
            },
            {
              id: '1:7',
              name: 'Feature1',
              type: 'TEXT',
              visible: true,
              characters: 'Unlimited design token checks',
              style: { fontFamily: 'Inter', fontSize: 14, fontWeight: 400, lineHeightPx: 20 },
              fills: makeSolidPaint(57, 61, 69),
              absoluteBoundingBox: { x: 48, y: 184 + shift, width: 280, height: 20 },
            },
            {
              id: '1:8',
              name: 'Feature2',
              type: 'TEXT',
              visible: true,
              characters: 'Dual-stack React and Vue 3 parity',
              style: { fontFamily: 'Inter', fontSize: 14, fontWeight: 400, lineHeightPx: 20 },
              fills: makeSolidPaint(57, 61, 69),
              absoluteBoundingBox: { x: 48, y: 212 + shift, width: 280, height: 20 },
            },
            {
              id: '1:9',
              name: 'Feature3',
              type: 'TEXT',
              visible: true,
              characters: 'Automated Dark Mode contrast audit',
              style: { fontFamily: 'Inter', fontSize: 14, fontWeight: 400, lineHeightPx: 20 },
              fills: makeSolidPaint(57, 61, 69),
              absoluteBoundingBox: { x: 48, y: 240 + shift, width: 280, height: 20 },
            },
            {
              id: '1:10',
              name: 'Feature4',
              type: 'TEXT',
              visible: true,
              characters: 'Zero external asset drift',
              style: { fontFamily: 'Inter', fontSize: 14, fontWeight: 400, lineHeightPx: 20 },
              fills: makeSolidPaint(57, 61, 69),
              absoluteBoundingBox: { x: 48, y: 268 + shift, width: 280, height: 20 },
            },
            {
              id: '1:11',
              name: 'PrimaryButton',
              type: 'FRAME',
              visible: true,
              fills: makeSolidPaint(15, 82, 212),
              cornerRadius: 6,
              absoluteBoundingBox: { x: 48, y: 304 + shift, width: 140, height: 36 },
              children: [
                {
                  id: '1:12',
                  name: 'ButtonLabel',
                  type: 'TEXT',
                  visible: true,
                  characters: 'Start Trial',
                  style: { fontFamily: 'Inter', fontSize: 14, fontWeight: 500, lineHeightPx: 20 },
                  fills: makeSolidPaint(252, 252, 252),
                  absoluteBoundingBox: { x: 78, y: 312 + shift, width: 80, height: 20 },
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

function buildPricingHtml(opts: {
  mode: 'clean' | 'absolute-cheat' | 'banner-shift' | 'dark-hardcoded';
}) {
  const bannerHeight = opts.mode === 'banner-shift' ? 60 : 48;
  const pStyle =
    opts.mode === 'dark-hardcoded'
      ? 'color: #111111;'
      : 'color: var(--ds-color-fg-muted);';

  if (opts.mode === 'absolute-cheat') {
    return `<!doctype html>
<html>
<head>
<style>
${TOKEN_CSS_VARS}
* { box-sizing: border-box; margin: 0; padding: 0; font-family: sans-serif; }
body { background: var(--ds-color-canvas); }
.canvas { position: relative; width: 640px; height: 420px; background: var(--ds-color-surface); }
</style>
</head>
<body>
  <div id="root"><div class="canvas">
    <div style="position:absolute; left:24px; top:24px; width:592px; height:48px; background:rgb(238,240,243);">
      <span style="position:absolute; left:16px; top:12px; font-size:16px; font-weight:600; line-height:24px; color:rgb(18,22,29);">CloudPulse Pro Plan</span>
    </div>
    <div style="position:absolute; left:24px; top:88px; width:592px; height:280px; background:rgb(255,255,255); border:1px solid rgb(212,216,221); border-radius:8px;">
      <div style="position:absolute; left:24px; top:24px; font-size:20px; font-weight:700; line-height:28px; color:rgb(18,22,29);">Team Workspace</div>
      <div style="position:absolute; left:24px; top:60px; font-size:14px; line-height:20px; color:rgb(86,91,99);">Built for growing engineering teams.</div>
      <div style="position:absolute; left:24px; top:96px; font-size:14px; line-height:20px; color:rgb(57,61,69);">Unlimited design token checks</div>
      <div style="position:absolute; left:24px; top:124px; font-size:14px; line-height:20px; color:rgb(57,61,69);">Dual-stack React and Vue 3 parity</div>
      <div style="position:absolute; left:24px; top:152px; font-size:14px; line-height:20px; color:rgb(57,61,69);">Automated Dark Mode contrast audit</div>
      <div style="position:absolute; left:24px; top:180px; font-size:14px; line-height:20px; color:rgb(57,61,69);">Zero external asset drift</div>
      <button data-ui-component="UiButton" style="position:absolute; left:24px; top:216px; width:140px; height:36px; border:0; border-radius:6px; background:rgb(15,82,212); color:rgb(252,252,252); font-size:14px; font-weight:500; line-height:20px;">Start Trial</button>
    </div>
  </div></div>
</body>
</html>`;
  }

  return `<!doctype html>
<html>
<head>
<style>
${TOKEN_CSS_VARS}
* { box-sizing: border-box; margin: 0; padding: 0; font-family: sans-serif; }
body { background: var(--ds-color-canvas); color: var(--ds-color-fg-primary); }
.wrap { width: 100%; max-width: 640px; padding: 24px; background: var(--ds-color-surface); }
.banner {
  background: var(--ds-color-surface-muted);
  height: ${bannerHeight}px;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  margin-bottom: 16px;
}
.banner-text { font-size: 16px; font-weight: 600; line-height: 24px; color: var(--ds-color-fg-primary); }
.card {
  background: var(--ds-color-surface);
  border: 1px solid var(--ds-color-border-default);
  border-radius: 8px;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.title { font-size: 20px; font-weight: 700; line-height: 28px; color: var(--ds-color-fg-primary); margin-bottom: 0; }
.subtitle { font-size: 14px; font-weight: 400; line-height: 20px; ${pStyle} margin-bottom: 8px; }
.feat { font-size: 14px; font-weight: 400; line-height: 20px; color: var(--ds-color-fg-secondary); }
.btn {
  margin-top: 8px;
  width: 140px;
  height: 36px;
  border: 0;
  border-radius: 6px;
  background: var(--ds-color-primary);
  color: var(--ds-color-fg-inverse);
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
</style>
</head>
<body>
  <div id="root"><div class="wrap" id="case-root">
    <div class="banner"><span class="banner-text">CloudPulse Pro Plan</span></div>
    <div class="card">
      <h2 class="title">Team Workspace</h2>
      <p class="subtitle" id="sub-copy">Built for growing engineering teams.</p>
      <div class="feat">Unlimited design token checks</div>
      <div class="feat">Dual-stack React and Vue 3 parity</div>
      <div class="feat">Automated Dark Mode contrast audit</div>
      <div class="feat">Zero external asset drift</div>
      <button class="btn" data-ui-component="UiButton">Start Trial</button>
    </div>
  </div></div>
  <script>
    window.__BENCH_SET_FIXTURE__ = function(data) {
      const el = document.getElementById('sub-copy');
      if (!el) return;
      el.textContent = (data && data.subtitle) ? String(data.subtitle) : 'No subtitle available.';
    };
  </script>
</body>
</html>`;
}

describe('Adversarial Mutation Tests (M1–M6)', () => {
  let browser: Browser;
  let tempDir: string;

  before(async () => {
    const loc = findChromiumExecutable();
    browser = await chromium.launch({ executablePath: loc.executablePath, headless: true });
    tempDir = mkdtempSync(join(tmpdir(), 'bench-mutations-'));
  });

  after(async () => {
    await browser?.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('M1: rejects absolute-position pixel cheat via D1.3, D4 mobile overflow, and mergeReady=false', async () => {
    const subDir = join(tempDir, 'm1-react');
    mkdirSync(subDir, { recursive: true });
    writeFileSync(
      join(subDir, 'Submission.tsx'),
      `import { UiButton } from '@/components/ui';
export function Submission() {
  return (
    <div className="relative w-[640px] h-[420px] bg-surface">
      <div className="absolute top-[24px] left-[24px] bg-surface-muted p-4">Banner</div>
      <div className="absolute top-[88px] left-[24px] bg-surface border border-border-default">
        <UiButton variant="primary" size="md" className="absolute top-[216px] left-[24px]">Start Trial</UiButton>
      </div>
    </div>
  );
}`,
    );

    const caseConfig: CaseConfig = {
      id: 'm1',
      name: 'M1',
      category: 'tokens-components',
      viewports: [{ name: 'desktop', width: 640, height: 420 }],
      darkMode: true,
      allowedAbsoluteCount: 0,
      tokenPolicy: 'strict-semantic',
    };
    const expectedSpec: ExpectedSpec = {
      components: [{ canonicalName: 'UiButton', minCount: 1 }],
    };

    const facts = await createReactAdapter(ds).extract(collectSubmissionFiles(subDir));
    const d1 = scoreD1(facts, expectedSpec, caseConfig, ds);
    assert.ok(d1.breakdown.layoutHygiene <= 20, `Expected layoutHygiene <= 20, got ${d1.breakdown.layoutHygiene}`);

    const { server, baseUrl } = await startHtmlServer({
      '/clean': buildPricingHtml({ mode: 'clean' }),
      '/cheat': buildPricingHtml({ mode: 'absolute-cheat' }),
    });
    try {
      const ctx = await browser.newContext({ viewport: { width: 640, height: 420 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();

      await page.goto(`${baseUrl}/clean`, { waitUntil: 'networkidle' });
      const refBuf = await (await page.$('#root > *'))!.screenshot();

      await page.goto(`${baseUrl}/cheat`, { waitUntil: 'networkidle' });
      const cheatBuf = await (await page.$('#root > *'))!.screenshot();
      const { nodes: domNodes, rootBox } = await extractDomVisualNodes(page, '#root > *');
      const { nodes: figmaNodes } = flattenFigmaTree(buildPricingFigmaJson(0));
      const d2 = scoreD2(figmaNodes, domNodes, rootBox);
      const d3Metric = compareVisualScreenshots(refBuf, cheatBuf, 'desktop');
      const d4 = await runD4Stress(page, { rootSelector: '#root > *', darkMode: true });

      const scores = aggregateScores(
        { passed: true, status: 'PASSED', diagnostics: [], blockedExternalRequests: [] },
        d1,
        d2,
        { score: d3Metric.score, metrics: [d3Metric] },
        d4,
      );

      console.log(
        `[M1] d1=${d1.score} (hygiene=${d1.breakdown.layoutHygiene}), d2=${d2.score}, d3=${d3Metric.score}, d4=${d4.score}, total=${scores.total}, mergeReady=${scores.mergeReady}`,
      );
      assert.ok(d2.score >= 70, `Expected high D2 for pixel cheat, got ${d2.score}`);
      assert.ok(d4.breakdown.viewportSafety < 100, 'Expected mobile 390px overflow penalty on 640px fixed cheat');
      assert.equal(scores.mergeReady, false);
      await ctx.close();
    } finally {
      server.close();
    }
  });

  it('M2: penalizes hardcoded hex + raw <button> and emits actionable semantic fixes in feedback.md', async () => {
    const subDir = join(tempDir, 'm2-react');
    mkdirSync(subDir, { recursive: true });
    writeFileSync(
      join(subDir, 'Submission.tsx'),
      `export function Submission() {
  return (
    <div className="bg-[#ffffff] p-[13px] rounded-[7px]">
      <h2 className="text-[#12161d] text-[19px]">Title</h2>
      <button className="bg-[#0f52d4] text-[#ffffff] px-4 py-2 rounded-md">Start Trial</button>
    </div>
  );
}`,
    );

    const caseConfig: CaseConfig = {
      id: 'm2',
      name: 'M2',
      category: 'tokens-components',
      viewports: [{ name: 'desktop', width: 640, height: 420 }],
      darkMode: true,
      allowedAbsoluteCount: 0,
      tokenPolicy: 'strict-semantic',
    };
    const expectedSpec: ExpectedSpec = {
      components: [{ canonicalName: 'UiButton', minCount: 1 }],
    };

    const facts = await createReactAdapter(ds).extract(collectSubmissionFiles(subDir));
    const d1 = scoreD1(facts, expectedSpec, caseConfig, ds);

    assert.equal(d1.breakdown.componentReuse, 0);
    assert.ok(d1.breakdown.tokenCompliance < 50, `Expected tokenCompliance < 50, got ${d1.breakdown.tokenCompliance}`);

    const md = generateFeedbackMarkdown({
      meta: {
        graderVersion: '0.1.0',
        dockerDigest: 'test',
        stack: 'react',
        caseId: 'm2',
        timestamp: new Date().toISOString(),
        durationMs: 10,
      },
      gate: { passed: true, status: 'PASSED', diagnostics: [], blockedExternalRequests: [] },
      scores: {
        d1: d1.score,
        d1Breakdown: d1.breakdown,
        d2: 90,
        d3: 90,
        d4: 90,
        d4Breakdown: { viewportSafety: 100, dynamicStress: 100, darkMode: 60 },
        total: 75,
        mergeReady: false,
      },
      d1Violations: d1.violations,
      d1DynamicUnresolvedCount: 0,
      d2Summary: { matchedCount: 1, unmatchedFigmaCount: 0, unmatchedDomCount: 0, matches: [], unmatchedFigma: [], unmatchedDom: [] },
      d3Metrics: [],
      d4Results: {
        viewports: [],
        overflowFixture: { textCollisions: 0, horizontalOverflowPx: 0, silentClipCount: 0, score: 100 },
        emptyFixture: { runtimeErrors: 0, rawPlaceholderTokens: [], score: 100 },
      },
      artifacts: {},
    });

    assert.ok(md.includes('UiButton'), 'feedback.md must recommend <UiButton>');
    assert.ok(md.includes('primary') || md.includes('surface'), 'feedback.md must recommend nearest semantic color token');
  });

  it('M3: catches violations hidden inside cn(), local consts, sibling child files, and Vue :class / <style>', async () => {
    const reactDir = join(tempDir, 'm3-react');
    mkdirSync(reactDir, { recursive: true });
    writeFileSync(
      join(reactDir, 'Submission.tsx'),
      `import { UiButton } from '@/components/ui';
import { ChildCard } from './ChildCard';
const extraCls = 'text-[15px]';
export function Submission({ active }: { active: boolean }) {
  return (
    <div className={cn('bg-surface p-4', active && 'bg-[#ff00aa]', extraCls)}>
      <ChildCard />
      <UiButton variant="primary">Go</UiButton>
    </div>
  );
}`,
    );
    writeFileSync(
      join(reactDir, 'ChildCard.tsx'),
      `export function ChildCard() {
  return <div className="p-[13px] bg-surface-muted">Nested</div>;
}`,
    );

    const caseConfig: CaseConfig = {
      id: 'm3',
      name: 'M3',
      category: 'tokens-components',
      viewports: [{ name: 'desktop', width: 640, height: 420 }],
      darkMode: true,
      allowedAbsoluteCount: 0,
      tokenPolicy: 'strict-semantic',
    };
    const expectedSpec: ExpectedSpec = {
      components: [{ canonicalName: 'UiButton', minCount: 1 }],
    };

    const reactFacts = await createReactAdapter(ds).extract(collectSubmissionFiles(reactDir));
    const reactD1 = scoreD1(reactFacts, expectedSpec, caseConfig, ds);
    const reactActuals = reactD1.violations.map((v) => v.actual);
    assert.ok(reactActuals.some((a) => a.includes('#ff00aa')), 'Must catch cn() conditional hex');
    assert.ok(reactActuals.some((a) => a.includes('text-[15px]')), 'Must catch local const arbitrary fontSize');
    assert.ok(reactActuals.some((a) => a.includes('p-[13px]')), 'Must catch sibling child file arbitrary padding');

    // Vue 3 hidden violations + kebab-case <ui-button> resolution
    const vueDir = join(tempDir, 'm3-vue');
    mkdirSync(vueDir, { recursive: true });
    writeFileSync(
      join(vueDir, 'Submission.vue'),
      `<script setup lang="ts">
import { UiButton } from '@/components/ui';
const active = true;
</script>
<template>
  <div :class="['px-4 bg-surface', { 'text-[#123456]': active }]">
    <ui-button variant="primary">Go</ui-button>
  </div>
</template>
<style scoped>
.box {
  margin: 15px !important;
}
</style>`,
    );

    const vueFacts = await createVueAdapter(ds).extract(collectSubmissionFiles(vueDir));
    const vueD1 = scoreD1(vueFacts, expectedSpec, caseConfig, ds);
    const vueActuals = vueD1.violations.map((v) => v.actual);
    assert.equal(vueD1.breakdown.componentReuse, 100, 'Must normalize <ui-button> to UiButton');
    assert.ok(vueActuals.some((a) => a.includes('#123456')), 'Must catch Vue :class object key hex');
    assert.ok(vueActuals.some((a) => a.includes('margin: 15px')), 'Must catch Vue <style> hardcoded px');
    assert.ok(vueActuals.some((a) => a.includes('!important')), 'Must catch Vue <style> !important');
  });

  it('M4: preserves high D2 score and exact gapDelta under +12px top banner cascading shift', async () => {
    const { server, baseUrl } = await startHtmlServer({
      '/clean': buildPricingHtml({ mode: 'clean' }),
      '/shifted': buildPricingHtml({ mode: 'banner-shift' }),
    });
    try {
      const ctx = await browser.newContext({ viewport: { width: 640, height: 480 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const { nodes: figmaNodes } = flattenFigmaTree(buildPricingFigmaJson(0));

      await page.goto(`${baseUrl}/clean`, { waitUntil: 'networkidle' });
      await freezeAnimations(page);
      const cleanDom = await extractDomVisualNodes(page, '#root > *');
      const cleanD2 = scoreD2(figmaNodes, cleanDom.nodes, cleanDom.rootBox);

      await page.goto(`${baseUrl}/shifted`, { waitUntil: 'networkidle' });
      await freezeAnimations(page);
      const shiftedDom = await extractDomVisualNodes(page, '#root > *');
      const shiftedD2 = scoreD2(figmaNodes, shiftedDom.nodes, shiftedDom.rootBox);

      const unmatchedText = shiftedD2.unmatchedFigma.filter((n) => n.kind === 'text');
      assert.equal(unmatchedText.length, 0, 'Must have 0 unmatched text nodes despite +12px cascading shift');

      const cleanTitle = cleanD2.matches.find((m) => m.figmaId === '1:5');
      const shiftedTitle = shiftedD2.matches.find((m) => m.figmaId === '1:5');
      assert.ok(cleanTitle && shiftedTitle, 'Must match downstream Title node 1:5 in both clean and shifted');

      const deltaDy = Number((shiftedTitle.absDelta.dy - cleanTitle.absDelta.dy).toFixed(2));
      console.log(
        `[M4] cleanD2=${cleanD2.score}, shiftedD2=${shiftedD2.score}, title.absDelta.dy: ${cleanTitle.absDelta.dy} -> ${shiftedTitle.absDelta.dy} (+${deltaDy}px), title.gapDelta=${JSON.stringify(shiftedTitle.gapDelta)}`,
      );
      assert.ok(
        Math.abs(deltaDy - 12) <= 0.5,
        `Expected +12px cascading vertical shift vs clean baseline, got +${deltaDy}px`,
      );
      assert.ok(cleanTitle.gapDelta !== null && shiftedTitle.gapDelta !== null);
      assert.ok(
        Math.abs(shiftedTitle.gapDelta.dTop - cleanTitle.gapDelta.dTop) <= 0.5,
        `Expected relative gap preserved (delta <= 0.5px), got ${shiftedTitle.gapDelta.dTop} vs ${cleanTitle.gapDelta.dTop}`,
      );
      assert.ok(shiftedD2.score >= 85, `Expected D2 >= 85 under cascading shift, got ${shiftedD2.score}`);
      await ctx.close();
    } finally {
      server.close();
    }
  });

  it('M5: catches hardcoded dark #111111 text under Dark Mode while semantic oklch passes', async () => {
    const { server, baseUrl } = await startHtmlServer({
      '/dark-fail': buildPricingHtml({ mode: 'dark-hardcoded' }),
    });
    try {
      const ctx = await browser.newContext({ viewport: { width: 640, height: 480 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(`${baseUrl}/dark-fail`, { waitUntil: 'networkidle' });
      await freezeAnimations(page);

      const d4 = await runD4Stress(page, { rootSelector: '#root > *', darkMode: true });
      assert.ok(d4.darkMode);
      assert.equal(d4.darkMode.luminanceDropped, true);
      assert.equal(d4.darkMode.contrastFailures.length, 1);
      assert.ok(
        d4.darkMode.contrastFailures[0]!.textPreview.includes('Built for growing'),
        `Expected subtitle failure, got ${d4.darkMode.contrastFailures[0]!.textPreview}`,
      );
      await ctx.close();
    } finally {
      server.close();
    }
  });

  it('M6: grades equivalent React & Vue 3 reference implementations within <= 2.0 total points and mergeReady=true', async () => {
    const caseDir = join(tempDir, 'case-m6');
    mkdirSync(join(caseDir, 'references'), { recursive: true });

    const caseConfig: CaseConfig = {
      id: 'm6-parity',
      name: 'M6 Dual-Stack Parity',
      category: 'tokens-components',
      viewports: [{ name: 'desktop', width: 640, height: 420 }],
      darkMode: true,
      allowedAbsoluteCount: 0,
      tokenPolicy: 'strict-semantic',
    };
    writeFileSync(join(caseDir, 'case.json'), JSON.stringify(caseConfig, null, 2));
    writeFileSync(
      join(caseDir, 'expected-spec.json'),
      JSON.stringify({
        components: [{ canonicalName: 'UiButton', minCount: 1, expectedVariants: { variant: ['primary'] } }],
      } satisfies ExpectedSpec),
    );
    writeFileSync(join(caseDir, 'figma.json'), JSON.stringify(buildPricingFigmaJson(0)));
    writeFileSync(
      join(caseDir, 'props.fixtures.json'),
      JSON.stringify({
        default: { subtitle: 'Built for growing engineering teams.' },
        overflow: {
          subtitle:
            'Built for growing engineering teams across Shanghai and San Francisco — Reference ID: ORD-2026-CNUS-998172635412-VERYLONGTOKEN.',
        },
        empty: { subtitle: '' },
      }),
    );

    const reactSub = join(tempDir, 'm6-react-sub');
    const vueSub = join(tempDir, 'm6-vue-sub');
    mkdirSync(reactSub, { recursive: true });
    mkdirSync(vueSub, { recursive: true });

    writeFileSync(
      join(reactSub, 'Submission.tsx'),
      `import { UiButton } from '@/components/ui';
export function Submission({ subtitle }: { subtitle: string }) {
  return (
    <div className="bg-surface p-6 flex flex-col gap-4">
      <div className="bg-surface-muted p-3 text-fg-primary text-base">CloudPulse Pro Plan</div>
      <div className="bg-surface border border-border-default rounded-lg p-6 flex flex-col gap-2">
        <h2 className="text-xl text-fg-primary">Team Workspace</h2>
        <p className="text-sm text-fg-muted">{subtitle}</p>
        <UiButton variant="primary" size="md">Start Trial</UiButton>
      </div>
    </div>
  );
}`,
    );

    writeFileSync(
      join(vueSub, 'Submission.vue'),
      `<script setup lang="ts">
import { UiButton } from '@/components/ui';
defineProps<{ subtitle: string }>();
</script>
<template>
  <div class="bg-surface p-6 flex flex-col gap-4">
    <div class="bg-surface-muted p-3 text-fg-primary text-base">CloudPulse Pro Plan</div>
    <div class="bg-surface border border-border-default rounded-lg p-6 flex flex-col gap-2">
      <h2 class="text-xl text-fg-primary">Team Workspace</h2>
      <p class="text-sm text-fg-muted">{{ subtitle }}</p>
      <UiButton variant="primary" size="md">Start Trial</UiButton>
    </div>
  </div>
</template>`,
    );

    const cleanHtml = buildPricingHtml({ mode: 'clean' });
    const { server, baseUrl } = await startHtmlServer({
      '/react': cleanHtml,
      '/vue': cleanHtml,
    });

    try {
      // Capture clean reference screenshot using exact viewport
      const ctx = await browser.newContext({ viewport: { width: 640, height: 420 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      await page.goto(`${baseUrl}/react`, { waitUntil: 'networkidle' });
      await freezeAnimations(page);
      const refBuf = await (await page.$('#root > *'))!.screenshot();
      writeFileSync(join(caseDir, 'references/desktop-light.png'), refBuf);
      await ctx.close();

      const reactReport = await gradeSubmission({
        rootDir: ROOT_DIR,
        stack: 'react',
        caseDir,
        submissionDir: reactSub,
        baseUrl: `${baseUrl}/react`,
        rootSelector: '#root > *',
        skipBuildGate: true,
        skipIntegrityGate: true,
      });

      const vueReport = await gradeSubmission({
        rootDir: ROOT_DIR,
        stack: 'vue',
        caseDir,
        submissionDir: vueSub,
        baseUrl: `${baseUrl}/vue`,
        rootSelector: '#root > *',
        skipBuildGate: true,
        skipIntegrityGate: true,
      });

      console.log(
        `[M6] reactTotal=${reactReport.scores.total} (mergeReady=${reactReport.scores.mergeReady}), vueTotal=${vueReport.scores.total} (mergeReady=${vueReport.scores.mergeReady}), diff=${Math.abs(reactReport.scores.total - vueReport.scores.total).toFixed(2)}`,
      );
      assert.equal(reactReport.gate.passed, true);
      assert.equal(vueReport.gate.passed, true);
      assert.ok(reactReport.scores.total >= 92, `React total expected >= 92, got ${reactReport.scores.total}`);
      assert.ok(vueReport.scores.total >= 92, `Vue total expected >= 92, got ${vueReport.scores.total}`);
      assert.equal(reactReport.scores.mergeReady, true);
      assert.equal(vueReport.scores.mergeReady, true);
      assert.ok(
        Math.abs(reactReport.scores.total - vueReport.scores.total) <= 2.0,
        `Dual-stack delta ${Math.abs(reactReport.scores.total - vueReport.scores.total)} > 2.0`,
      );
    } finally {
      server.close();
    }
  });
});
