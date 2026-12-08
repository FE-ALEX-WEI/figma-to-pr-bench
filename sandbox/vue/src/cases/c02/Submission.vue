<script setup lang="ts">
import { computed } from 'vue';
import { UiBadge, UiButton, UiCard, UiDivider } from '@/components/ui';

const props = defineProps<{
  data: {
    orderNo?: string;
    status?: string;
    channel?: string;
    items?: Array<{ name: string; qty: number; amount: string }>;
    subtotal?: string;
    discount?: string;
    total?: string;
  };
}>();

const items = computed(() => props.data.items ?? []);
</script>

<template>
  <div class="mx-auto w-full max-w-2xl">
    <UiCard padding="lg" elevated class="space-y-5">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true" class="shrink-0 text-primary">
              <rect x="2" y="3" width="16" height="14" rx="3" stroke="currentColor" stroke-width="1.5" />
              <path d="M6 8h8M6 12h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
            </svg>
            <h1 class="min-w-0 text-lg font-semibold text-fg-primary break-all">
              {{ data.orderNo || '订单摘要' }}
            </h1>
          </div>
          <p class="text-xs text-fg-muted break-words">{{ data.channel || '标准企业结算通道' }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UiBadge variant="success">{{ data.status || '暂无状态' }}</UiBadge>
          <UiBadge variant="neutral">电子凭证</UiBadge>
        </div>
      </div>

      <UiDivider />

      <p v-if="items.length === 0" class="py-4 text-center text-sm text-fg-muted">
        当前订单暂无商品明细。
      </p>
      <div v-else class="space-y-3">
        <div
          v-for="item in items"
          :key="item.name"
          class="flex items-start justify-between gap-4 text-sm"
        >
          <div class="min-w-0 flex-1">
            <p class="font-medium text-fg-primary break-words">{{ item.name }}</p>
            <p class="text-xs text-fg-muted">数量：{{ item.qty }}</p>
          </div>
          <span class="shrink-0 font-mono text-sm text-fg-primary tabular-nums">{{ item.amount }}</span>
        </div>
      </div>

      <UiDivider />

      <div class="space-y-2 text-sm">
        <div class="flex items-center justify-between gap-4 text-fg-secondary">
          <span>商品小计</span>
          <span class="font-mono tabular-nums">{{ data.subtotal || '¥0.00' }}</span>
        </div>
        <div class="flex items-center justify-between gap-4 text-fg-secondary">
          <span>企业折扣</span>
          <span class="font-mono tabular-nums">{{ data.discount || '¥0.00' }}</span>
        </div>
        <div class="flex items-center justify-between gap-4 pt-1 text-base font-bold text-fg-primary">
          <span>实付总额</span>
          <span class="font-mono tabular-nums">{{ data.total || '¥0.00' }}</span>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-end gap-3 pt-1">
        <UiButton variant="secondary" size="md">下载发票</UiButton>
        <UiButton variant="primary" size="md">确认发货单</UiButton>
      </div>
    </UiCard>
  </div>
</template>
