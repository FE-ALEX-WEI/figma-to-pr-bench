import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import {
  compareVisualScreenshots,
  compositeOver,
  computeSsim8x8,
  deltaE2000,
  generateFeedbackMarkdown,
  parseToRgba,
  scoreD1,
  solveAssignment,
  verifyIntegrity,
  wcagContrastRatio,
  type CaseConfig,
  type DesignSystemSpec,
  type ExpectedSpec,
  type GradeReport,
} from '../src/index.js';
import type { StaticFacts } from '../src/d1-static/ir.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../../..');

function makePng(
  width: number,
  height: number,
  fill: [number, number, number, number],
  rect?: { x: number; y: number; w: number; h: number; color: [number, number, number, number] },
): Buffer {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const inRect =
        rect && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
      const c = inRect ? rect!.color : fill;
      png.data[idx] = c[0];
      png.data[idx + 1] = c[1];
      png.data[idx + 2] = c[2];
      png.data[idx + 3] = c[3];
    }
  }
  return PNG.sync.write(png);
}

describe('Hungarian assignment solver', () => {
  it('handles empty, 1x1, square, wide, tall, and tied matrices', () => {
    assert.deepEqual(solveAssignment([]), []);
    assert.deepEqual(solveAssignment([[5]]), [[0, 0]]);

    // Square 3x3: optimal is (0,1)=1 + (1,0)=2 + (2,2)=1 = 4
    const sq = [
      [9, 1, 8],
      [2, 7, 6],
      [5, 4, 1],
    ];
    assert.deepEqual(solveAssignment(sq), [
      [0, 1],
      [1, 0],
      [2, 2],
    ]);

    // Wide 2x4: optimal (0,2)=1 + (1,1)=2 = 3
    const wide = [
      [8, 5, 1, 9],
      [7, 2, 6, 8],
    ];
    assert.deepEqual(solveAssignment(wide), [
      [0, 2],
      [1, 1],
    ]);

    // Tall 4x2: optimal (1,0)=1 + (3,1)=1 = 2
    const tall = [
      [9, 9],
      [1, 8],
      [7, 6],
      [5, 1],
    ];
    assert.deepEqual(solveAssignment(tall), [
      [1, 0],
      [3, 1],
    ]);

    // Tied matrix should still yield valid bijection of minimum cost
    const tied = [
      [1, 1, 5],
      [1, 1, 5],
      [5, 5, 2],
    ];
    const res = solveAssignment(tied);
    assert.equal(res.length, 3);
    const total = res.reduce((acc, [r, c]) => acc + tied[r]![c]!, 0);
    assert.equal(total, 4);
  });
});

describe('SSIM & D3 blank calibration', () => {
  it('computes identical=1, black-vs-white<0.05, symmetry, and eliminates white-background inflation', () => {
    const white = PNG.sync.read(makePng(64, 64, [255, 255, 255, 255]));
    const black = PNG.sync.read(makePng(64, 64, [0, 0, 0, 255]));

    assert.equal(Number(computeSsim8x8(white, white).toFixed(4)), 1);
    assert.ok(computeSsim8x8(white, black) < 0.05);

    const refBuf = makePng(200, 200, [255, 255, 255, 255], {
      x: 70,
      y: 80,
      w: 60,
      h: 40,
      color: [15, 82, 212, 255],
    });
    const blankBuf = makePng(200, 200, [255, 255, 255, 255]);

    const refPng = PNG.sync.read(refBuf);
    const blankPng = PNG.sync.read(blankBuf);
    assert.equal(
      Number(computeSsim8x8(refPng, blankPng).toFixed(6)),
      Number(computeSsim8x8(blankPng, refPng).toFixed(6)),
    );

    const blankMetric = compareVisualScreenshots(refBuf, blankBuf, 'desktop');
    assert.ok(blankMetric.rawSsim > 0.70, `Expected inflated rawSsim > 0.70, got ${blankMetric.rawSsim}`);
    assert.ok(blankMetric.normSsim <= 0.05, `Expected calibrated normSsim <= 0.05, got ${blankMetric.normSsim}`);

    const exactMetric = compareVisualScreenshots(refBuf, refBuf, 'desktop');
    assert.equal(exactMetric.score, 100);
    assert.equal(exactMetric.heightDeltaPx, 0);

    const shorterBuf = makePng(200, 150, [255, 255, 255, 255]);
    const mismatchMetric = compareVisualScreenshots(refBuf, shorterBuf, 'desktop');
    assert.equal(mismatchMetric.heightDeltaPx, -50);
    assert.ok(mismatchMetric.score < 35);
  });
});

