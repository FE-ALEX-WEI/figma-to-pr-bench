import { UiBadge, UiButton, UiCard, UiTabs } from '@/components/ui';

export interface C06Props {
  data: {
    title?: string;
    activeRange?: string;
    kpis?: Array<{
      label: string;
      value: string;
      delta: string;
      variant: 'success' | 'primary' | 'warning' | 'destructive' | 'neutral';
    }>;
  };
}

const RANGE_TABS = [
  { id: '24h', label: '24 小时' },
  { id: '7d', label: '近 7 天' },
  { id: '30d', label: '近 30 天' },
];

const NAV_ITEMS = ['监控总览', '视觉门禁', 'Token 审计', '容器日志'];

export default function Submission({ data }: C06Props) {
  const kpis = data.kpis ?? [];

  return (
    <div className="mx-auto w-full max-w-6xl">
      <div className="flex flex-col gap-6 lg:flex-row">
        <aside className="w-full shrink-0 rounded-lg border border-border-default bg-surface p-4 lg:w-56">
          <div className="mb-4 flex items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" className="text-primary">
              <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5" />
              <path d="M10 6v4l3 2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <span className="text-sm font-semibold text-fg-primary">CloudPulse Console</span>
          </div>
          <nav className="flex flex-wrap gap-2 lg:flex-col">
            {NAV_ITEMS.map((item, idx) => (
              <div
                key={item}
                className={
                  idx === 0
                    ? 'rounded-md bg-surface-muted px-3 py-2 text-sm font-medium text-fg-primary'
                    : 'rounded-md px-3 py-2 text-sm text-fg-secondary'
                }
              >
                {item}
              </div>
            ))}
          </nav>
        </aside>

        <div className="min-w-0 flex-1 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h1 className="min-w-0 text-xl font-bold text-fg-primary break-words">
              {data.title || '运行监控概览'}
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <UiTabs variant="pill" items={RANGE_TABS} activeId={data.activeRange || '7d'} />
              <UiButton variant="secondary" size="sm">
                导出指标
              </UiButton>
              <UiButton variant="primary" size="sm">
                立即巡检
              </UiButton>
            </div>
          </div>

          {kpis.length === 0 ? (
            <UiCard padding="lg" className="text-center text-sm text-fg-muted">
              当前时间范围暂无监控指标数据。
            </UiCard>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {kpis.map((kpi) => (
                <UiCard key={kpi.label} padding="md" className="min-w-0 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 text-xs font-medium text-fg-secondary break-words">
                      {kpi.label}
                    </span>
                    <UiBadge variant={kpi.variant}>{kpi.delta}</UiBadge>
                  </div>
                  <div className="text-2xl font-bold text-fg-primary tabular-nums break-words">
                    {kpi.value}
                  </div>
                </UiCard>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
