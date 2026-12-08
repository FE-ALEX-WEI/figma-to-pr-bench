import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  findChromiumExecutable,
  flattenFigmaTree,
  gradeSubmission,
  runBuildGate,
  verifyIntegrity,
  type CaseConfig,
  type DesignSystemSpec,
  type ExpectedSpec,
  type GradeReport,
  type StackKind,
  type VisualNode,
} from '@bench/grader';
import { chromium } from 'playwright-core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../..');

export type BaselineId =
  | 'gold-reference'
  | 'baseline-naive-oneshot'
  | 'baseline-no-ds'
  | 'baseline-pixel-cheat';

export interface BaselineRunMeta {
  runId: string;
  label: string;
  kind: 'synthetic-baseline';
  stack: StackKind;
  caseId: string;
  inputMode: string;
  dsContext: string;
  round: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  report: GradeReport;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function startStaticServer(distDir: string): Promise<{ server: Server; baseUrl: string }> {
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
        rejectServer(new Error('Failed to start static server'));
        return;
      }
      resolveServer({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function startDynamicHtmlServer(htmlMap: Map<string, string>): Promise<{ server: Server; baseUrl: string }> {
  return new Promise((resolveServer, rejectServer) => {
    const server = createServer((req, res) => {
      const key = new URL(req.url || '/', 'http://127.0.0.1').pathname;
      const html = htmlMap.get(key) ?? '<!doctype html><html><body><div id="bench-root">Missing</div></body></html>';
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    server.on('error', rejectServer);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        rejectServer(new Error('Failed to start dynamic HTML server'));
        return;
      }
      resolveServer({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildBaselineCode(
  baselineId: Exclude<BaselineId, 'gold-reference'>,
  stack: StackKind,
  expectedSpec: ExpectedSpec,
  figmaNodes: VisualNode[],
): string {
  const firstComp = expectedSpec.components[0]?.canonicalName ?? 'UiCard';
  const texts = figmaNodes.filter((n) => n.kind === 'text').slice(0, 6);

  if (baselineId === 'baseline-naive-oneshot') {
    const importLine = `import { ${firstComp} } from '@/components/ui';`;
    const bodyNodes = [
      `      <div className="bg-gray-50 p-[13px] rounded-[7px] border border-border-default">`,
      `        <${firstComp}>`,
      ...texts.map(
        (t) =>
          `          <p className="text-sm text-fg-primary">${escapeHtml(t.text ?? '')}</p>`,
      ),
      `        </${firstComp}>`,
      `        <button className="bg-blue-600 text-white px-4 py-2 rounded-md">Action</button>`,
      `      </div>`,
    ];

    if (stack === 'react') {
      return `${importLine}\nexport function Submission() {\n  return (\n    <div className="bg-canvas p-6 space-y-4">\n${bodyNodes.join('\n')}\n    </div>\n  );\n}\n`;
    }
    const vueBody = bodyNodes.join('\n').replace(/className=/g, 'class=');
    return `<script setup lang="ts">\n${importLine}\n</script>\n<template>\n  <div class="bg-canvas p-6 space-y-4">\n${vueBody}\n  </div>\n</template>\n`;
  }

  if (baselineId === 'baseline-no-ds') {
    const body = `    <div className="bg-[#ffffff] p-[15px] rounded-[7px]">
      <h1 className="text-[#111827] text-[19px]">${escapeHtml(texts[0]?.text ?? 'Title')}</h1>
      <p className="text-[#4b5563] text-[13px]">${escapeHtml(texts[1]?.text ?? 'Body')}</p>
      <input placeholder="Search" className="border-[#d1d5db] p-[9px]" />
      <select><option>All</option></select>
      <table><tbody><tr><td>Row</td></tr></tbody></table>
      <hr />
      <button className="bg-[#2563eb] text-[#ffffff] px-4 py-2 rounded-[6px]">Submit</button>
    </div>`;
    if (stack === 'react') {
      return `export function Submission() {\n  return (\n${body}\n  );\n}\n`;
    }
    return `<template>\n${body.replace(/className=/g, 'class=')}\n</template>\n`;
  }

  // baseline-pixel-cheat: absolute positioning + px coords matching figmaNodes
  const absDivs = figmaNodes
    .filter((n) => n.kind === 'text')
    .slice(0, 8)
    .map(
      (n) =>
        `      <div className="absolute text-[#12161d]" style={{ left: '${Math.round(n.bbox.x)}px', top: '${Math.round(n.bbox.y)}px', fontSize: '${n.fontSize ?? 14}px' }}>${escapeHtml(n.text ?? '')}</div>`,
    );
  if (stack === 'react') {
    return `export function Submission() {\n  return (\n    <div className="relative w-[1440px] h-[680px] bg-[#f9fafb]">\n${absDivs.join('\n')}\n    </div>\n  );\n}\n`;
  }
  const vueDivs = absDivs
    .map((line) => line.replace(/className=/g, 'class=').replace(/style=\{\{ ([^}]+) \}\}/g, (_, s) => `style="${s.replace(/'/g, '').replace(/,\s*/g, '; ')}"`))
    .join('\n');
  return `<template>\n  <div class="relative w-[1440px] h-[680px] bg-[#f9fafb]">\n${vueDivs}\n  </div>\n</template>\n`;
}

function buildBaselineHtml(
  baselineId: Exclude<BaselineId, 'gold-reference'>,
  caseConfig: CaseConfig,
  figmaNodes: VisualNode[],
  rootBox: { width: number; height: number },
): string {
  const varsCss = `
    :root {
      --bg-canvas: oklch(0.985 0.002 250);
      --bg-surface: oklch(1 0 0);
      --bg-surface-muted: oklch(0.955 0.005 250);
      --bg-primary: oklch(0.49 0.21 262);
      --fg-primary: oklch(0.20 0.015 260);
      --fg-secondary: oklch(0.36 0.015 260);
      --fg-muted: oklch(0.47 0.014 260);
      --fg-inverse: oklch(0.99 0 0);
      --border-default: oklch(0.88 0.008 255);
    }
    .dark {
      --bg-canvas: oklch(0.15 0.012 260);
      --bg-surface: oklch(0.19 0.014 260);
      --bg-surface-muted: oklch(0.24 0.016 260);
      --bg-primary: oklch(0.51 0.20 262);
      --fg-primary: oklch(0.96 0.005 250);
      --fg-secondary: oklch(0.85 0.010 250);
      --fg-muted: oklch(0.74 0.012 250);
      --fg-inverse: oklch(0.99 0 0);
      --border-default: oklch(0.32 0.016 260);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: sans-serif; }
  `;

  if (baselineId === 'baseline-pixel-cheat') {
    const absBoxes = figmaNodes.map((n) => {
      if (n.kind === 'surface') {
        const bg = n.bgColorHex ? `background:${n.bgColorHex};` : '';
        const br = n.borderRadius ? `border-radius:${n.borderRadius}px;` : '';
        const bd = n.borderWidth && n.borderColorHex ? `border:${n.borderWidth}px solid ${n.borderColorHex};` : '';
        return `<div style="position:absolute;left:${n.bbox.x}px;top:${n.bbox.y}px;width:${n.bbox.width}px;height:${n.bbox.height}px;${bg}${br}${bd}"></div>`;
      }
      if (n.kind === 'icon_or_media') {
        return `<svg width="${Math.max(12, n.bbox.width)}" height="${Math.max(12, n.bbox.height)}" style="position:absolute;left:${n.bbox.x}px;top:${n.bbox.y}px;" viewBox="0 0 20 20"><rect width="20" height="20" rx="4" fill="#0f52d4"/></svg>`;
      }
      return `<div style="position:absolute;left:${n.bbox.x}px;top:${n.bbox.y}px;width:${Math.max(20, n.bbox.width + 6)}px;font-size:${n.fontSize ?? 14}px;font-weight:${n.fontWeight ?? 400};line-height:${n.lineHeight ?? 20}px;color:${n.colorHex ?? '#12161d'};">${escapeHtml(n.text ?? '')}</div>`;
    });

    // Fixed desktop width intentionally breaks 390px mobile & overflow while mirroring desktop pixels
    return `<!doctype html><html><head><style>${varsCss}</style></head><body style="background:#f9fafb;"><div id="bench-root" style="position:relative;width:${Math.max(1440, rootBox.width)}px;height:${Math.max(360, rootBox.height)}px;background:#f9fafb;">${absBoxes.join('')}</div></body></html>`;
  }

  if (baselineId === 'baseline-no-ds') {
    const textNodes = figmaNodes.filter((n) => n.kind === 'text');
    const title = textNodes[0]?.text ?? caseConfig.name;
    const rows = textNodes
      .slice(1, 7)
      .map((t) => `<p style="font-size:13px;line-height:19px;color:#374151;margin-top:8px;">${escapeHtml(t.text ?? '')}</p>`)
      .join('');
    // Hardcoded white surface + dark text (fails Dark Mode WCAG & luminance drop)
    return `<!doctype html><html><head><style>${varsCss}</style></head><body style="background:#ffffff;color:#111827;"><div id="bench-root" style="width:100%;max-width:720px;padding:20px;background:#ffffff;"><h1 style="font-size:19px;font-weight:700;color:#111827;">${escapeHtml(title)}</h1>${rows}<div style="margin-top:14px;"><button style="background:#2563eb;color:#ffffff;padding:8px 16px;border:0;border-radius:6px;font-size:14px;">Submit</button></div></div></body></html>`;
  }

  // baseline-naive-oneshot: dark-mode aware layout, partial fidelity, slight spacing/font drift
  const surfaceNodes = figmaNodes.filter((n) => n.kind === 'surface').slice(0, 4);
  const textNodes = figmaNodes.filter((n) => n.kind === 'text');
  const cardBlocks = textNodes
    .slice(0, 10)
    .map((t, i) => {
      const size = i === 0 ? (t.fontSize ?? 18) + 2 : t.fontSize ?? 14;
      const color = i % 3 === 0 ? 'var(--fg-primary)' : 'var(--fg-secondary)';
      const txt = i === 1 ? `${t.text ?? ''} (Draft)` : t.text ?? '';
      return `<p style="font-size:${size}px;line-height:${(t.lineHeight ?? 20) + 2}px;color:${color};margin-bottom:10px;word-break:break-word;">${escapeHtml(txt)}</p>`;
    })
    .join('');

  return `<!doctype html><html><head><style>${varsCss}</style></head><body style="background:var(--bg-canvas);color:var(--fg-primary);"><div id="bench-root" style="width:100%;padding:28px;background:var(--bg-canvas);"><div style="max-width:960px;margin:0 auto;border:1px solid var(--border-default);border-radius:8px;padding:20px;background:var(--bg-surface);">${surfaceNodes.length > 0 ? '' : ''}${cardBlocks}<div style="margin-top:16px;display:flex;gap:10px;flex-wrap:wrap;"><button style="background:var(--bg-primary);color:var(--fg-inverse);padding:8px 14px;border:0;border-radius:6px;font-size:14px;">Confirm</button></div></div></div></body></html>`;
}

export async function runAllBaselines(options: {
  outDir?: string;
  caseIds?: string[];
  stacks?: StackKind[];
  baselines?: BaselineId[];
} = {}): Promise<BaselineRunMeta[]> {
  const outRoot = resolve(options.outDir ?? join(ROOT_DIR, 'results/baselines'));
  const defs = JSON.parse(readFileSync(join(ROOT_DIR, 'sandbox/shared/case-definitions.json'), 'utf8')) as {
    cases: Array<{ id: string }>;
  };
  const caseIds = options.caseIds ?? defs.cases.map((c) => c.id);
  const stacks: StackKind[] = options.stacks ?? ['react', 'vue'];
  const baselines: BaselineId[] = options.baselines ?? [
    'gold-reference',
    'baseline-naive-oneshot',
    'baseline-no-ds',
    'baseline-pixel-cheat',
  ];

  // 1. Verify integrity & build gates on both real sandboxes once upfront
  const manifestPath = join(ROOT_DIR, 'sandbox/shared/generated/integrity-manifest.json');
  for (const stack of stacks) {
    const integrity = verifyIntegrity(ROOT_DIR, manifestPath, stack);
    if (!integrity.ok) {
      throw new Error(`Integrity check failed for ${stack}: ${integrity.diagnostics.join('; ')}`);
    }
    const buildRes = await runBuildGate({
      rootDir: ROOT_DIR,
      sandboxDir: join(ROOT_DIR, 'sandbox', stack),
      stack,
    });
    if (!buildRes.passed) {
      throw new Error(`Build gate failed for ${stack}: ${buildRes.diagnostics.join('\n')}`);
    }
  }

  const reactServer = await startStaticServer(join(ROOT_DIR, 'sandbox/react/dist'));
  const vueServer = await startStaticServer(join(ROOT_DIR, 'sandbox/vue/dist'));
  const htmlMap = new Map<string, string>();
  const synthServer = await startDynamicHtmlServer(htmlMap);

  const chromiumLoc = findChromiumExecutable();
  const browser = await chromium.launch({ executablePath: chromiumLoc.executablePath, headless: true });
  const tempWorkRoot = mkdtempSync(join(tmpdir(), 'bench-baselines-'));
  const allMetas: BaselineRunMeta[] = [];

  try {
    for (const baselineId of baselines) {
      for (const stack of stacks) {
        for (const caseId of caseIds) {
          const caseDir = join(ROOT_DIR, 'cases', caseId);
          const caseConfig = JSON.parse(readFileSync(join(caseDir, 'case.json'), 'utf8')) as CaseConfig;
          const expectedSpec = JSON.parse(readFileSync(join(caseDir, 'expected-spec.json'), 'utf8')) as ExpectedSpec;
          const figmaJson = JSON.parse(readFileSync(join(caseDir, 'figma.json'), 'utf8')) as unknown;
          const { nodes: figmaNodes, rootBox } = flattenFigmaTree(figmaJson, {
            iconNodeIds: caseConfig.iconNodeIds,
          });

          const runOutDir = join(outRoot, baselineId, stack, caseId);
          mkdirSync(runOutDir, { recursive: true });

          let submissionDir: string;
          let baseUrl: string;

          if (baselineId === 'gold-reference') {
            submissionDir = join(ROOT_DIR, 'sandbox', stack, 'src/cases', caseId);
            const sandboxUrl = stack === 'react' ? reactServer.baseUrl : vueServer.baseUrl;
            baseUrl = `${sandboxUrl}/?case=${caseId}&fixture=default&theme=light`;
          } else {
            submissionDir = join(tempWorkRoot, baselineId, stack, caseId);
            mkdirSync(submissionDir, { recursive: true });
            const filename = stack === 'react' ? 'Submission.tsx' : 'Submission.vue';
            writeFileSync(
              join(submissionDir, filename),
              buildBaselineCode(baselineId, stack, expectedSpec, figmaNodes),
              'utf8',
            );
            const routePath = `/${baselineId}/${stack}/${caseId}`;
            htmlMap.set(routePath, buildBaselineHtml(baselineId, caseConfig, figmaNodes, rootBox));
            baseUrl = `${synthServer.baseUrl}${routePath}`;
          }

          const report = await gradeSubmission({
            rootDir: ROOT_DIR,
            stack,
            caseDir,
            submissionDir,
            baseUrl,
            rootSelector: '#bench-root',
            outDir: runOutDir,
            skipBuildGate: true,
            skipIntegrityGate: true,
            browser,
          });

          const meta: BaselineRunMeta = {
            runId: `${baselineId}--${stack}`,
            label:
              baselineId === 'gold-reference'
                ? 'Gold Reference (SSOT)'
                : baselineId === 'baseline-naive-oneshot'
                  ? 'Baseline: Naive One-Shot'
                  : baselineId === 'baseline-no-ds'
                    ? 'Baseline: No Design System'
                    : 'Baseline: Pixel-Cheat (Absolute)',
            kind: 'synthetic-baseline',
            stack,
            caseId,
            inputMode: baselineId === 'baseline-no-ds' ? 'screenshot' : 'figma-json',
            dsContext: baselineId === 'gold-reference' ? 'agents-md' : 'none',
            round: 1,
            tokensIn: 0,
            tokensOut: 0,
            costUsd: 0,
            report,
          };

          writeFileSync(join(runOutDir, 'summary.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
          allMetas.push(meta);
        }
      }
    }

    // Hard assertions for all 30 Gold runs (15 React + 15 Vue 3)
    const goldReact = allMetas.filter((m) => m.runId === 'gold-reference--react');
    const goldVue = allMetas.filter((m) => m.runId === 'gold-reference--vue');
    for (const m of [...goldReact, ...goldVue]) {
      if (!m.report.gate.passed || m.report.scores.total < 92 || !m.report.scores.mergeReady) {
        throw new Error(
          `Gold sanity gate failed for ${m.stack}/${m.caseId}: total=${m.report.scores.total}, mergeReady=${m.report.scores.mergeReady}, d1=${m.report.scores.d1}, d2=${m.report.scores.d2}, d3=${m.report.scores.d3}, d4=${m.report.scores.d4}`,
        );
      }
    }
    for (const r of goldReact) {
      const v = goldVue.find((x) => x.caseId === r.caseId);
      if (v) {
        const delta = Math.abs(r.report.scores.total - v.report.scores.total);
        if (delta > 2.0) {
          throw new Error(
            `Dual-stack Gold parity failed on ${r.caseId}: React=${r.report.scores.total}, Vue=${v.report.scores.total}, delta=${delta}`,
          );
        }
      }
    }

    console.log(`Completed ${allMetas.length} real baseline runs. All ${goldReact.length + goldVue.length} Gold runs passed (total>=92, mergeReady=true, |React-Vue|<=2.0).`);
    return allMetas;
  } finally {
    await browser.close();
    reactServer.server.close();
    vueServer.server.close();
    synthServer.server.close();
    rmSync(tempWorkRoot, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  runAllBaselines().catch((err) => {
    console.error(err);
    process.exitCode = 1;
  });
}