describe('Color engine (culori)', () => {
  it('parses oklch/oklab, composites alpha, and calculates ΔE2000 & WCAG contrast', () => {
    const primary = parseToRgba('oklch(0.49 0.21 262)');
    const mix50 = parseToRgba('oklab(0.49 -0.0292264 -0.207956 / 0.5)');
    const white = parseToRgba('#ffffff');
    const composited = compositeOver(mix50, white);
    const expected = compositeOver({ ...primary, a: 0.5 }, white);

    assert.ok(deltaE2000(composited, expected) < 0.05);
    assert.equal(Number(wcagContrastRatio('#000000', '#ffffff').toFixed(2)), 21);
    assert.equal(Number(wcagContrastRatio('#ffffff', '#ffffff').toFixed(2)), 1);
    assert.ok(wcagContrastRatio('oklch(0.99 0 0)', 'oklch(0.49 0.21 262)') >= 4.5);
  });
});

describe('Integrity gate', () => {
  it('passes on current repository manifest and flags tampering on modified file', () => {
    const realManifest = join(ROOT_DIR, 'sandbox/shared/generated/integrity-manifest.json');
    const realCheck = verifyIntegrity(ROOT_DIR, realManifest, 'react');
    assert.equal(realCheck.ok, true, realCheck.diagnostics.join('; '));

    const tempRoot = mkdtempSync(join(tmpdir(), 'bench-integrity-'));
    try {
      mkdirSync(join(tempRoot, 'sandbox/shared'), { recursive: true });
      const trackedRel = 'sandbox/shared/sample.txt';
      writeFileSync(join(tempRoot, trackedRel), 'original-content', 'utf8');

      const hash = createHash('sha256').update('original-content').digest('hex');
      const manifestPath = join(tempRoot, 'manifest.json');
      writeFileSync(
        manifestPath,
        JSON.stringify({ version: '0.1.0', files: { [trackedRel]: hash } }),
        'utf8',
      );

      assert.equal(verifyIntegrity(tempRoot, manifestPath).ok, true);
      writeFileSync(join(tempRoot, trackedRel), 'tampered-content', 'utf8');
      const failed = verifyIntegrity(tempRoot, manifestPath);
      assert.equal(failed.ok, false);
      assert.ok(failed.diagnostics.some((d) => d.includes('modified')));
    } finally {
      rmSync(tempRoot, { recursive: true, force: true });
    }
  });
});

