<script setup lang="ts">
import { computed } from 'vue';
import { UiAlert, UiBadge, UiButton, UiCard } from '@/components/ui';

const props = defineProps<{
  data: {
    alertTitle?: string;
    alertBody?: string;
    keys?: Array<{
      name: string;
      masked: string;
      scope: string;
      lastUsed: string;
    }>;
  };
}>();

const keys = computed(() => props.data.keys ?? []);
</script>

<template>
  <div class="mx-auto w-full max-w-3xl space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="text-xl font-bold text-fg-primary">开发者 API 密钥</h1>
      <UiButton variant="primary" size="sm">新建密钥</UiButton>
    </div>

    <UiAlert variant="warning" :title="data.alertTitle || '密钥安全提示'">
      {{ data.alertBody || '请妥善保管并定期轮换访问密钥。' }}
    </UiAlert>

    <UiCard padding="md" class="space-y-3">
      <p v-if="keys.length === 0" class="py-6 text-center text-sm text-fg-muted">
        暂无有效 API 密钥。
      </p>

      <div v-else class="divide-y divide-border-default">
        <div
          v-for="keyItem in keys"
          :key="keyItem.name"
          class="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="min-w-0 text-sm font-semibold text-fg-primary break-words">
                {{ keyItem.name }}
              </span>
              <UiBadge variant="neutral">{{ keyItem.scope }}</UiBadge>
            </div>
            <div class="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
              <code class="max-w-full truncate font-mono text-fg-secondary">{{ keyItem.masked }}</code>
              <span class="whitespace-nowrap">最近使用：{{ keyItem.lastUsed }}</span>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-2">
            <UiButton variant="secondary" size="sm" :aria-label="`复制 ${keyItem.name}`">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <rect x="5" y="5" width="8" height="8" rx="1.5" stroke="currentColor" stroke-width="1.5" />
                <path d="M3 10V3.5A1.5 1.5 0 0 1 4.5 2H11" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
              </svg>
              <span>复制</span>
            </UiButton>
            <UiButton variant="destructive" size="sm">吊销</UiButton>
          </div>
        </div>
      </div>
    </UiCard>
  </div>
</template>
