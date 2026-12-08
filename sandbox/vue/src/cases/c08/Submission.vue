<script setup lang="ts">
import { computed } from 'vue';
import { UiBadge, UiButton, UiCard, UiDivider } from '@/components/ui';

const props = defineProps<{
  data: {
    productName?: string;
    price?: string;
    unit?: string;
    stockLabel?: string;
    selectedSpec?: string;
    specs?: Array<{ label: string; disabled: boolean; selected: boolean }>;
  };
}>();

const specs = computed(() => props.data.specs ?? []);
</script>

<template>
  <div class="mx-auto w-full max-w-xl">
    <UiCard padding="lg" elevated class="space-y-5">
      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-2">
          <UiBadge variant="success">{{ data.stockLabel || '库存状态' }}</UiBadge>
          <UiBadge variant="neutral">官方校准版</UiBadge>
        </div>
        <h1 class="text-xl font-bold text-fg-primary break-words">
          {{ data.productName || '商品详情' }}
        </h1>
        <div class="flex flex-wrap items-baseline gap-1.5">
          <span class="text-2xl font-bold text-primary tabular-nums">{{ data.price || '¥0.00' }}</span>
          <span v-if="data.unit" class="text-xs text-fg-muted break-words">{{ data.unit }}</span>
        </div>
      </div>

      <UiDivider />

      <div class="space-y-2">
        <p class="text-xs font-medium text-fg-secondary">
          已选规格：{{ data.selectedSpec || '未选择' }}
        </p>
        <p v-if="specs.length === 0" class="text-sm text-fg-muted">暂无可选规格。</p>
        <div v-else class="flex flex-wrap gap-2">
          <template v-for="spec in specs" :key="spec.label">
            <UiButton v-if="spec.selected" variant="primary" size="sm" :disabled="spec.disabled">
              {{ spec.label }}
            </UiButton>
            <UiButton v-else variant="secondary" size="sm" :disabled="spec.disabled">
              {{ spec.label }}
            </UiButton>
          </template>
        </div>
      </div>

      <div class="flex flex-wrap gap-3 pt-1">
        <UiButton variant="primary" size="md" class="flex-1">立即采购</UiButton>
        <UiButton variant="secondary" size="md">加入清单</UiButton>
      </div>
    </UiCard>
  </div>
</template>
