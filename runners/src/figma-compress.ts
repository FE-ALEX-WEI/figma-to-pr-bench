export interface CompressOptions {
  stripHidden?: boolean;
  roundPrecision?: number;
}

export interface CompressResult {
  compressed: Record<string, unknown>;
  stats: {
    rawChars: number;
    compressedChars: number;
    reductionRatio: number;
    estRawTokens: number;
    estCompressedTokens: number;
  };
}

function roundNum(val: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

function paintListToHexes(paints: unknown): string[] | undefined {
  if (!Array.isArray(paints)) return undefined;
  const hexes: string[] = [];
  for (const p of paints) {
    const paint = p as {
      visible?: boolean;
      type?: string;
      color?: { r: number; g: number; b: number; a?: number };
    };
    if (paint.visible === false || paint.type !== 'SOLID' || !paint.color) continue;
    const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
    hexes.push(`#${toHex(paint.color.r)}${toHex(paint.color.g)}${toHex(paint.color.b)}`);
  }
  return hexes.length > 0 ? hexes : undefined;
}

export function compressFigmaContext(
  rawJson: unknown,
  options: CompressOptions = {},
): CompressResult {
  const stripHidden = options.stripHidden ?? true;
  const decimals = options.roundPrecision ?? 1;

  const rawText = JSON.stringify(rawJson);
  const rootObj = rawJson as { document?: unknown; nodes?: Record<string, { document?: unknown }> };
  const rootDoc =
    rootObj.document ??
    (rootObj.nodes ? Object.values(rootObj.nodes)[0]?.document : undefined) ??
    rawJson;

  function slimNode(node: unknown): Record<string, unknown> | null {
    if (!node || typeof node !== 'object') return null;
    const n = node as Record<string, unknown>;
    if (stripHidden && n.visible === false) return null;

    const out: Record<string, unknown> = {
      id: n.id,
      type: n.type,
    };
    if (n.name) out.name = n.name;
    if (n.visible === false) out.visible = false;

    const box = n.absoluteBoundingBox as { x: number; y: number; width: number; height: number } | undefined;
    if (box) {
      out.box = [
        roundNum(box.x, decimals),
        roundNum(box.y, decimals),
        roundNum(box.width, decimals),
        roundNum(box.height, decimals),
      ];
    }

    const fills = paintListToHexes(n.fills);
    if (fills) out.fills = fills;
    const strokes = paintListToHexes(n.strokes);
    if (strokes) {
      out.strokes = strokes;
      if (typeof n.strokeWeight === 'number' && n.strokeWeight > 0) {
        out.strokeWeight = roundNum(n.strokeWeight, decimals);
      }
    }
    if (typeof n.cornerRadius === 'number' && n.cornerRadius > 0) {
      out.radius = roundNum(n.cornerRadius, decimals);
    }

    if (n.type === 'TEXT') {
      out.text = n.characters;
      const st = n.style as Record<string, unknown> | undefined;
      if (st) {
        out.textStyle = {
          font: st.fontFamily,
          size: st.fontSize,
          weight: st.fontWeight,
          lineHeight: st.lineHeightPx,
        };
      }
    }

    if (n.type !== 'VECTOR' && Array.isArray(n.children)) {
      const slimChildren = n.children
        .map((c) => slimNode(c))
        .filter((c): c is Record<string, unknown> => c !== null);
      if (slimChildren.length > 0) out.children = slimChildren;
    }

    return out;
  }

  const compressed = { document: slimNode(rootDoc) };
  const compressedText = JSON.stringify(compressed);

  const rawChars = rawText.length;
  const compressedChars = compressedText.length;
  const reductionRatio = rawChars > 0 ? Number((1 - compressedChars / rawChars).toFixed(4)) : 0;

  return {
    compressed,
    stats: {
      rawChars,
      compressedChars,
      reductionRatio,
      estRawTokens: Math.ceil(rawChars / 4),
      estCompressedTokens: Math.ceil(compressedChars / 4),
    },
  };
}
