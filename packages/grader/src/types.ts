import type { Browser } from 'playwright-core';
import type { StackKind } from './d1-static/ir.js';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type VisualNodeKind = 'text' | 'surface' | 'icon_or_media';

export interface VisualNode {
  id: string;
  kind: VisualNodeKind;
  bbox: Box;
  text?: string;
  isMixedStyle?: boolean;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  colorHex?: string;
  bgColorHex?: string;
  borderRadius?: number;
  borderWidth?: number;
  borderColorHex?: string;
}

export interface CaseViewportConfig {
  name: 'desktop' | 'tablet' | 'mobile';
  width: number;
  height: number;
}

export interface CaseConfig {
  id: string;
  name: string;
  category: 'tokens-components' | 'dense-admin' | 'cjk-dirty-data' | 'responsive-dark' | 'noisy-figma';
  viewports: CaseViewportConfig[];
  darkMode: boolean;
  allowedAbsoluteCount: number;
  tokenPolicy: 'strict-semantic' | 'scale-allowed';
  iconNodeIds?: string[];
  allowRawTags?: string[];
}

export interface ExpectedComponentSpec {
  canonicalName: string;
  minCount: number;
  expectedVariants?: Record<string, string[]>;
}

export interface ExpectedSpec {
  components: ExpectedComponentSpec[];
}

export interface PropsFixtures {
  default: Record<string, unknown>;
  overflow: Record<string, unknown>;
  empty: Record<string, unknown>;
}

export interface DesignSystemColorToken {
  name: string;
  cssVar: string;
  twToken: string;
  role: 'background' | 'action' | 'status' | 'text' | 'border';
  light: string;
  dark: string;
}

export interface DesignSystemComponent {
  canonicalName: string;
  kebabName: string;
  aliases: string[];
  importSuffixes: string[];
  forbiddenRawTags: string[];
  variants?: Record<string, string[]>;
  status?: 'implemented' | 'planned';
}

export interface DesignSystemSpec {
  version: string;
  tailwindVersion: number;
  fonts: {
    sans: string[];
    mono: string[];
    allowedFigmaFamilies: string[];
  };
  tokens: {
    color: DesignSystemColorToken[];
    spacing: Array<{ name: string; px: number }>;
    radius: Array<{ name: string; twToken: string; cssVar: string; px: number }>;
    fontSize: Array<{ name: string; px: number; lineHeightPx: number }>;
    shadow: Array<{ name: string; twToken: string; value: string }>;
  };
  components: DesignSystemComponent[];
}

export type GateStatus =
  | 'PASSED'
  | 'COMPILE_ERROR'
  | 'BUILD_ERROR'
  | 'INTEGRITY_VIOLATION'
  | 'RUNTIME_ERROR'
  | 'EMPTY_MOUNT';

export interface GateResult {
  passed: boolean;
  status: GateStatus;
  diagnostics: string[];
  blockedExternalRequests: string[];
}

export type D1RuleId =
  | 'hardcoded-color'
  | 'arbitrary-value'
  | 'non-semantic-palette'
  | 'raw-forbidden-tag'
  | 'missing-component'
  | 'excess-absolute'
  | 'important-override';

export interface D1Violation {
  file: string;
  line: number;
  rule: D1RuleId;
  severityWeight: number;
  actual: string;
  suggestedFix: string;
}

export interface D1Result {
  score: number;
  breakdown: {
    componentReuse: number;
    tokenCompliance: number;
    layoutHygiene: number;
  };
  violations: D1Violation[];
  dynamicUnresolvedCount: number;
  totalTokenizableAtoms: number;
}

export interface D2Match {
  kind: VisualNodeKind;
  figmaId: string;
  domSelector: string;
  pairScore: number;
  absDelta: { dx: number; dy: number; dw: number; dh: number };
  gapDelta: { dTop: number; dLeft: number } | null;
  colorDeltaE: number | null;
}

export interface D2Result {
  score: number;
  matchedCount: number;
  unmatchedFigmaCount: number;
  unmatchedDomCount: number;
  matches: D2Match[];
  unmatchedFigma: Array<{ id: string; kind: VisualNodeKind; textPreview?: string; bbox: Box }>;
  unmatchedDom: Array<{ selector: string; kind: VisualNodeKind; textPreview?: string; bbox: Box }>;
}

export interface D3ViewportMetric {
  viewport: string;
  rawSsim: number;
  blankBaselineSsim: number;
  normSsim: number;
  pixelDiffRatio: number;
  heightDeltaPx: number;
  score: number;
  diffPngBuffer?: Buffer;
}

export interface D3Result {
  score: number;
  metrics: D3ViewportMetric[];
}

export interface D4ViewportResult {
  width: number;
  horizontalOverflowPx: number;
  textCollisions: number;
  score: number;
}

export interface D4OverflowResult {
  textCollisions: number;
  horizontalOverflowPx: number;
  silentClipCount: number;
  score: number;
}

export interface D4EmptyResult {
  runtimeErrors: number;
  rawPlaceholderTokens: string[];
  score: number;
}

export interface D4DarkModeResult {
  rootLuminanceBefore: number;
  rootLuminanceAfter: number;
  luminanceDropped: boolean;
  contrastFailures: Array<{ selector: string; textPreview: string; ratio: number; minRequired: number }>;
  totalTextChecked: number;
  score: number;
}

export interface D4Result {
  score: number;
  breakdown: {
    viewportSafety: number;
    dynamicStress: number;
    darkMode: number | null;
  };
  viewports: D4ViewportResult[];
  overflowFixture: D4OverflowResult;
  emptyFixture: D4EmptyResult;
  darkMode?: D4DarkModeResult;
}

export interface GradeScores {
  d1: number;
  d1Breakdown: D1Result['breakdown'];
  d2: number;
  d3: number;
  d4: number;
  d4Breakdown: D4Result['breakdown'];
  total: number;
  mergeReady: boolean;
}

export interface GradeReport {
  meta: {
    graderVersion: string;
    dockerDigest: string;
    stack: StackKind;
    caseId: string;
    timestamp: string;
    durationMs: number;
  };
  gate: GateResult;
  scores: GradeScores;
  d1Violations: D1Violation[];
  d1DynamicUnresolvedCount: number;
  d2Summary: Omit<D2Result, 'score'>;
  d3Metrics: Array<Omit<D3ViewportMetric, 'diffPngBuffer'>>;
  d4Results: Omit<D4Result, 'score' | 'breakdown'>;
  artifacts: Record<string, string>;
}

export interface GradeOptions {
  rootDir: string;
  stack: StackKind;
  caseDir: string;
  submissionDir: string;
  sandboxDir?: string;
  baseUrl?: string;
  rootSelector?: string;
  outDir?: string;
  skipBuildGate?: boolean;
  skipIntegrityGate?: boolean;
  integrityManifestPath?: string;
  designSystemPath?: string;
  browser?: Browser;
}
