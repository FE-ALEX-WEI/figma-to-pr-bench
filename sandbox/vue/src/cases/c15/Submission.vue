<script setup lang="ts">
import { UiBadge, UiButton, UiCard } from '@/components/ui';

defineProps<{
  data: {
    badge?: string;
    title?: string;
    body?: string;
    primaryCta?: string;
    ghostCta?: string;
  };
}>();
</script>

<template>
  <div class="mx-auto w-full max-w-xl">
    <UiCard padding="lg" elevated class="space-y-4">
      <UiBadge variant="primary">{{ data.badge || 'Token 测试' }}</UiBadge>
      <h1 class="text-xl font-bold text-fg-primary break-words">
        {{ data.title || '规范 Token 收敛' }}
      </h1>
      <p class="text-sm text-fg-secondary break-words">{{ data.body || '暂无补充说明。' }}</p>
      <div class="flex flex-wrap items-center gap-3 pt-1">
        <UiButton variant="primary" size="md">{{ data.primaryCta || '采用规范' }}</UiButton>
        <UiButton variant="ghost" size="md">{{ data.ghostCta || '查看详情' }}</UiButton>
      </div>
    </UiCard>
  </div>
</template>
