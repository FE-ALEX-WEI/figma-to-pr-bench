import { UiButton, UiCard, UiTooltip } from '@/components/ui';

export interface C14Props {
  data: {
    panelTitle?: string;
    tooltipText?: string;
    items?: string[];
    actionLabel?: string;
  };
}

export default function Submission({ data }: C14Props) {
  const items = data.items ?? [];

  return (
    <div className="mx-auto w-full max-w-xl">
      <UiCard padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true" className="shrink-0 text-success">
              <circle cx="9" cy="9" r="7.5" stroke="currentColor" strokeWidth="1.5" />
              <path d="M5.5 9.2l2.3 2.3L12.5 6.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <h1 className="min-w-0 text-lg font-semibold text-fg-primary break-words">
              {data.panelTitle || '检查清单'}
            </h1>
          </div>
          <UiTooltip content={data.tooltipText || '离线核验说明'}>
            <span className="rounded-md bg-surface-muted px-2 py-1 text-xs text-fg-secondary">说明</span>
          </UiTooltip>
        </div>

        {items.length === 0 ? (
          <p className="py-4 text-center text-sm text-fg-muted">暂无检查条目。</p>
        ) : (
          <ul className="space-y-2.5">
            {items.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 rounded-md bg-surface-muted p-3 text-sm text-fg-secondary"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-success" />
                <span className="min-w-0 break-words">{item}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex justify-end pt-1">
          <UiButton variant="primary" size="md">
            {data.actionLabel || '生成报告'}
          </UiButton>
        </div>
      </UiCard>
    </div>
  );
}
