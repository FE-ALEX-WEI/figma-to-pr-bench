<script setup lang="ts">
withDefaults(
  defineProps<{
    content: string;
    open?: boolean;
  }>(),
  {
    open: false,
  },
);
</script>

<template>
  <span
    data-ui-component="UiTooltip"
    :data-open="String(open)"
    :title="content"
    class="relative inline-flex items-center"
  >
    <slot />
    <span
      v-if="open"
      role="tooltip"
      class="ml-2 inline-flex rounded-md border border-border-default bg-surface-muted px-2 py-1 text-xs text-fg-primary shadow-sm whitespace-nowrap"
    >
      {{ content }}
    </span>
  </span>
</template>
