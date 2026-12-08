<script setup lang="ts">
withDefaults(
  defineProps<{
    checked?: boolean;
    disabled?: boolean;
    label?: string;
  }>(),
  {
    checked: false,
    disabled: false,
  },
);

const emit = defineEmits<{ change: [checked: boolean] }>();
</script>

<template>
  <div
    data-ui-component="UiCheckbox"
    :data-checked="String(checked)"
    class="inline-flex items-center gap-2"
  >
    <button
      type="button"
      role="checkbox"
      :aria-checked="checked"
      :disabled="disabled"
      :class="[
        'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked
          ? 'border-primary bg-primary text-fg-inverse'
          : 'border-border-strong bg-surface text-transparent',
      ]"
      @click="emit('change', !checked)"
    >
      <span class="text-xs leading-none font-bold">{{ checked ? '✓' : '' }}</span>
    </button>
    <span v-if="label" class="text-sm text-fg-primary">{{ label }}</span>
  </div>
</template>
