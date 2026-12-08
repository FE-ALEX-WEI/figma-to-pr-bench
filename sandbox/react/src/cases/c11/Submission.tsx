import { UiBadge, UiButton, UiCard } from '@/components/ui';

export interface C11Props {
  data: {
    eyebrow?: string;
    headline?: string;
    lead?: string;
    cards?: Array<{ title: string; desc: string }>;
  };
}

export default function Submission({ data }: C11Props) {
  const cards = data.cards ?? [];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <div className="rounded-xl border border-border-default bg-surface p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 flex-1 space-y-4">
            <UiBadge variant="primary">{data.eyebrow || '开源发布'}</UiBadge>
            <h1 className="text-3xl font-bold text-fg-primary break-words">
              {data.headline || 'Figma-to-PR Benchmark'}
            </h1>
            {data.lead ? (
              <p className="max-w-2xl text-base text-fg-secondary break-words">{data.lead}</p>
            ) : null}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <UiButton variant="primary" size="lg">
                查看 Leaderboard
              </UiButton>
              <UiButton variant="secondary" size="lg">
                运行本地 Grader
              </UiButton>
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-center rounded-lg border border-border-default bg-surface-muted p-6">
            <svg width="96" height="96" viewBox="0 0 96 96" fill="none" aria-hidden="true" className="text-primary">
              <rect x="8" y="12" width="48" height="72" rx="8" stroke="currentColor" strokeWidth="2.5" />
              <rect x="40" y="24" width="48" height="60" rx="8" className="fill-surface" stroke="currentColor" strokeWidth="2.5" />
              <path d="M52 44h24M52 56h16" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </div>

      {cards.length === 0 ? (
        <UiCard padding="lg" className="text-center text-sm text-fg-muted">
          暂无特性卡片介绍。
        </UiCard>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card, index) => (
            <UiCard key={card.title} padding="lg" className="min-w-0 space-y-2">
              <span className="font-mono text-xs font-semibold text-primary">0{index + 1}</span>
              <h2 className="text-base font-semibold text-fg-primary break-words">{card.title}</h2>
              <p className="text-sm text-fg-secondary break-words">{card.desc}</p>
            </UiCard>
          ))}
        </div>
      )}
    </div>
  );
}
