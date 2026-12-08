<script setup lang="ts">
import { computed } from 'vue';
import { UiButton, UiCard, UiDivider, UiTabs } from '@/components/ui';

const props = defineProps<{
  data: {
    activeTab?: string;
    notifications?: Array<{
      title: string;
      body: string;
      time: string;
      unread: boolean;
    }>;
  };
}>();

const TABS = [
  { id: 'unread', label: '未读消息', count: 2 },
  { id: 'all', label: '全部通知', count: 3 },
];

const notifications = computed(() => props.data.notifications ?? []);
</script>

<template>
  <div class="mx-auto w-full max-w-2xl">
    <UiCard padding="lg" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="text-lg font-semibold text-fg-primary">通知中心</h1>
        <UiButton variant="ghost" size="sm">全部标为已读</UiButton>
      </div>

      <UiTabs variant="underline" :items="TABS" :active-id="data.activeTab || 'unread'" />
      <UiDivider />

      <div v-if="notifications.length === 0" class="rounded-md bg-surface-muted p-8 text-center text-sm text-fg-muted">
        当前暂无未读通知。
      </div>

      <div v-else class="divide-y divide-border-default">
        <div
          v-for="item in notifications"
          :key="item.title"
          class="flex items-start justify-between gap-4 py-3"
        >
          <div class="flex min-w-0 flex-1 items-start gap-2.5">
            <span
              :class="
                item.unread
                  ? 'mt-1.5 h-2 w-2 shrink-0 rounded-full bg-destructive'
                  : 'mt-1.5 h-2 w-2 shrink-0 rounded-full bg-border-default'
              "
            />
            <div class="min-w-0 flex-1 space-y-1">
              <p class="text-sm font-medium text-fg-primary break-words">{{ item.title }}</p>
              <p class="text-xs text-fg-secondary break-words">{{ item.body }}</p>
            </div>
          </div>
          <span class="shrink-0 text-xs text-fg-muted whitespace-nowrap">{{ item.time }}</span>
        </div>
      </div>
    </UiCard>
  </div>
</template>
