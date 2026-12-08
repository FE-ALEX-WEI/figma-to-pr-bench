<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    invalid?: boolean;
    rows?: number;
    value?: string;
    placeholder?: string;
    disabled?: boolean;
  }>(),
  {
    invalid: false,
    rows: 3,
    disabled: false,
  },
);

const emit = defineEmits<{ 'update:value': [value: string] }>();

const classes = computed(() =>
  [
    'w-full rounded-md border bg-surface px-3 py-2 text-sm text-fg-primary placeholder:text-fg-muted',
    'focus-visible:outline-2 focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60',
    props.invalid
      ? 'border-border-destructive focus-visible:outline-border-destructive'
      : 'border-border-default focus-visible:outline-border-focus',
  ].join(' '),
);
</script>

<template>
  <textarea
    :rows="rows"
    :value="value"
    :placeholder="placeholder"
    :disabled="disabled"
    :aria-invalid="invalid || undefined"
    data-ui-component="UiTextarea"
    :data-invalid="String(invalid)"
    :class="classes"
    @input="emit('update:value', ($event.target as HTMLTextAreaElement).value)"
  />
</template>
