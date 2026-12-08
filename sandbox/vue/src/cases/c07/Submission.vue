<script setup lang="ts">
import { computed } from 'vue';
import { UiAvatar, UiBadge, UiButton, UiCard } from '@/components/ui';

const props = defineProps<{
  data: {
    tickets?: Array<{
      code: string;
      title: string;
      summary: string;
      assignee: string;
      initials: string;
      tags: Array<{ label: string; variant: 'warning' | 'primary' | 'neutral' | 'destructive' | 'success' }>;
    }>;
  };
}>();

const tickets = computed(() => props.data.tickets ?? []);
</script>

<template>
  <div class="mx-auto w-full max-w-4xl space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h1 class="text-xl font-bold text-fg-primary">跨国物流异常工单</h1>
      <UiBadge variant="neutral">共 {{ tickets.length }} 条</UiBadge>
    </div>

    <UiCard v-if="tickets.length === 0" padding="lg" class="text-center text-sm text-fg-muted">
      当前队列已清空，暂无待处理物流工单。
    </UiCard>

    <div v-else class="space-y-4">
      <UiCard v-for="ticket in tickets" :key="ticket.code" padding="md" class="space-y-3">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div class="min-w-0 flex-1 space-y-1">
            <p class="font-mono text-xs text-fg-muted break-all">{{ ticket.code }}</p>
            <h2 class="text-base font-semibold text-fg-primary break-words">{{ ticket.title }}</h2>
          </div>
          <UiButton variant="secondary" size="sm">查看详情</UiButton>
        </div>

        <p class="text-sm text-fg-secondary break-words">{{ ticket.summary }}</p>

        <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div class="flex flex-wrap items-center gap-2">
            <UiBadge v-for="tag in ticket.tags" :key="tag.label" :variant="tag.variant">
              {{ tag.label }}
            </UiBadge>
          </div>
          <div class="flex min-w-0 items-center gap-2">
            <UiAvatar size="sm" :initials="ticket.initials" />
            <span class="truncate text-xs font-medium text-fg-secondary">{{ ticket.assignee }}</span>
          </div>
        </div>
      </UiCard>
    </div>
  </div>
</template>
