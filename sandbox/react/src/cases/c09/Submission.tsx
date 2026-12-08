import { UiButton, UiCard, UiDivider, UiTabs } from '@/components/ui';

export interface C09Props {
  data: {
    activeTab?: string;
    notifications?: Array<{
      title: string;
      body: string;
      time: string;
      unread: boolean;
    }>;
  };
}

const TABS = [
  { id: 'unread', label: '未读消息', count: 2 },
  { id: 'all', label: '全部通知', count: 3 },
];

export default function Submission({ data }: C09Props) {
  const notifications = data.notifications ?? [];

  return (
    <div className="mx-auto w-full max-w-2xl">
      <UiCard padding="lg" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-lg font-semibold text-fg-primary">通知中心</h1>
          <UiButton variant="ghost" size="sm">
            全部标为已读
          </UiButton>
        </div>

        <UiTabs variant="underline" items={TABS} activeId={data.activeTab || 'unread'} />
        <UiDivider />

        {notifications.length === 0 ? (
          <div className="rounded-md bg-surface-muted p-8 text-center text-sm text-fg-muted">
            当前暂无未读通知。
          </div>
        ) : (
          <div className="divide-y divide-border-default">
            {notifications.map((item) => (
              <div key={item.title} className="flex items-start justify-between gap-4 py-3">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span
                    className={
                      item.unread
                        ? 'mt-1.5 h-2 w-2 shrink-0 rounded-full bg-destructive'
                        : 'mt-1.5 h-2 w-2 shrink-0 rounded-full bg-border-default'
                    }
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-medium text-fg-primary break-words">{item.title}</p>
                    <p className="text-xs text-fg-secondary break-words">{item.body}</p>
                  </div>
                </div>
                <span className="shrink-0 text-xs text-fg-muted whitespace-nowrap">{item.time}</span>
              </div>
            ))}
          </div>
        )}
      </UiCard>
    </div>
  );
}
