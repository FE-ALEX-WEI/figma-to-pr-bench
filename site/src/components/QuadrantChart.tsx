import { useMemo, useState } from 'react';
import type { LeaderboardRunSummary } from '../types';

export interface QuadrantPoint {
  run: LeaderboardRunSummary;
  x: number; // Visual / Layout Fidelity = 0.5*D2 + 0.5*D3
  y: number; // Spec & PR Readiness = 0.55*D1 + 0.45*D4
}

interface QuadrantChartProps {
  runs: LeaderboardRunSummary[];
  selectedRunId: string | null;
  onSelectRun: (runId: string) => void;
}

const W = 680;
const H = 400;
const PAD = { top: 28, right: 28, bottom: 52, left: 56 };
const INNER_W = W - PAD.left - PAD.right;
const INNER_H = H - PAD.top - PAD.bottom;

const X_SPLIT = 50;
const Y_SPLIT = 60;

function toSvgX(val: number): number {
  return PAD.left + (Math.max(0, Math.min(100, val)) / 100) * INNER_W;
}

function toSvgY(val: number): number {
  return PAD.top + ((100 - Math.max(0, Math.min(100, val))) / 100) * INNER_H;
}

function diamondPoints(cx: number, cy: number, r: number): string {
  return `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`;
}

export function QuadrantChart({ runs, selectedRunId, onSelectRun }: QuadrantChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const points: QuadrantPoint[] = useMemo(
    () =>
      runs.map((run) => ({
        run,
        x: Number((0.5 * run.avgD2 + 0.5 * run.avgD3).toFixed(2)),
        y: Number((0.55 * run.avgD1 + 0.45 * run.avgD4).toFixed(2)),
      })),
    [runs],
  );

  // Jitter nearly overlapping identical React/Vue pairs slightly visually while keeping exact hover coords
  const laidOut = useMemo(() => {
    const seen = new Map<string, number>();
    return points.map((pt) => {
      const key = `${Math.round(pt.x * 2)}:${Math.round(pt.y * 2)}`;
      const idx = seen.get(key) ?? 0;
      seen.set(key, idx + 1);
      const offsetX = idx === 0 ? 0 : idx % 2 === 1 ? -7 : 7;
      return {
        ...pt,
        svgX: toSvgX(pt.x) + offsetX,
        svgY: toSvgY(pt.y),
      };
    });
  }, [points]);

  const activePoint =
    laidOut.find((p) => p.run.runId === (hoveredId ?? selectedRunId)) ?? laidOut[0] ?? null;

  const splitX = toSvgX(X_SPLIT);
  const splitY = toSvgY(Y_SPLIT);

  return (
    <section
      aria-label="Fidelity vs PR-Readiness Quadrant"
      className="rounded-lg border border-[var(--hairline)] bg-[var(--surface)] p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-[var(--accent)]" />
            <h2 className="text-sm font-semibold tracking-tight text-[var(--ink)]">
              二维能力象限图：视觉结构还原 vs 规范与可合入度
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            X 轴 = 0.5·D2 + 0.5·D3；Y 轴 = 0.55·D1 + 0.45·D4。参考虚线 X={X_SPLIT}, Y={Y_SPLIT} 揭示「高像素低合规（Pixel-Cheat）」陷阱。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full bg-[var(--react)]" />
            React 19
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rotate-45 bg-[var(--vue)]" />
            Vue 3
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <svg
            data-testid="quadrant-svg"
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full select-none rounded-md border border-[var(--hairline)] bg-[var(--canvas)]"
          >
            {/* PR-Ready top-right shaded zone */}
            <rect
              x={splitX}
              y={PAD.top}
              width={PAD.left + INNER_W - splitX}
              height={splitY - PAD.top}
              fill="var(--good)"
              fillOpacity={0.07}
            />
            {/* Pixel-Cheat trap bottom-right tint */}
            <rect
              x={splitX}
              y={splitY}
              width={PAD.left + INNER_W - splitX}
              height={PAD.top + INNER_H - splitY}
              fill="var(--accent)"
              fillOpacity={0.06}
            />

            {/* Gridlines at 0, 25, 50, 75, 100 */}
            {[0, 25, 50, 75, 100].map((tick) => {
              const gx = toSvgX(tick);
              const gy = toSvgY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={gx}
                    y1={PAD.top}
                    x2={gx}
                    y2={PAD.top + INNER_H}
                    stroke="var(--hairline)"
                    strokeOpacity={0.65}
                    strokeWidth={1}
                  />
                  <line
                    x1={PAD.left}
                    y1={gy}
                    x2={PAD.left + INNER_W}
                    y2={gy}
                    stroke="var(--hairline)"
                    strokeOpacity={0.65}
                    strokeWidth={1}
                  />
                  <text
                    x={gx}
                    y={PAD.top + INNER_H + 16}
                    textAnchor="middle"
                    fontSize={10}
                    fill="var(--ink-muted)"
                    className="num-tabular"
                  >
                    {tick}
                  </text>
                  <text
                    x={PAD.left - 8}
                    y={gy + 3}
                    textAnchor="end"
                    fontSize={10}
                    fill="var(--ink-muted)"
                    className="num-tabular"
                  >
                    {tick}
                  </text>
                </g>
              );
            })}

            {/* Threshold dividers X=50, Y=60 */}
            <line
              x1={splitX}
              y1={PAD.top}
              x2={splitX}
              y2={PAD.top + INNER_H}
              stroke="var(--accent)"
              strokeDasharray="4 4"
              strokeWidth={1.25}
              strokeOpacity={0.75}
            />
            <line
              x1={PAD.left}
              y1={splitY}
              x2={PAD.left + INNER_W}
              y2={splitY}
              stroke="var(--accent)"
              strokeDasharray="4 4"
              strokeWidth={1.25}
              strokeOpacity={0.75}
            />

            {/* Quadrant Architectural Labels */}
            <text x={PAD.left + 10} y={PAD.top + 16} fontSize={10} fontWeight={600} fill="var(--ink-muted)">
              FLOW-SAFE · 合规但低还原
            </text>
            <text
              x={PAD.left + INNER_W - 10}
              y={PAD.top + 16}
              textAnchor="end"
              fontSize={10}
              fontWeight={700}
              fill="var(--good)"
            >
              PR-READY · 可直接合入 (X≥{X_SPLIT}, Y≥{Y_SPLIT})
            </text>
            <text x={PAD.left + 10} y={PAD.top + INNER_H - 10} fontSize={10} fontWeight={600} fill="var(--bad)">
              UNREADY · 双低待整改
            </text>
            <text
              x={PAD.left + INNER_W - 10}
              y={PAD.top + INNER_H - 10}
              textAnchor="end"
              fontSize={10}
              fontWeight={700}
              fill="var(--accent)"
            >
              PIXEL-CHEAT TRAP · 高像素低合规
            </text>

            {/* Axis captions */}
            <text
              x={PAD.left + INNER_W / 2}
              y={H - 10}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="var(--ink)"
            >
              Visual & Layout Fidelity (0.5 · D2 + 0.5 · D3) →
            </text>
            <text
              x={16}
              y={PAD.top + INNER_H / 2}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="var(--ink)"
              transform={`rotate(-90 16 ${PAD.top + INNER_H / 2})`}
            >
              Spec & PR Readiness (0.55 · D1 + 0.45 · D4) →
            </text>

            {/* Scatter points */}
            {laidOut.map((pt) => {
              const isSelected = pt.run.runId === selectedRunId || pt.run.runId === hoveredId;
              const fill = pt.run.stack === 'react' ? 'var(--react)' : 'var(--vue)';
              return (
                <g
                  key={pt.run.runId}
                  data-testid="quadrant-point"
                  data-run-id={pt.run.runId}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredId(pt.run.runId)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => onSelectRun(pt.run.runId)}
                >
                  {isSelected && (
                    <circle
                      cx={pt.svgX}
                      cy={pt.svgY}
                      r={13}
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth={1.75}
                    />
                  )}
                  {pt.run.stack === 'react' ? (
                    <circle
                      cx={pt.svgX}
                      cy={pt.svgY}
                      r={7}
                      fill={fill}
                      stroke="var(--canvas)"
                      strokeWidth={1.5}
                    />
                  ) : (
                    <polygon
                      points={diamondPoints(pt.svgX, pt.svgY, 8)}
                      fill={fill}
                      stroke="var(--canvas)"
                      strokeWidth={1.5}
                    />
                  )}
                </g>
              );
            })}
          </svg>
        </div>

        {/* Active Point Telemetry Card */}
        <div className="flex flex-col justify-between rounded-md border border-[var(--hairline)] bg-[var(--canvas)] p-4 lg:col-span-4">
          {activePoint ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-tech rounded border border-[var(--hairline)] bg-[var(--surface)] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  {activePoint.run.kind}
                </span>
                <span
                  className="rounded px-2 py-0.5 text-[11px] font-semibold text-white"
                  style={{
                    backgroundColor:
                      activePoint.run.stack === 'react' ? 'var(--react)' : 'var(--vue)',
                  }}
                >
                  {activePoint.run.stack === 'react' ? 'React 19' : 'Vue 3'}
                </span>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[var(--ink)]">{activePoint.run.label}</h3>
                <p className="font-mono-tech mt-0.5 break-all text-[11px] text-[var(--ink-muted)]">
                  {activePoint.run.runId}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 border-y border-[var(--hairline)] py-3 num-tabular">
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">Total 均分</div>
                  <div className="text-xl font-bold text-[var(--ink)]">
                    {activePoint.run.avgTotal.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">Merge-Ready 率</div>
                  <div
                    className="text-xl font-bold"
                    style={{
                      color:
                        activePoint.run.mergeReadyRate >= 80
                          ? 'var(--good)'
                          : activePoint.run.mergeReadyRate > 0
                            ? 'var(--warn)'
                            : 'var(--bad)',
                    }}
                  >
                    {activePoint.run.mergeReadyRate.toFixed(0)}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">Fidelity (X)</div>
                  <div className="font-mono-tech text-sm font-semibold text-[var(--ink)]">
                    {activePoint.x.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--ink-muted)]">PR-Readiness (Y)</div>
                  <div className="font-mono-tech text-sm font-semibold text-[var(--ink)]">
                    {activePoint.y.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-center num-tabular">
                {[
                  ['D1', activePoint.run.avgD1],
                  ['D2', activePoint.run.avgD2],
                  ['D3', activePoint.run.avgD3],
                  ['D4', activePoint.run.avgD4],
                ].map(([dim, score]) => (
                  <div
                    key={String(dim)}
                    className="rounded border border-[var(--hairline)] bg-[var(--surface)] px-1.5 py-1.5"
                  >
                    <div className="text-[10px] text-[var(--ink-muted)]">{dim}</div>
                    <div className="font-mono-tech text-xs font-semibold text-[var(--ink)]">
                      {Number(score).toFixed(1)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-xs text-[var(--ink-muted)]">当前筛选条件下暂无基线数据。</div>
          )}

          <p className="mt-4 text-[11px] leading-relaxed text-[var(--ink-muted)]">
            提示：悬停或点击散点可锁定目标运行，并在下方排行榜与 Case 检查器中查看逐用例还原详情。
          </p>
        </div>
      </div>
    </section>
  );
}
