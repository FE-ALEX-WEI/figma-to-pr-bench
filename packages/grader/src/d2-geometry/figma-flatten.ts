import { GRADER_WEIGHTS } from '../config/weights.js';
import type { Box, VisualNode } from '../types.js';
import { compositeOver, deltaE2000, rgbaToHex, type RgbaColor } from './color.js';

interface FigmaPaint {
  type?: string;
  visible?: boolean;
  opacity?: number;
  color?: { r: number; g: number; b: number; a?: number };
}

interface FigmaEffect {
  type?: string;
  visible?: boolean;
}

interface FigmaTextStyle {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeightPx?: number;
  fills?: FigmaPaint[];
}

interface FigmaNode {
  id: string;
  name?: string;
  type: string;
  visible?: boolean;
  opacity?: number;
  clipsContent?: boolean;
  absoluteBoundingBox?: Box;
  fills?: FigmaPaint[];
  strokes?: FigmaPaint[];
  strokeWeight?: number;
  effects?: FigmaEffect[];
  cornerRadius?: number;
  rectangleCornerRadii?: number[];
  characters?: string;
  style?: FigmaTextStyle;
  characterStyleOverrides?: number[];
  styleOverrideTable?: Record<string, FigmaTextStyle>;
  children?: FigmaNode[];
}

const VECTOR_PRIMITIVE_TYPES = new Set([
  'VECTOR',
  'BOOLEAN_OPERATION',
  'ELLIPSE',
  'STAR',
  'LINE',
  'POLYGON',
  'REGULAR_POLYGON',
]);

function resolveRootFigmaNode(raw: unknown): FigmaNode {
  const obj = raw as { document?: FigmaNode; nodes?: Record<string, { document?: FigmaNode }> };
  if (obj.document) return obj.document;
  if (obj.nodes && typeof obj.nodes === 'object') {
    for (const k of Object.keys(obj.nodes)) {
      if (obj.nodes[k]?.document) return obj.nodes[k]!.document!;
    }
  }
  return raw as FigmaNode;
}

function isPureVectorSubtree(node: FigmaNode): boolean {
  if (VECTOR_PRIMITIVE_TYPES.has(node.type)) return true;
  if (!Array.isArray(node.children) || node.children.length === 0) return false;
  return node.children.every((child) => isPureVectorSubtree(child));
}

