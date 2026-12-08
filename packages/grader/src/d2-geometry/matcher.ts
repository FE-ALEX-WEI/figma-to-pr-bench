import { GRADER_WEIGHTS } from '../config/weights.js';
import type { Box, VisualNode, VisualNodeKind } from '../types.js';
import { deltaE2000 } from './color.js';
import { solveAssignment } from './hungarian.js';

export interface MatchedNodePair {
  kind: VisualNodeKind;
  figma: VisualNode;
  dom: VisualNode;
  cost: number;
  absDelta: { dx: number; dy: number; dw: number; dh: number };
  gapDelta: { dTop: number; dLeft: number } | null;
  localOffsetErr: number;
}

export interface MatchOutput {
  pairs: MatchedNodePair[];
  unmatchedFigma: VisualNode[];
  unmatchedDom: VisualNode[];
}

export function levenshteinRatio(a: string, b: string): number {
  const s1 = a.trim();
  const s2 = b.trim();
  if (s1 === s2) return 0;
  const len1 = s1.length;
  const len2 = s2.length;
  const maxLen = Math.max(len1, len2);
  if (maxLen === 0) return 0;

  let prev = new Array<number>(len2 + 1);
  let curr = new Array<number>(len2 + 1);
  for (let j = 0; j <= len2; j += 1) prev[j] = j;

  for (let i = 1; i <= len1; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= len2; j += 1) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j]! + 1, curr[j - 1]! + 1, prev[j - 1]! + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[len2]! / maxLen;
}

