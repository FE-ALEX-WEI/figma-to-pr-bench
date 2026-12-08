import { GRADER_WEIGHTS } from '../config/weights.js';
import type { Box, D2Match, D2Result, VisualNode } from '../types.js';
import { deltaE2000 } from './color.js';
import { levenshteinRatio, matchVisualNodes, type MatchedNodePair } from './matcher.js';

function decay(err: number, tol: number, maxErr: number): number {
  const abs = Math.abs(err);
  if (abs <= tol) return 1;
  if (abs >= maxErr) return 0;
  return (maxErr - abs) / (maxErr - tol);
}

function positionScore(pair: MatchedNodePair, tol: number, maxErr: number): number {
  const absErr = Math.hypot(pair.absDelta.dx, pair.absDelta.dy);
  const absScore = decay(absErr, tol, maxErr);
  const localScore = decay(pair.localOffsetErr, tol, maxErr);
  return GRADER_WEIGHTS.d2.positionBlend.abs * absScore + GRADER_WEIGHTS.d2.positionBlend.local * localScore;
}

function scorePair(pair: MatchedNodePair): { score: number; colorDeltaE: number | null } {
  const { figma, dom } = pair;
  const tolSpec = GRADER_WEIGHTS.d2.tolerances;

  if (figma.kind === 'text') {
    const t = tolSpec.text;
    const items: Array<{ weight: number; score: number }> = [];

    const fsErr = figma.fontSize !== undefined && dom.fontSize !== undefined ? Math.abs(figma.fontSize - dom.fontSize) : 0;
    items.push({ weight: t.fontSize.weight, score: decay(fsErr, t.fontSize.tol, t.fontSize.maxErr) });

    let colorDeltaE: number | null = null;
    if (figma.colorHex && dom.colorHex) {
      colorDeltaE = Number(deltaE2000(figma.colorHex, dom.colorHex).toFixed(2));
    }

    if (!figma.isMixedStyle) {
      const fwErr =
        figma.fontWeight !== undefined && dom.fontWeight !== undefined
          ? Math.abs(figma.fontWeight - dom.fontWeight)
          : 0;
      items.push({ weight: t.fontWeight.weight, score: decay(fwErr, t.fontWeight.tol, t.fontWeight.maxErr) });

      const cScore = colorDeltaE !== null ? decay(colorDeltaE, t.color.tol, t.color.maxErr) : 1;
      items.push({ weight: t.color.weight, score: cScore });
    }

    const lhErr =
      figma.lineHeight !== undefined && dom.lineHeight !== undefined
        ? Math.abs(figma.lineHeight - dom.lineHeight)
        : 0;
    items.push({ weight: t.lineHeight.weight, score: decay(lhErr, t.lineHeight.tol, t.lineHeight.maxErr) });

    items.push({ weight: t.position.weight, score: positionScore(pair, t.position.tol, t.position.maxErr) });

    const txtErr = levenshteinRatio(figma.text ?? '', dom.text ?? '');
    items.push({ weight: t.textExact.weight, score: decay(txtErr, t.textExact.tol, t.textExact.maxErr) });

    const totalW = items.reduce((a, b) => a + b.weight, 0);
    const weighted = items.reduce((a, b) => a + b.weight * b.score, 0);
    return { score: totalW > 0 ? weighted / totalW : 1, colorDeltaE };
  }

  if (figma.kind === 'surface') {
    const s = tolSpec.surface;
    const maxWErr = Math.max(s.size.maxErrBase, figma.bbox.width * s.size.maxErrRatio);
    const maxHErr = Math.max(s.size.maxErrBase, figma.bbox.height * s.size.maxErrRatio);
    const wScore = decay(pair.absDelta.dw, s.size.tol, maxWErr);
    const hScore = decay(pair.absDelta.dh, s.size.tol, maxHErr);
    const sizeScore = (wScore + hScore) / 2;

    const posScore = positionScore(pair, s.position.tol, s.position.maxErr);

    let bgDeltaE: number | null = null;
    let bgScore = 1;
    if (figma.bgColorHex && dom.bgColorHex) {
      bgDeltaE = Number(deltaE2000(figma.bgColorHex, dom.bgColorHex).toFixed(2));
      bgScore = decay(bgDeltaE, s.bgColor.tol, s.bgColor.maxErr);
    } else if (Boolean(figma.bgColorHex) !== Boolean(dom.bgColorHex)) {
      bgScore = 0.2;
    }

    const brErr =
      figma.borderRadius !== undefined && dom.borderRadius !== undefined
        ? Math.abs(figma.borderRadius - dom.borderRadius)
        : 0;
    const brScore = decay(brErr, s.borderRadius.tol, s.borderRadius.maxErr);

    const bwErr = Math.abs((figma.borderWidth ?? 0) - (dom.borderWidth ?? 0));
    const bwScore = decay(bwErr, s.border.widthTol, s.border.widthMaxErr);
    let bcScore = 1;
    if (figma.borderColorHex && dom.borderColorHex) {
      bcScore = decay(deltaE2000(figma.borderColorHex, dom.borderColorHex), s.border.colorTol, s.border.colorMaxErr);
    } else if ((figma.borderWidth ?? 0) > 0 && (dom.borderWidth ?? 0) === 0) {
      bcScore = 0;
    }
    const borderScore = (bwScore + bcScore) / 2;

    const total =
      s.size.weight * sizeScore +
      s.position.weight * posScore +
      s.bgColor.weight * bgScore +
      s.borderRadius.weight * brScore +
      s.border.weight * borderScore;

    return { score: total, colorDeltaE: bgDeltaE };
  }

  // icon_or_media
  const m = tolSpec.icon_or_media;
  const maxWErr = Math.max(m.size.maxErrBase, figma.bbox.width * m.size.maxErrRatio);
  const maxHErr = Math.max(m.size.maxErrBase, figma.bbox.height * m.size.maxErrRatio);
  const sizeScore =
    (decay(pair.absDelta.dw, m.size.tol, maxWErr) + decay(pair.absDelta.dh, m.size.tol, maxHErr)) / 2;
  const posScore = positionScore(pair, m.position.tol, m.position.maxErr);

  return {
    score: m.size.weight * sizeScore + m.position.weight * posScore,
    colorDeltaE: null,
  };
}

