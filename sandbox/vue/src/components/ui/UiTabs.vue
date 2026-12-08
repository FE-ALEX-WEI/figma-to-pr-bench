<script setup lang="ts">
import { computed } from 'vue';

export type UiTabsVariant = 'underline' | 'pill';

export interface UiTabItem {
  id: string;
  label: string;
  count?: number;
}

const props = withDefaults(
  defineProps<{
    variant?: UiTabsVariant;
    items: UiTabItem[];
    activeId: string;
  }>(),
  {
    variant: 'underline',
  },
);

const emit = defineEmits<{ select: [id: string] }>();

const containerClass = computed(() =>
  props.variant === 'pill'
    ? 'inline-flex flex-wrap items-center gap-1 rounded-lg bg-surface-muted p-1 border border-border-default'
    : 'flex flex-wrap items-center gap-4 border-b border-border-default',
);

function getTabClass(active: boolean): string {
  if (props.variant === 'pill') {
    return active
      ? 'rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-fg-inverse shadow-sm'
      : 'rounded-md px-3 py-1.5 text-xs font-medium text-fg-secondary hover:text-fg-primary';
  }
  return active
    ? 'border-b-2 border-border-focus pb-2.5 text-sm font-semibold text-fg-primary'
    : 'border-b-2 border-transparent pb-2.5 text-sm font-medium text-fg-muted hover:text-fg-primary';
}
</script>

<template>
  <div role="tablist" data-ui-component="UiTabs" :data-variant="variant" :class="containerClass">
    <button
      v-for="item in items"
      :key="item.id"
      type="button"
      role="tab"
      :aria-selected="item.id === activeId"
      :class="['inline-flex items-center gap-1.5 whitespace-nowrap transition-colors', getTabClass(item.id === activeId)]"
      @click="emit('select', item.id)"
    >
      <span>{{ item.label }}</span>
      <span
        v-if="item.count !== undefined"
        class="rounded-full bg-surface-muted px-1.5 py-0.5 text-xs text-fg-secondary"
      >
        {{ item.count }}
      </span>
    </button>
  </div>
</template>
