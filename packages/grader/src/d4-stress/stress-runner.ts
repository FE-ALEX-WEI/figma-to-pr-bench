import type { Page } from 'playwright-core';
import { GRADER_WEIGHTS } from '../config/weights.js';
import { compositeOver, parseToRgba, relativeLuminance, wcagContrastRatio, type RgbaColor } from '../d2-geometry/color.js';
import type {
  D4DarkModeResult,
  D4EmptyResult,
  D4OverflowResult,
  D4Result,
  D4ViewportResult,
} from '../types.js';

interface RawStressSnapshot {
  horizontalOverflowPx: number;
  textCollisions: number;
  silentClipCount: number;
  visibleTextDump: string;
}

interface RawDarkSnapshot {
  rootBgChain: string[];
  textItems: Array<{
    selector: string;
    textPreview: string;
    fontSize: number;
    fontWeight: number;
    rawColor: string;
    bgChain: string[];
  }>;
}

function resolveChain(chain: string[], fallbackBase: RgbaColor): RgbaColor {
  let curr = fallbackBase;
  for (const raw of chain) {
    try {
      const parsed = parseToRgba(raw);
      if (parsed.a > 0.001) {
        curr = compositeOver(parsed, curr);
      }
    } catch {
      // ignore invalid CSS color
    }
  }
  return curr;
}

async function sampleStressLayout(page: Page, rootSelector: string): Promise<RawStressSnapshot> {
  await page.evaluate('globalThis.__name = globalThis.__name || function(t) { return t; };');
  return page.evaluate((selector) => {
    const rootEl =
      document.querySelector(selector) ||
      document.querySelector('#root') ||
      document.querySelector('#app') ||
      document.body;

    const docOverflow = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    let maxElOverflow = docOverflow;

    // Check elements breaking past viewport unless safely contained in overflow-x: auto|scroll
    const allEls = Array.from(rootEl.querySelectorAll('*'));
    for (const el of allEls) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      let insideScrollContainer = false;
      let p = el.parentElement;
      while (p && p !== document.body) {
        const pcs = getComputedStyle(p);
        if (pcs.overflowX === 'auto' || pcs.overflowX === 'scroll') {
          insideScrollContainer = true;
          break;
        }
        p = p.parentElement;
      }
      if (insideScrollContainer) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.right > window.innerWidth + 1.5) {
        maxElOverflow = Math.max(maxElOverflow, Math.round(rect.right - window.innerWidth));
      }
    }

    // Visible text node boxes for collision detection
    const textBoxes: Array<{ el: Element; left: number; top: number; right: number; bottom: number; area: number }> = [];
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const content = (node.nodeValue ?? '').trim();
      if (!content || !node.parentElement) continue;
      const parent = node.parentElement;
      const cs = getComputedStyle(parent);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.001) {
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width <= 0.5 || r.height <= 0.5) continue;
      textBoxes.push({
        el: parent,
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        area: r.width * r.height,
      });
    }

    let textCollisions = 0;
    for (let i = 0; i < textBoxes.length; i += 1) {
      for (let j = i + 1; j < textBoxes.length; j += 1) {
        const a = textBoxes[i]!;
        const b = textBoxes[j]!;
        if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;

        const ix1 = Math.max(a.left, b.left);
        const iy1 = Math.max(a.top, b.top);
        const ix2 = Math.min(a.right, b.right);
        const iy2 = Math.min(a.bottom, b.bottom);
        if (ix2 <= ix1 || iy2 <= iy1) continue;

        const interArea = (ix2 - ix1) * (iy2 - iy1);
        const minArea = Math.min(a.area, b.area);
        if (minArea > 0 && interArea / minArea > 0.15) {
          textCollisions += 1;
        }
      }
    }

    // Silent horizontal hard clipping (overflow hidden/clip without ellipsis)
    let silentClipCount = 0;
    for (const el of allEls) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const hasDirectText = Array.from(el.childNodes).some(
        (c) => c.nodeType === Node.TEXT_NODE && (c.nodeValue ?? '').trim().length > 0,
      );
      if (!hasDirectText) continue;
      if (
        (cs.overflowX === 'hidden' || cs.overflowX === 'clip') &&
        cs.textOverflow !== 'ellipsis' &&
        el.scrollWidth > el.clientWidth + 2
      ) {
        silentClipCount += 1;
      }
    }

    const visibleTextDump = (rootEl as HTMLElement).innerText ?? '';
    return {
      horizontalOverflowPx: Number(maxElOverflow.toFixed(1)),
      textCollisions,
      silentClipCount,
      visibleTextDump,
    };
  }, rootSelector);
}

