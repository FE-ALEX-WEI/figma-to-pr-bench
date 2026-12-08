<script setup lang="ts">
import { computed } from 'vue';

export type UiInputSize = 'sm' | 'md' | 'lg';

const props = withDefaults(
  defineProps<{
    size?: UiInputSize;
    invalid?: boolean;
    value?: string;
    placeholder?: string;
    disabled?: boolean;
    type?: string;
  }>(),
  {
    size: 'md',
    invalid: false,
    type: 'text',
    disabled: false,
  },
);

const emit = defineEmits<{ 'update:value': [value: string] }>();

const SIZE_CLASSES: Record<UiInputSize, string> = {
  sm: 'h-8 px-2.5 text-xs',
  md: 'h-9 px-3 text-sm',
  lg: 'h-10 px-3.5 text-base',
};

const classes = computed(() =>
  [
    'w-full rounded-md border bg-surface text-fg-primary placeholder:text-fg-muted',
    'focus-visible:outline-2 focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
    SIZE_CLASSES[props.size],
    props.invalid
      ? 'border-border-destructive focus-visible:outline-border-destructive'
      : 'border-border-default focus-visible:outline-border-focus',
  ].join(' '),
);
</script>

<template>
  <input
    :type="type"
    :value="value"
    :placeholder="placeholder"
    :disabled="disabled"
    :aria-invalid="invalid || undefined"
    data-ui-component="UiInput"
    :data-size="size"
    :data-invalid="String(invalid)"
    :class="classes"
    @input="emit('update:value', ($event.target as HTMLInputElement).value)"
  />
</template>
