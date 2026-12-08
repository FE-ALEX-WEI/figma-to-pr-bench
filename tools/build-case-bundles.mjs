import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import {
  extractDomVisualNodes,
  findChromiumExecutable,
  freezeAnimations,
  parseToRgba,
  waitForSettled,
} from '../packages/grader/src/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const defs = JSON.parse(readFileSync(join(ROOT_DIR, 'sandbox/shared/case-definitions.json'), 'utf8'));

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
      if (!addr || typeof addr === 'string') {
        rejectServer(new Error('Failed to start static server'));
        return;
      }
      resolveServer({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function hexToFigmaPaint(hex) {
  const rgba = parseToRgba(hex);
  return [
    {
      type: 'SOLID',
      visible: true,
      opacity: 1,
      color: { r: Number(rgba.r.toFixed(4)), g: Number(rgba.g.toFixed(4)), b: Number(rgba.b.toFixed(4)), a: 1 },
    },
  ];
}

function pickFontFamily(text) {
  if (/^(ORD-|KP-|cp_|ORG-|#)/.test(text.trim()) && !/[\u4e00-\u9fff]/.test(text)) {
    return 'JetBrains Mono';
  }
  if (/[\u4e00-\u9fff]/.test(text)) {
    return 'Noto Sans SC';
  }
  return 'Inter';
}

function buildFigmaDocFromNodes(caseDef, vpName, nodes, rootBox, caseIndex) {
  const ns = caseIndex + 10;
  let seq = 2;
  const nextId = () => `${ns}:${seq++}`;

  const children = [];

  for (const node of nodes) {
    if (node.kind === 'surface') {
      let bgHex = node.bgColorHex;
      let cornerRadius = node.borderRadius ?? 0;

      // c15: inject off-scale dirty token noise into figma.json only
      if (caseDef.id === 'c15' && bgHex && bgHex.toLowerCase() === '#0f52d4') {
        bgHex = '#1455d8'; // subtle ΔE < 1.5 off-scale perturbation
      }
      if (caseDef.id === 'c15' && cornerRadius === 8) {
        cornerRadius = 7;
      }

      const figSurface = {
        id: nextId(),
        name: 'SurfaceContainer',
        type: caseDef.id === 'c13' ? 'RECTANGLE' : 'FRAME',
        visible: true,
        absoluteBoundingBox: { ...node.bbox },
        fills: bgHex ? hexToFigmaPaint(bgHex) : [],
        cornerRadius,
      };
      if (node.borderWidth && node.borderWidth > 0 && node.borderColorHex) {
        figSurface.strokes = hexToFigmaPaint(node.borderColorHex);
        figSurface.strokeWeight = node.borderWidth;
      }
      children.push(figSurface);
    } else if (node.kind === 'icon_or_media') {
      if (caseDef.id === 'c14') {
        // c14: ungrouped scattered vector paths inside Frame
        children.push({
          id: nextId(),
          name: 'IconVectorWrapper',
          type: 'FRAME',
          visible: true,
          absoluteBoundingBox: { ...node.bbox },
          children: [
            {
              id: nextId(),
              name: 'VectorPathA',
              type: 'VECTOR',
              visible: true,
              absoluteBoundingBox: {
                x: node.bbox.x + 2,
                y: node.bbox.y + 2,
                width: Math.max(4, node.bbox.width - 4),
                height: Math.max(4, node.bbox.height - 4),
              },
            },
          ],
        });
      } else {
        children.push({
          id: nextId(),
          name: 'IconGraphic',
          type: 'FRAME',
          visible: true,
          absoluteBoundingBox: { ...node.bbox },
          children: [
            {
              id: nextId(),
              name: 'Vector',
              type: 'VECTOR',
              visible: true,
              absoluteBoundingBox: { ...node.bbox },
            },
          ],
        });
      }
    } else if (node.kind === 'text' && node.text) {
      const fontFamily = pickFontFamily(node.text);
      const textNode = {
        id: nextId(),
        name: 'CopyText',
        type: 'TEXT',
        visible: true,
        characters: node.text,
        style: {
          fontFamily,
          fontSize: node.fontSize ?? 14,
          fontWeight: node.fontWeight ?? 400,
          lineHeightPx: node.lineHeight ?? 20,
        },
        fills: node.colorHex ? hexToFigmaPaint(node.colorHex) : hexToFigmaPaint('#12161d'),
        absoluteBoundingBox: { ...node.bbox },
      };

      // c08: mark mixed price run with characterStyleOverrides
      if (caseDef.id === 'c08' && node.text.includes('¥') && node.text.length > 3) {
        const len = node.text.length;
        textNode.characterStyleOverrides = Array.from({ length: len }, (_, i) => (i === 0 ? 1 : 0));
        textNode.styleOverrideTable = {
          '1': { fontFamily: 'Inter', fontSize: 16, fontWeight: 600 },
        };
      }

      children.push(textNode);
    }
  }

  let finalChildren = children;

  // c13: wrap into flat unstructured GROUP (no Auto Layout)
  if (caseDef.id === 'c13') {
    finalChildren = [
      {
        id: nextId(),
        name: 'Group 18',
        type: 'GROUP',
        visible: true,
        absoluteBoundingBox: { x: 0, y: 0, width: rootBox.width, height: rootBox.height },
        children,
      },
    ];
  }

  // c14: inject 6 redundant nested Frame wrappers + 3 visible:false hidden draft layers
  if (caseDef.id === 'c14') {
    let wrapped = children;
    for (let depth = 6; depth >= 1; depth -= 1) {
      wrapped = [
        {
          id: nextId(),
          name: `Frame 4273100${depth}`,
          type: 'FRAME',
          visible: true,
          absoluteBoundingBox: { x: 0, y: 0, width: rootBox.width, height: rootBox.height },
          children: wrapped,
        },
      ];
    }
    wrapped.push(
      {
        id: nextId(),
        name: 'old_draft_header_v1',
        type: 'TEXT',
        visible: false,
        characters: 'Deprecated Draft Banner',
        style: { fontFamily: 'Inter', fontSize: 14, fontWeight: 400, lineHeightPx: 20 },
        absoluteBoundingBox: { x: 24, y: 12, width: 180, height: 20 },
      },
      {
        id: nextId(),
        name: 'unused_card_backup',
        type: 'FRAME',
        visible: false,
        fills: hexToFigmaPaint('#ffffff'),
        absoluteBoundingBox: { x: 24, y: 40, width: 240, height: 120 },
      },
      {
        id: nextId(),
        name: 'hidden_note_2',
        type: 'TEXT',
        visible: false,
        characters: '废弃草稿说明',
        style: { fontFamily: 'Noto Sans SC', fontSize: 12, fontWeight: 400, lineHeightPx: 16 },
        absoluteBoundingBox: { x: 24, y: 200, width: 120, height: 16 },
      },
    );
    finalChildren = wrapped;
  }

  return {
    snapshotSource: 'synthetic-v0.1-baseline',
    viewport: vpName,
    document: {
      id: `${ns}:1`,
      name: caseDef.slug,
      type: 'FRAME',
      visible: true,
      clipsContent: true,
      absoluteBoundingBox: { x: 0, y: 0, width: rootBox.width, height: rootBox.height },
      fills: hexToFigmaPaint('#f9fafb'),
      children: finalChildren,
    },
  };
}

async function main() {
  const reactDist = join(ROOT_DIR, 'sandbox/react/dist');
  const { server, baseUrl } = await startStaticServer(reactDist);
  const chromiumLoc = findChromiumExecutable();
  const browser = await chromium.launch({ executablePath: chromiumLoc.executablePath, headless: true });

  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();

    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost') || url.startsWith('data:') || url.startsWith('blob:')) {
        return route.continue();
      }
      return route.abort();
    });

    for (let idx = 0; idx < defs.cases.length; idx += 1) {
      const caseDef = defs.cases[idx];
      const caseDir = join(ROOT_DIR, 'cases', caseDef.id);
      const refsDir = join(caseDir, 'references');
      const assetsDir = join(caseDir, 'assets');
      mkdirSync(refsDir, { recursive: true });
      mkdirSync(assetsDir, { recursive: true });
      writeFileSync(join(assetsDir, '.gitkeep'), '', 'utf8');

      const caseConfig = {
        id: caseDef.id,
        slug: caseDef.slug,
        name: caseDef.name,
        category: caseDef.category,
        seed3: caseDef.seed3,
        origin: caseDef.origin,
        isOriginal: caseDef.isOriginal,
        snapshotSource: 'synthetic-v0.1-baseline',
        viewports: caseDef.viewports,
        darkMode: caseDef.darkMode,
        allowedAbsoluteCount: caseDef.allowedAbsoluteCount,
        tokenPolicy: caseDef.tokenPolicy,
      };
      writeFileSync(join(caseDir, 'case.json'), JSON.stringify(caseConfig, null, 2) + '\n', 'utf8');
      writeFileSync(join(caseDir, 'expected-spec.json'), JSON.stringify(caseDef.expectedSpec, null, 2) + '\n', 'utf8');
      writeFileSync(join(caseDir, 'props.fixtures.json'), JSON.stringify(caseDef.fixtures, null, 2) + '\n', 'utf8');

      for (const vp of caseDef.viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(`${baseUrl}/?case=${caseDef.id}&fixture=default&theme=light`, { waitUntil: 'networkidle' });
        await freezeAnimations(page);
        await waitForSettled(page);

        const rootEl = await page.$('#bench-root');
        if (!rootEl) throw new Error(`#bench-root missing for ${caseDef.id}`);
        const pngBuf = await rootEl.screenshot();
        writeFileSync(join(refsDir, `${vp.name}-light.png`), pngBuf);

        const { nodes, rootBox } = await extractDomVisualNodes(page, '#bench-root');
        const figmaDoc = buildFigmaDocFromNodes(caseDef, vp.name, nodes, rootBox, idx);
        if (vp.name === 'desktop') {
          writeFileSync(join(caseDir, 'figma.json'), JSON.stringify(figmaDoc, null, 2) + '\n', 'utf8');
        } else {
          writeFileSync(join(caseDir, `figma-${vp.name}.json`), JSON.stringify(figmaDoc, null, 2) + '\n', 'utf8');
        }
      }

      // Export dark mode reference PNG for all 8 original Bench UI Kit cases
      if (caseDef.isOriginal) {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto(`${baseUrl}/?case=${caseDef.id}&fixture=default&theme=dark`, { waitUntil: 'networkidle' });
        await freezeAnimations(page);
        await waitForSettled(page);
        const darkRoot = await page.$('#bench-root');
        if (darkRoot) {
          writeFileSync(join(refsDir, 'desktop-dark.png'), await darkRoot.screenshot());
        }
      }

      if (caseDef.origin === 'remix-cc-by') {
        const attribution = `# Attribution (${caseDef.id.toUpperCase()} — ${caseDef.name})

- **Snapshot Provenance**: \`synthetic-v0.1-baseline\` (derived from Bench UI Kit clean reference layout for v0.1 offline reproducibility).
- **License**: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
- **Source Replacement Instructions**: When replacing \`figma.json\` and \`references/\` with a cleaned Figma Community CC BY 4.0 remix export via \`tools/figma-exporter\`, update the fields below:
  - **Source Title**: _Pending Figma Community Remix Link_
  - **Author**: _Pending Original Designer Credit_
  - **Source URL**: _Pending Figma Community URL_
  - **Modifications Made**:
    1. Replaced all text fonts with SIL OFL whitelist (\`Inter\` / \`Noto Sans SC\` / \`JetBrains Mono\`).
    2. Removed external images/logos and replaced copy with fictional neutral data.
    3. Rebound variables to \`Bench UI Kit\` (\`sandbox/shared/design-system.json\`).
`;
        writeFileSync(join(caseDir, 'ATTRIBUTION.md'), attribution, 'utf8');
      }
    }

    await context.close();
    console.log(`Built ${defs.cases.length} offline CaseBundles under cases/c01..c15.`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