async function sampleDarkColors(page: Page, rootSelector: string): Promise<RawDarkSnapshot> {
  await page.evaluate('globalThis.__name = globalThis.__name || function(t) { return t; };');
  return page.evaluate((selector) => {
    const rootEl =
      document.querySelector(selector) ||
      document.querySelector('#root') ||
      document.querySelector('#app') ||
      document.body;

    const rootBgChain = [
      getComputedStyle(document.documentElement).backgroundColor,
      getComputedStyle(document.body).backgroundColor,
      getComputedStyle(rootEl).backgroundColor,
    ];
    if (rootEl.firstElementChild) {
      rootBgChain.push(getComputedStyle(rootEl.firstElementChild).backgroundColor);
    }

    const buildSelector = (el: Element): string => {
      if (el.id) return `#${el.id}`;
      const tag = el.tagName.toLowerCase();
      const cls = typeof el.className === 'string' && el.className.trim()
        ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
        : '';
      return `${tag}${cls}`;
    };

    const getBgChain = (el: Element): string[] => {
      const chain: string[] = [];
      let curr: Element | null = el;
      while (curr) {
        chain.unshift(getComputedStyle(curr).backgroundColor);
        curr = curr.parentElement;
      }
      return chain;
    };

    const textItems: RawDarkSnapshot['textItems'] = [];
    const seenEls = new Set<Element>();
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) {
      const txt = (node.nodeValue ?? '').trim();
      if (!txt || !node.parentElement || seenEls.has(node.parentElement)) continue;
      const el = node.parentElement;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0.001) {
        continue;
      }
      const r = el.getBoundingClientRect();
      if (r.width <= 0.5 || r.height <= 0.5) continue;

      seenEls.add(el);
      textItems.push({
        selector: buildSelector(el),
        textPreview: txt.slice(0, 40),
        fontSize: parseFloat(cs.fontSize) || 14,
        fontWeight: parseFloat(cs.fontWeight) || 400,
        rawColor: cs.color,
        bgChain: getBgChain(el),
      });
    }

    return { rootBgChain, textItems };
  }, rootSelector);
}

