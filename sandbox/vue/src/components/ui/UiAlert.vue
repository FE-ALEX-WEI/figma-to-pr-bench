<script setup lang="ts">
import { computed } from 'vue';

export type UiAlertVariant = 'info' | 'success' | 'warning' | 'destructive';

const props = withDefaults(
  defineProps<{
    variant?: UiAlertVariant;
    title?: string;
  }>(),
  {
    variant: 'info',
  },
);

const VARIANT_CLASSES: Record<UiAlertVariant, string> = {
  info: 'border-border-focus bg-surface-muted text-fg-primary',
  success: 'border-success bg-surface-muted text-fg-primary',
  warning: 'border-warning bg-surface-muted text-fg-primary',
  destructive: 'border-border-destructive bg-surface-muted text-fg-primary',
};

const DOT_CLASSES: Record<UiAlertVariant, string> = {
  info: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  destructive: 'bg-destructive',
};

const classes = computed(() =>
  ['flex items-start gap-3 rounded-lg border p-4 text-sm', VARIANT_CLASSES[props.variant]].join(' '),
);
</script>

<template>
  <div role="alert" data-ui-component="UiAlert" :data-variant="variant" :class="classes">
    <span :class="['mt-1.5 h-2 w-2 shrink-0 rounded-full', DOT_CLASSES[variant]]" />
    <div class="min-w-0 flex-1 space-y-1">
      <div v-if="title" class="font-semibold text-fg-primary">{{ title }}</div>
      <div v-if="$slots.default" class="text-fg-secondary">
        <slot />
      </div>
    </div>
  </div>
</template>
