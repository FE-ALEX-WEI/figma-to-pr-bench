import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { GRADER_WEIGHTS } from '../config/weights.js';
import { deltaE2000, parseToRgba } from '../d2-geometry/color.js';
import type { CaseConfig, D1Result, D1Violation, DesignSystemSpec, ExpectedSpec } from '../types.js';
import type { StaticFacts } from './ir.js';

const COLOR_EXEMPT = new Set(['transparent', 'currentcolor', 'inherit', 'initial', 'unset']);
const NAMED_COLORS = new Set([
  'white', 'black', 'red', 'blue', 'green', 'yellow', 'orange', 'purple', 'pink', 'gray', 'grey',
  'silver', 'maroon', 'navy', 'teal', 'aqua', 'lime', 'olive', 'fuchsia', 'coral', 'crimson', 'indigo',
]);

const TW_PALETTE_FAMILIES =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const TW_PALETTE_RE = new RegExp(`^(${TW_PALETTE_FAMILIES})-(50|100|200|300|400|500|600|700|800|900|950)$`);
const TW_BARE_PALETTE_RE = /^(white|black)$/;

const COLOR_PREFIX_RE = /^(bg|text|border|border-[trblxy]|ring|outline|fill|stroke|from|via|to|divide|decoration|accent|caret|placeholder)-(.+)$/;
const SPACING_PREFIX_RE = /^-?(p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(.+)$/;
const RADIUS_PREFIX_RE = /^(rounded|rounded-[trbl]{1,2}|rounded-[se][se]?)-(.+)$/;
const SHADOW_PREFIX_RE = /^shadow-(.+)$/;

const CSS_COLOR_PROPS = new Set([
  'color', 'background-color', 'background', 'border-color', 'border-top-color',
  'border-right-color', 'border-bottom-color', 'border-left-color', 'outline-color', 'fill', 'stroke',
]);
const CSS_SPACING_PROPS = new Set([
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'gap', 'row-gap', 'column-gap',
]);
const CSS_RADIUS_PROPS = new Set([
  'border-radius', 'border-top-left-radius', 'border-top-right-radius',
  'border-bottom-right-radius', 'border-bottom-left-radius',
]);
const CSS_POSITION_OFFSET_PROPS = new Set(['top', 'right', 'bottom', 'left', 'inset', 'inset-block', 'inset-inline']);

const FONT_SIZE_SCALES = new Set(['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl']);

export function collectSubmissionFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSubmissionFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx|vue|css)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results.sort();
}

function splitTailwindModifiers(rawToken: string): { base: string; important: boolean } {
  let token = rawToken;
  // Split variant prefixes on ':' outside [...]
  let depth = 0;
  let lastColon = -1;
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i];
    if (ch === '[') depth += 1;
    else if (ch === ']' && depth > 0) depth -= 1;
    else if (ch === ':' && depth === 0) lastColon = i;
  }
  if (lastColon >= 0) token = token.slice(lastColon + 1);

  let important = false;
  if (token.startsWith('!')) {
    important = true;
    token = token.slice(1);
  }
  if (token.endsWith('!')) {
    important = true;
    token = token.slice(0, -1);
  }
  return { base: token, important };
}

