export { findChromiumExecutable, type ChromiumLocation } from './browser/chromium.js';
export { GRADER_WEIGHTS } from './config/weights.js';
export { createReactAdapter } from './d1-static/adapters/react.js';
export { createVueAdapter } from './d1-static/adapters/vue.js';
export { parseCssDecls, parseInlineStyleString } from './d1-static/css.js';
export type {
  StackKind,
  StaticAdapter,
  StaticCssDeclFact,
  StaticElementFact,
  StaticFacts,
  StaticImportFact,
} from './d1-static/ir.js';
export { collectSubmissionFiles, scoreD1 } from './d1-static/rules.js';
export {
  compositeOver,
  deltaE2000,
  parseToRgba,
  relativeLuminance,
  rgbaToHex,
  wcagContrastRatio,
  type RgbaColor,
} from './d2-geometry/color.js';
export { extractDomVisualNodes } from './d2-geometry/dom-flatten.js';
export { flattenFigmaTree } from './d2-geometry/figma-flatten.js';
export { solveAssignment } from './d2-geometry/hungarian.js';
export { levenshteinRatio, matchVisualNodes } from './d2-geometry/matcher.js';
export { scoreD2 } from './d2-geometry/scorer.js';
export { compareVisualScreenshots, computeSsim8x8 } from './d3-visual/visual-diff.js';
export { runD4Stress } from './d4-stress/stress-runner.js';
export { runBuildGate } from './gate/build-check.js';
export { verifyIntegrity } from './gate/integrity.js';
export { attachRuntimeGuard, checkEmptyMount, freezeAnimations, waitForSettled } from './gate/runtime-guard.js';
export { gradeSubmission } from './grade.js';
export { generateFeedbackMarkdown } from './report/feedback-md.js';
export { aggregateScores } from './score.js';
export type * from './types.js';
