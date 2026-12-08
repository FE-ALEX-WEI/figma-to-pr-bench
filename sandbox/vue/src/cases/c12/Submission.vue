<script setup lang="ts">
import { computed } from 'vue';
import { UiBadge, UiButton, UiCard, UiCheckbox, UiDivider, UiRadio } from '@/components/ui';

const props = defineProps<{
  data: {
    steps?: string[];
    activeStep?: number;
    requestTitle?: string;
    applicant?: string;
    amount?: string;
    confirmed?: boolean;
    decision?: string;
  };
}>();

const steps = computed(() => props.data.steps ?? []);
const activeStep = computed(() => props.data.activeStep ?? 0);
</script>

<template>
  <div class="mx-auto w-full max-w-5xl space-y-5">
    <UiCard padding="md">
      <p v-if="steps.length === 0" class="text-sm text-fg-muted">未配置审批流程步骤。</p>
      <div v-else class="flex flex-wrap items-center gap-3">
        <div v-for="(step, idx) in steps" :key="step" class="flex min-w-0 items-center gap-2">
          <UiBadge v-if="idx === activeStep" variant="primary">{{ idx + 1 }}. {{ step }}</UiBadge>
          <UiBadge v-else variant="neutral">{{ idx + 1 }}. {{ step }}</UiBadge>
        </div>
      </div>
    </UiCard>

    <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <UiCard padding="lg" class="min-w-0 space-y-4 lg:col-span-7">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <h1 class="min-w-0 flex-1 text-lg font-bold text-fg-primary break-words">
            {{ data.requestTitle || '审批单据详情' }}
          </h1>
          <UiBadge variant="warning">待审批</UiBadge>
        </div>
        <p class="text-sm text-fg-secondary break-words">申请人：{{ data.applicant || '—' }}</p>
        <UiDivider />
        <div class="flex items-baseline justify-between gap-4">
          <span class="text-sm text-fg-muted">申请预算总额</span>
          <span class="font-mono text-2xl font-bold text-fg-primary tabular-nums">
            {{ data.amount || '¥0.00' }}
          </span>
        </div>
      </UiCard>

      <UiCard padding="lg" class="min-w-0 space-y-4 lg:col-span-5">
        <h2 class="text-base font-semibold text-fg-primary">审批意见</h2>
        <div class="space-y-2.5">
          <UiRadio :checked="data.decision === 'approve'" label="同意当前预算并放行" />
          <UiRadio :checked="data.decision !== 'approve'" label="退回补充技术论证" />
        </div>
        <UiCheckbox :checked="Boolean(data.confirmed)" label="已核验供应商合规证明文件" />
        <div class="flex flex-wrap gap-3 pt-2">
          <UiButton variant="secondary" size="md" class="flex-1">暂存意见</UiButton>
          <UiButton variant="primary" size="md" class="flex-1">提交审批</UiButton>
        </div>
      </UiCard>
    </div>
  </div>
</template>
