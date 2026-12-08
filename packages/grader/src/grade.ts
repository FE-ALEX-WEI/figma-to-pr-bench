import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { chromium, type Browser } from 'playwright-core';
import { findChromiumExecutable } from './browser/chromium.js';
import { createReactAdapter } from './d1-static/adapters/react.js';
import { createVueAdapter } from './d1-static/adapters/vue.js';
import { collectSubmissionFiles, scoreD1 } from './d1-static/rules.js';
import { extractDomVisualNodes } from './d2-geometry/dom-flatten.js';
import { flattenFigmaTree } from './d2-geometry/figma-flatten.js';
import { scoreD2 } from './d2-geometry/scorer.js';
import { compareVisualScreenshots } from './d3-visual/visual-diff.js';
import { runD4Stress } from './d4-stress/stress-runner.js';
import { runBuildGate } from './gate/build-check.js';
import { verifyIntegrity } from './gate/integrity.js';
import { attachRuntimeGuard, checkEmptyMount, freezeAnimations, waitForSettled } from './gate/runtime-guard.js';
import { generateFeedbackMarkdown } from './report/feedback-md.js';
import { aggregateScores } from './score.js';
import type {
  CaseConfig,
  D2Result,
  D3ViewportMetric,
  DesignSystemSpec,
  ExpectedSpec,
  GateResult,
  GradeOptions,
  GradeReport,
  PropsFixtures,
} from './types.js';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function startStaticServer(distDir: string): Promise<{ server: Server; url: string }> {
  return new Promise((resolveServer, rejectServer) => {
    const server = createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let filePath = join(distDir, reqUrl.pathname === '/' ? 'index.html' : reqUrl.pathname);
      if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
        filePath = join(distDir, 'index.html');
      }
      res.writeHead(200, { 'Content-Type': MIME_TYPES[extname(filePath)] || 'application/octet-stream' });
      createReadStream(filePath).pipe(res);
    });
    server.on('error', rejectServer);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        rejectServer(new Error('Failed to bind static server'));
        return;
      }
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function emptyReport(
  opts: GradeOptions,
  caseId: string,
  gate: GateResult,
  startMs: number,
): GradeReport {
  return {
    meta: {
      graderVersion: '0.1.0',
      dockerDigest: process.env.BENCH_DOCKER_DIGEST ?? 'local-host',
      stack: opts.stack,
      caseId,
      timestamp: new Date().toISOString(),
      durationMs: Date.now() - startMs,
    },
    gate,
    scores: {
      d1: 0,
      d1Breakdown: { componentReuse: 0, tokenCompliance: 0, layoutHygiene: 0 },
      d2: 0,
      d3: 0,
      d4: 0,
      d4Breakdown: { viewportSafety: 0, dynamicStress: 0, darkMode: null },
      total: 0,
      mergeReady: false,
    },
    d1Violations: [],
    d1DynamicUnresolvedCount: 0,
    d2Summary: {
      matchedCount: 0,
      unmatchedFigmaCount: 0,
      unmatchedDomCount: 0,
      matches: [],
      unmatchedFigma: [],
      unmatchedDom: [],
    },
    d3Metrics: [],
    d4Results: {
      viewports: [],
      overflowFixture: { textCollisions: 0, horizontalOverflowPx: 0, silentClipCount: 0, score: 0 },
      emptyFixture: { runtimeErrors: 0, rawPlaceholderTokens: [], score: 0 },
    },
    artifacts: {},
  };
}