function looksLikeColorLiteral(val: string): boolean {
  const lower = val.trim().toLowerCase();
  if (!lower || COLOR_EXEMPT.has(lower)) return false;
  if (/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(lower)) return true;
  if (/^(rgba?|hsla?|oklch|oklab|color)\(/i.test(lower)) return true;
  return NAMED_COLORS.has(lower);
}

function looksLikeLengthLiteral(val: string): boolean {
  return /^-?\d+(\.\d+)?(px|rem|em|ch|vh|vw|%)$/i.test(val.trim());
}

function suggestNearestColorToken(rawColor: string, ds: DesignSystemSpec, preferredRole?: string): string {
  try {
    const rgba = parseToRgba(rawColor);
    const candidates = ds.tokens.color.filter((c) => !preferredRole || c.role === preferredRole);
    const pool = candidates.length > 0 ? candidates : ds.tokens.color;
    let best = pool[0]!;
    let bestDelta = Infinity;
    for (const c of pool) {
      const d = deltaE2000(rgba, c.light);
      if (d < bestDelta) {
        bestDelta = d;
        best = c;
      }
    }
    return `替换为语义 Token（如 ${best.name} / var(${best.cssVar})，ΔE≈${bestDelta.toFixed(1)}）`;
  } catch {
    return '替换为 design-system.json 中定义的语义颜色 Token';
  }
}

function suggestNearestPxToken(pxValue: number, list: Array<{ name: string; px: number }>, prefix: string): string {
  let best = list[0]!;
  let bestDiff = Infinity;
  for (const item of list) {
    const diff = Math.abs(item.px - pxValue);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = item;
    }
  }
  return `替换为最接近的刻度 Token: ${prefix}${best.name} (${best.px}px)`;
}

function parsePx(raw: string): number | null {
  const m = /^(-?\d+(?:\.\d+)?)px$/i.exec(raw.trim());
  return m ? Number(m[1]) : null;
}

function stripTwOpacity(colorPart: string): string {
  const slashIdx = colorPart.indexOf('/');
  return slashIdx >= 0 ? colorPart.slice(0, slashIdx) : colorPart;
}

