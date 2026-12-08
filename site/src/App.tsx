import { useEffect, useMemo, useState } from 'react';
import { CaseCatalog } from './components/CaseCatalog';
import { CaseInspectorModal } from './components/CaseInspectorModal';
import { LeaderboardTable } from './components/LeaderboardTable';
import { ParityChart } from './components/ParityChart';
import { QuadrantChart } from './components/QuadrantChart';
import type { ExportedLeaderboard, LeaderboardRunSummary, StackKind } from './types';

type TopTab = 'leaderboard' | 'parity' | 'catalog' | 'methodology';

function avgNums(vals: number[]): number {
  if (vals.length === 0) return 0;
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
}

export default function App() {
  const [data, setData] = useState<ExportedLeaderboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [activeTab, setActiveTab] = useState<TopTab>('leaderboard');
  const [stackFilter, setStackFilter] = useState<'all' | StackKind>('all');
  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [inspector, setInspector] = useState<{ open: boolean; runId: string; caseId: string }>({
    open: false,
    runId: 'gold-reference--react',
    caseId: 'c01',
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    let active = true;
    fetch('./data/leaderboard.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ExportedLeaderboard>;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
        if (json.runs[0]) {
          setSelectedRunId(json.runs[0].runId);
          setInspector((prev) => ({
            ...prev,
            runId: json.runs[0]!.runId,
            caseId: json.cases[0]?.id ?? 'c01',
          }));
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  // Recompute per-run averages cleanly whenever user switches Seed-3 or Category scope filter
  const scopedRuns: LeaderboardRunSummary[] = useMemo(() => {
    if (!data) return [];
    if (scopeFilter === 'all') return data.runs;

    const targetIds = new Set(
      scopeFilter === 'seed3'
        ? data.cases.filter((c) => c.seed3).map((c) => c.id)
        : data.cases.filter((c) => c.category === scopeFilter).map((c) => c.id),
    );

    return data.runs
      .map((run) => {
        const subset = Object.values(data.results[run.runId] ?? {}).filter((r) =>
          targetIds.has(r.caseId),
        );
        if (subset.length === 0) return run;
        const mergeReadyCount = subset.filter((r) => r.scores.mergeReady).length;
        const gatePassCount = subset.filter((r) => r.gatePassed).length;
        return {
          ...run,
          totalCases: subset.length,
          gatePassCount,
          mergeReadyCount,
          mergeReadyRate: Number(((mergeReadyCount / subset.length) * 100).toFixed(1)),
          avgTotal: avgNums(subset.map((r) => r.scores.total)),
          avgD1: avgNums(subset.map((r) => r.scores.d1)),
          avgD2: avgNums(subset.map((r) => r.scores.d2)),
          avgD3: avgNums(subset.map((r) => r.scores.d3)),
          avgD4: avgNums(subset.map((r) => r.scores.d4)),
          avgDurationMs: Math.round(avgNums(subset.map((r) => r.durationMs))),
        };
      })
      .sort((a, b) => b.avgTotal - a.avgTotal);
  }, [data, scopeFilter]);

  const quadrantRuns = useMemo(
    () => scopedRuns.filter((r) => stackFilter === 'all' || r.stack === stackFilter),
    [scopedRuns, stackFilter],
  );

  const openInspector = (runId: string, caseId: string) => {
    setSelectedRunId(runId);
    setInspector({ open: true, runId, caseId });
  };

  if (error) {
    return (
      <div className="mx-auto max-w-4xl p-6 text-sm text-[var(--bad)]">
        无法加载评测数据 `./data/leaderboard.json`：{error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-4xl p-6 text-sm text-[var(--ink-muted)]">
        正在加载 Figma-to-PR Bench 实测数据...
      </div>
    );
  }

  const goldParity = data.parity.find((p) => p.baseRunId === 'gold-reference');
  const totalMeasuredRuns = data.runs.reduce((acc, r) => acc + r.totalCases, 0);
  const goldReact = data.runs.find((r) => r.runId === 'gold-reference--react');

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)]">
      {/* Top Blueprint Header */}
      <header className="blueprint-grid border-b border-[var(--hairline)] bg-[var(--surface)]">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tech rounded bg-[var(--accent)] px-2 py-0.5 text-[11px] font-bold text-white">
                  v0.1 · BENCHMARK
                </span>
                <span className="font-mono-tech text-xs text-[var(--ink-muted)]">
                  Dual-Stack: React 19 + Vue 3 · Tailwind v4 SSOT
                </span>
              </div>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--ink)] sm:text-3xl">
                Figma-to-PR Bench
              </h1>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[var(--ink-muted)] sm:text-sm">
                面向 AI 前端交付的工程级多维度评测基准：联合审计设计规范遵循（D1）、视觉拓扑结构（D2）、像素还原（D3）与响应式/极端数据/暗黑模式稳定性（D4）。
              </p>
            </div>

            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={() => setDarkMode((prev) => !prev)}
              className="font-mono-tech cursor-pointer rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
            >
              {darkMode ? '切换浅色画布 ☀' : '切换暗色蓝图 ☾'}
            </button>
          </div>

          {/* Transparent Data Provenance Notice */}
          <div className="mt-4 rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--ink-muted)]">
            <strong className="font-mono-tech mr-1.5 text-[var(--accent)]">DATA PROVENANCE:</strong>
            {data.snapshotNotice}
          </div>

          {/* KPI Strip */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 num-tabular">
            <div className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--ink-muted)]">冻结用例规模</div>
              <div className="font-mono-tech mt-0.5 text-lg font-bold text-[var(--ink)]">
                {data.cases.length} Cases
              </div>
            </div>
            <div className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--ink-muted)]">实时实测评测次数</div>
              <div className="font-mono-tech mt-0.5 text-lg font-bold text-[var(--ink)]">
                {totalMeasuredRuns} Runs
              </div>
            </div>
            <div className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--ink-muted)]">Gold Reference 均分 / PR率</div>
              <div className="font-mono-tech mt-0.5 text-lg font-bold text-[var(--good)]">
                {goldReact ? `${goldReact.avgTotal.toFixed(2)} / ${goldReact.mergeReadyRate}%` : '—'}
              </div>
            </div>
            <div className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-3.5 py-2.5">
              <div className="text-[11px] text-[var(--ink-muted)]">Gold 双栈最大偏差 Max |Δ|</div>
              <div className="font-mono-tech mt-0.5 text-lg font-bold text-[var(--ink)]">
                {goldParity ? `${goldParity.maxAbsDelta.toFixed(2)} pts` : '—'}
              </div>
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <nav className="mt-4 flex flex-wrap gap-2 border-t border-[var(--hairline)] pt-3 text-xs">
            {(
              [
                ['leaderboard', 'Leaderboard & Quadrant'],
                ['parity', 'Dual-Stack Parity'],
                ['catalog', `Case Catalog (${data.cases.length})`],
                ['methodology', 'Methodology & Gate'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                data-testid={`nav-tab-${id}`}
                onClick={() => setActiveTab(id)}
                className={`cursor-pointer rounded-md px-3 py-1.5 font-semibold transition-colors ${
                  activeTab === id
                    ? 'bg-[var(--ink)] text-[var(--canvas)]'
                    : 'border border-[var(--hairline)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {activeTab === 'leaderboard' && (
          <>
            <QuadrantChart
              runs={quadrantRuns}
              selectedRunId={selectedRunId}
              onSelectRun={setSelectedRunId}
            />
            <LeaderboardTable
              runs={scopedRuns}
              cases={data.cases}
              results={data.results}
              stackFilter={stackFilter}
              onStackFilterChange={setStackFilter}
              scopeFilter={scopeFilter}
              onScopeFilterChange={setScopeFilter}
              selectedRunId={selectedRunId}
              onSelectRun={setSelectedRunId}
              onInspectCase={openInspector}
            />
          </>
        )}

        {activeTab === 'parity' && (
          <ParityChart parity={data.parity} cases={data.cases} onInspectCase={openInspector} />
        )}

        {activeTab === 'catalog' && (
          <CaseCatalog cases={data.cases} runs={data.runs} onInspectCase={openInspector} />
        )}

        {activeTab === 'methodology' && (
          <section className="space-y-4 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] p-5 text-xs leading-relaxed">
            <h2 className="text-base font-semibold text-[var(--ink)]">
              评分架构与 PR 可合入判定（Grader v0.1）
            </h2>
            <p className="text-[var(--ink-muted)]">
              只有通过编译构建门禁、沙盒完整度校验（SHA-256 清单）、零外网依赖及零运行时崩溃，且满足各维度硬性门槛，才会被判定为{' '}
              <code className="text-[var(--good)]">mergeReady = true</code>：
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-3">
                <div className="font-mono-tech font-bold text-[var(--accent)]">D1 规范合规 (30%)</div>
                <p className="mt-1 text-[var(--ink-muted)]">
                  组件复用 (45%) + 语义 Token 合规 (35%) + 布局卫生 (20%)。门槛：D1 ≥ 80。
                </p>
              </div>
              <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-3">
                <div className="font-mono-tech font-bold text-[var(--accent)]">D2 结构对齐 (30%)</div>
                <p className="mt-1 text-[var(--ink-muted)]">
                  Figma visual-IR 与浏览器 DOM tree 通过匈牙利算法最优二分匹配，综合框位/相对间距/字号/ΔE2000。
                </p>
              </div>
              <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-3">
                <div className="font-mono-tech font-bold text-[var(--accent)]">D3 像素视觉 (20%)</div>
                <p className="mt-1 text-[var(--ink-muted)]">
                  白底基线校准 SSIM 60% + Pixelmatch 差异 25% + 高度偏差 15%。门槛：D3 ≥ 60。
                </p>
              </div>
              <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-3">
                <div className="font-mono-tech font-bold text-[var(--accent)]">D4 稳定压测 (20%)</div>
                <p className="mt-1 text-[var(--ink-muted)]">
                  多视口无横向溢出、Overflow 长 CJK 文本、Empty 空数据防裸变量与 Dark Mode WCAG AA 对比度。门槛：D4 ≥ 70，Total ≥ 75。
                </p>
              </div>
            </div>
            <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-3">
              <div className="mb-1 font-semibold text-[var(--ink)]">本地复现命令</div>
              <pre className="font-mono-tech overflow-x-auto text-[11px] text-[var(--ink-muted)]">
{`pnpm install
pnpm check:tokens && pnpm validate:cases
pnpm bench:baselines
pnpm bench:export-site
pnpm build:site`}
              </pre>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-[var(--hairline)] bg-[var(--surface)] px-4 py-4 text-center text-[11px] text-[var(--ink-muted)]">
        Figma-to-PR Bench · Code licensed under MIT · Benchmark Cases licensed under CC BY 4.0 · Generated{' '}
        {data.generatedAt.slice(0, 10)}
      </footer>

      <CaseInspectorModal
        open={inspector.open}
        runId={inspector.runId}
        caseId={inspector.caseId}
        runs={data.runs}
        cases={data.cases}
        results={data.results}
        onChangeSelection={(rId, cId) => setInspector({ open: true, runId: rId, caseId: cId })}
        onClose={() => setInspector((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
