<script setup lang="ts">
import { computed } from 'vue';
import { UiBadge, UiButton, UiCard, UiDivider } from '@/components/ui';

const props = defineProps<{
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
}>();

const tiers = computed(() => props.data.tiers ?? []);
</script>

<template>
  <div class="mx-auto w-full max-w-6xl space-y-6">
    <div class="space-y-2">
      <h1 class="text-2xl font-bold text-fg-primary break-words">{{ data.heading || '方案定价' }}</h1>
      <p v-if="data.subheading" class="text-sm text-fg-secondary break-words">{{ data.subheading }}</p>
    </div>

    <UiCard v-if="tiers.length === 0" padding="lg" class="text-center">
      <p class="text-sm text-fg-muted">暂无可选订阅方案，请稍后刷新查看。</p>
    </UiCard>

    <div v-else class="grid grid-cols-1 gap-6 md:grid-cols-3">
      <UiCard
        v-for="tier in tiers"
        :key="tier.name"
        padding="lg"
        :elevated="tier.featured"
        :class="
          tier.featured
            ? 'flex min-w-0 flex-col justify-between gap-5 border-border-focus'
            : 'flex min-w-0 flex-col justify-between gap-5'
        "
      >
        <div class="min-w-0 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="min-w-0 text-lg font-semibold text-fg-primary break-words">{{ tier.name }}</h2>
            <UiBadge v-if="tier.featured && tier.badge" variant="primary">{{ tier.badge }}</UiBadge>
          </div>

          <div class="flex flex-wrap items-baseline gap-1.5">
            <span class="text-3xl font-bold text-fg-primary tabular-nums">{{ tier.price }}</span>
            <span class="text-xs text-fg-muted break-words">{{ tier.period }}</span>
          </div>

          <p class="text-sm text-fg-secondary break-words">{{ tier.desc }}</p>
          <UiDivider />

          <ul class="space-y-2">
            <li
              v-for="feat in tier.features"
              :key="feat"
              class="flex items-start gap-2 text-sm text-fg-secondary"
            >
              <span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
              <span class="min-w-0 break-words">{{ feat }}</span>
            </li>
          </ul>
        </div>

        <UiButton v-if="tier.featured" variant="primary" size="md" class="w-full">
          {{ tier.cta }}
        </UiButton>
        <UiButton v-else variant="secondary" size="md" class="w-full">
          {{ tier.cta }}
        </UiButton>
      </UiCard>
    </div>
  </div>
</template>