export async function gradeSubmission(opts: GradeOptions): Promise<GradeReport> {
  const startMs = Date.now();
  const rootDir = resolve(opts.rootDir);
  const caseDir = resolve(opts.caseDir);
  const sandboxDir = resolve(opts.sandboxDir ?? join(rootDir, 'sandbox', opts.stack));
  const dsPath = resolve(opts.designSystemPath ?? join(rootDir, 'sandbox/shared/design-system.json'));
  const manifestPath = resolve(
    opts.integrityManifestPath ?? join(rootDir, 'sandbox/shared/generated/integrity-manifest.json'),
  );

  const ds = JSON.parse(readFileSync(dsPath, 'utf8')) as DesignSystemSpec;
  const caseConfig = JSON.parse(readFileSync(join(caseDir, 'case.json'), 'utf8')) as CaseConfig;
  const expectedSpec = JSON.parse(readFileSync(join(caseDir, 'expected-spec.json'), 'utf8')) as ExpectedSpec;
  const figmaJson = JSON.parse(readFileSync(join(caseDir, 'figma.json'), 'utf8')) as unknown;
  const propsFixturesPath = join(caseDir, 'props.fixtures.json');
  const propsFixtures = existsSync(propsFixturesPath)
    ? (JSON.parse(readFileSync(propsFixturesPath, 'utf8')) as PropsFixtures)
    : undefined;

  const finalize = (report: GradeReport, extraFiles: Record<string, Buffer> = {}): GradeReport => {
    if (opts.outDir) {
      const outDir = resolve(opts.outDir);
      mkdirSync(outDir, { recursive: true });
      for (const [filename, buf] of Object.entries(extraFiles)) {
        writeFileSync(join(outDir, filename), buf);
        report.artifacts[filename] = filename;
      }
      writeFileSync(join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
      writeFileSync(join(outDir, 'feedback.md'), generateFeedbackMarkdown(report) + '\n', 'utf8');
      report.artifacts['report.json'] = 'report.json';
      report.artifacts['feedback.md'] = 'feedback.md';
    }
    return report;
  };

  // Gate 1: Integrity
  if (!opts.skipIntegrityGate) {
    const integrity = verifyIntegrity(rootDir, manifestPath, opts.stack);
    if (!integrity.ok) {
      return finalize(
        emptyReport(
          opts,
          caseConfig.id,
          {
            passed: false,
            status: 'INTEGRITY_VIOLATION',
            diagnostics: integrity.diagnostics,
            blockedExternalRequests: [],
          },
          startMs,
        ),
      );
    }
  }

  // Gate 2: Compile & Build
  if (!opts.skipBuildGate) {
    const buildGate = await runBuildGate({ rootDir, sandboxDir, stack: opts.stack });
    if (!buildGate.passed) {
      return finalize(
        emptyReport(
          opts,
          caseConfig.id,
          {
            passed: false,
            status: buildGate.status,
            diagnostics: buildGate.diagnostics,
            blockedExternalRequests: [],
          },
          startMs,
        ),
      );
    }
  }

  // D1: Static compliance (extract AST upfront; defer scoring until runtime component counts are measured)
  const submissionFiles = collectSubmissionFiles(resolve(opts.submissionDir));
  const adapter = opts.stack === 'react' ? createReactAdapter(ds) : createVueAdapter(ds);
  const staticFacts = await adapter.extract(submissionFiles);

  // Runtime: serve sandbox/dist if baseUrl not provided
  let server: Server | undefined;
  let targetUrl = opts.baseUrl;
  if (!targetUrl) {
    const started = await startStaticServer(join(sandboxDir, 'dist'));
    server = started.server;
    targetUrl = started.url;
  }

  let ownsBrowser = false;
  let browser: Browser;
  if (opts.browser) {
    browser = opts.browser;
  } else {
    const chromiumLoc = findChromiumExecutable();
    browser = await chromium.launch({ executablePath: chromiumLoc.executablePath, headless: true });
    ownsBrowser = true;
  }

  try {
    const primaryVp = caseConfig.viewports[0] ?? { name: 'desktop', width: 1440, height: 900 };
    const context = await browser.newContext({
      viewport: { width: primaryVp.width, height: primaryVp.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    const guard = await attachRuntimeGuard(page);

    const rootSelector = opts.rootSelector ?? '#bench-root, #root > *, #app > *';
    await page.goto(targetUrl, { waitUntil: 'networkidle' });
    await freezeAnimations(page);
    await waitForSettled(page);

    if (guard.runtimeErrors.length > 0) {
      return finalize(
        emptyReport(
          opts,
          caseConfig.id,
          {
            passed: false,
            status: 'RUNTIME_ERROR',
            diagnostics: guard.runtimeErrors,
            blockedExternalRequests: guard.blockedExternalRequests,
          },
          startMs,
        ),
      );
    }

    const mountCheck = await checkEmptyMount(page, rootSelector);
    if (!mountCheck.ok) {
      return finalize(
        emptyReport(
          opts,
          caseConfig.id,
          {
            passed: false,
            status: 'EMPTY_MOUNT',
            diagnostics: [mountCheck.reason ?? 'Empty mount'],
            blockedExternalRequests: guard.blockedExternalRequests,
          },
          startMs,
        ),
      );
    }

    const gate: GateResult = {
      passed: true,
      status: 'PASSED',
      diagnostics: [],
      blockedExternalRequests: guard.blockedExternalRequests,
    };

    const d2PerViewport: D2Result[] = [];
    const d3Metrics: D3ViewportMetric[] = [];
    const artifactBuffers: Record<string, Buffer> = {};
    let runtimeComponentCounts: Map<string, number> | undefined;

    const loadFixture = propsFixtures
      ? async (mode: 'default' | 'overflow' | 'empty') => {
          await page.evaluate(
            ({ data, m }) => {
              const win = window as unknown as {
                __BENCH_SET_FIXTURE__?: (d: unknown, mode: string) => void;
              };
              if (typeof win.__BENCH_SET_FIXTURE__ === 'function') {
                win.__BENCH_SET_FIXTURE__(data, m);
              }
            },
            { data: propsFixtures[mode], m: mode },
          );
        }
      : undefined;

    for (let vpIdx = 0; vpIdx < caseConfig.viewports.length; vpIdx += 1) {
      const vp = caseConfig.viewports[vpIdx]!;
      await page.setViewportSize({ width: vp.width, height: vp.height });
      if (loadFixture) await loadFixture('default');
      await waitForSettled(page);

      if (!runtimeComponentCounts && (vpIdx === 0 || vp.name === 'desktop')) {
        const rawCounts = await page.evaluate((sel) => {
          const root = document.querySelector(sel) ?? document.body;
          const counts: Record<string, number> = {};
          for (const el of Array.from(root.querySelectorAll('[data-ui-component]'))) {
            const name = el.getAttribute('data-ui-component');
            if (name) counts[name] = (counts[name] ?? 0) + 1;
          }
          return counts;
        }, rootSelector);
        runtimeComponentCounts = new Map(Object.entries(rawCounts));
      }

      const vpFigmaPath = join(caseDir, `figma-${vp.name}.json`);
      const hasVpFigma = existsSync(vpFigmaPath);
      if (hasVpFigma || vpIdx === 0 || vp.name === 'desktop') {
        const vpFigmaRaw = hasVpFigma ? JSON.parse(readFileSync(vpFigmaPath, 'utf8')) : figmaJson;
        const { nodes: figmaNodes } = flattenFigmaTree(vpFigmaRaw, { iconNodeIds: caseConfig.iconNodeIds });
        const { nodes: domNodes, rootBox } = await extractDomVisualNodes(page, rootSelector);
        d2PerViewport.push(scoreD2(figmaNodes, domNodes, rootBox));
      }

      const refPngPath = join(caseDir, 'references', `${vp.name}-light.png`);
      if (existsSync(refPngPath)) {
        const refBuf = readFileSync(refPngPath);
        const rootEl = await page.$(rootSelector);
        const actualBuf = rootEl ? await rootEl.screenshot() : await page.screenshot({ fullPage: true });
        const d3Metric = compareVisualScreenshots(refBuf, actualBuf, vp.name);
        d3Metrics.push(d3Metric);

        artifactBuffers[`actual-${vp.name}.png`] = actualBuf;
        if (d3Metric.diffPngBuffer) {
          artifactBuffers[`diff-${vp.name}.png`] = d3Metric.diffPngBuffer;
        }
      }
    }

    const primaryD2 = d2PerViewport[0] ?? {
      score: 100,
      matchedCount: 0,
      unmatchedFigmaCount: 0,
      unmatchedDomCount: 0,
      matches: [],
      unmatchedFigma: [],
      unmatchedDom: [],
    };
    const d2AvgScore =
      d2PerViewport.length > 0
        ? Number((d2PerViewport.reduce((a, b) => a + b.score, 0) / d2PerViewport.length).toFixed(2))
        : 100;
    const d2: D2Result = { ...primaryD2, score: d2AvgScore };

    const d3AvgScore =
      d3Metrics.length > 0
        ? Number((d3Metrics.reduce((a, b) => a + b.score, 0) / d3Metrics.length).toFixed(2))
        : 0;

    // D4 Stress tests
    const d4 = await runD4Stress(page, {
      rootSelector,
      darkMode: caseConfig.darkMode,
      loadFixture,
      getRuntimeErrorCount: () => guard.runtimeErrors.length,
    });

    await guard.detach();
    await context.close();

    const d1 = scoreD1(staticFacts, expectedSpec, caseConfig, ds, runtimeComponentCounts);
    const scores = aggregateScores(gate, d1, d2, { score: d3AvgScore, metrics: d3Metrics }, d4);

    const report: GradeReport = {
      meta: {
        graderVersion: '0.1.0',
        dockerDigest: process.env.BENCH_DOCKER_DIGEST ?? 'local-host',
        stack: opts.stack,
        caseId: caseConfig.id,
        timestamp: new Date().toISOString(),
        durationMs: Date.now() - startMs,
      },
      gate,
      scores,
      d1Violations: d1.violations,
      d1DynamicUnresolvedCount: d1.dynamicUnresolvedCount,
      d2Summary: {
        matchedCount: d2.matchedCount,
        unmatchedFigmaCount: d2.unmatchedFigmaCount,
        unmatchedDomCount: d2.unmatchedDomCount,
        matches: d2.matches,
        unmatchedFigma: d2.unmatchedFigma,
        unmatchedDom: d2.unmatchedDom,
      },
      d3Metrics: d3Metrics.map(({ diffPngBuffer: _buf, ...rest }) => rest),
      d4Results: {
        viewports: d4.viewports,
        overflowFixture: d4.overflowFixture,
        emptyFixture: d4.emptyFixture,
        darkMode: d4.darkMode,
      },
      artifacts: {},
    };

    return finalize(report, artifactBuffers);
  } finally {
    if (ownsBrowser) await browser.close();
    server?.close();
  }
}
