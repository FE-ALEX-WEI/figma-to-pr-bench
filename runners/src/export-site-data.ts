import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { GradeReport, StackKind } from '@bench/grader';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '../..');

export interface RunSummaryFile {
  runId: string;
  label: string;
  kind: 'synthetic-baseline' | 'llm-run';
  stack: StackKind;
  caseId: string;
  inputMode: string;
  dsContext: string;
  round: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  report: GradeReport;
}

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

export interface LeaderboardRunSummary {
  runId: string;
  baseRunId: string;
  label: string;
  kind: 'synthetic-baseline' | 'llm-run';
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

export interface ParityCaseDelta {
  caseId: string;
  reactTotal: number | null;
  vueTotal: number | null;
  delta: number | null;
}

export interface ParityGroup {
  baseRunId: string;
  label: string;
  kind: 'synthetic-baseline' | 'llm-run';
  avgAbsDelta: number;
  maxAbsDelta: number;
  maxDeltaCaseId: string | null;
  cases: ParityCaseDelta[];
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
  scores: GradeReport['scores'];
  d1Violations: GradeReport['d1Violations'];
  d1TotalViolations: number;
  d1DynamicUnresolvedCount: number;
  d2Summary: {
    matchedCount: number;
    unmatchedFigmaCount: number;
    unmatchedDomCount: number;
  };
  d3Metrics: GradeReport['d3Metrics'];
  d4Results: GradeReport['d4Results'];
  feedbackMd: string;
  artifacts: Record<string, string>;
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

function collectSummaryFiles(dir: string, acc: Array<{ path: string; dir: string }> = []): Array<{ path: string; dir: string }> {
  if (!existsSync(dir)) return acc;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      // Skip intermediate round-* directories when case-level summary.json exists alongside them
      if (/^round-\d+$/.test(entry) && existsSync(join(dir, 'summary.json'))) {
        continue;
      }
      collectSummaryFiles(full, acc);
    } else if (entry === 'summary.json') {
      acc.push({ path: full, dir });
    }
  }
  return acc;
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2));
}

function baseIdFromRunId(runId: string): string {
  return runId.replace(/--(react|vue)$/, '');
}