export async function runD4Stress(
  page: Page,
  options: {
    rootSelector?: string;
    darkMode?: boolean;
    viewports?: readonly number[];
    loadFixture?: (mode: 'default' | 'overflow' | 'empty') => Promise<void>;
    getRuntimeErrorCount?: () => number;
  },
): Promise<D4Result> {
  const rootSelector = options.rootSelector ?? '#root > *, #app > *';
  const viewportsToCheck = options.viewports ?? GRADER_WEIGHTS.d4.viewports;
  const originalViewport = page.viewportSize() ?? { width: 1440, height: 900 };

  if (options.loadFixture) {
    await options.loadFixture('default');
  }

  // 8.1 Multi-viewport overflow & text collisions (40%)
  const viewportResults: D4ViewportResult[] = [];
  for (const width of viewportsToCheck) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(20);
    const snap = await sampleStressLayout(page, rootSelector);
    const vpScore =
      snap.horizontalOverflowPx > 1
        ? 0
        : Math.max(0, 100 - snap.textCollisions * 25);
    viewportResults.push({
      width,
      horizontalOverflowPx: snap.horizontalOverflowPx,
      textCollisions: snap.textCollisions,
      score: vpScore,
    });
  }

  const viewportSafety =
    viewportResults.length > 0
      ? viewportResults.reduce((acc, r) => acc + r.score, 0) / viewportResults.length
      : 100;

  // Restore desktop viewport for dynamic stress & dark mode
  await page.setViewportSize(originalViewport);

  // 8.2 Dynamic content stress (35%): overflow + empty
  if (options.loadFixture) {
    await options.loadFixture('overflow');
  }
  await page.waitForTimeout(20);
  const overflowSnap = await sampleStressLayout(page, rootSelector);
  const overflowScore = Math.max(
    0,
    100 -
      (overflowSnap.horizontalOverflowPx > 1 ? 45 : 0) -
      overflowSnap.textCollisions * 25 -
      overflowSnap.silentClipCount * 15,
  );
  const overflowFixture: D4OverflowResult = {
    textCollisions: overflowSnap.textCollisions,
    horizontalOverflowPx: overflowSnap.horizontalOverflowPx,
    silentClipCount: overflowSnap.silentClipCount,
    score: overflowScore,
  };

  const errorsBeforeEmpty = options.getRuntimeErrorCount?.() ?? 0;
  if (options.loadFixture) {
    await options.loadFixture('empty');
  }
  await page.waitForTimeout(20);
  const emptySnap = await sampleStressLayout(page, rootSelector);
  const errorsAfterEmpty = options.getRuntimeErrorCount?.() ?? 0;
  const emptyErrors = Math.max(0, errorsAfterEmpty - errorsBeforeEmpty);
  const placeholderMatches = Array.from(
    new Set(emptySnap.visibleTextDump.match(/\b(undefined|null|NaN)\b/g) ?? []),
  );
  const emptyScore =
    emptyErrors > 0 ? 0 : Math.max(0, 100 - placeholderMatches.length * 40);
  const emptyFixture: D4EmptyResult = {
    runtimeErrors: emptyErrors,
    rawPlaceholderTokens: placeholderMatches,
    score: emptyScore,
  };

  const dynamicStress = 0.6 * overflowScore + 0.4 * emptyScore;

  // Restore default fixture before Dark Mode
  if (options.loadFixture) {
    await options.loadFixture('default');
    await page.waitForTimeout(20);
  }

  // 8.3 Dark Mode stress (25%)
  let darkModeResult: D4DarkModeResult | undefined;
  const darkEnabled = options.darkMode !== false;

  if (darkEnabled) {
    const lightSnap = await sampleDarkColors(page, rootSelector);
    const lightRootColor = resolveChain(lightSnap.rootBgChain, { r: 1, g: 1, b: 1, a: 1 });
    const rootLuminanceBefore = Number(relativeLuminance(lightRootColor).toFixed(4));

    await page.emulateMedia({ colorScheme: 'dark' });
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
    });
    await page.waitForTimeout(20);

    const darkSnap = await sampleDarkColors(page, rootSelector);
    // In dark mode, if document root didn't paint opaque background, measure over dark fallback only if css set one;
    // actually resolve over white first so hardcoded white-bg stays detectable as high luminance!
    const darkRootColor = resolveChain(darkSnap.rootBgChain, { r: 1, g: 1, b: 1, a: 1 });
    const rootLuminanceAfter = Number(relativeLuminance(darkRootColor).toFixed(4));
    const luminanceDropped =
      rootLuminanceAfter < rootLuminanceBefore - 0.15 || rootLuminanceAfter < 0.25;

    const contrastFailures: D4DarkModeResult['contrastFailures'] = [];
    for (const item of darkSnap.textItems) {
      const effectiveBg = resolveChain(item.bgChain, { r: 1, g: 1, b: 1, a: 1 });
      try {
        const fg = parseToRgba(item.rawColor);
        const ratio = wcagContrastRatio(fg, effectiveBg);
        const isLarge = item.fontSize >= 18 || (item.fontSize >= 14 && item.fontWeight >= 700);
        const minRequired = isLarge
          ? GRADER_WEIGHTS.d4.wcagContrast.largeTextMin
          : GRADER_WEIGHTS.d4.wcagContrast.normalTextMin;
        if (ratio < minRequired) {
          contrastFailures.push({
            selector: item.selector,
            textPreview: item.textPreview,
            ratio: Number(ratio.toFixed(2)),
            minRequired,
          });
        }
      } catch {
        // Ignore unparseable color
      }
    }

    const checked = darkSnap.textItems.length;
    const passRatio = checked > 0 ? Math.max(0, (checked - contrastFailures.length) / checked) : 1;
    let darkScore = 100 * passRatio;
    if (!luminanceDropped) {
      darkScore = Math.min(darkScore, 30);
    }

    darkModeResult = {
      rootLuminanceBefore,
      rootLuminanceAfter,
      luminanceDropped,
      contrastFailures,
      totalTextChecked: checked,
      score: Number(darkScore.toFixed(2)),
    };

    // Clean up dark mode simulation
    await page.emulateMedia({ colorScheme: 'light' });
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
    });
  }

  let score: number;
  if (darkModeResult) {
    score =
      GRADER_WEIGHTS.d4.viewportSafety * viewportSafety +
      GRADER_WEIGHTS.d4.dynamicStress * dynamicStress +
      GRADER_WEIGHTS.d4.darkMode * darkModeResult.score;
  } else {
    const sumW = GRADER_WEIGHTS.d4.viewportSafety + GRADER_WEIGHTS.d4.dynamicStress;
    score =
      (GRADER_WEIGHTS.d4.viewportSafety / sumW) * viewportSafety +
      (GRADER_WEIGHTS.d4.dynamicStress / sumW) * dynamicStress;
  }

  return {
    score: Number(Math.min(100, Math.max(0, score)).toFixed(2)),
    breakdown: {
      viewportSafety: Number(viewportSafety.toFixed(2)),
      dynamicStress: Number(dynamicStress.toFixed(2)),
      darkMode: darkModeResult ? darkModeResult.score : null,
    },
    viewports: viewportResults,
    overflowFixture,
    emptyFixture,
    darkMode: darkModeResult,
  };
}
