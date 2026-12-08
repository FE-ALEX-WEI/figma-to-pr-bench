import { useEffect, useMemo, useState } from 'react';
import type { CaseCatalogEntry, ExportedCaseResult, LeaderboardRunSummary } from '../types';

interface CaseInspectorModalProps {
  open: boolean;
  runId: string;
  caseId: string;
  runs: LeaderboardRunSummary[];
  cases: CaseCatalogEntry[];
  results: Record<string, Record<string, ExportedCaseResult>>;
  onChangeSelection: (runId: string, caseId: string) => void;
  onClose: () => void;
}

type VisualMode = 'slider' | 'diff' | 'side-by-side';
type DiagTab = 'd1' | 'd2d3' | 'd4' | 'feedback';

export function CaseInspectorModal({
  open,
  runId,
  caseId,
  runs,
  cases,
  results,
  onChangeSelection,
  onClose,
}: CaseInspectorModalProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile' | 'tablet'>('desktop');
  const [visualMode, setVisualMode] = useState<VisualMode>('slider');
  const [sliderPct, setSliderPct] = useState(50);
  const [diagTab, setDiagTab] = useState<DiagTab>('d1');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const caseMeta = useMemo(() => cases.find((c) => c.id === caseId), [cases, caseId]);
  const caseRes = results[runId]?.[caseId];

  const availableViewports = useMemo<Array<'desktop' | 'mobile' | 'tablet'>>(() => {
    const vps = (caseMeta?.viewports ?? [{ name: 'desktop', width: 1440, height: 900 }]).map(
      (v) => v.name as 'desktop' | 'mobile' | 'tablet',
    );
    return vps.length > 0 ? vps : ['desktop'];
  }, [caseMeta]);

  useEffect(() => {
    if (!availableViewports.includes(viewport)) {
      setViewport(availableViewports[0] ?? 'desktop');
    }
  }, [availableViewports, viewport]);

  if (!open) return null;

  const refKey = `${viewport}-light`;
  const refPath = caseMeta?.references[refKey] ?? caseMeta?.references['desktop-light'];
  const actualPath = caseRes?.artifacts[`actual-${viewport}`] ?? caseRes?.artifacts['actual-desktop'];
  const diffPath = caseRes?.artifacts[`diff-${viewport}`] ?? caseRes?.artifacts['diff-desktop'];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Case Inspector ${caseId}`}
      data-testid="case-inspector-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] bg-[var(--surface-alt)] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono-tech rounded bg-[var(--accent)] px-2 py-0.5 text-xs font-bold text-white">
              {caseId}
            </span>
            <h3 className="text-sm font-semibold text-[var(--ink)]">
              {caseMeta?.name ?? caseId}
            </h3>
            {caseMeta && (
              <span className="font-mono-tech text-xs text-[var(--ink-muted)]">
                ({caseMeta.slug})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="切换基线运行"
              value={runId}
              onChange={(e) => onChangeSelection(e.target.value, caseId)}
              className="max-w-56 rounded border border-[var(--hairline)] bg-[var(--canvas)] px-2.5 py-1 text-xs text-[var(--ink)]"
            >
              {runs.map((r) => (
                <option key={r.runId} value={r.runId}>
                  {r.label} [{r.stack}]
                </option>
              ))}
            </select>

            <select
              aria-label="切换评测用例"
              value={caseId}
              onChange={(e) => onChangeSelection(runId, e.target.value)}
              className="max-w-48 rounded border border-[var(--hairline)] bg-[var(--canvas)] px-2.5 py-1 text-xs text-[var(--ink)]"
            >
              {cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.id} · {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              data-testid="modal-close-btn"
              onClick={onClose}
              className="cursor-pointer rounded border border-[var(--hairline)] bg-[var(--canvas)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
            >
              关闭 Esc
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {!caseRes ? (
            <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-6 text-xs text-[var(--ink-muted)]">
              该运行暂未包含用例 {caseId} 的评测结果。
            </div>
          ) : (
            <>
              {/* Score Pills */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-7 num-tabular">
                <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-2.5">
                  <div className="text-[10px] text-[var(--ink-muted)]">Total</div>
                  <div className="font-mono-tech text-base font-bold text-[var(--ink)]">
                    {caseRes.scores.total.toFixed(2)}
                  </div>
                </div>
                <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-2.5">
                  <div className="text-[10px] text-[var(--ink-muted)]">D1 规范</div>
                  <div className="font-mono-tech text-sm font-semibold text-[var(--ink)]">
                    {caseRes.scores.d1.toFixed(1)}
                  </div>
                </div>
                <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-2.5">
                  <div className="text-[10px] text-[var(--ink-muted)]">D2 结构</div>
                  <div className="font-mono-tech text-sm font-semibold text-[var(--ink)]">
                    {caseRes.scores.d2.toFixed(1)}
                  </div>
                </div>
                <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-2.5">
                  <div className="text-[10px] text-[var(--ink-muted)]">D3 像素</div>
                  <div className="font-mono-tech text-sm font-semibold text-[var(--ink)]">
                    {caseRes.scores.d3.toFixed(1)}
                  </div>
                </div>
                <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-2.5">
                  <div className="text-[10px] text-[var(--ink-muted)]">D4 压力</div>
                  <div className="font-mono-tech text-sm font-semibold text-[var(--ink)]">
                    {caseRes.scores.d4.toFixed(1)}
                  </div>
                </div>
                <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-2.5">
                  <div className="text-[10px] text-[var(--ink-muted)]">Gate</div>
                  <div className="font-mono-tech text-xs font-semibold text-[var(--good)]">
                    {caseRes.gateStatus}
                  </div>
                </div>
                <div className="rounded border border-[var(--hairline)] bg-[var(--canvas)] p-2.5">
                  <div className="text-[10px] text-[var(--ink-muted)]">Merge-Ready</div>
                  <div
                    className="font-mono-tech text-xs font-bold"
                    style={{ color: caseRes.scores.mergeReady ? 'var(--good)' : 'var(--bad)' }}
                  >
                    {caseRes.scores.mergeReady ? 'READY' : 'REJECTED'}
                  </div>
                </div>
              </div>

              {/* Visual Comparison Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--hairline)] bg-[var(--canvas)] px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="mr-1 text-[var(--ink-muted)]">对比视图:</span>
                  {(
                    [
                      ['slider', '滑块对比 (Ref / Actual)'],
                      ['diff', 'Pixel Diff 热力图'],
                      ['side-by-side', '三栏并排'],
                    ] as const
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      data-testid={`visual-mode-${m}`}
                      onClick={() => setVisualMode(m)}
                      className={`cursor-pointer rounded px-2.5 py-1 font-medium ${
                        visualMode === m
                          ? 'bg-[var(--ink)] text-[var(--canvas)]'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[var(--ink-muted)]">视口:</span>
                  {availableViewports.map((vp) => (
                    <button
                      key={vp}
                      type="button"
                      onClick={() => setViewport(vp)}
                      className={`font-mono-tech cursor-pointer rounded px-2 py-1 uppercase ${
                        viewport === vp
                          ? 'bg-[var(--accent)] text-white'
                          : 'border border-[var(--hairline)] text-[var(--ink-muted)]'
                      }`}
                    >
                      {vp}
                    </button>
                  ))}
                </div>
              </div>

              {/* Visual Viewport Stage */}
              <div className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)] p-3">
                {visualMode === 'slider' && refPath && actualPath && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--ink-muted)]">
                        底图: <strong className="text-[var(--ink)]">Reference ({viewport})</strong> ·
                        滑块叠加: <strong className="text-[var(--ink)]">Actual Render</strong> ({sliderPct}%)
                      </span>
                      <input
                        type="range"
                        aria-label="Before/After comparison slider"
                        data-testid="comparison-slider"
                        min={0}
                        max={100}
                        value={sliderPct}
                        onChange={(e) => setSliderPct(Number(e.target.value))}
                        className="w-48 accent-[var(--accent)]"
                      />
                    </div>
                    <div className="relative mx-auto w-full max-w-4xl overflow-hidden rounded border border-[var(--hairline)] bg-white">
                      <img
                        src={`./${refPath}`}
                        alt={`Reference ${caseId} ${viewport}`}
                        className="block h-auto w-full select-none"
                      />
                      <div
                        className="pointer-events-none absolute inset-0 overflow-hidden"
                        style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                      >
                        <img
                          src={`./${actualPath}`}
                          alt={`Actual ${caseId} ${viewport}`}
                          className="block h-auto w-full select-none"
                        />
                      </div>
                      <div
                        className="pointer-events-none absolute inset-y-0 w-0.5 bg-[var(--accent)] shadow"
                        style={{ left: `${sliderPct}%` }}
                      />
                    </div>
                  </div>
                )}

                {visualMode === 'diff' && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <div className="mb-1 text-xs font-medium text-[var(--ink-muted)]">
                        Reference ({viewport})
                      </div>
                      {refPath ? (
                        <img
                          src={`./${refPath}`}
                          alt={`Reference ${caseId}`}
                          className="h-auto w-full rounded border border-[var(--hairline)] bg-white"
                        />
                      ) : (
                        <div className="text-xs text-[var(--ink-muted)]">无参考图</div>
                      )}
                    </div>
                    <div>
                      <div className="mb-1 text-xs font-medium text-[var(--ink-muted)]">
                        Pixel Diff Heatmap ({viewport})
                      </div>
                      {diffPath ? (
                        <img
                          data-testid="diff-heatmap-img"
                          src={`./${diffPath}`}
                          alt={`Diff ${caseId}`}
                          className="h-auto w-full rounded border border-[var(--hairline)] bg-white"
                        />
                      ) : (
                        <div className="rounded border border-[var(--hairline)] p-6 text-xs text-[var(--ink-muted)]">
                          无 Diff 热力图产物（可能因 Gate 失败未生成截图）。
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {visualMode === 'side-by-side' && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <div>
                      <div className="mb-1 text-xs font-medium text-[var(--ink-muted)]">Reference</div>
                      {refPath && (
                        <img
                          src={`./${refPath}`}
                          alt="Reference"
                          className="h-auto w-full rounded border border-[var(--hairline)] bg-white"
                        />
                      )}
                    </div>
                    <div>
                      <div className="mb-1 text-xs font-medium text-[var(--ink-muted)]">Actual Render</div>
                      {actualPath && (
                        <img
                          src={`./${actualPath}`}
                          alt="Actual"
                          className="h-auto w-full rounded border border-[var(--hairline)] bg-white"
                        />
                      )}
                    </div>
                    <div>
                      <div className="mb-1 text-xs font-medium text-[var(--ink-muted)]">Pixel Diff</div>
                      {diffPath && (
                        <img
                          src={`./${diffPath}`}
                          alt="Diff"
                          className="h-auto w-full rounded border border-[var(--hairline)] bg-white"
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Diagnostics tabs */}
              <div className="rounded-md border border-[var(--hairline)] bg-[var(--canvas)]">
                <div className="flex flex-wrap border-b border-[var(--hairline)] bg-[var(--surface-alt)] px-3 pt-2 text-xs">
                  {(
                    [
                      ['d1', `D1 规范违规 (${caseRes.d1TotalViolations})`],
                      ['d2d3', 'D2 匹配 & D3 SSIM'],
                      ['d4', 'D4 压力与暗黑模式'],
                      ['feedback', 'feedback.md 审校意见'],
                    ] as const
                  ).map(([t, label]) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDiagTab(t)}
                      className={`-mb-px cursor-pointer border-b-2 px-3 py-2 font-medium ${
                        diagTab === t
                          ? 'border-[var(--accent)] text-[var(--ink)]'
                          : 'border-transparent text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="p-4 text-xs">
                  {diagTab === 'd1' && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-4 text-[var(--ink-muted)] num-tabular">
                        <span>组件复用: {caseRes.scores.d1Breakdown.componentReuse.toFixed(1)}</span>
                        <span>Token 合规: {caseRes.scores.d1Breakdown.tokenCompliance.toFixed(1)}</span>
                        <span>布局卫生: {caseRes.scores.d1Breakdown.layoutHygiene.toFixed(1)}</span>
                        <span>动态未解类: {caseRes.d1DynamicUnresolvedCount}</span>
                      </div>
                      {caseRes.d1Violations.length === 0 ? (
                        <div className="rounded border border-[var(--hairline)] bg-[var(--surface)] p-3 text-[var(--good)]">
                          零静态规范违规（Clean Pass）。
                        </div>
                      ) : (
                        <ul className="space-y-1.5">
                          {caseRes.d1Violations.map((v, i) => (
                            <li
                              key={`${v.rule}-${v.line}-${i}`}
                              className="rounded border border-[var(--hairline)] bg-[var(--surface)] p-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-mono-tech font-semibold text-[var(--accent)]">
                                  [{v.rule}] L{v.line}
                                </span>
                                <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                                  weight={v.severityWeight}
                                </span>
                              </div>
                              <div className="mt-1 text-[var(--ink)]">实际: {v.actual}</div>
                              <div className="mt-0.5 text-[var(--good)]">建议: {v.suggestedFix}</div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {diagTab === 'd2d3' && (
                    <div className="space-y-3 num-tabular">
                      <div className="flex flex-wrap gap-4">
                        <span>D2 Matched: <strong>{caseRes.d2Summary.matchedCount}</strong></span>
                        <span>Unmatched Figma: <strong>{caseRes.d2Summary.unmatchedFigmaCount}</strong></span>
                        <span>Unmatched DOM: <strong>{caseRes.d2Summary.unmatchedDomCount}</strong></span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-[var(--hairline)] text-[var(--ink-muted)]">
                              <th className="py-1.5 pr-3">Viewport</th>
                              <th className="py-1.5 pr-3">Raw SSIM</th>
                              <th className="py-1.5 pr-3">Blank Baseline</th>
                              <th className="py-1.5 pr-3">Calibrated Norm</th>
                              <th className="py-1.5 pr-3">Pixel Diff</th>
                              <th className="py-1.5 pr-3">ΔH (px)</th>
                              <th className="py-1.5">Score</th>
                            </tr>
                          </thead>
                          <tbody className="font-mono-tech divide-y divide-[var(--hairline)]">
                            {caseRes.d3Metrics.map((m) => (
                              <tr key={m.viewport}>
                                <td className="py-1.5 pr-3 uppercase">{m.viewport}</td>
                                <td className="py-1.5 pr-3">{m.rawSsim.toFixed(4)}</td>
                                <td className="py-1.5 pr-3">{m.blankBaselineSsim.toFixed(4)}</td>
                                <td className="py-1.5 pr-3">{m.normSsim.toFixed(4)}</td>
                                <td className="py-1.5 pr-3">{(m.pixelDiffRatio * 100).toFixed(2)}%</td>
                                <td className="py-1.5 pr-3">{m.heightDeltaPx}</td>
                                <td className="py-1.5 font-bold">{m.score.toFixed(2)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {diagTab === 'd4' && (
                    <div className="space-y-3 num-tabular">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {caseRes.d4Results.viewports.map((v) => (
                          <div key={v.width} className="rounded border border-[var(--hairline)] bg-[var(--surface)] p-2.5">
                            <div className="font-mono-tech font-semibold">{v.width}px Viewport</div>
                            <div className="mt-1 text-[var(--ink-muted)]">
                              Overflow: {v.horizontalOverflowPx}px · Collisions: {v.textCollisions} · Score: {v.score}
                            </div>
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div className="rounded border border-[var(--hairline)] bg-[var(--surface)] p-2.5">
                          <div className="font-semibold">Overflow Fixture</div>
                          <div className="mt-1 text-[var(--ink-muted)]">
                            Overflow: {caseRes.d4Results.overflowFixture.horizontalOverflowPx}px ·
                            Silent Clip: {caseRes.d4Results.overflowFixture.silentClipCount} ·
                            Score: {caseRes.d4Results.overflowFixture.score}
                          </div>
                        </div>
                        <div className="rounded border border-[var(--hairline)] bg-[var(--surface)] p-2.5">
                          <div className="font-semibold">Empty Fixture</div>
                          <div className="mt-1 text-[var(--ink-muted)]">
                            Runtime Errs: {caseRes.d4Results.emptyFixture.runtimeErrors} ·
                            Score: {caseRes.d4Results.emptyFixture.score}
                          </div>
                        </div>
                        {caseRes.d4Results.darkMode && (
                          <div className="rounded border border-[var(--hairline)] bg-[var(--surface)] p-2.5">
                            <div className="font-semibold">Dark Mode WCAG</div>
                            <div className="mt-1 text-[var(--ink-muted)]">
                              Lum Drop: {caseRes.d4Results.darkMode.luminanceDropped ? 'YES' : 'NO'} (
                              {caseRes.d4Results.darkMode.rootLuminanceBefore.toFixed(2)} →{' '}
                              {caseRes.d4Results.darkMode.rootLuminanceAfter.toFixed(2)}) ·
                              WCAG Fails: {caseRes.d4Results.darkMode.contrastFailures.length}/
                              {caseRes.d4Results.darkMode.totalTextChecked} ·
                              Score: {caseRes.d4Results.darkMode.score}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {diagTab === 'feedback' && (
                    <pre className="font-mono-tech max-h-72 overflow-auto whitespace-pre-wrap rounded border border-[var(--hairline)] bg-[var(--surface)] p-3 text-[11px] leading-relaxed text-[var(--ink)]">
                      {caseRes.feedbackMd || '（未生成 feedback.md）'}
                    </pre>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
