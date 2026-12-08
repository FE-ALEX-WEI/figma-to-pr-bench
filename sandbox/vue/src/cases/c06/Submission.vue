<script setup lang="ts">
import { computed } from 'vue';
import { UiBadge, UiButton, UiCard, UiTabs } from '@/components/ui';

const props = defineProps<{
  data: {
    title?: string;
    activeRange?: string;
    kpis?: Array<{
      label: string;
      value: string;
      delta: string;
      variant: 'success' | 'primary' | 'warning' | 'destructive' | 'neutral';
    }>;
  };
}>();

const RANGE_TABS = [
  { id: '24h', label: '24 小时' },
  { id: '7d', label: '近 7 天' },
  { id: '30d', label: '近 30 天' },
];

const NAV_ITEMS = ['监控总览', '视觉门禁', 'Token 审计', '容器日志'];
const kpis = computed(() => props.data.kpis ?? []);
</script>

<template>
  <div class="mx-auto w-full max-w-6xl">
    <div class="flex flex-col gap-6 lg:flex-row">
      <aside class="w-full shrink-0 rounded-lg border border-border-default bg-surface p-4 lg:w-56">
        <div class="mb-4 flex items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" class="text-primary">
            <circle cx="10" cy="10" r="7" stroke="currentColor" stroke-width="1.5" />
            <path d="M10 6v4l3 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
          </svg>
          <span class="text-sm font-semibold text-fg-primary">CloudPulse Console</span>
        </div>
        <nav class="flex flex-wrap gap-2 lg:flex-col">
          <div
            v-for="(item, idx) in NAV_ITEMS"
            :key="item"
            :class="
              idx === 0
                ? 'rounded-md bg-surface-muted px-3 py-2 text-sm font-medium text-fg-primary'
                : 'rounded-md px-3 py-2 text-sm text-fg-secondary'
            "
          >
            {{ item }}
          </div>
        </nav>
      </aside>

      <div class="min-w-0 flex-1 space-y-5">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 class="min-w-0 text-xl font-bold text-fg-primary break-words">
            {{ data.title || '运行监控概览' }}
          </h1>
          <div class="flex flex-wrap items-center gap-2">
            <UiTabs variant="pill" :items="RANGE_TABS" :active-id="data.activeRange || '7d'" />
            <UiButton variant="secondary" size="sm">导出指标</UiButton>
            <UiButton variant="primary" size="sm">立即巡检</UiButton>
          </div>
        </div>

        <UiCard v-if="kpis.length === 0" padding="lg" class="text-center text-sm text-fg-muted">
          当前时间范围暂无监控指标数据。
        </UiCard>

        <div v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <UiCard v-for="kpi in kpis" :key="kpi.label" padding="md" class="min-w-0 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <span class="min-w-0 text-xs font-medium text-fg-secondary break-words">
                {{ kpi.label }}
              </span>
              <UiBadge :variant="kpi.variant">{{ kpi.delta }}</UiBadge>
            </div>
            <div class="text-2xl font-bold text-fg-primary tabular-nums break-words">
              {{ kpi.value }}
            </div>
          </UiCard>
        </div>
      </div>
    </div>
  </div>
</template>
