<script setup lang="ts">
import { computed } from 'vue';

export type UiSelectSize = 'sm' | 'md' | 'lg';

export interface UiSelectOption {
  label: string;
  value: string;
  disabled?: boolean;
}

const props = withDefaults(
  defineProps<{
    size?: UiSelectSize;
    options: UiSelectOption[];
    value?: string;
    disabled?: boolean;
  }>(),
  {
    size: 'md',
    disabled: false,
  },
);

const emit = defineEmits<{ 'update:value': [value: string] }>();

const SIZE_CLASSES: Record<UiSelectSize, string> = {
  sm: 'h-8 px-2.5 text-xs',
  md: 'h-9 px-3 text-sm',
  lg: 'h-10 px-3.5 text-base',
};

const classes = computed(() =>
  [
    'w-full rounded-md border border-border-default bg-surface text-fg-primary',
    'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-border-focus',
    'disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
    SIZE_CLASSES[props.size],
  ].join(' '),
);
</script>

<template>
  <select
    :value="value"
    :disabled="disabled"
    data-ui-component="UiSelect"
    :data-size="size"
    :class="classes"
    @change="emit('update:value', ($event.target as HTMLSelectElement).value)"
  >
    <option v-for="opt in options" :key="opt.value" :value="opt.value" :disabled="opt.disabled">
      {{ opt.label }}
    </option>
  </select>
</template>