describe('Feedback markdown formatter', () => {
  it('caps output to <= 15 items and <= 4500 chars', () => {
    const violations = Array.from({ length: 30 }, (_, i) => ({
      file: `src/cases/c01/Component${i}.tsx`,
      line: i + 10,
      rule: 'hardcoded-color' as const,
      severityWeight: 1,
      actual: `bg-[#1234${String(i).padStart(2, '0')}]`,
      suggestedFix: '替换为语义 Token bg-primary',
    }));

    const report: GradeReport = {
      meta: {
        graderVersion: '0.1.0',
        dockerDigest: 'test',
        stack: 'react',
        caseId: 'c01',
        timestamp: new Date().toISOString(),
        durationMs: 100,
      },
      gate: { passed: true, status: 'PASSED', diagnostics: [], blockedExternalRequests: [] },
      scores: {
        d1: 50,
        d1Breakdown: { componentReuse: 100, tokenCompliance: 0, layoutHygiene: 100 },
        d2: 90,
        d3: 90,
        d4: 90,
        d4Breakdown: { viewportSafety: 100, dynamicStress: 100, darkMode: 60 },
        total: 75,
        mergeReady: false,
      },
      d1Violations: violations,
      d1DynamicUnresolvedCount: 0,
      d2Summary: {
        matchedCount: 5,
        unmatchedFigmaCount: 0,
        unmatchedDomCount: 0,
        matches: [],
        unmatchedFigma: [],
        unmatchedDom: [],
      },
      d3Metrics: [],
      d4Results: {
        viewports: [],
        overflowFixture: { textCollisions: 0, horizontalOverflowPx: 0, silentClipCount: 0, score: 100 },
        emptyFixture: { runtimeErrors: 0, rawPlaceholderTokens: [], score: 100 },
      },
      artifacts: {},
    };

    const md = generateFeedbackMarkdown(report);
    assert.ok(md.length <= 4500, `Expected <= 4500 chars, got ${md.length}`);
    const numberedLines = md.split('\n').filter((line) => /^\d+\.\s/.test(line));
    assert.equal(numberedLines.length, 15);
  });
});

describe('D1 runtime loop component count supplement', () => {
  it('supports .map()/v-for rendered instances while blocking static-absent or spoofed attributes', () => {
    const ds = JSON.parse(
      readFileSync(join(ROOT_DIR, 'sandbox/shared/design-system.json'), 'utf8'),
    ) as DesignSystemSpec;

    const caseConfig: CaseConfig = {
      id: 'c03',
      name: 'Team Members',
      category: 'tokens-components',
      viewports: [{ name: 'desktop', width: 1440, height: 900 }],
      darkMode: true,
      allowedAbsoluteCount: 0,
      tokenPolicy: 'strict-semantic',
    };

    const expectedSpec: ExpectedSpec = {
      components: [{ canonicalName: 'UiAvatar', minCount: 3 }],
    };

    const makeFacts = (withComponent: boolean, withSpoofedAttr: boolean): StaticFacts => ({
      imports: [],
      elements: [
        {
          file: 'Submission.tsx',
          line: 10,
          tag: withComponent ? 'UiAvatar' : 'div',
          isCustomComponent: withComponent,
          resolvedCanonicalComponent: withComponent ? 'UiAvatar' : undefined,
          props: withSpoofedAttr
            ? [{ name: 'data-ui-component', staticValue: 'UiAvatar' }]
            : [],
          classTokens: ['bg-surface', 'p-4', 'rounded-md'],
          inlineStyles: [],
        },
      ],
      cssDecls: [],
      dynamicUnresolvedCount: 0,
    });

    const runtimeCounts = new Map([['UiAvatar', 3]]);

    // 1. Static count = 1 inside .map(), runtime DOM = 3 -> 100% componentReuse
    const loopOk = scoreD1(makeFacts(true, false), expectedSpec, caseConfig, ds, runtimeCounts);
    assert.equal(loopOk.breakdown.componentReuse, 100);
    assert.equal(loopOk.violations.length, 0);

    // 2. Static count = 0 (not imported/used in JSX/Vue) -> ignores runtime DOM count
    const absentFail = scoreD1(makeFacts(false, false), expectedSpec, caseConfig, ds, runtimeCounts);
    assert.equal(absentFail.breakdown.componentReuse, 0);

    // 3. Spoofed manual data-ui-component attribute -> ignores runtime DOM count, falls back to staticCount=1/3
    const spoofFail = scoreD1(makeFacts(true, true), expectedSpec, caseConfig, ds, runtimeCounts);
    assert.ok(spoofFail.breakdown.componentReuse < 40);
  });
});
