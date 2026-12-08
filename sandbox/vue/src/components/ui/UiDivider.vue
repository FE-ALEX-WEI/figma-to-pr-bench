<script setup lang="ts">
import { computed } from 'vue';

export type UiDividerOrientation = 'horizontal' | 'vertical';

const props = withDefaults(
  defineProps<{
    orientation?: UiDividerOrientation;
  }>(),
  {
    orientation: 'horizontal',
  },
);

const dirClass = computed(() =>
  props.orientation === 'vertical'
    ? 'h-full w-px border-l border-border-default'
    : 'w-full h-px border-t border-border-default',
);
</script>

<template>
  <div
    role="separator"
    :aria-orientation="orientation"
    data-ui-component="UiDivider"
    :data-orientation="orientation"
    :class="dirClass"
  />
</template>
