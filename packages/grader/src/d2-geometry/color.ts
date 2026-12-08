import { converter, differenceCiede2000, formatHex, parse, toGamut } from 'culori';

export interface RgbaColor {
  r: number; // [0, 1]
  g: number; // [0, 1]
  b: number; // [0, 1]
  a: number; // [0, 1]
}

const toRgb = converter('rgb');
const gamutMapRgb = toGamut('rgb', 'oklch');
const ciede2000 = differenceCiede2000();

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/**
 * Parses CSS color strings (including Tailwind v4 oklch(), color(srgb ...), rgb(), rgba(), #hex, transparent)
 * into normalized sRGB [0..1] RGBA channels using CSS Color 4 OKLCH gamut mapping when needed.
 */
export function parseToRgba(input: string): RgbaColor {
  const trimmed = input.trim();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'none') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  const parsed = parse(trimmed);
  if (!parsed) {
    throw new Error(`Unsupported CSS color string: "${input}"`);
  }

  const alpha = parsed.alpha ?? 1;
  const converted = toRgb(parsed);
  const inGamut =
    converted.r >= 0 &&
    converted.r <= 1 &&
    converted.g >= 0 &&
    converted.g <= 1 &&
    converted.b >= 0 &&
    converted.b <= 1
      ? converted
      : toRgb(gamutMapRgb(parsed));

  return {
    r: clamp01(inGamut.r),
    g: clamp01(inGamut.g),
    b: clamp01(inGamut.b),
    a: clamp01(alpha),
  };
}

/**
 * Standard Porter-Duff source-over compositing in sRGB.
 */
export function compositeOver(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const outA = fg.a + bg.a * (1 - fg.a);
  if (outA <= 1e-6) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  return {
    r: clamp01((fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / outA),
    g: clamp01((fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / outA),
    b: clamp01((fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / outA),
    a: clamp01(outA),
  };
}

export function rgbaToHex(color: RgbaColor): string {
  return formatHex({
    mode: 'rgb',
    r: clamp01(color.r),
    g: clamp01(color.g),
    b: clamp01(color.b),
  });
}

function resolveColor(value: string | RgbaColor): RgbaColor {
  return typeof value === 'string' ? parseToRgba(value) : value;
}

/**
 * Computes CIEDE2000 ΔE between two CSS colors or RgbaColor objects.
 */
export function deltaE2000(a: string | RgbaColor, b: string | RgbaColor): number {
  const ca = resolveColor(a);
  const cb = resolveColor(b);
  return ciede2000(
    { mode: 'rgb', r: ca.r, g: ca.g, b: ca.b },
    { mode: 'rgb', r: cb.r, g: cb.g, b: cb.b },
  );
}

function linearizeChannel(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/**
 * WCAG 2.1 relative luminance in [0, 1].
 */
export function relativeLuminance(color: string | RgbaColor): number {
  const c = resolveColor(color);
  const r = linearizeChannel(c.r);
  const g = linearizeChannel(c.g);
  const b = linearizeChannel(c.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * WCAG 2.1 contrast ratio in [1, 21]. Composites semi-transparent foreground over background first.
 */
export function wcagContrastRatio(fg: string | RgbaColor, bg: string | RgbaColor): number {
  const bgResolved = resolveColor(bg);
  const fgRaw = resolveColor(fg);
  const fgComposited = fgRaw.a < 1 ? compositeOver(fgRaw, bgResolved) : fgRaw;

  const l1 = relativeLuminance(fgComposited);
  const l2 = relativeLuminance(bgResolved);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}
