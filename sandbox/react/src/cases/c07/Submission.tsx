import { UiAvatar, UiBadge, UiButton, UiCard } from '@/components/ui';

export interface C07Props {
  data: {
    tickets?: Array<{
      code: string;
      title: string;
      summary: string;
      assignee: string;
      initials: string;
      tags: Array<{ label: string; variant: 'warning' | 'primary' | 'neutral' | 'destructive' | 'success' }>;
    }>;
  };
}

export default function Submission({ data }: C07Props) {
  const tickets = data.tickets ?? [];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-fg-primary">跨国物流异常工单</h1>
        <UiBadge variant="neutral">共 {tickets.length} 条</UiBadge>
      </div>

      {tickets.length === 0 ? (
        <UiCard padding="lg" className="text-center text-sm text-fg-muted">
          当前队列已清空，暂无待处理物流工单。
        </UiCard>
      ) : (
        <div className="space-y-4">
          {tickets.map((ticket) => (
            <UiCard key={ticket.code} padding="md" className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-mono text-xs text-fg-muted break-all">{ticket.code}</p>
                  <h2 className="text-base font-semibold text-fg-primary break-words">
                    {ticket.title}
                  </h2>
                </div>
                <UiButton variant="secondary" size="sm">
                  查看详情
                </UiButton>
              </div>

              <p className="text-sm text-fg-secondary break-words">{ticket.summary}</p>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  {ticket.tags.map((tag) => (
                    <UiBadge key={tag.label} variant={tag.variant}>
                      {tag.label}
                    </UiBadge>
                  ))}
                </div>
                <div className="flex min-w-0 items-center gap-2">
                  <UiAvatar size="sm" initials={ticket.initials} />
                  <span className="truncate text-xs font-medium text-fg-secondary">
                    {ticket.assignee}
                  </span>
                </div>
              </div>
            </UiCard>
          ))}
        </div>
      )}
    </div>
  );
}
