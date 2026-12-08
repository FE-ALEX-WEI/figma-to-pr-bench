import { useMemo, useState } from 'react';
import type { CaseCatalogEntry, ParityGroup, StackKind } from '../types';

interface ParityChartProps {
  parity: ParityGroup[];
  cases: CaseCatalogEntry[];
  onInspectCase: (runId: string, caseId: string) => void;
}

export function ParityChart({ parity, cases, onInspectCase }: ParityChartProps) {
  const [selectedBaseId, setSelectedBaseId] = useState<string>(parity[0]?.baseRunId ?? '');
  const activeGroup = useMemo(
    () => parity.find((p) => p.baseRunId === selectedBaseId) ?? parity[0],
    [parity, selectedBaseId],
  );
  const caseNameMap = useMemo(() => new Map(cases.map((c) => [c.id, c.name])), [cases]);

  const inspectStack = (caseId: string, stack: StackKind) => {
    if (!activeGroup) return;
    onInspectCase(`${activeGroup.baseRunId}--${stack}`, caseId);
  };

  if (!activeGroup) {
    return (
      <div className="rounded-lg border border-[var(--hairline)] bg-[var(--surface)] p-6 text-sm text-[var(--ink-muted)]">
        暂无同时包含 React 19 与 Vue 3 的双栈配对结果。
      </div>
    );
  }

  return (
    <section
      data-testid="parity-section"
      className="space-y-4 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--ink)]">
            React 19 vs Vue 3 双栈等价性校验（Dual-Stack Parity）
          </h2>
          <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
            同一设计与规范语义在 React / Vue 双栈间得分差值（Gold Reference 门禁要求 |Δ| ≤ 2.0 分）。
          </p>
        </div>

        <select
          aria-label="选择双栈对比基线"
          value={activeGroup.baseRunId}
          onChange={(e) => setSelectedBaseId(e.target.value)}
          className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-3 py-1.5 text-xs font-medium text-[var(--ink)]"
        >
          {parity.map((g) => (
            <option key={g.baseRunId} value={g.baseRunId}>
              {g.label} ({g.baseRunId})
            </option>
          ))}
        </select>
      </div>

      {/* Parity KPI summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 num-tabular">
        <div className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)] p-3">
          <div className="text-[11px] text-[var(--ink-muted)]">平均绝对差值 Avg |Δ|</div>
          <div className="font-mono-tech mt-1 text-lg font-bold text-[var(--ink)]">
            {activeGroup.avgAbsDelta.toFixed(2)} pts
          </div>
        </div>
        <div className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)] p-3">
          <div className="text-[11px] text-[var(--ink-muted)]">最大单用例差值 Max |Δ|</div>
          <div
            className="font-mono-tech mt-1 text-lg font-bold"
            style={{
              color: activeGroup.maxAbsDelta <= 2.0 ? 'var(--good)' : 'var(--warn)',
            }}
          >
            {activeGroup.maxAbsDelta.toFixed(2)} pts
            {activeGroup.maxDeltaCaseId ? ` (${activeGroup.maxDeltaCaseId})` : ''}
          </div>
        </div>
        <div className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)] p-3">
          <div className="text-[11px] text-[var(--ink-muted)]">跨栈公平性状态</div>
          <div className="mt-1 text-sm font-semibold text-[var(--ink)]">
            {activeGroup.maxAbsDelta <= 2.0 ? 'PASS (≤ 2.00 pts)' : 'DRIFT (> 2.00 pts)'}
          </div>
        </div>
      </div>

      {/* Per-case paired dumbbell rows */}
      <div className="space-y-2">
        {activeGroup.cases.map((row) => {
          const rVal = row.reactTotal ?? 0;
          const vVal = row.vueTotal ?? 0;
          const minX = Math.min(rVal, vVal);
          const maxX = Math.max(rVal, vVal);
          return (
            <div
              key={row.caseId}
              data-testid="parity-row"
              className="grid grid-cols-1 items-center gap-2 rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-3 py-2 sm:grid-cols-12"
            >
              <div className="min-w-0 sm:col-span-4">
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-xs font-semibold text-[var(--accent)]">
                    {row.caseId}
                  </span>
                  <span className="truncate text-xs font-medium text-[var(--ink)]">
                    {caseNameMap.get(row.caseId) ?? row.caseId}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-5">
                <div className="relative h-5 rounded bg-[var(--surface-alt)]">
                  <div
                    className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-[var(--ink-muted)]"
                    style={{
                      left: `${minX}%`,
                      width: `${Math.max(0.5, maxX - minX)}%`,
                    }}
                  />
                  {row.reactTotal !== null && (
                    <button
                      type="button"
                      title={`React ${row.reactTotal.toFixed(2)} — 点击查看 ${row.caseId}`}
                      onClick={() => inspectStack(row.caseId, 'react')}
                      className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full bg-[var(--react)] ring-2 ring-[var(--canvas)] transition-transform hover:scale-125"
                      style={{ left: `${rVal}%` }}
                    />
                  )}
                  {row.vueTotal !== null && (
                    <button
                      type="button"
                      title={`Vue ${row.vueTotal.toFixed(2)} — 点击查看 ${row.caseId}`}
                      onClick={() => inspectStack(row.caseId, 'vue')}
                      className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-pointer bg-[var(--vue)] ring-2 ring-[var(--canvas)] transition-transform hover:scale-125"
                      style={{ left: `${vVal}%` }}
                    />
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs num-tabular sm:col-span-3 sm:justify-end">
                <button
                  type="button"
                  onClick={() => inspectStack(row.caseId, 'react')}
                  className="font-mono-tech cursor-pointer text-[var(--react)] hover:underline"
                >
                  R:{row.reactTotal?.toFixed(1) ?? '—'}
                </button>
                <button
                  type="button"
                  onClick={() => inspectStack(row.caseId, 'vue')}
                  className="font-mono-tech cursor-pointer text-[var(--vue)] hover:underline"
                >
                  V:{row.vueTotal?.toFixed(1) ?? '—'}
                </button>
                <span className="font-mono-tech rounded border border-[var(--hairline)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] text-[var(--ink)]">
                  Δ {row.delta !== null ? row.delta.toFixed(2) : '—'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
