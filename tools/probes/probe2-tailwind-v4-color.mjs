import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import {
  compositeOver,
  deltaE2000,
  parseToRgba,
  rgbaToHex,
  wcagContrastRatio,
} from '../../packages/grader/src/d2-geometry/color.ts';
import { findChromiumExecutable } from './find-chromium.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '../..');
const ds = JSON.parse(readFileSync(join(rootDir, 'sandbox/shared/design-system.json'), 'utf8'));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function startStaticServer(distDir) {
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
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

const PROBE_TOKEN_SPEC = [
  { probe: 'bg-canvas', cssProp: 'backgroundColor', tokenName: 'canvas' },
  { probe: 'bg-surface', cssProp: 'backgroundColor', tokenName: 'surface' },
  { probe: 'bg-surface-muted', cssProp: 'backgroundColor', tokenName: 'surface-muted' },
  { probe: 'bg-primary', cssProp: 'backgroundColor', tokenName: 'primary' },
  { probe: 'bg-primary/50', cssProp: 'backgroundColor', tokenName: 'primary', alpha: 0.5, over: 'surface' },
  { probe: 'bg-destructive', cssProp: 'backgroundColor', tokenName: 'destructive' },
  { probe: 'text-fg-primary', cssProp: 'color', tokenName: 'fg-primary' },
  { probe: 'text-fg-secondary', cssProp: 'color', tokenName: 'fg-secondary' },
  { probe: 'text-fg-muted', cssProp: 'color', tokenName: 'fg-muted' },
  { probe: 'text-fg-inverse', cssProp: 'color', tokenName: 'fg-inverse' },
  { probe: 'border-default', cssProp: 'borderTopColor', tokenName: 'border-default' },
  { probe: 'border-destructive', cssProp: 'borderTopColor', tokenName: 'border-destructive' },
];

const WCAG_PAIRS = [
  ['fg-primary', 'canvas'],
  ['fg-primary', 'surface'],
  ['fg-primary', 'surface-muted'],
  ['fg-secondary', 'surface'],
  ['fg-muted', 'surface'],
  ['fg-muted', 'surface-muted'],
  ['fg-inverse', 'primary'],
  ['destructive-fg', 'destructive'],
  ['success-fg', 'success'],
  ['warning-fg', 'warning'],
];

const tokenMap = new Map(ds.tokens.color.map((c) => [c.name, c]));

async function inspectSandbox(browser, distDir, label) {
  const { server, url } = await startStaticServer(distDir);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();

  const blockedRequests = [];
  await page.route('**/*', (route) => {
    const reqUrl = route.request().url();
    if (reqUrl.startsWith('http://127.0.0.1') || reqUrl.startsWith('http://localhost') || reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
      return route.continue();
    }
    blockedRequests.push(reqUrl);
    return route.abort();
  });

  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  // Match Gate runtime guard: freeze CSS transitions/animations so theme toggles settle instantaneously.
  await page.addStyleTag({
    content: '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }',
  });

  const report = { label, blockedRequests, pageErrors, modes: {} };
  let failed = false;

  for (const mode of ['light', 'dark']) {
    await page.evaluate((m) => {
      document.documentElement.classList.toggle('dark', m === 'dark');
    }, mode);
    await page.waitForTimeout(30);

    const observed = await page.evaluate(() => {
      const out = {};
      for (const el of document.querySelectorAll('[data-probe-token]')) {
        const key = el.getAttribute('data-probe-token');
        const cs = getComputedStyle(el);
        out[key] = {
          color: cs.color,
          backgroundColor: cs.backgroundColor,
          borderTopColor: cs.borderTopColor,
          boxShadow: cs.boxShadow,
        };
      }
      return out;
    });

    const tokenChecks = [];
    let maxDeltaE = 0;

    for (const spec of PROBE_TOKEN_SPEC) {
      const obs = observed[spec.probe];
      if (!obs) {
        tokenChecks.push({ probe: spec.probe, ok: false, error: 'missing DOM element' });
        failed = true;
        continue;
      }

      const rawCssString = obs[spec.cssProp];
      const expectedEntry = tokenMap.get(spec.tokenName);
      let expectedColor = parseToRgba(expectedEntry[mode]);
      if (spec.alpha !== undefined && spec.over) {
        const overEntry = tokenMap.get(spec.over);
        expectedColor = compositeOver(
          { ...expectedColor, a: spec.alpha },
          parseToRgba(overEntry[mode]),
        );
      }

      let actualColor = parseToRgba(rawCssString);
      if (spec.alpha !== undefined && spec.over && actualColor.a < 1) {
        const bgObserved = parseToRgba(observed[`bg-${spec.over}`].backgroundColor);
        actualColor = compositeOver(actualColor, bgObserved);
      }

      const dE = deltaE2000(actualColor, expectedColor);
      maxDeltaE = Math.max(maxDeltaE, dE);
      const ok = dE <= 0.5;
      if (!ok) failed = true;

      tokenChecks.push({
        probe: spec.probe,
        cssProp: spec.cssProp,
        rawCssString,
        actualHex: rgbaToHex(actualColor),
        expectedHex: rgbaToHex(expectedColor),
        deltaE: Number(dE.toFixed(4)),
        ok,
      });
    }

    const wcagChecks = [];
    for (const [fgName, bgName] of WCAG_PAIRS) {
      const fgCss = tokenMap.get(fgName)[mode];
      const bgCss = tokenMap.get(bgName)[mode];
      const ratio = wcagContrastRatio(fgCss, bgCss);
      const ok = ratio >= 4.5;
      if (!ok) failed = true;
      wcagChecks.push({
        pair: `${fgName} on ${bgName}`,
        fgHex: rgbaToHex(parseToRgba(fgCss)),
        bgHex: rgbaToHex(parseToRgba(bgCss)),
        ratio: Number(ratio.toFixed(2)),
        ok,
      });
    }

    report.modes[mode] = {
      maxDeltaE: Number(maxDeltaE.toFixed(4)),
      tokenChecks,
      wcagChecks,
    };
  }

  await context.close();
  server.close();
  if (pageErrors.length > 0 || blockedRequests.length > 0) failed = true;
  return { report, failed };
}

const chromiumInfo = findChromiumExecutable();
const browser = await chromium.launch({ executablePath: chromiumInfo.executablePath, headless: true });
const browserVersion = browser.version();

try {
  const reactResult = await inspectSandbox(browser, join(rootDir, 'sandbox/react/dist'), 'react');
  const vueResult = await inspectSandbox(browser, join(rootDir, 'sandbox/vue/dist'), 'vue');

  const summary = {
    chromium: { ...chromiumInfo, browserVersion },
    react: reactResult.report,
    vue: vueResult.report,
  };
  console.log(JSON.stringify(summary, null, 2));

  if (reactResult.failed || vueResult.failed) {
    process.exitCode = 1;
  }
} finally {
  await browser.close();
}
