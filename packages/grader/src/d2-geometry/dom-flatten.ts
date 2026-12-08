import type { Page } from 'playwright-core';
import { GRADER_WEIGHTS } from '../config/weights.js';
import type { Box, VisualNode } from '../types.js';
import { compositeOver, deltaE2000, parseToRgba, rgbaToHex, type RgbaColor } from './color.js';

interface RawDomCandidate {
  id: string;
  kind: 'text' | 'surface' | 'icon_or_media';
  bbox: Box;
  text?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  rawColor?: string;
  rawBgColor?: string;
  parentBgChain: string[];
  borderRadius?: number;
  borderWidth?: number;
  rawBorderColor?: string;
  hasShadow?: boolean;
}

function resolveBgChain(chain: string[]): RgbaColor {
  let curr: RgbaColor = { r: 1, g: 1, b: 1, a: 1 };
  // chain is ordered from root/outermost -> nearest parent
  for (const raw of chain) {
    try {
      const parsed = parseToRgba(raw);
      if (parsed.a > 0.001) {
        curr = compositeOver(parsed, curr);
      }
    } catch {
      // Ignore unparseable inherited background string
    }
  }
  return curr;
}

export async function extractDomVisualNodes(
  page: Page,
  rootSelector = '#root > *, #app > *',
): Promise<{ nodes: VisualNode[]; rootBox: Box }> {
  // Guard against esbuild/tsx keepNames injecting __name() inside serialized page.evaluate closures
  await page.evaluate('globalThis.__name = globalThis.__name || function(t) { return t; };');
  const raw = await page.evaluate((selector) => {
    const rootEl =
      document.querySelector(selector) ||
      document.querySelector('#root') ||
      document.querySelector('#app') ||
      document.body;

    const rootRect = rootEl.getBoundingClientRect();
    const rootBox: Box = {
      x: 0,
      y: 0,
      width: Number(rootRect.width.toFixed(2)),
      height: Number(rootRect.height.toFixed(2)),
    };

    const candidates: RawDomCandidate[] = [];
    let seq = 0;

    function buildSelector(el: Element): string {
      if (el.id) return `#${el.id}`;
      const uiComp = el.getAttribute('data-ui-component');
      const parts: string[] = [];
      let curr: Element | null = el;
      let depth = 0;
      while (curr && curr !== document.body && depth < 4) {
        let seg = curr.tagName.toLowerCase();
        if (curr.parentElement) {
          const sameTag = Array.from(curr.parentElement.children).filter((c) => c.tagName === curr!.tagName);
          if (sameTag.length > 1) {
            seg += `:nth-of-type(${sameTag.indexOf(curr) + 1})`;
          }
        }
        parts.unshift(seg);
        curr = curr.parentElement;
        depth += 1;
      }
      return uiComp ? `${parts.join('>')}[data-ui-component="${uiComp}"]` : parts.join('>');
    }

    function intersect(a: Box, b: Box): Box | null {
      const x1 = Math.max(a.x, b.x);
      const y1 = Math.max(a.y, b.y);
      const x2 = Math.min(a.x + a.width, b.x + b.width);
      const y2 = Math.min(a.y + a.height, b.y + b.height);
      if (x2 <= x1 || y2 <= y1) return null;
      return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    }

    function toRelBox(rect: DOMRect, clip: Box | null): Box | null {
      const box: Box = {
        x: rect.left - rootRect.left,
        y: rect.top - rootRect.top,
        width: rect.width,
        height: rect.height,
      };
      const clipped = clip ? intersect(box, clip) : box;
      if (!clipped || clipped.width <= 0.2 || clipped.height <= 0.2) return null;
      return {
        x: Number(clipped.x.toFixed(2)),
        y: Number(clipped.y.toFixed(2)),
        width: Number(clipped.width.toFixed(2)),
        height: Number(clipped.height.toFixed(2)),
      };
    }

    function isHiddenElement(el: Element, cs: CSSStyleDeclaration, rect: DOMRect): boolean {
      if (cs.display === 'none' || cs.visibility === 'hidden') return true;
      if (parseFloat(cs.opacity || '1') <= 0.001) return true;
      // sr-only pattern
      if (rect.width <= 1.5 && rect.height <= 1.5 && cs.overflow === 'hidden') return true;
      return false;
    }

    function computeLineHeight(cs: CSSStyleDeclaration): number {
      const lh = parseFloat(cs.lineHeight);
      if (!Number.isNaN(lh)) return lh;
      const fs = parseFloat(cs.fontSize) || 16;
      return Number((fs * 1.2).toFixed(2));
    }

    function walk(el: Element, clip: Box | null, bgChain: string[], isRoot: boolean): void {
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (isHiddenElement(el, cs, rect)) return;

      const tag = el.tagName.toLowerCase();
      const relBox = toRelBox(rect, clip);
      const selectorPath = buildSelector(el);

      // Media / Icon atoms (do NOT recurse inside <svg>)
      if (tag === 'svg' || tag === 'img' || tag === 'canvas' || tag === 'video') {
        if (relBox) {
          candidates.push({
            id: `${selectorPath}#${++seq}`,
            kind: 'icon_or_media',
            bbox: relBox,
            parentBgChain: bgChain,
          });
        }
        return;
      }

      if (cs.backgroundImage && cs.backgroundImage !== 'none' && cs.backgroundImage.includes('url(') && relBox) {
        candidates.push({
          id: `${selectorPath}#${++seq}`,
          kind: 'icon_or_media',
          bbox: relBox,
          parentBgChain: bgChain,
        });
      }

      // Surface check (exclude outer root element itself, matching Figma root canvas exclusion)
      if (!isRoot && relBox) {
        const borderTopW = parseFloat(cs.borderTopWidth) || 0;
        const borderRightW = parseFloat(cs.borderRightWidth) || 0;
        const borderBottomW = parseFloat(cs.borderBottomWidth) || 0;
        const borderLeftW = parseFloat(cs.borderLeftWidth) || 0;
        const borderWidth = Number(((borderTopW + borderRightW + borderBottomW + borderLeftW) / 4).toFixed(2));

        const r1 = parseFloat(cs.borderTopLeftRadius) || 0;
        const r2 = parseFloat(cs.borderTopRightRadius) || 0;
        const r3 = parseFloat(cs.borderBottomRightRadius) || 0;
        const r4 = parseFloat(cs.borderBottomLeftRadius) || 0;
        const borderRadius = Number(((r1 + r2 + r3 + r4) / 4).toFixed(2));

        const hasShadow = Boolean(cs.boxShadow && cs.boxShadow !== 'none');

        candidates.push({
          id: `${selectorPath}#${++seq}`,
          kind: 'surface',
          bbox: relBox,
          rawBgColor: cs.backgroundColor,
          parentBgChain: bgChain,
          borderRadius,
          borderWidth,
          rawBorderColor: borderWidth > 0 ? cs.borderTopColor : undefined,
          hasShadow,
        });
      }

      const nextBgChain = [...bgChain, cs.backgroundColor];

      // Lightweight ::before / ::after decorative capture (e.g., unread dot or divider)
      for (const pseudo of ['::before', '::after'] as const) {
        const pcs = getComputedStyle(el, pseudo);
        const content = pcs.content;
        if (!content || content === 'none') continue;
        const pw = parseFloat(pcs.width) || 0;
        const ph = parseFloat(pcs.height) || 0;
        const cleanText = content.replace(/^["']|["']$/g, '').trim();
        if (cleanText.length > 0 && relBox) {
          candidates.push({
            id: `${selectorPath}${pseudo}#${++seq}`,
            kind: 'text',
            bbox: {
              x: relBox.x,
              y: relBox.y,
              width: pw > 0 ? pw : Math.min(relBox.width, cleanText.length * (parseFloat(pcs.fontSize) || 12)),
              height: ph > 0 ? ph : computeLineHeight(pcs),
            },
            text: cleanText,
            fontSize: parseFloat(pcs.fontSize) || 14,
            fontWeight: parseFloat(pcs.fontWeight) || 400,
            lineHeight: computeLineHeight(pcs),
            rawColor: pcs.color,
            parentBgChain: nextBgChain,
          });
        } else if (pw > 0 && ph > 0 && relBox) {
          candidates.push({
            id: `${selectorPath}${pseudo}#${++seq}`,
            kind: 'surface',
            bbox: {
              x: relBox.x,
              y: relBox.y,
              width: pw,
              height: ph,
            },
            rawBgColor: pcs.backgroundColor,
            parentBgChain: nextBgChain,
            borderRadius: parseFloat(pcs.borderTopLeftRadius) || 0,
            borderWidth: parseFloat(pcs.borderTopWidth) || 0,
            rawBorderColor: pcs.borderTopColor,
            hasShadow: Boolean(pcs.boxShadow && pcs.boxShadow !== 'none'),
          });
        }
      }

      // Form controls visible text (placeholder / value / select label)
      if ((tag === 'input' || tag === 'textarea') && relBox) {
        const input = el as HTMLInputElement | HTMLTextAreaElement;
        const displayedText = (input.value || input.placeholder || '').trim();
        if (displayedText) {
          candidates.push({
            id: `${selectorPath}#${++seq}`,
            kind: 'text',
            bbox: relBox,
            text: displayedText,
            fontSize: parseFloat(cs.fontSize) || 14,
            fontWeight: parseFloat(cs.fontWeight) || 400,
            lineHeight: computeLineHeight(cs),
            rawColor: cs.color,
            parentBgChain: nextBgChain,
          });
        }
      } else if (tag === 'select' && relBox) {
        const selEl = el as HTMLSelectElement;
        const displayedText = (selEl.selectedOptions[0]?.text ?? '').trim();
        if (displayedText) {
          candidates.push({
            id: `${selectorPath}#${++seq}`,
            kind: 'text',
            bbox: relBox,
            text: displayedText,
            fontSize: parseFloat(cs.fontSize) || 14,
            fontWeight: parseFloat(cs.fontWeight) || 400,
            lineHeight: computeLineHeight(cs),
            rawColor: cs.color,
            parentBgChain: nextBgChain,
          });
        }
      }

      // Contiguous Text nodes directly inside this element
      const childNodes = Array.from(el.childNodes);
      let textRun: Text[] = [];
      const flushTextRun = () => {
        if (textRun.length === 0) return;
        const combined = textRun.map((t) => t.nodeValue ?? '').join('').replace(/\s+/g, ' ').trim();
        if (combined) {
          const range = document.createRange();
          range.setStartBefore(textRun[0]!);
          range.setEndAfter(textRun[textRun.length - 1]!);
          const rRect = range.getBoundingClientRect();
          const tBox = toRelBox(rRect, clip);
          if (tBox) {
            candidates.push({
              id: `${selectorPath}#text-${++seq}`,
              kind: 'text',
              bbox: tBox,
              text: combined,
              fontSize: parseFloat(cs.fontSize) || 14,
              fontWeight: parseFloat(cs.fontWeight) || 400,
              lineHeight: computeLineHeight(cs),
              rawColor: cs.color,
              parentBgChain: nextBgChain,
            });
          }
        }
        textRun = [];
      };

      const overflowClip =
        cs.overflowX === 'hidden' ||
        cs.overflowX === 'clip' ||
        cs.overflowX === 'scroll' ||
        cs.overflowX === 'auto' ||
        cs.overflowY === 'hidden' ||
        cs.overflowY === 'clip' ||
        cs.overflowY === 'scroll' ||
        cs.overflowY === 'auto';

      const nextClip = overflowClip && relBox ? relBox : clip;

      for (const child of childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          textRun.push(child as Text);
        } else {
          flushTextRun();
          if (child.nodeType === Node.ELEMENT_NODE) {
            walk(child as Element, nextClip, nextBgChain, false);
          }
        }
      }
      flushTextRun();
    }

    const bodyBg = getComputedStyle(document.body).backgroundColor;
    const htmlBg = getComputedStyle(document.documentElement).backgroundColor;
    walk(rootEl, null, [htmlBg, bodyBg], true);

    return { rootBox, candidates };
  }, rootSelector);

  const nodes: VisualNode[] = [];
  for (const c of raw.candidates) {
    if (c.kind === 'icon_or_media') {
      nodes.push({ id: c.id, kind: 'icon_or_media', bbox: c.bbox });
      continue;
    }

    const parentBg = resolveBgChain(c.parentBgChain);

    if (c.kind === 'text') {
      let colorHex = '#000000';
      if (c.rawColor) {
        try {
          const fg = parseToRgba(c.rawColor);
          colorHex = rgbaToHex(fg.a < 1 ? compositeOver(fg, parentBg) : fg);
        } catch {
          // keep default
        }
      }
      nodes.push({
        id: c.id,
        kind: 'text',
        bbox: c.bbox,
        text: c.text,
        fontSize: c.fontSize,
        fontWeight: c.fontWeight,
        lineHeight: c.lineHeight,
        colorHex,
      });
      continue;
    }

    // Surface filtering in Node via exact culori ΔE > 2
    let bgColorHex: string | undefined;
    let hasVisibleBg = false;
    if (c.rawBgColor) {
      try {
        const bgRgba = parseToRgba(c.rawBgColor);
        if (bgRgba.a > 0.001) {
          const compositedBg = compositeOver(bgRgba, parentBg);
          if (deltaE2000(compositedBg, parentBg) > GRADER_WEIGHTS.d2.surfaceMinDeltaE) {
            hasVisibleBg = true;
            bgColorHex = rgbaToHex(compositedBg);
          }
        }
      } catch {
        // ignore
      }
    }

    let borderWidth = c.borderWidth ?? 0;
    let borderColorHex: string | undefined;
    if (borderWidth > 0 && c.rawBorderColor) {
      try {
        const bRgba = parseToRgba(c.rawBorderColor);
        if (bRgba.a <= 0.001) {
          borderWidth = 0;
        } else {
          borderColorHex = rgbaToHex(bRgba.a < 1 ? compositeOver(bRgba, parentBg) : bRgba);
        }
      } catch {
        borderWidth = 0;
      }
    }

    if (hasVisibleBg || borderWidth > 0 || c.hasShadow) {
      nodes.push({
        id: c.id,
        kind: 'surface',
        bbox: c.bbox,
        bgColorHex,
        borderRadius: c.borderRadius,
        borderWidth,
        borderColorHex,
      });
    }
  }

  return { nodes, rootBox: raw.rootBox };
}