export function scoreD1(
  facts: StaticFacts,
  expectedSpec: ExpectedSpec,
  caseConfig: CaseConfig,
  ds: DesignSystemSpec,
  runtimeComponentCounts?: ReadonlyMap<string, number>,
): D1Result {
  const violations: D1Violation[] = [];
  const semanticColorNames = new Set(ds.tokens.color.map((c) => c.name));
  const forbiddenTagMap = new Map<string, string>();
  const allowedRaw = new Set((caseConfig.allowRawTags ?? []).map((t) => t.toLowerCase()));
  for (const comp of ds.components) {
    for (const rawTag of comp.forbiddenRawTags) {
      if (!allowedRaw.has(rawTag.toLowerCase())) {
        forbiddenTagMap.set(rawTag.toLowerCase(), comp.canonicalName);
      }
    }
  }

  // --- D1.1: Component Reuse ---
  const actualCounts = new Map<string, number>();
  const observedVariants = new Map<string, Map<string, Set<string>>>();

  for (const el of facts.elements) {
    if (el.resolvedCanonicalComponent) {
      const name = el.resolvedCanonicalComponent;
      actualCounts.set(name, (actualCounts.get(name) ?? 0) + 1);
      if (!observedVariants.has(name)) observedVariants.set(name, new Map());
      const vMap = observedVariants.get(name)!;
      for (const p of el.props) {
        if (p.staticValue !== undefined) {
          if (!vMap.has(p.name)) vMap.set(p.name, new Set());
          vMap.get(p.name)!.add(p.staticValue);
        }
      }
    }
  }

  const hasSpoofedDataUiAttr = facts.elements.some((el) =>
    el.props.some((p) => p.name === 'data-ui-component'),
  );

  let totalRequired = 0;
  let effectiveMatched = 0;
  for (const req of expectedSpec.components) {
    totalRequired += req.minCount;
    const staticCount = actualCounts.get(req.canonicalName) ?? 0;
    const runtimeCount =
      staticCount > 0 && !hasSpoofedDataUiAttr
        ? (runtimeComponentCounts?.get(req.canonicalName) ?? 0)
        : 0;
    const actual = Math.max(staticCount, runtimeCount);
    const capped = Math.min(actual, req.minCount);
    if (actual < req.minCount) {
      violations.push({
        file: facts.elements[0]?.file ?? 'submission',
        line: 1,
        rule: 'missing-component',
        severityWeight: 1,
        actual: `组件 ${req.canonicalName} 仅使用 ${actual}/${req.minCount} 次`,
        suggestedFix: `从 @/components/ui 引入并复用 <${req.canonicalName}>`,
      });
    }

    let variantPenaltyRatio = 0;
    if (req.expectedVariants && capped > 0) {
      let totalVariantValues = 0;
      let missingVariantValues = 0;
      const obsMap = observedVariants.get(req.canonicalName);
      for (const [propName, values] of Object.entries(req.expectedVariants)) {
        for (const val of values) {
          totalVariantValues += 1;
          if (!obsMap?.get(propName)?.has(val)) {
            missingVariantValues += 1;
            violations.push({
              file: facts.elements[0]?.file ?? 'submission',
              line: 1,
              rule: 'missing-component',
              severityWeight: 0.5,
              actual: `${req.canonicalName} 缺少期望属性 ${propName}="${val}"`,
              suggestedFix: `为 <${req.canonicalName}> 传入 ${propName}="${val}"`,
            });
          }
        }
      }
      if (totalVariantValues > 0) {
        variantPenaltyRatio = 0.20 * (missingVariantValues / totalVariantValues);
      }
    }

    effectiveMatched += capped * (1 - variantPenaltyRatio);
  }

  let rawForbiddenCount = 0;
  for (const el of facts.elements) {
    if (!el.isCustomComponent) {
      const replacement = forbiddenTagMap.get(el.tag.toLowerCase());
      if (replacement) {
        rawForbiddenCount += 1;
        violations.push({
          file: el.file,
          line: el.line,
          rule: 'raw-forbidden-tag',
          severityWeight: 1,
          actual: `裸写原生标签 <${el.tag}>`,
          suggestedFix: `替换为规范组件 <${replacement}>`,
        });
      }
    }
  }

  const baseCoverage = totalRequired > 0 ? effectiveMatched / totalRequired : 1;
  const rawPenalty = Math.min(0.30, 0.10 * rawForbiddenCount);
  const d1ComponentReuse = 100 * Math.max(0, baseCoverage - rawPenalty);

  // --- D1.2 & D1.3 ---
  let totalTokenizableAtoms = 0;
  let weightedTokenViolations = 0;
  let totalAbsoluteCount = 0;
  let excessPixelOffsetsOnAbsolute = 0;
  let importantCount = 0;

  for (const el of facts.elements) {
    let elementHasAbsolute = false;
    const elementPixelOffsets: string[] = [];

    for (const rawTok of el.classTokens) {
      const { base, important } = splitTailwindModifiers(rawTok);
      if (important) {
        importantCount += 1;
        violations.push({
          file: el.file,
          line: el.line,
          rule: 'important-override',
          severityWeight: 1,
          actual: rawTok,
          suggestedFix: '移除 !important / ! 强制覆盖，改用语义 Token 或组件变体',
        });
      }

      if (base === 'absolute' || base === 'fixed') {
        elementHasAbsolute = true;
        totalAbsoluteCount += 1;
      }

      const posOffsetMatch = /^(top|right|bottom|left|inset|inset-x|inset-y)-\[([^\]]+)\]$/.exec(base);
      if (posOffsetMatch && parsePx(posOffsetMatch[2]!) !== null) {
        elementPixelOffsets.push(rawTok);
      }

      // Check text-[...] (fontSize vs color)
      const textArb = /^text-\[([^\]]+)\]$/.exec(base);
      if (textArb) {
        const inner = textArb[1]!;
        totalTokenizableAtoms += 1;
        if (looksLikeColorLiteral(inner) || inner.startsWith('color:')) {
          const clean = inner.replace(/^color:/, '');
          weightedTokenViolations += 1;
          violations.push({
            file: el.file,
            line: el.line,
            rule: 'hardcoded-color',
            severityWeight: 1,
            actual: rawTok,
            suggestedFix: suggestNearestColorToken(clean, ds, 'text'),
          });
        } else if (looksLikeLengthLiteral(inner) || inner.startsWith('length:')) {
          const px = parsePx(inner.replace(/^length:/, ''));
          weightedTokenViolations += 1;
          violations.push({
            file: el.file,
            line: el.line,
            rule: 'arbitrary-value',
            severityWeight: 1,
            actual: rawTok,
            suggestedFix:
              px !== null
                ? suggestNearestPxToken(px, ds.tokens.fontSize, 'text-')
                : '使用标准字阶 Token（text-xs .. text-3xl）',
          });
        }
        continue;
      }

      // Color prefixes
      const colorMatch = COLOR_PREFIX_RE.exec(base);
      if (colorMatch) {
        const prefix = colorMatch[1]!;
        const target = stripTwOpacity(colorMatch[2]!);
        const arb = /^\[([^\]]+)\]$/.exec(target);
        if (arb) {
          const inner = arb[1]!;
          if (looksLikeColorLiteral(inner) || inner.startsWith('color:')) {
            totalTokenizableAtoms += 1;
            weightedTokenViolations += 1;
            const roleHint = prefix === 'text' ? 'text' : prefix.startsWith('border') ? 'border' : undefined;
            violations.push({
              file: el.file,
              line: el.line,
              rule: 'hardcoded-color',
              severityWeight: 1,
              actual: rawTok,
              suggestedFix: suggestNearestColorToken(inner.replace(/^color:/, ''), ds, roleHint),
            });
          } else if (prefix.startsWith('border') && looksLikeLengthLiteral(inner)) {
            // border-[2px] is border width, not color
          }
          continue;
        }

        if (semanticColorNames.has(target) || COLOR_EXEMPT.has(target.toLowerCase())) {
          totalTokenizableAtoms += 1;
          continue;
        }

        if (TW_PALETTE_RE.test(target) || TW_BARE_PALETTE_RE.test(target)) {
          totalTokenizableAtoms += 1;
          if (caseConfig.tokenPolicy === 'strict-semantic') {
            weightedTokenViolations += 0.5;
            violations.push({
              file: el.file,
              line: el.line,
              rule: 'non-semantic-palette',
              severityWeight: 0.5,
              actual: rawTok,
              suggestedFix: `改用语义颜色 Token（如 ${prefix}-primary / ${prefix}-surface / ${prefix}-fg-primary）`,
            });
          }
          continue;
        }

        if (prefix === 'text' && FONT_SIZE_SCALES.has(target)) {
          totalTokenizableAtoms += 1;
          continue;
        }
      }

      // Spacing prefixes
      const spacingMatch = SPACING_PREFIX_RE.exec(base);
      if (spacingMatch) {
        const scale = spacingMatch[2]!;
        totalTokenizableAtoms += 1;
        const arb = /^\[([^\]]+)\]$/.exec(scale);
        if (arb) {
          const px = parsePx(arb[1]!);
          weightedTokenViolations += 1;
          violations.push({
            file: el.file,
            line: el.line,
            rule: 'arbitrary-value',
            severityWeight: 1,
            actual: rawTok,
            suggestedFix:
              px !== null
                ? suggestNearestPxToken(px, ds.tokens.spacing, `${spacingMatch[1]}-`)
                : '改用标准间距刻度（如 p-4 / gap-3）',
          });
        }
        continue;
      }

      // Radius prefixes
      if (base === 'rounded' || RADIUS_PREFIX_RE.test(base)) {
        totalTokenizableAtoms += 1;
        const rMatch = RADIUS_PREFIX_RE.exec(base);
        const arb = rMatch ? /^\[([^\]]+)\]$/.exec(rMatch[2]!) : null;
        if (arb) {
          const px = parsePx(arb[1]!);
          weightedTokenViolations += 1;
          violations.push({
            file: el.file,
            line: el.line,
            rule: 'arbitrary-value',
            severityWeight: 1,
            actual: rawTok,
            suggestedFix:
              px !== null
                ? suggestNearestPxToken(px, ds.tokens.radius, 'rounded-')
                : '改用圆角 Token（rounded-sm / rounded-md / rounded-lg）',
          });
        }
        continue;
      }

      // Shadow
      if (base === 'shadow' || SHADOW_PREFIX_RE.test(base)) {
        totalTokenizableAtoms += 1;
        const sMatch = SHADOW_PREFIX_RE.exec(base);
        if (sMatch && /^\[.+\]$/.test(sMatch[1]!)) {
          weightedTokenViolations += 1;
          violations.push({
            file: el.file,
            line: el.line,
            rule: 'arbitrary-value',
            severityWeight: 1,
            actual: rawTok,
            suggestedFix: '改用阴影 Token（shadow-sm / shadow-md / shadow-lg）',
          });
        }
      }
    }

    // Inline styles on element
    for (const styleDecl of el.inlineStyles) {
      const prop = styleDecl.prop.toLowerCase();
      let val = styleDecl.value;
      if (/!important/i.test(val)) {
        importantCount += 1;
        val = val.replace(/!important/gi, '').trim();
        violations.push({
          file: el.file,
          line: el.line,
          rule: 'important-override',
          severityWeight: 1,
          actual: `style ${prop}: ${styleDecl.value}`,
          suggestedFix: '移除内联 !important',
        });
      }

      if (prop === 'position' && (val === 'absolute' || val === 'fixed')) {
        elementHasAbsolute = true;
        totalAbsoluteCount += 1;
      }

      if (CSS_POSITION_OFFSET_PROPS.has(prop) && parsePx(val) !== null) {
        elementPixelOffsets.push(`${prop}: ${val}`);
      }

      const usesVar = /var\(--/.test(val);
      if (CSS_COLOR_PROPS.has(prop)) {
        totalTokenizableAtoms += 1;
        if (!usesVar && looksLikeColorLiteral(val)) {
          weightedTokenViolations += 1;
          violations.push({
            file: el.file,
            line: el.line,
            rule: 'hardcoded-color',
            severityWeight: 1,
            actual: `style ${prop}: ${val}`,
            suggestedFix: suggestNearestColorToken(val, ds),
          });
        }
      } else if (CSS_SPACING_PROPS.has(prop) || CSS_RADIUS_PROPS.has(prop) || prop === 'font-size' || prop === 'box-shadow') {
        totalTokenizableAtoms += 1;
        if (!usesVar && !/^(0(px)?|auto|inherit|none)$/i.test(val)) {
          weightedTokenViolations += 1;
          violations.push({
            file: el.file,
            line: el.line,
            rule: 'arbitrary-value',
            severityWeight: 1,
            actual: `style ${prop}: ${val}`,
            suggestedFix: '改用语义 Tailwind Token 或 var(--ds-*) 变量',
          });
        }
      }
    }

    if (elementHasAbsolute && elementPixelOffsets.length > 0) {
      excessPixelOffsetsOnAbsolute += elementPixelOffsets.length;
      for (const off of elementPixelOffsets) {
        violations.push({
          file: el.file,
          line: el.line,
          rule: 'excess-absolute',
          severityWeight: 1,
          actual: `绝对定位硬编码坐标: ${off}`,
          suggestedFix: '移除绝对定位像素偏移，改用 Flex / Grid 自适应布局',
        });
      }
    }
  }

  // Standalone CSS / <style> decls
  for (const decl of facts.cssDecls) {
    if (decl.important) {
      importantCount += 1;
      violations.push({
        file: decl.file,
        line: decl.line,
        rule: 'important-override',
        severityWeight: 1,
        actual: `${decl.prop}: ${decl.value} !important`,
        suggestedFix: '移除 CSS !important',
      });
    }
    if (decl.prop === 'position' && (decl.value === 'absolute' || decl.value === 'fixed')) {
      totalAbsoluteCount += 1;
    }
    if (CSS_POSITION_OFFSET_PROPS.has(decl.prop) && parsePx(decl.value) !== null) {
      excessPixelOffsetsOnAbsolute += 1;
      violations.push({
        file: decl.file,
        line: decl.line,
        rule: 'excess-absolute',
        severityWeight: 1,
        actual: `${decl.prop}: ${decl.value}`,
        suggestedFix: '避免 CSS 硬编码像素定位，改用 Flex / Grid',
      });
    }

    const usesVar = /var\(--/.test(decl.value);
    if (CSS_COLOR_PROPS.has(decl.prop)) {
      totalTokenizableAtoms += 1;
      if (!usesVar && looksLikeColorLiteral(decl.value)) {
        weightedTokenViolations += 1;
        violations.push({
          file: decl.file,
          line: decl.line,
          rule: 'hardcoded-color',
          severityWeight: 1,
          actual: `${decl.prop}: ${decl.value}`,
          suggestedFix: suggestNearestColorToken(decl.value, ds),
        });
      }
    } else if (
      CSS_SPACING_PROPS.has(decl.prop) ||
      CSS_RADIUS_PROPS.has(decl.prop) ||
      decl.prop === 'font-size' ||
      decl.prop === 'box-shadow'
    ) {
      totalTokenizableAtoms += 1;
      if (!usesVar && !/^(0(px)?|auto|inherit|none)$/i.test(decl.value)) {
        weightedTokenViolations += 1;
        violations.push({
          file: decl.file,
          line: decl.line,
          rule: 'arbitrary-value',
          severityWeight: 1,
          actual: `${decl.prop}: ${decl.value}`,
          suggestedFix: '改用语义 Token 或 CSS 变量 var(--ds-*)',
        });
      }
    }
  }

  const excessAbsolute = Math.max(0, totalAbsoluteCount - caseConfig.allowedAbsoluteCount);
  if (excessAbsolute > 0) {
    violations.push({
      file: facts.elements[0]?.file ?? 'submission',
      line: 1,
      rule: 'excess-absolute',
      severityWeight: 1,
      actual: `position: absolute/fixed 共 ${totalAbsoluteCount} 处（允许上限 ${caseConfig.allowedAbsoluteCount}）`,
      suggestedFix: '将流式页面中的 absolute/fixed 替换为 Flex / Grid 排版',
    });
  }

  const d1TokenCompliance =
    100 * Math.max(0, 1 - weightedTokenViolations / Math.max(totalTokenizableAtoms, 8));
  const d1LayoutHygiene = Math.max(
    0,
    100 - 15 * excessAbsolute - 20 * excessPixelOffsetsOnAbsolute - 10 * importantCount,
  );

  // Redistribute D1.1 45% weight proportionally when case requires zero base components
  const weights =
    totalRequired > 0
      ? GRADER_WEIGHTS.d1Breakdown
      : {
          componentReuse: 0,
          tokenCompliance:
            GRADER_WEIGHTS.d1Breakdown.tokenCompliance /
            (GRADER_WEIGHTS.d1Breakdown.tokenCompliance + GRADER_WEIGHTS.d1Breakdown.layoutHygiene),
          layoutHygiene:
            GRADER_WEIGHTS.d1Breakdown.layoutHygiene /
            (GRADER_WEIGHTS.d1Breakdown.tokenCompliance + GRADER_WEIGHTS.d1Breakdown.layoutHygiene),
        };

  const score =
    weights.componentReuse * d1ComponentReuse +
    weights.tokenCompliance * d1TokenCompliance +
    weights.layoutHygiene * d1LayoutHygiene;

  return {
    score: Number(score.toFixed(2)),
    breakdown: {
      componentReuse: Number(d1ComponentReuse.toFixed(2)),
      tokenCompliance: Number(d1TokenCompliance.toFixed(2)),
      layoutHygiene: Number(d1LayoutHygiene.toFixed(2)),
    },
    violations,
    dynamicUnresolvedCount: facts.dynamicUnresolvedCount,
    totalTokenizableAtoms,
  };
}
