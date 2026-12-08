<script setup lang="ts">
import { computed } from 'vue';

export interface UiTableColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
}

const props = withDefaults(
  defineProps<{
    columns: UiTableColumn[];
    dense?: boolean;
  }>(),
  {
    dense: false,
  },
);

const cellPad = computed(() => (props.dense ? 'px-3 py-2' : 'px-4 py-3'));
const alignClass = (align?: 'left' | 'center' | 'right') =>
  align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left';
</script>

<template>
  <div
    data-ui-component="UiTable"
    :data-dense="String(dense)"
    class="w-full overflow-x-auto rounded-lg border border-border-default bg-surface"
  >
    <table class="w-full border-collapse text-sm text-fg-primary">
      <thead class="bg-surface-muted border-b border-border-default">
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            scope="col"
            :class="[
              cellPad,
              alignClass(col.align),
              'text-xs font-semibold text-fg-secondary whitespace-nowrap',
            ]"
          >
            {{ col.label }}
          </th>
        </tr>
      </thead>
      <tbody class="divide-y divide-border-default">
        <slot />
      </tbody>
    </table>
  </div>
</template>
