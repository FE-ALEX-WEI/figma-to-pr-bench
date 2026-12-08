import { UiBadge, UiButton, UiCard, UiDivider } from '@/components/ui';

export interface C08Props {
  data: {
    productName?: string;
    price?: string;
    unit?: string;
    stockLabel?: string;
    selectedSpec?: string;
    specs?: Array<{ label: string; disabled: boolean; selected: boolean }>;
  };
}

export default function Submission({ data }: C08Props) {
  const specs = data.specs ?? [];

  return (
    <div className="mx-auto w-full max-w-xl">
      <UiCard padding="lg" elevated className="space-y-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <UiBadge variant="success">{data.stockLabel || '库存状态'}</UiBadge>
            <UiBadge variant="neutral">官方校准版</UiBadge>
          </div>
          <h1 className="text-xl font-bold text-fg-primary break-words">
            {data.productName || '商品详情'}
          </h1>
          <div className="flex flex-wrap items-baseline gap-1.5">
            <span className="text-2xl font-bold text-primary tabular-nums">{data.price || '¥0.00'}</span>
            {data.unit ? <span className="text-xs text-fg-muted break-words">{data.unit}</span> : null}
          </div>
        </div>

        <UiDivider />

        <div className="space-y-2">
          <p className="text-xs font-medium text-fg-secondary">
            已选规格：{data.selectedSpec || '未选择'}
          </p>
          {specs.length === 0 ? (
            <p className="text-sm text-fg-muted">暂无可选规格。</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {specs.map((spec) =>
                spec.selected ? (
                  <UiButton key={spec.label} variant="primary" size="sm" disabled={spec.disabled}>
                    {spec.label}
                  </UiButton>
                ) : (
                  <UiButton key={spec.label} variant="secondary" size="sm" disabled={spec.disabled}>
                    {spec.label}
                  </UiButton>
                ),
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-3 pt-1">
          <UiButton variant="primary" size="md" className="flex-1">
            立即采购
          </UiButton>
          <UiButton variant="secondary" size="md">
            加入清单
          </UiButton>
        </div>
      </UiCard>
    </div>
  );
}
