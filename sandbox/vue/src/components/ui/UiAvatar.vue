<script setup lang="ts">
import { computed } from 'vue';

export type UiAvatarSize = 'sm' | 'md' | 'lg';

const props = withDefaults(
  defineProps<{
    size?: UiAvatarSize;
    initials: string;
    src?: string;
    alt?: string;
  }>(),
  {
    size: 'md',
    alt: '',
  },
);

const SIZE_CLASSES: Record<UiAvatarSize, string> = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-11 w-11 text-base',
};

const classes = computed(() =>
  [
    'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full',
    'bg-surface-muted text-fg-primary border border-border-default font-medium select-none',
    SIZE_CLASSES[props.size],
  ].join(' '),
);
</script>

<template>
  <span data-ui-component="UiAvatar" :data-size="size" :class="classes">
    <img v-if="src" :src="src" :alt="alt || initials" class="h-full w-full object-cover" />
    <span v-else>{{ initials }}</span>
  </span>
</template>
