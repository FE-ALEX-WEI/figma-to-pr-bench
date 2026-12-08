<script setup lang="ts">
import { computed } from 'vue';

export type UiCardPadding = 'sm' | 'md' | 'lg';

const props = withDefaults(
  defineProps<{
    padding?: UiCardPadding;
    elevated?: boolean;
  }>(),
  {
    padding: 'md',
    elevated: false,
  },
);

const PADDING_CLASSES: Record<UiCardPadding, string> = {
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

const classes = computed(() =>
  [
    'rounded-lg border border-border-default bg-surface text-fg-primary',
    PADDING_CLASSES[props.padding],
    props.elevated ? 'shadow-md' : 'shadow-sm',
  ].join(' '),
);
</script>

<template>
  <div
    data-ui-component="UiCard"
    :data-padding="padding"
    :data-elevated="String(elevated)"
    :class="classes"
  >
    <slot />
  </div>
</template>
