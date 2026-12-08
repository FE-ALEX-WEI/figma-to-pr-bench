<script setup lang="ts">
import { UiBadge, UiButton, UiCard } from '@/components/ui';

defineProps<{
  data: {
    title?: string;
    badge?: string;
    desc?: string;
    approveLabel?: string;
    rejectLabel?: string;
  };
}>();
</script>

<template>
  <div class="mx-auto w-full max-w-lg">
    <UiCard padding="lg" elevated class="space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <h1 class="min-w-0 flex-1 text-lg font-semibold text-fg-primary break-words">
          {{ data.title || '审批任务' }}
        </h1>
        <UiBadge variant="warning">{{ data.badge || '待处理' }}</UiBadge>
      </div>

      <p class="text-sm text-fg-secondary break-words">
        {{ data.desc || '暂无附加审批说明。' }}
      </p>

      <div class="flex flex-wrap items-center justify-end gap-3 pt-2">
        <UiButton variant="secondary" size="md">{{ data.rejectLabel || '退回' }}</UiButton>
        <UiButton variant="primary" size="md">{{ data.approveLabel || '同意' }}</UiButton>
      </div>
    </UiCard>
  </div>
</template>