function sanitizeLocalPaths(text: string): string {
  const escapedRoot = ROOT_DIR.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text
    .replace(new RegExp(`${escapedRoot}/`, 'g'), '')
    .replace(/\/(?:private\/)?var\/folders\/[^/\s"'`]+\/[^/\s"'`]+\/T\/bench-baselines-[^/\s"'`]+\//g, '')
    .replace(/\/tmp\/bench-baselines-[^/\s"'`]+\//g, '');
}

export function exportSiteData(options: {
  resultsDir?: string;
  casesDir?: string;
  outDir?: string;
} = {}): ExportedLeaderboard {
  const resultsDir = resolve(options.resultsDir ?? join(ROOT_DIR, 'results'));
  const casesDir = resolve(options.casesDir ?? join(ROOT_DIR, 'cases'));
  const outDir = resolve(options.outDir ?? join(ROOT_DIR, 'site/public/data'));

  const referencesOut = join(outDir, 'references');
  const artifactsOut = join(outDir, 'artifacts');
  rmSync(referencesOut, { recursive: true, force: true });
  rmSync(artifactsOut, { recursive: true, force: true });
  mkdirSync(referencesOut, { recursive: true });
  mkdirSync(artifactsOut, { recursive: true });

  // 1. Load case catalog & copy canonical reference screenshots once per case
  const caseEntries: CaseCatalogEntry[] = [];
  if (existsSync(casesDir)) {
    const caseDirs = readdirSync(casesDir)
      .filter((name) => existsSync(join(casesDir, name, 'case.json')))
      .sort();

    for (const id of caseDirs) {
      const cDir = join(casesDir, id);
      const caseCfg = JSON.parse(readFileSync(join(cDir, 'case.json'), 'utf8')) as {
        id: string;
        slug: string;
        name: string;
        category: string;
        seed3?: boolean;
        origin?: string;
        isOriginal?: boolean;
        snapshotSource?: string;
        darkMode?: boolean;
        viewports?: Array<{ name: string; width: number; height: number }>;
      };
      const expected = JSON.parse(readFileSync(join(cDir, 'expected-spec.json'), 'utf8')) as {
        components?: Array<{ canonicalName: string; minCount: number }>;
      };

      const refMap: Record<string, string> = {};
      const refDir = join(cDir, 'references');
      if (existsSync(refDir)) {
        const destRefCaseDir = join(referencesOut, id);
        mkdirSync(destRefCaseDir, { recursive: true });
        for (const file of readdirSync(refDir).sort()) {
          if (!file.endsWith('.png')) continue;
          copyFileSync(join(refDir, file), join(destRefCaseDir, file));
          const key = file.replace(/\.png$/, '');
          refMap[key] = `data/references/${id}/${file}`;
        }
      }

      caseEntries.push({
        id: caseCfg.id,
        slug: caseCfg.slug,
        name: caseCfg.name,
        category: caseCfg.category,
        seed3: Boolean(caseCfg.seed3),
        origin: caseCfg.origin ?? 'original',
        isOriginal: caseCfg.isOriginal ?? true,
        snapshotSource: caseCfg.snapshotSource ?? 'synthetic-v0.1-baseline',
        darkMode: Boolean(caseCfg.darkMode),
        viewports: caseCfg.viewports ?? [],
        requiredComponents: (expected.components ?? []).map((c) => ({
          canonicalName: c.canonicalName,
          minCount: c.minCount,
        })),
        hasAttribution: existsSync(join(cDir, 'ATTRIBUTION.md')),
        references: refMap,
      });
    }
  }

  const caseCategoryMap = new Map(caseEntries.map((c) => [c.id, c.category]));

  // 2. Scan all summary.json files
  const summaryFiles = collectSummaryFiles(resultsDir);
  const groupedByRun = new Map<string, RunSummaryFile[]>();
  const resultsMatrix: Record<string, Record<string, ExportedCaseResult>> = {};

  for (const item of summaryFiles) {
    const raw = JSON.parse(readFileSync(item.path, 'utf8')) as RunSummaryFile;
    if (!raw.runId || !raw.caseId || !raw.report) continue;

    const list = groupedByRun.get(raw.runId) ?? [];
    list.push(raw);
    groupedByRun.set(raw.runId, list);

    const caseArtifactDir = join(artifactsOut, raw.runId, raw.caseId);
    mkdirSync(caseArtifactDir, { recursive: true });
    const artifactPaths: Record<string, string> = {};

    for (const file of readdirSync(item.dir)) {
      if ((file.startsWith('actual-') || file.startsWith('diff-')) && file.endsWith('.png')) {
        copyFileSync(join(item.dir, file), join(caseArtifactDir, file));
        artifactPaths[file.replace(/\.png$/, '')] = `data/artifacts/${raw.runId}/${raw.caseId}/${file}`;
      }
    }

    const feedbackPath = join(item.dir, 'feedback.md');
    let feedbackMd = existsSync(feedbackPath) ? sanitizeLocalPaths(readFileSync(feedbackPath, 'utf8')) : '';
    if (feedbackMd.length > 16_000) {
      feedbackMd = feedbackMd.slice(0, 16_000) + '\n\n... (truncated)';
    }

    if (!resultsMatrix[raw.runId]) resultsMatrix[raw.runId] = {};
    resultsMatrix[raw.runId]![raw.caseId] = {
      runId: raw.runId,
      caseId: raw.caseId,
      stack: raw.stack,
      round: raw.round,
      tokensIn: raw.tokensIn,
      tokensOut: raw.tokensOut,
      costUsd: raw.costUsd,
      durationMs: raw.report.meta.durationMs,
      gatePassed: raw.report.gate.passed,
      gateStatus: raw.report.gate.status,
      gateDiagnostics: raw.report.gate.diagnostics,
      scores: raw.report.scores,
      d1Violations: raw.report.d1Violations.slice(0, 20).map((v) => ({
        ...v,
        file: sanitizeLocalPaths(v.file),
      })),
      d1TotalViolations: raw.report.d1Violations.length,
      d1DynamicUnresolvedCount: raw.report.d1DynamicUnresolvedCount,
      d2Summary: {
        matchedCount: raw.report.d2Summary.matchedCount,
        unmatchedFigmaCount: raw.report.d2Summary.unmatchedFigmaCount,
        unmatchedDomCount: raw.report.d2Summary.unmatchedDomCount,
      },
      d3Metrics: raw.report.d3Metrics,
      d4Results: raw.report.d4Results,
      feedbackMd,
      artifacts: artifactPaths,
    };
  }

  // 3. Aggregate per-run metrics
  const runs: LeaderboardRunSummary[] = [];
  for (const [runId, entries] of groupedByRun.entries()) {
    const first = entries[0]!;
    const mergeReadyCount = entries.filter((e) => e.report.scores.mergeReady).length;
    const gatePassCount = entries.filter((e) => e.report.gate.passed).length;

    const catBuckets = new Map<string, RunSummaryFile[]>();
    for (const e of entries) {
      const cat = caseCategoryMap.get(e.caseId) ?? 'unknown';
      const arr = catBuckets.get(cat) ?? [];
      arr.push(e);
      catBuckets.set(cat, arr);
    }

    const byCategory: LeaderboardRunSummary['byCategory'] = {};
    for (const [cat, catEntries] of catBuckets.entries()) {
      const mr = catEntries.filter((e) => e.report.scores.mergeReady).length;
      byCategory[cat] = {
        avgTotal: avg(catEntries.map((e) => e.report.scores.total)),
        mergeReadyRate: Number(((mr / catEntries.length) * 100).toFixed(1)),
        count: catEntries.length,
      };
    }

    runs.push({
      runId,
      baseRunId: baseIdFromRunId(runId),
      label: first.label,
      kind: first.kind,
      stack: first.stack,
      inputMode: first.inputMode,
      dsContext: first.dsContext,
      round: first.round,
      totalCases: entries.length,
      gatePassCount,
      mergeReadyCount,
      mergeReadyRate: Number(((mergeReadyCount / entries.length) * 100).toFixed(1)),
      avgTotal: avg(entries.map((e) => e.report.scores.total)),
      avgD1: avg(entries.map((e) => e.report.scores.d1)),
      avgD2: avg(entries.map((e) => e.report.scores.d2)),
      avgD3: avg(entries.map((e) => e.report.scores.d3)),
      avgD4: avg(entries.map((e) => e.report.scores.d4)),
      avgDurationMs: Math.round(avg(entries.map((e) => e.report.meta.durationMs))),
      totalTokensIn: entries.reduce((acc, e) => acc + e.tokensIn, 0),
      totalTokensOut: entries.reduce((acc, e) => acc + e.tokensOut, 0),
      totalCostUsd: Number(entries.reduce((acc, e) => acc + e.costUsd, 0).toFixed(6)),
      byCategory,
    });
  }

  runs.sort((a, b) => b.avgTotal - a.avgTotal || a.runId.localeCompare(b.runId));

  // 4. Compute dual-stack parity per baseRunId
  const baseGroups = new Map<string, { react?: LeaderboardRunSummary; vue?: LeaderboardRunSummary }>();
  for (const r of runs) {
    const grp = baseGroups.get(r.baseRunId) ?? {};
    if (r.stack === 'react') grp.react = r;
    else grp.vue = r;
    baseGroups.set(r.baseRunId, grp);
  }

  const orderedCaseIds = caseEntries.map((c) => c.id);
  const parity: ParityGroup[] = [];
  for (const [baseRunId, grp] of baseGroups.entries()) {
    if (!grp.react || !grp.vue) continue;
    const reactRes = resultsMatrix[grp.react.runId] ?? {};
    const vueRes = resultsMatrix[grp.vue.runId] ?? {};
    const allIds = orderedCaseIds.length > 0
      ? orderedCaseIds
      : Array.from(new Set([...Object.keys(reactRes), ...Object.keys(vueRes)])).sort();

    const perCase: ParityCaseDelta[] = [];
    const absDeltas: Array<{ caseId: string; delta: number }> = [];
    for (const cid of allIds) {
      const rt = reactRes[cid]?.scores.total ?? null;
      const vt = vueRes[cid]?.scores.total ?? null;
      const delta = rt !== null && vt !== null ? Number(Math.abs(rt - vt).toFixed(2)) : null;
      if (delta !== null) absDeltas.push({ caseId: cid, delta });
      perCase.push({ caseId: cid, reactTotal: rt, vueTotal: vt, delta });
    }

    let maxAbsDelta = 0;
    let maxDeltaCaseId: string | null = null;
    for (const item of absDeltas) {
      if (item.delta > maxAbsDelta) {
        maxAbsDelta = item.delta;
        maxDeltaCaseId = item.caseId;
      }
    }

    parity.push({
      baseRunId,
      label: grp.react.label,
      kind: grp.react.kind,
      avgAbsDelta: avg(absDeltas.map((d) => d.delta)),
      maxAbsDelta: Number(maxAbsDelta.toFixed(2)),
      maxDeltaCaseId,
      cases: perCase,
    });
  }

  const payload: ExportedLeaderboard = {
    schemaVersion: '0.1.0',
    generatedAt: new Date().toISOString(),
    snapshotNotice:
      'All v0.1 leaderboard entries tagged synthetic-baseline are real measurements from @bench/grader + headless Chromium across all 15 frozen CaseBundles (snapshotSource: synthetic-v0.1-baseline). No external commercial LLM scores are fabricated.',
    cases: caseEntries,
    runs,
    parity,
    results: resultsMatrix,
  };

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'leaderboard.json'), JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(
    `Exported ${runs.length} runs (${caseEntries.length} cases) to ${join(outDir, 'leaderboard.json')}`,
  );
  return payload;
}

function parseOutInFlags(argv: string[]): { resultsDir?: string; casesDir?: string; outDir?: string } {
  const opts: { resultsDir?: string; casesDir?: string; outDir?: string } = {};
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const val = argv[i + 1];
    if (flag === '--in' && val) {
      opts.resultsDir = val;
      i += 1;
    } else if (flag === '--cases-dir' && val) {
      opts.casesDir = val;
      i += 1;
    } else if (flag === '--out' && val) {
      opts.outDir = val;
      i += 1;
    }
  }
  return opts;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  exportSiteData(parseOutInFlags(process.argv.slice(2)));
}
