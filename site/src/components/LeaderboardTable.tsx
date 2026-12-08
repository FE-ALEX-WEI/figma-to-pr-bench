import { Fragment, useMemo, useState } from 'react';
import type { CaseCatalogEntry, ExportedCaseResult, LeaderboardRunSummary, StackKind } from '../types';

type SortKey = 'avgTotal' | 'avgD1' | 'avgD2' | 'avgD3' | 'avgD4' | 'mergeReadyRate' | 'totalCostUsd';

interface LeaderboardTableProps {
  runs: LeaderboardRunSummary[];
  cases: CaseCatalogEntry[];
  results: Record<string, Record<string, ExportedCaseResult>>;
  stackFilter: 'all' | StackKind;
  onStackFilterChange: (next: 'all' | StackKind) => void;
  scopeFilter: string;
  onScopeFilterChange: (next: string) => void;
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
  onInspectCase: (runId: string, caseId: string) => void;
}

const CATEGORY_LABELS: Record<string, string> = {
  'tokens-components': 'Token 与基础组件',
  'dense-admin': '密排 B 端表单/表格',
  'cjk-dirty-data': 'CJK 与极端长短文本',
  'responsive-dark': '响应式与暗黑模式',
  'noisy-figma': '工程脏图层与多状态',
};

export function LeaderboardTable({
  runs,
  cases,
  results,
  stackFilter,
  onStackFilterChange,
  scopeFilter,
  onScopeFilterChange,
  selectedRunId,
  onSelectRun,
  onInspectCase,
}: LeaderboardTableProps) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('avgTotal');
  const [sortAsc, setSortAsc] = useState(false);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  const visibleCases = useMemo(() => {
    if (scopeFilter === 'all') return cases;
    if (scopeFilter === 'seed3') return cases.filter((c) => c.seed3);
    return cases.filter((c) => c.category === scopeFilter);
  }, [cases, scopeFilter]);

  const sortedRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = runs.filter((r) => {
      if (stackFilter !== 'all' && r.stack !== stackFilter) return false;
      if (q && !`${r.label} ${r.runId} ${r.inputMode} ${r.dsContext}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortAsc ? diff : -diff;
    });
  }, [runs, stackFilter, search, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(key === 'totalCostUsd');
    }
  };

  return (
    <section
      aria-label="Bench Leaderboard Table"
      className="rounded-lg border border-[var(--hairline)] bg-[var(--surface)] p-4 sm:p-5"
    >
      {/* Controls bar */}
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[var(--ink)]">
            评测排行榜（点击任意行展开 15 用例得分，或进入像素对比）
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            当前作用域：
            <strong className="text-[var(--ink)]">
              {scopeFilter === 'all'
                ? `全部 ${visibleCases.length} 个用例`
                : scopeFilter === 'seed3'
                  ? `Seed-3 核心子集（${visibleCases.length} 个用例）`
                  : `${CATEGORY_LABELS[scopeFilter] ?? scopeFilter}（${visibleCases.length} 个用例）`}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Stack filter */}
          <div className="inline-flex rounded-md border border-[var(--hairline)] bg-[var(--canvas)] p-0.5 text-xs">
            {(
              [
                ['all', 'All Stacks'],
                ['react', 'React'],
                ['vue', 'Vue 3'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                data-testid={`stack-filter-${val}`}
                onClick={() => onStackFilterChange(val)}
                className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors ${
                  stackFilter === val
                    ? 'bg-[var(--ink)] text-[var(--canvas)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Scope selector */}
          <select
            aria-label="筛选评测子集"
            value={scopeFilter}
            onChange={(e) => onScopeFilterChange(e.target.value)}
            className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
          >
            <option value="all">全部 15 个用例</option>
            <option value="seed3">Seed-3 核心子集</option>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="过滤基线/模型..."
            className="w-40 rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-2.5 py-1.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)]"
          />
        </div>
      </div>

      {/* Responsive table */}
      <div className="overflow-x-auto rounded-md border border-[var(--hairline)]">
        <table data-testid="leaderboard-table" className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[var(--hairline)] bg-[var(--surface-alt)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)]">
              <th className="px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">Submission / Baseline</th>
              <th className="px-3 py-2.5">Stack</th>
              {(
                [
                  ['avgTotal', 'Total'],
                  ['avgD1', 'D1 规范'],
                  ['avgD2', 'D2 结构'],
                  ['avgD3', 'D3 像素'],
                  ['avgD4', 'D4 压力'],
                  ['mergeReadyRate', 'PR 通过率'],
                  ['totalCostUsd', 'Cost'],
                ] as const
              ).map(([key, label]) => (
                <th key={key} className="px-3 py-2.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => handleSort(key)}
                    className="inline-flex cursor-pointer items-center gap-1 font-semibold hover:text-[var(--ink)]"
                  >
                    {label}
                    {sortKey === key ? (sortAsc ? '↑' : '↓') : ''}
                  </button>
                </th>
              ))}
              <th className="px-3 py-2.5 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)] num-tabular">
            {sortedRuns.map((run, idx) => {
              const isExpanded = expandedRunId === run.runId;
              const isSelected = selectedRunId === run.runId;
              const runCaseResults = results[run.runId] ?? {};
              const inspectDefaultCase = visibleCases[0]?.id ?? 'c01';

              return (
                <Fragment key={run.runId}>
                  <tr
                    data-testid="leaderboard-row"
                    data-run-id={run.runId}
                    onClick={() => {
                      onSelectRun(run.runId);
                      setExpandedRunId(isExpanded ? null : run.runId);
                    }}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[color-mix(in_oklab,var(--accent)_8%,var(--canvas))]'
                        : 'bg-[var(--canvas)] hover:bg-[var(--surface-alt)]'
                    }`}
                  >
                    <td className="font-mono-tech px-3 py-2.5 font-semibold text-[var(--ink-muted)]">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--ink)]">{run.label}</span>
                        <span
                          className={`font-mono-tech rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${
                            run.kind === 'synthetic-baseline'
                              ? 'border border-[var(--hairline)] bg-[var(--surface)] text-[var(--ink-muted)]'
                              : 'bg-[var(--good)] text-white'
                          }`}
                        >
                          {run.kind === 'synthetic-baseline' ? 'synthetic-baseline' : 'llm-run'}
                        </span>
                      </div>
                      <div className="font-mono-tech mt-0.5 text-[11px] text-[var(--ink-muted)]">
                        {run.inputMode} · ds:{run.dsContext} · round {run.round} · {run.avgDurationMs}ms/case
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className="rounded px-2 py-0.5 text-[11px] font-semibold text-white"
                        style={{
                          backgroundColor: run.stack === 'react' ? 'var(--react)' : 'var(--vue)',
                        }}
                      >
                        {run.stack === 'react' ? 'React 19' : 'Vue 3'}
                      </span>
                    </td>
                    <td className="font-mono-tech px-3 py-2.5 text-right text-sm font-bold text-[var(--ink)]">
                      {run.avgTotal.toFixed(2)}
                    </td>
                    <td className="font-mono-tech px-3 py-2.5 text-right text-[var(--ink)]">
                      {run.avgD1.toFixed(1)}
                    </td>
                    <td className="font-mono-tech px-3 py-2.5 text-right text-[var(--ink)]">
                      {run.avgD2.toFixed(1)}
                    </td>
                    <td className="font-mono-tech px-3 py-2.5 text-right text-[var(--ink)]">
                      {run.avgD3.toFixed(1)}
                    </td>
                    <td className="font-mono-tech px-3 py-2.5 text-right text-[var(--ink)]">
                      {run.avgD4.toFixed(1)}
                    </td>
                    <td className="font-mono-tech px-3 py-2.5 text-right whitespace-nowrap">
                      <span
                        className="font-semibold"
                        style={{
                          color:
                            run.mergeReadyRate >= 80
                              ? 'var(--good)'
                              : run.mergeReadyRate > 0
                                ? 'var(--warn)'
                                : 'var(--bad)',
                        }}
                      >
                        {run.mergeReadyRate.toFixed(0)}% ({run.mergeReadyCount}/{run.totalCases})
                      </span>
                    </td>
                    <td className="font-mono-tech px-3 py-2.5 text-right text-[var(--ink-muted)] whitespace-nowrap">
                      ${run.totalCostUsd.toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        data-testid={`inspect-run-${run.runId}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectCase(run.runId, inspectDefaultCase);
                        }}
                        className="cursor-pointer rounded border border-[var(--hairline)] bg-[var(--surface)] px-2 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        对比检查 →
                      </button>
                    </td>
                  </tr>

                  {isExpanded && (
                    <tr className="bg-[var(--surface-alt)]">
                      <td colSpan={11} className="px-4 py-3">
                        <div className="mb-2 text-[11px] font-medium text-[var(--ink-muted)]">
                          逐用例得分明细（点击任意用例卡片打开截图对比滑块与 Grader 诊断报告）：
                        </div>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-8">
                          {visibleCases.map((c) => {
                            const res = runCaseResults[c.id];
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => onInspectCase(run.runId, c.id)}
                                className="flex cursor-pointer flex-col items-start rounded border border-[var(--hairline)] bg-[var(--canvas)] px-2.5 py-2 text-left hover:border-[var(--accent)]"
                              >
                                <div className="flex w-full items-center justify-between gap-1">
                                  <span className="font-mono-tech text-[11px] font-semibold text-[var(--ink)]">
                                    {c.id}
                                  </span>
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{
                                      backgroundColor: res?.scores.mergeReady
                                        ? 'var(--good)'
                                        : 'var(--bad)',
                                    }}
                                  />
                                </div>
                                <div className="font-mono-tech mt-1 text-xs font-bold text-[var(--ink)]">
                                  {res ? res.scores.total.toFixed(1) : '—'}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
