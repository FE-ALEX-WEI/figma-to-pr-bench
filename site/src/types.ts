export type StackKind = 'react' | 'vue';
export type RunKind = 'synthetic-baseline' | 'llm-run';

export interface CaseCatalogEntry {
  id: string;
  slug: string;
  name: string;
  category: string;
  seed3: boolean;
  origin: string;
  isOriginal: boolean;
  snapshotSource: string;
  darkMode: boolean;
  viewports: Array<{ name: string; width: number; height: number }>;
  requiredComponents: Array<{ canonicalName: string; minCount: number }>;
  hasAttribution: boolean;
  references: Record<string, string>;
}

export interface GradeScores {
  d1: number;
  d1Breakdown: {
    componentReuse: number;
    tokenCompliance: number;
    layoutHygiene: number;
  };
  d2: number;
  d3: number;
  d4: number;
  d4Breakdown: {
    viewportSafety: number;
    dynamicStress: number;
    darkMode: number | null;
  };
  total: number;
  mergeReady: boolean;
}

export interface D1Violation {
  file: string;
  line: number;
  rule: string;
  severityWeight: number;
  actual: string;
  suggestedFix: string;
}

export interface D3ViewportMetric {
  viewport: string;
  rawSsim: number;
  blankBaselineSsim: number;
  normSsim: number;
  pixelDiffRatio: number;
  heightDeltaPx: number;
  score: number;
}

export interface D4Results {
  viewports: Array<{
    width: number;
    horizontalOverflowPx: number;
    textCollisions: number;
    score: number;
  }>;
  overflowFixture: {
    textCollisions: number;
    horizontalOverflowPx: number;
    silentClipCount: number;
    score: number;
  };
  emptyFixture: {
    runtimeErrors: number;
    rawPlaceholderTokens: string[];
    score: number;
  };
  darkMode?: {
    rootLuminanceBefore: number;
    rootLuminanceAfter: number;
    luminanceDropped: boolean;
    contrastFailures: Array<{
      selector: string;
      textPreview: string;
      ratio: number;
      minRequired: number;
    }>;
    totalTextChecked: number;
    score: number;
  };
}

export interface ExportedCaseResult {
  runId: string;
  caseId: string;
  stack: StackKind;
  round: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  durationMs: number;
  gatePassed: boolean;
  gateStatus: string;
  gateDiagnostics: string[];
  scores: GradeScores;
  d1Violations: D1Violation[];
  d1TotalViolations: number;
  d1DynamicUnresolvedCount: number;
  d2Summary: {
    matchedCount: number;
    unmatchedFigmaCount: number;
    unmatchedDomCount: number;
  };
  d3Metrics: D3ViewportMetric[];
  d4Results: D4Results;
  feedbackMd: string;
  artifacts: Record<string, string>;
}

export interface LeaderboardRunSummary {
  runId: string;
  baseRunId: string;
  label: string;
  kind: RunKind;
  stack: StackKind;
  inputMode: string;
  dsContext: string;
  round: number;
  totalCases: number;
  gatePassCount: number;
  mergeReadyCount: number;
  mergeReadyRate: number;
  avgTotal: number;
  avgD1: number;
  avgD2: number;
  avgD3: number;
  avgD4: number;
  avgDurationMs: number;
  totalTokensIn: number;
  totalTokensOut: number;
  totalCostUsd: number;
  byCategory: Record<string, { avgTotal: number; mergeReadyRate: number; count: number }>;
}

export interface ParityGroup {
  baseRunId: string;
  label: string;
  kind: RunKind;
  avgAbsDelta: number;
  maxAbsDelta: number;
  maxDeltaCaseId: string | null;
  cases: Array<{
    caseId: string;
    reactTotal: number | null;
    vueTotal: number | null;
    delta: number | null;
  }>;
}

export interface ExportedLeaderboard {
  schemaVersion: string;
  generatedAt: string;
  snapshotNotice: string;
  cases: CaseCatalogEntry[];
  runs: LeaderboardRunSummary[];
  parity: ParityGroup[];
  results: Record<string, Record<string, ExportedCaseResult>>;
}