function intersectBox(a: Box, b: Box): Box | null {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  if (x2 <= x1 || y2 <= y1) return null;
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

function figmaPaintToRgba(paint: FigmaPaint, nodeOpacity: number): RgbaColor | null {
  if (paint.visible === false || paint.type !== 'SOLID' || !paint.color) return null;
  const a = (paint.color.a ?? 1) * (paint.opacity ?? 1) * nodeOpacity;
  if (a <= 0.001) return null;
  return {
    r: paint.color.r,
    g: paint.color.g,
    b: paint.color.b,
    a,
  };
}

function resolveCompositeFill(
  fills: FigmaPaint[] | undefined,
  baseBg: RgbaColor,
  nodeOpacity: number,
): { color: RgbaColor; changed: boolean } {
  let curr = baseBg;
  let changed = false;
  if (!Array.isArray(fills)) return { color: curr, changed };

  for (const paint of fills) {
    const fg = figmaPaintToRgba(paint, nodeOpacity);
    if (!fg) continue;
    curr = compositeOver(fg, curr);
    changed = true;
  }
  return { color: curr, changed };
}

function getCornerRadius(node: FigmaNode): number {
  if (typeof node.cornerRadius === 'number') return node.cornerRadius;
  if (Array.isArray(node.rectangleCornerRadii) && node.rectangleCornerRadii.length === 4) {
    const sum = node.rectangleCornerRadii.reduce((a, b) => a + b, 0);
    return Number((sum / 4).toFixed(2));
  }
  return 0;
}

export function flattenFigmaTree(
  rawJson: unknown,
  options: { iconNodeIds?: string[]; defaultBg?: RgbaColor } = {},
): { nodes: VisualNode[]; rootBox: Box } {
  const root = resolveRootFigmaNode(rawJson);
  const rootAbs = root.absoluteBoundingBox ?? { x: 0, y: 0, width: 1440, height: 900 };
  const rootBox: Box = { x: 0, y: 0, width: rootAbs.width, height: rootAbs.height };
  const iconSet = new Set(options.iconNodeIds ?? []);
  const initialBg: RgbaColor = options.defaultBg ?? { r: 1, g: 1, b: 1, a: 1 };
  const out: VisualNode[] = [];

  function walk(
    node: FigmaNode,
    parentOpacity: number,
    clipBox: Box | null,
    parentBg: RgbaColor,
    isRoot: boolean,
  ): void {
    if (node.visible === false) return;
    const opacity = parentOpacity * (node.opacity ?? 1);
    if (opacity <= 0.001) return;

    const abs = node.absoluteBoundingBox;
    if (!abs || abs.width <= 0 || abs.height <= 0) return;

    const visibleAbs = clipBox ? intersectBox(abs, clipBox) : abs;
    if (!visibleAbs) return;

    const bbox: Box = {
      x: Number((visibleAbs.x - rootAbs.x).toFixed(2)),
      y: Number((visibleAbs.y - rootAbs.y).toFixed(2)),
      width: Number(visibleAbs.width.toFixed(2)),
      height: Number(visibleAbs.height.toFixed(2)),
    };

    if (node.type === 'TEXT') {
      const text = (node.characters ?? '').trim();
      if (!text) return;

      const overrides = node.characterStyleOverrides ?? [];
      const table = node.styleOverrideTable ?? {};
      const counts = new Map<number, number>();
      const totalChars = (node.characters ?? '').length;
      for (let i = 0; i < totalChars; i += 1) {
        const key = overrides[i] ?? 0;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }

      let dominantId = 0;
      let maxCount = -1;
      for (const [k, cnt] of counts.entries()) {
        if (cnt > maxCount) {
          maxCount = cnt;
          dominantId = k;
        }
      }

      const isMixedStyle = counts.size > 1;
      const overrideStyle = dominantId !== 0 ? table[String(dominantId)] : undefined;
      const mergedStyle: FigmaTextStyle = {
        ...node.style,
        ...overrideStyle,
      };
      const textFills = overrideStyle?.fills ?? node.fills;
      const { color: textColor } = resolveCompositeFill(textFills, parentBg, opacity);

      out.push({
        id: node.id,
        kind: 'text',
        bbox,
        text,
        isMixedStyle,
        fontSize: mergedStyle.fontSize,
        fontWeight: mergedStyle.fontWeight,
        lineHeight: mergedStyle.lineHeightPx,
        colorHex: rgbaToHex(textColor),
      });
      return;
    }

    const hasImageFill = Array.isArray(node.fills) && node.fills.some((f) => f.visible !== false && f.type === 'IMAGE');
    const maxDim = Math.max(bbox.width, bbox.height);
    if (
      hasImageFill ||
      iconSet.has(node.id) ||
      (!isRoot && isPureVectorSubtree(node) && maxDim <= GRADER_WEIGHTS.d2.iconCollapseMaxPx)
    ) {
      out.push({
        id: node.id,
        kind: 'icon_or_media',
        bbox,
      });
      return;
    }

    const { color: effectiveBg, changed: hasSolidFill } = resolveCompositeFill(node.fills, parentBg, opacity);

    if (!isRoot) {
      const bgDeltaE = hasSolidFill ? deltaE2000(effectiveBg, parentBg) : 0;
      const hasVisibleFill = bgDeltaE > GRADER_WEIGHTS.d2.surfaceMinDeltaE;

      let borderWidth = 0;
      let borderColorHex: string | undefined;
      if (Array.isArray(node.strokes) && (node.strokeWeight ?? 0) > 0) {
        for (const stroke of node.strokes) {
          const strokeRgba = figmaPaintToRgba(stroke, opacity);
          if (strokeRgba) {
            borderWidth = node.strokeWeight ?? 1;
            borderColorHex = rgbaToHex(compositeOver(strokeRgba, parentBg));
            break;
          }
        }
      }

      const hasDropShadow =
        Array.isArray(node.effects) &&
        node.effects.some((e) => e.visible !== false && e.type === 'DROP_SHADOW');

      if (hasVisibleFill || borderWidth > 0 || hasDropShadow) {
        out.push({
          id: node.id,
          kind: 'surface',
          bbox,
          bgColorHex: hasVisibleFill ? rgbaToHex(effectiveBg) : undefined,
          borderRadius: getCornerRadius(node),
          borderWidth,
          borderColorHex,
        });
      }
    }

    const nextClip =
      node.clipsContent === true
        ? clipBox
          ? intersectBox(abs, clipBox)
          : abs
        : clipBox;

    if (Array.isArray(node.children)) {
      for (const child of node.children) {
        walk(child, opacity, nextClip, effectiveBg, false);
      }
    }
  }

  walk(root, 1, null, initialBg, true);
  return { nodes: out, rootBox };
}
