import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { UiButton } from '@/components/ui';
import caseDefinitions from '../../shared/case-definitions.json';
import C01 from './cases/c01/Submission';
import C02 from './cases/c02/Submission';
import C03 from './cases/c03/Submission';
import C04 from './cases/c04/Submission';
import C05 from './cases/c05/Submission';
import C06 from './cases/c06/Submission';
import C07 from './cases/c07/Submission';
import C08 from './cases/c08/Submission';
import C09 from './cases/c09/Submission';
import C10 from './cases/c10/Submission';
import C11 from './cases/c11/Submission';
import C12 from './cases/c12/Submission';
import C13 from './cases/c13/Submission';
import C14 from './cases/c14/Submission';
import C15 from './cases/c15/Submission';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const CASE_REGISTRY: Record<string, ComponentType<{ data: any }>> = {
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

type FixtureMode = 'default' | 'overflow' | 'empty';

export default function App() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const caseId = params.get('case');
  const initialMode = (params.get('fixture') as FixtureMode | null) ?? 'default';
  const themeParam = params.get('theme');

  const caseDef = useMemo(
    () => caseDefinitions.cases.find((c) => c.id === caseId),
    [caseId],
  );

  const [fixtureData, setFixtureData] = useState<unknown>(() => {
    if (!caseDef) return null;
    const fixtures = caseDef.fixtures as Record<string, unknown>;
    return fixtures[initialMode] ?? fixtures.default;
  });

  useEffect(() => {
    if (themeParam === 'dark') {
      document.documentElement.classList.add('dark');
    } else if (themeParam === 'light') {
      document.documentElement.classList.remove('dark');
    }
  }, [themeParam]);

  useEffect(() => {
    if (!caseDef) return;
    const fixtures = caseDef.fixtures as Record<string, unknown>;
    setFixtureData(fixtures[initialMode] ?? fixtures.default);
  }, [caseDef, initialMode]);

  useEffect(() => {
    const win = window as unknown as {
      __BENCH_SET_FIXTURE__?: (data: unknown, mode: string) => void;
    };
    win.__BENCH_SET_FIXTURE__ = (data: unknown) => {
      setFixtureData(data);
    };
    return () => {
      delete win.__BENCH_SET_FIXTURE__;
    };
  }, []);

  if (caseId && caseDef && CASE_REGISTRY[caseId]) {
    const ActiveCase = CASE_REGISTRY[caseId]!;
    return (
      <div id="bench-root" className="w-full bg-canvas text-fg-primary p-6">
        <ActiveCase data={fixtureData ?? {}} />
      </div>
    );
  }

  return (
    <main data-probe-token="bg-canvas" className="min-h-screen bg-canvas text-fg-primary p-6">
      <div className="mx-auto max-w-4xl space-y-6">
        <section
          data-probe-token="bg-surface"
          className="rounded-lg bg-surface border border-border-default p-6 shadow-sm space-y-4"
        >
          <h1 data-probe-token="text-fg-primary" className="text-xl font-semibold text-fg-primary">
            React Sandbox — Tailwind v4 Token Probe
          </h1>
          <p data-probe-token="text-fg-secondary" className="text-sm text-fg-secondary">
            Semantic tokens generated from sandbox/shared/design-system.json.
          </p>
          <p data-probe-token="text-fg-muted" className="text-xs text-fg-muted">
            Muted caption for WCAG AA contrast validation in light and dark mode.
          </p>

          <div
            data-probe-token="bg-surface-muted"
            className="rounded-md bg-surface-muted border border-border-default p-4 flex flex-wrap items-center gap-3"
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

          <div className="grid grid-cols-2 gap-3">
            <div
              data-probe-token="bg-primary/50"
              className="rounded-md bg-primary/50 border border-border-default p-3 text-sm text-fg-primary"
            >
              color-mix opacity probe (bg-primary/50)
            </div>
            <div
              data-probe-token="border-destructive"
              className="rounded-md bg-surface border-2 border-border-destructive p-3 text-sm text-fg-primary"
            >
              border-destructive probe
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              data-probe-token="text-fg-inverse"
              className="inline-flex rounded-md bg-primary px-3 py-1 text-sm text-fg-inverse"
            >
              Inverse on Primary
            </span>
            <span
              data-probe-token="border-default"
              className="inline-flex rounded-md bg-surface border border-border-default px-3 py-1 text-sm text-fg-primary shadow-sm"
            >
              Border Default + Shadow SM
            </span>
          </div>
        </section>

        <section className="rounded-lg bg-surface border border-border-default p-6 shadow-sm space-y-3">
          <h2 className="text-base font-semibold text-fg-primary">15 Benchmark Gold Cases</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {caseDefinitions.cases.map((c) => (
              <a
                key={c.id}
                href={`?case=${c.id}`}
                className="rounded-md border border-border-default bg-surface-muted px-3 py-2 text-xs font-medium text-fg-primary hover:border-border-focus"
              >
                {c.id.toUpperCase()} · {c.name}
              </a>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
