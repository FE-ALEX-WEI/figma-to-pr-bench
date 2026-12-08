<script setup lang="ts">
import { computed } from 'vue';

export type UiSwitchSize = 'sm' | 'md';

const props = withDefaults(
  defineProps<{
    size?: UiSwitchSize;
    checked?: boolean;
    disabled?: boolean;
    label?: string;
  }>(),
  {
    size: 'md',
    checked: false,
    disabled: false,
  },
);

const emit = defineEmits<{ change: [checked: boolean] }>();

const trackSize = computed(() => (props.size === 'sm' ? 'h-5 w-9' : 'h-6 w-11'));
const thumbSize = computed(() => (props.size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'));
const thumbShift = computed(() =>
  props.size === 'sm'
    ? props.checked
      ? 'translate-x-4'
      : 'translate-x-0.5'
    : props.checked
      ? 'translate-x-5'
      : 'translate-x-0.5',
);
</script>

<template>
  <div
    data-ui-component="UiSwitch"
    :data-size="size"
    :data-checked="String(checked)"
    class="inline-flex items-center gap-2"
  >
    <button
      type="button"
      role="switch"
      :aria-checked="checked"
      :disabled="disabled"
      :class="[
        'relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus',
        'disabled:cursor-not-allowed disabled:opacity-50',
        trackSize,
        checked ? 'bg-primary' : 'bg-border-strong',
      ]"
      @click="emit('change', !checked)"
    >
      <span
        :class="[
          'pointer-events-none inline-block rounded-full bg-surface shadow-sm transition-transform',
          thumbSize,
          thumbShift,
        ]"
      />
    </button>
    <span v-if="label" class="text-sm text-fg-primary">{{ label }}</span>
  </div>
</template>
