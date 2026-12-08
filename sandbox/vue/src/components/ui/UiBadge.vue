<script setup lang="ts">
import { computed } from 'vue';

export type UiBadgeVariant = 'neutral' | 'primary' | 'success' | 'warning' | 'destructive';

const props = withDefaults(
  defineProps<{
    variant?: UiBadgeVariant;
  }>(),
  {
    variant: 'neutral',
  },
);

const VARIANT_CLASSES: Record<UiBadgeVariant, string> = {
  neutral: 'bg-surface-muted text-fg-secondary border border-border-default',
  primary: 'bg-primary text-fg-inverse',
  success: 'bg-success text-success-fg',
  warning: 'bg-warning text-warning-fg',
  destructive: 'bg-destructive text-destructive-fg',
};

const classes = computed(() =>
  [
    'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
    VARIANT_CLASSES[props.variant],
  ].join(' '),
);
</script>

<template>
  <span data-ui-component="UiBadge" :data-variant="variant" :class="classes">
    <slot />
  </span>
</template>
