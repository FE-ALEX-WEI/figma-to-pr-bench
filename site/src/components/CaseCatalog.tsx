import { useMemo, useState } from 'react';
import type { CaseCatalogEntry, LeaderboardRunSummary } from '../types';

interface CaseCatalogProps {
  cases: CaseCatalogEntry[];
  runs: LeaderboardRunSummary[];
  onInspectCase: (runId: string, caseId: string) => void;
}

const CATEGORY_TITLES: Record<string, string> = {
  all: '全部 (15)',
  seed3: 'Seed-3 核心 (3)',
  'tokens-components': 'Token 与基础组件',
  'dense-admin': '密排 B 端表单/表格',
  'cjk-dirty-data': 'CJK 与极端文本',
  'responsive-dark': '响应式与暗黑模式',
  'noisy-figma': '工程脏图层与多状态',
};

export function CaseCatalog({ cases, runs, onInspectCase }: CaseCatalogProps) {
  const [filter, setFilter] = useState<string>('all');
  const [previewDark, setPreviewDark] = useState(false);

  const filtered = useMemo(() => {
    if (filter === 'all') return cases;
    if (filter === 'seed3') return cases.filter((c) => c.seed3);
    return cases.filter((c) => c.category === filter);
  }, [cases, filter]);

  const defaultRunId = runs[0]?.runId ?? 'gold-reference--react';

  return (
    <section data-testid="case-catalog" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--hairline)] bg-[var(--surface)] p-4">
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(CATEGORY_TITLES).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                filter === key
                  ? 'bg-[var(--ink)] text-[var(--canvas)]'
                  : 'border border-[var(--hairline)] bg-[var(--canvas)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--ink-muted)]">
          <input
            type="checkbox"
            checked={previewDark}
            onChange={(e) => setPreviewDark(e.target.checked)}
            className="accent-[var(--accent)]"
          />
          预览 Dark 参考图（如有）
        </label>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((c) => {
          const thumb =
            previewDark && c.references['desktop-dark']
              ? c.references['desktop-dark']
              : c.references['desktop-light'];
          const isDirty = ['c13', 'c14', 'c15'].includes(c.id);

          return (
            <article
              key={c.id}
              data-testid="catalog-card"
              className="flex flex-col overflow-hidden rounded-lg border border-[var(--hairline)] bg-[var(--surface)]"
            >
              <div className="border-b border-[var(--hairline)] bg-[var(--surface-alt)] p-3">
                {thumb ? (
                  <img
                    src={`./${thumb}`}
                    alt={`${c.id} ${c.name}`}
                    className="aspect-[16/10] w-full rounded border border-[var(--hairline)] bg-white object-contain"
                  />
                ) : (
                  <div className="flex aspect-[16/10] items-center justify-center text-xs text-[var(--ink-muted)]">
                    无缩略图
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-mono-tech text-xs font-bold text-[var(--accent)]">
                      {c.id}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {c.seed3 && (
                        <span className="font-mono-tech rounded bg-[var(--ink)] px-1.5 py-0.5 text-[10px] text-[var(--canvas)]">
                          seed3
                        </span>
                      )}
                      <span className="font-mono-tech rounded border border-[var(--hairline)] px-1.5 py-0.5 text-[10px] text-[var(--ink-muted)]">
                        {c.origin}
                      </span>
                      {isDirty && (
                        <span className="font-mono-tech rounded bg-[var(--warn)]/15 px-1.5 py-0.5 text-[10px] font-medium text-[var(--warn)]">
                          dirty-layer
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-1.5 text-sm font-semibold text-[var(--ink)]">{c.name}</h3>
                  <p className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                    {c.slug} · {c.category}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1">
                    {c.requiredComponents.map((comp) => (
                      <span
                        key={comp.canonicalName}
                        className="font-mono-tech rounded border border-[var(--hairline)] bg-[var(--canvas)] px-1.5 py-0.5 text-[10px] text-[var(--ink)]"
                      >
                        {comp.canonicalName}×{comp.minCount}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[var(--hairline)] pt-3 text-[11px] text-[var(--ink-muted)]">
                  <span className="font-mono-tech">
                    {c.viewports.map((v) => `${v.width}px`).join(' / ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onInspectCase(defaultRunId, c.id)}
                    className="cursor-pointer font-semibold text-[var(--accent)] hover:underline"
                  >
                    检查运行对比 →
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
