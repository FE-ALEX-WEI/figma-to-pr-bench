import { UiBadge, UiButton, UiCard, UiDivider } from '@/components/ui';

export interface C01Props {
  data: {
    heading?: string;
    subheading?: string;
    tiers?: Array<{
      name: string;
      price: string;
      period: string;
      desc: string;
      cta: string;
      featured: boolean;
      badge?: string;
      features: string[];
    }>;
  };
}

export default function Submission({ data }: C01Props) {
  const tiers = data.tiers ?? [];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-fg-primary break-words">{data.heading || '方案定价'}</h1>
        {data.subheading ? (
          <p className="text-sm text-fg-secondary break-words">{data.subheading}</p>
        ) : null}
      </div>

      {tiers.length === 0 ? (
        <UiCard padding="lg" className="text-center">
          <p className="text-sm text-fg-muted">暂无可选订阅方案，请稍后刷新查看。</p>
        </UiCard>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {tiers.map((tier) => (
            <UiCard
              key={tier.name}
              padding="lg"
              elevated={tier.featured}
              className={
                tier.featured
                  ? 'flex min-w-0 flex-col justify-between gap-5 border-border-focus'
                  : 'flex min-w-0 flex-col justify-between gap-5'
              }
            >
              <div className="min-w-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="min-w-0 text-lg font-semibold text-fg-primary break-words">
                    {tier.name}
                  </h2>
                  {tier.featured && tier.badge ? (
                    <UiBadge variant="primary">{tier.badge}</UiBadge>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-baseline gap-1.5">
                  <span className="text-3xl font-bold text-fg-primary tabular-nums">{tier.price}</span>
                  <span className="text-xs text-fg-muted break-words">{tier.period}</span>
                </div>

                <p className="text-sm text-fg-secondary break-words">{tier.desc}</p>
                <UiDivider />

                <ul className="space-y-2">
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-sm text-fg-secondary">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      <span className="min-w-0 break-words">{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {tier.featured ? (
                <UiButton variant="primary" size="md" className="w-full">
                  {tier.cta}
                </UiButton>
              ) : (
                <UiButton variant="secondary" size="md" className="w-full">
                  {tier.cta}
                </UiButton>
              )}
            </UiCard>
          ))}
        </div>
      )}
    </div>
  );
}
