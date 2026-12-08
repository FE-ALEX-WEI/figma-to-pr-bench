import { UiBadge, UiButton, UiCard } from '@/components/ui';

export interface C15Props {
  data: {
    badge?: string;
    title?: string;
    body?: string;
    primaryCta?: string;
    ghostCta?: string;
  };
}

export default function Submission({ data }: C15Props) {
  return (
    <div className="mx-auto w-full max-w-xl">
      <UiCard padding="lg" elevated className="space-y-4">
        <UiBadge variant="primary">{data.badge || 'Token 测试'}</UiBadge>
        <h1 className="text-xl font-bold text-fg-primary break-words">
          {data.title || '规范 Token 收敛'}
        </h1>
        <p className="text-sm text-fg-secondary break-words">
          {data.body || '暂无补充说明。'}
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <UiButton variant="primary" size="md">
            {data.primaryCta || '采用规范'}
          </UiButton>
          <UiButton variant="ghost" size="md">
            {data.ghostCta || '查看详情'}
          </UiButton>
        </div>
      </UiCard>
    </div>
  );
}