function boxIoU(a: Box, b: Box): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  if (x2 <= x1 || y2 <= y1) return 0;
  const inter = (x2 - x1) * (y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

function centerDist(a: Box, b: Box, diag: number): number {
  const cax = a.x + a.width / 2;
  const cay = a.y + a.height / 2;
  const cbx = b.x + b.width / 2;
  const cby = b.y + b.height / 2;
  const dist = Math.hypot(cax - cbx, cay - cby);
  return Math.min(1, dist / Math.max(1, 0.35 * diag));
}

function sizeDist(a: Box, b: Box): number {
  const dw = Math.abs(a.width - b.width) / Math.max(a.width, b.width, 1);
  const dh = Math.abs(a.height - b.height) / Math.max(a.height, b.height, 1);
  return 0.5 * dw + 0.5 * dh;
}

function pairCost(figma: VisualNode, dom: VisualNode, diag: number): number {
  if (figma.kind === 'text') {
    const tDist = levenshteinRatio(figma.text ?? '', dom.text ?? '');
    const cDist = centerDist(figma.bbox, dom.bbox, diag);
    const sDist = sizeDist(figma.bbox, dom.bbox);
    return 0.55 * tDist + 0.35 * cDist + 0.10 * sDist;
  }

  if (figma.kind === 'surface') {
    const iou = boxIoU(figma.bbox, dom.bbox);
    const cDist = centerDist(figma.bbox, dom.bbox, diag);
    const sDist = sizeDist(figma.bbox, dom.bbox);
    let colDist = 0.25;
    if (figma.bgColorHex && dom.bgColorHex) {
      colDist = Math.min(1, deltaE2000(figma.bgColorHex, dom.bgColorHex) / 40);
    } else if (!figma.bgColorHex && !dom.bgColorHex) {
      colDist = 0;
    }
    return 0.40 * (1 - iou) + 0.25 * cDist + 0.20 * sDist + 0.15 * colDist;
  }

  // icon_or_media
  const iou = boxIoU(figma.bbox, dom.bbox);
  const cDist = centerDist(figma.bbox, dom.bbox, diag);
  const sDist = sizeDist(figma.bbox, dom.bbox);
  return 0.45 * (1 - iou) + 0.35 * cDist + 0.20 * sDist;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function matchVisualNodes(
  figmaNodes: VisualNode[],
  domNodes: VisualNode[],
  rootBox: Box,
): MatchOutput {
  const diag = Math.hypot(Math.max(rootBox.width, 1), Math.max(rootBox.height, 1));
  const kinds: VisualNodeKind[] = ['text', 'surface', 'icon_or_media'];
  const rawPairs: Array<{ kind: VisualNodeKind; figma: VisualNode; dom: VisualNode; cost: number }> = [];
  const unmatchedFigma: VisualNode[] = [];
  const unmatchedDom: VisualNode[] = [];

  for (const kind of kinds) {
    const fList = figmaNodes.filter((n) => n.kind === kind);
    const dList = domNodes.filter((n) => n.kind === kind);

    if (fList.length === 0) {
      unmatchedDom.push(...dList);
      continue;
    }
    if (dList.length === 0) {
      unmatchedFigma.push(...fList);
      continue;
    }

    const matrix = fList.map((f) => dList.map((d) => pairCost(f, d, diag)));
    const assignments = solveAssignment(matrix);

    const matchedF = new Set<number>();
    const matchedD = new Set<number>();

    for (const [fi, di] of assignments) {
      const cost = matrix[fi]![di]!;
      if (cost <= GRADER_WEIGHTS.d2.maxMatchCost) {
        matchedF.add(fi);
        matchedD.add(di);
        rawPairs.push({ kind, figma: fList[fi]!, dom: dList[di]!, cost });
      }
    }

    for (let i = 0; i < fList.length; i += 1) {
      if (!matchedF.has(i)) unmatchedFigma.push(fList[i]!);
    }
    for (let j = 0; j < dList.length; j += 1) {
      if (!matchedD.has(j)) unmatchedDom.push(dList[j]!);
    }
  }

  // Compute absDelta and cascading shift compensation (gapDelta against nearest strictly-above / strictly-left matched anchors)
  const medDx = median(rawPairs.map((p) => p.dom.bbox.x - p.figma.bbox.x));
  const medDy = median(rawPairs.map((p) => p.dom.bbox.y - p.figma.bbox.y));

  const pairs: MatchedNodePair[] = rawPairs.map((p, idx) => {
    const absDelta = {
      dx: Number((p.dom.bbox.x - p.figma.bbox.x).toFixed(2)),
      dy: Number((p.dom.bbox.y - p.figma.bbox.y).toFixed(2)),
      dw: Number((p.dom.bbox.width - p.figma.bbox.width).toFixed(2)),
      dh: Number((p.dom.bbox.height - p.figma.bbox.height).toFixed(2)),
    };

    // Prefer non-containing strictly-above sibling anchor to measure vertical spacing preservation
    let bestAboveIdx = -1;
    let bestAboveGap = Infinity;
    let bestLeftIdx = -1;
    let bestLeftGap = Infinity;

    for (let j = 0; j < rawPairs.length; j += 1) {
      if (j === idx) continue;
      const cand = rawPairs[j]!;
      const f = p.figma.bbox;
      const c = cand.figma.bbox;

      // Horizontal overlap with candidate above
      const xOverlap = Math.min(f.x + f.width, c.x + c.width) - Math.max(f.x, c.x);
      if (xOverlap > 0 && c.y + c.height <= f.y + 1.5) {
        const gap = f.y - (c.y + c.height);
        if (gap < bestAboveGap) {
          bestAboveGap = gap;
          bestAboveIdx = j;
        }
      }

      // Vertical overlap with candidate to the left
      const yOverlap = Math.min(f.y + f.height, c.y + c.height) - Math.max(f.y, c.y);
      if (yOverlap > 0 && c.x + c.width <= f.x + 1.5) {
        const gap = f.x - (c.x + c.width);
        if (gap < bestLeftGap) {
          bestLeftGap = gap;
          bestLeftIdx = j;
        }
      }
    }

    let dTop: number | null = null;
    let dLeft: number | null = null;

    if (bestAboveIdx >= 0) {
      const anchor = rawPairs[bestAboveIdx]!;
      const figmaGap = p.figma.bbox.y - (anchor.figma.bbox.y + anchor.figma.bbox.height);
      const domGap = p.dom.bbox.y - (anchor.dom.bbox.y + anchor.dom.bbox.height);
      dTop = Number((domGap - figmaGap).toFixed(2));
    }

    if (bestLeftIdx >= 0) {
      const anchor = rawPairs[bestLeftIdx]!;
      const figmaGap = p.figma.bbox.x - (anchor.figma.bbox.x + anchor.figma.bbox.width);
      const domGap = p.dom.bbox.x - (anchor.dom.bbox.x + anchor.dom.bbox.width);
      dLeft = Number((domGap - figmaGap).toFixed(2));
    }

    const gapDelta =
      dTop !== null || dLeft !== null
        ? { dTop: dTop ?? 0, dLeft: dLeft ?? 0 }
        : null;

    const effDx = dLeft !== null ? dLeft : absDelta.dx - medDx;
    const effDy = dTop !== null ? dTop : absDelta.dy - medDy;
    const localOffsetErr = Math.hypot(effDx, effDy);

    return {
      kind: p.kind,
      figma: p.figma,
      dom: p.dom,
      cost: Number(p.cost.toFixed(4)),
      absDelta,
      gapDelta,
      localOffsetErr,
    };
  });

  return { pairs, unmatchedFigma, unmatchedDom };
}
