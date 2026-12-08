import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { findChromiumExecutable } from './find-chromium.mjs';

const TEST_HTML = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <style>
      body { margin: 0; padding: 24px; background: #fff; color: #111; }
      .sample { margin-bottom: 12px; padding: 0; border: 0; }
      .inter-14 { font-family: "Inter", sans-serif; font-size: 14px; line-height: 20px; }
      .noto-14 { font-family: "Noto Sans SC", sans-serif; font-size: 14px; line-height: 20px; }
      .mixed-14 { font-family: "Inter", "Noto Sans SC", sans-serif; font-size: 14px; line-height: 20px; width: 220px; }
      .mixed-24 { font-family: "Inter", "Noto Sans SC", sans-serif; font-size: 24px; line-height: 32px; font-weight: 700; }
      .mono-12 { font-family: "JetBrains Mono", monospace; font-size: 12px; line-height: 16px; }
      .inter-16 { font-family: "Inter", sans-serif; font-size: 16px; line-height: 24px; }
    </style>
  </head>
  <body>
    <div id="s1" class="sample inter-14">Order Overview 2026</div>
    <div id="s2" class="sample noto-14">订单概览与发货状态</div>
    <div id="s3" class="sample mixed-14">订单概览 Order Overview 2026 跨国物流工单处理进度</div>
    <div id="s4" class="sample mixed-24">¥1,299.00 / 年订阅方案</div>
    <div id="s5" class="sample mono-12">ORD-2026-CNUS-998172635412</div>
    <div id="s6" class="sample inter-16">Body 16px/24px Baseline Check</div>
  </body>
</html>`;

function startHtmlServer() {
  return new Promise((resolveServer) => {
    const server = createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(TEST_HTML);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolveServer({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

const chromiumInfo = findChromiumExecutable();
const browser = await chromium.launch({ executablePath: chromiumInfo.executablePath, headless: true });
const { server, url } = await startHtmlServer();

try {
  const context = await browser.newContext({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
  const page = await context.newPage();

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);

  const result = await page.evaluate(() => {
    const fontFamiliesToCheck = ['Inter', 'Noto Sans SC', 'JetBrains Mono'];
    const fontAvailability = fontFamiliesToCheck.map((family) => ({
      family,
      documentFontsCheck14px: document.fonts.check(`14px "${family}"`),
    }));

    const loadedFaces = Array.from(document.fonts)
      .filter((f) => f.status === 'loaded')
      .map((f) => ({ family: f.family, weight: f.weight, style: f.style }));

    const samples = Array.from(document.querySelectorAll('.sample')).map((el) => {
      const cs = getComputedStyle(el);
      const elRect = el.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(el);
      const rangeRect = range.getBoundingClientRect();
      const rangeLines = range.getClientRects().length;

      return {
        id: el.id,
        text: el.textContent,
        computedFontFamily: cs.fontFamily,
        fontSizePx: parseFloat(cs.fontSize),
        lineHeightPx: parseFloat(cs.lineHeight),
        elementRect: {
          width: Number(elRect.width.toFixed(2)),
          height: Number(elRect.height.toFixed(2)),
          top: Number(elRect.top.toFixed(2)),
          bottom: Number(elRect.bottom.toFixed(2)),
        },
        rangeRect: {
          width: Number(rangeRect.width.toFixed(2)),
          height: Number(rangeRect.height.toFixed(2)),
          top: Number(rangeRect.top.toFixed(2)),
          bottom: Number(rangeRect.bottom.toFixed(2)),
          clientRectLines: rangeLines,
        },
        topInsetPx: Number((rangeRect.top - elRect.top).toFixed(2)),
        bottomInsetPx: Number((elRect.bottom - rangeRect.bottom).toFixed(2)),
        rangeVsLineHeightDeltaPx: Number((rangeRect.height - parseFloat(cs.lineHeight)).toFixed(2)),
      };
    });

    return {
      platform: navigator.platform,
      documentFontsStatus: document.fonts.status,
      fontAvailability,
      loadedFacesCount: loadedFaces.length,
      samples,
    };
  });

  console.log(JSON.stringify({
    chromium: { ...chromiumInfo, browserVersion: browser.version() },
    note: 'Host macOS probe; Linux Docker container font rasterization must be verified once Docker daemon is running.',
    ...result,
  }, null, 2));
} finally {
  await browser.close();
  server.close();
}
