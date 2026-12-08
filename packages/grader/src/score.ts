import { GRADER_WEIGHTS } from './config/weights.js';
import type { D1Result, D2Result, D3Result, D4Result, GateResult, GradeScores } from './types.js';

export function aggregateScores(
  gate: GateResult,
  d1: D1Result,
  d2: D2Result,
  d3: D3Result,
  d4: D4Result,
): GradeScores {
  const w = GRADER_WEIGHTS.dimensions;
  const total = gate.passed
    ? Number((w.d1 * d1.score + w.d2 * d2.score + w.d3 * d3.score + w.d4 * d4.score).toFixed(2))
    : 0;

  const mr = GRADER_WEIGHTS.mergeReady;
  const mergeReady =
    gate.passed &&
    d1.score >= mr.d1 &&
    d2.score >= mr.d2 &&
    d3.score >= mr.d3 &&
    d4.score >= mr.d4;

  return {
    d1: d1.score,
    d1Breakdown: d1.breakdown,
    d2: d2.score,
    d3: d3.score,
    d4: d4.score,
    d4Breakdown: d4.breakdown,
    total,
    mergeReady,
  };
}
