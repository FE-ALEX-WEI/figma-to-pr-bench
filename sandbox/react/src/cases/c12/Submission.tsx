import { UiBadge, UiButton, UiCard, UiCheckbox, UiDivider, UiRadio } from '@/components/ui';

export interface C12Props {
  data: {
    steps?: string[];
    activeStep?: number;
    requestTitle?: string;
    applicant?: string;
    amount?: string;
    confirmed?: boolean;
    decision?: string;
  };
}

export default function Submission({ data }: C12Props) {
  const steps = data.steps ?? [];
  const activeStep = data.activeStep ?? 0;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <UiCard padding="md">
        {steps.length === 0 ? (
          <p className="text-sm text-fg-muted">未配置审批流程步骤。</p>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {steps.map((step, idx) => (
              <div key={step} className="flex min-w-0 items-center gap-2">
                {idx === activeStep ? (
                  <UiBadge variant="primary">{idx + 1}. {step}</UiBadge>
                ) : (
                  <UiBadge variant="neutral">{idx + 1}. {step}</UiBadge>
                )}
              </div>
            ))}
          </div>
        )}
      </UiCard>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <UiCard padding="lg" className="min-w-0 space-y-4 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h1 className="min-w-0 flex-1 text-lg font-bold text-fg-primary break-words">
              {data.requestTitle || '审批单据详情'}
            </h1>
            <UiBadge variant="warning">待审批</UiBadge>
          </div>
          <p className="text-sm text-fg-secondary break-words">申请人：{data.applicant || '—'}</p>
          <UiDivider />
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-sm text-fg-muted">申请预算总额</span>
            <span className="font-mono text-2xl font-bold text-fg-primary tabular-nums">
              {data.amount || '¥0.00'}
            </span>
          </div>
        </UiCard>

        <UiCard padding="lg" className="min-w-0 space-y-4 lg:col-span-5">
          <h2 className="text-base font-semibold text-fg-primary">审批意见</h2>
          <div className="space-y-2.5">
            <UiRadio checked={data.decision === 'approve'} label="同意当前预算并放行" />
            <UiRadio checked={data.decision !== 'approve'} label="退回补充技术论证" />
          </div>
          <UiCheckbox checked={Boolean(data.confirmed)} label="已核验供应商合规证明文件" />
          <div className="flex flex-wrap gap-3 pt-2">
            <UiButton variant="secondary" size="md" className="flex-1">
              暂存意见
            </UiButton>
            <UiButton variant="primary" size="md" className="flex-1">
              提交审批
            </UiButton>
          </div>
        </UiCard>
      </div>
    </div>
  );
}
