<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, type Component } from 'vue';
import { UiButton } from '@/components/ui';
import caseDefinitions from '../../shared/case-definitions.json';
import C01 from './cases/c01/Submission.vue';
import C02 from './cases/c02/Submission.vue';
import C03 from './cases/c03/Submission.vue';
import C04 from './cases/c04/Submission.vue';
import C05 from './cases/c05/Submission.vue';
import C06 from './cases/c06/Submission.vue';
import C07 from './cases/c07/Submission.vue';
import C08 from './cases/c08/Submission.vue';
import C09 from './cases/c09/Submission.vue';
import C10 from './cases/c10/Submission.vue';
import C11 from './cases/c11/Submission.vue';
import C12 from './cases/c12/Submission.vue';
import C13 from './cases/c13/Submission.vue';
import C14 from './cases/c14/Submission.vue';
import C15 from './cases/c15/Submission.vue';

const CASE_REGISTRY: Record<string, Component> = {
  c01: C01,
  c02: C02,
  c03: C03,
  c04: C04,
  c05: C05,
  c06: C06,
  c07: C07,
  c08: C08,
  c09: C09,
  c10: C10,
  c11: C11,
  c12: C12,
  c13: C13,
  c14: C14,
  c15: C15,
};

const params = new URLSearchParams(window.location.search);
const caseId = params.get('case');
const initialMode = params.get('fixture') ?? 'default';
const themeParam = params.get('theme');

const caseDef = computed(() => caseDefinitions.cases.find((c) => c.id === caseId));
const activeComponent = computed(() => (caseId ? CASE_REGISTRY[caseId] : undefined));

const fixtureData = ref<unknown>(
  caseDef.value
    ? ((caseDef.value.fixtures as Record<string, unknown>)[initialMode] ?? caseDef.value.fixtures.default)
    : {},
);

onMounted(() => {
  if (themeParam === 'dark') {
    document.documentElement.classList.add('dark');
  } else if (themeParam === 'light') {
    document.documentElement.classList.remove('dark');
  }
  const win = window as unknown as {
    __BENCH_SET_FIXTURE__?: (data: unknown, mode: string) => void;
  };
  win.__BENCH_SET_FIXTURE__ = (data: unknown) => {
    fixtureData.value = data;
  };
});

onUnmounted(() => {
  const win = window as unknown as {
    __BENCH_SET_FIXTURE__?: (data: unknown, mode: string) => void;
  };
  delete win.__BENCH_SET_FIXTURE__;
});
</script>

<template>
  <div
    v-if="caseId && caseDef && activeComponent"
    id="bench-root"
    class="w-full bg-canvas text-fg-primary p-6"
  >
    <component :is="activeComponent" :data="fixtureData" />
  </div>

  <main v-else data-probe-token="bg-canvas" class="min-h-screen bg-canvas text-fg-primary p-6">
    <div class="mx-auto max-w-4xl space-y-6">
      <section
        data-probe-token="bg-surface"
        class="rounded-lg bg-surface border border-border-default p-6 shadow-sm space-y-4"
      >
        <h1 data-probe-token="text-fg-primary" class="text-xl font-semibold text-fg-primary">
          Vue 3 Sandbox — Tailwind v4 Token Probe
        </h1>
        <p data-probe-token="text-fg-secondary" class="text-sm text-fg-secondary">
          Semantic tokens generated from sandbox/shared/design-system.json.
        </p>
        <p data-probe-token="text-fg-muted" class="text-xs text-fg-muted">
          Muted caption for WCAG AA contrast validation in light and dark mode.
        </p>

        <div
          data-probe-token="bg-surface-muted"
          class="rounded-md bg-surface-muted border border-border-default p-4 flex flex-wrap items-center gap-3"
        >
          <UiButton variant="primary" size="md" data-probe-token="bg-primary">
            Primary Action
          </UiButton>
          <UiButton variant="secondary" size="md">
            Secondary
          </UiButton>
          <UiButton variant="ghost" size="sm">
            Ghost
          </UiButton>
          <UiButton variant="destructive" size="md" data-probe-token="bg-destructive">
            Destructive
          </UiButton>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div
            data-probe-token="bg-primary/50"
            class="rounded-md bg-primary/50 border border-border-default p-3 text-sm text-fg-primary"
          >
            color-mix opacity probe (bg-primary/50)
          </div>
          <div
            data-probe-token="border-destructive"
            class="rounded-md bg-surface border-2 border-border-destructive p-3 text-sm text-fg-primary"
          >
            border-destructive probe
          </div>
        </div>

        <div class="flex items-center gap-3">
          <span
            data-probe-token="text-fg-inverse"
            class="inline-flex rounded-md bg-primary px-3 py-1 text-sm text-fg-inverse"
          >
            Inverse on Primary
          </span>
          <span
            data-probe-token="border-default"
            class="inline-flex rounded-md bg-surface border border-border-default px-3 py-1 text-sm text-fg-primary shadow-sm"
          >
            Border Default + Shadow SM
          </span>
        </div>
      </section>

      <section class="rounded-lg bg-surface border border-border-default p-6 shadow-sm space-y-3">
        <h2 class="text-base font-semibold text-fg-primary">15 Benchmark Gold Cases</h2>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <a
            v-for="c in caseDefinitions.cases"
            :key="c.id"
            :href="`?case=${c.id}`"
            class="rounded-md border border-border-default bg-surface-muted px-3 py-2 text-xs font-medium text-fg-primary hover:border-border-focus"
          >
            {{ c.id.toUpperCase() }} · {{ c.name }}
          </a>
        </div>
      </section>
    </div>
  </main>
</template>