export function scoreD2(
  figmaNodes: VisualNode[],
  domNodes: VisualNode[],
  rootBox: Box,
): D2Result {
  const { pairs, unmatchedFigma, unmatchedDom } = matchVisualNodes(figmaNodes, domNodes, rootBox);
  const imp = GRADER_WEIGHTS.d2.importance;

  let matchedWeightedSum = 0;
  const matches: D2Match[] = pairs.map((pair) => {
    const { score, colorDeltaE } = scorePair(pair);
    const weight = imp[pair.kind];
    matchedWeightedSum += weight * score;

    return {
      kind: pair.kind,
      figmaId: pair.figma.id,
      domSelector: pair.dom.id,
      pairScore: Number(score.toFixed(4)),
      absDelta: pair.absDelta,
      gapDelta: pair.gapDelta,
      colorDeltaE,
    };
  });

  const figmaWeightSum = figmaNodes.reduce((acc, n) => acc + imp[n.kind], 0);
  const domWeightSum = domNodes.reduce((acc, n) => acc + imp[n.kind], 0);
  const denom = figmaWeightSum + domWeightSum;
  const score = denom > 0 ? 100 * ((2 * matchedWeightedSum) / denom) : 100;

  return {
    score: Number(Math.min(100, Math.max(0, score)).toFixed(2)),
    matchedCount: matches.length,
    unmatchedFigmaCount: unmatchedFigma.length,
    unmatchedDomCount: unmatchedDom.length,
    matches,
    unmatchedFigma: unmatchedFigma.map((n) => ({
      id: n.id,
      kind: n.kind,
      textPreview: n.text?.slice(0, 48),
      bbox: n.bbox,
    })),
    unmatchedDom: unmatchedDom.map((n) => ({
      selector: n.id,
      kind: n.kind,
      textPreview: n.text?.slice(0, 48),
      bbox: n.bbox,
    })),
  };
}
