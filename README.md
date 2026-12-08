# figma-to-pr-bench

[![CI](https://github.com/FE-ALEX-WEI/figma-to-pr-bench/actions/workflows/ci.yml/badge.svg)](https://github.com/FE-ALEX-WEI/figma-to-pr-bench/actions/workflows/ci.yml)
[![Deploy Leaderboard](https://github.com/FE-ALEX-WEI/figma-to-pr-bench/actions/workflows/pages.yml/badge.svg)](https://github.com/FE-ALEX-WEI/figma-to-pr-bench/actions/workflows/pages.yml)
[![Docker Font Check](https://github.com/FE-ALEX-WEI/figma-to-pr-bench/actions/workflows/docker.yml/badge.svg)](https://github.com/FE-ALEX-WEI/figma-to-pr-bench/actions/workflows/docker.yml)
[![Code License: MIT](https://img.shields.io/badge/Code-MIT-blue.svg)](./LICENSE-CODE)
[![Cases License: CC BY 4.0](https://img.shields.io/badge/Cases-CC%20BY%204.0-lightgrey.svg)](./LICENSE-CASES)

**English** | [简体中文](./README.zh-CN.md)

**[Live Leaderboard](https://fe-alex-wei.github.io/figma-to-pr-bench/)** · **[Grader Docs](./packages/grader/README.md)** · **[Contributing](./CONTRIBUTING.md)**

> **Figma-to-PR Benchmark**: Rather than grading standalone one-off HTML files, `figma-to-pr-bench` evaluates whether AI coding agents can turn Figma designs into **merge-ready PR code inside an existing codebase** (symmetric **React 19 + Vue 3** sandboxes backed by a Tailwind CSS v4 Single Source of Truth).

![Figma-to-PR Bench Quadrant Chart](./docs/images/leaderboard-quadrant.png)

*Explore the interactive quadrant chart, dual-stack parity view, Ref/Actual comparison slider, and pixel diff heatmaps on the [Live Leaderboard](https://fe-alex-wei.github.io/figma-to-pr-bench/).*

![Case Inspector Side-by-Side Pixel Diff and D1 Diagnostics](./docs/images/case-inspector-diff.png)

---

## 1. Why Figma-to-PR Bench?

Conventional Design-to-Code benchmarks focus on static screenshot similarity and miss two failure modes that block real frontend PRs:
1. **Ignoring repository conventions**: AI agents bypass existing UI primitives and semantic design tokens, emitting raw HTML elements and hardcoded `#hex` colors that break under Dark Mode or theme changes.
2. **Layout & responsiveness cheating**: Placing elements with `position: absolute` and fixed pixel offsets produces misleadingly high desktop screenshot similarity, then immediately overflows at `390px` mobile viewports or clips under long CJK strings.

`figma-to-pr-bench` (v0.1) combines **AST convention auditing** with **Playwright DOM geometry + calibrated visual checks + automated stress testing**:

| Dimension | Weight | What It Evaluates | Merge Gate Threshold |
|---|---|---|---|
| **Gate** | Hard gate | Build + Typecheck + SHA-256 integrity manifest + zero runtime crashes + empty mount check + external network blocking | `passed === true` |
| **D1 · Spec & Tokens** | `30%` | Component reuse (`45%`, with loop-rendered runtime instance verification) + semantic token compliance (`35%`) + layout hygiene (`20%`) | `D1 >= 80` |
| **D2 · Structure Parity** | `30%` | Flattened Figma visual-IR vs rendered DOM nodes matched via Hungarian bipartite assignment (`absDelta`, `gapDelta`, font size, `ΔE2000`) | — |
| **D3 · Visual Fidelity** | `20%` | Multi-viewport white-baseline calibrated SSIM (`60%`) + Pixelmatch diff (`25%`) + height delta (`15%`) | `D3 >= 60` |
| **D4 · Stress & Dark Mode** | `20%` | `1440 / 768 / 390px` overflow & collisions + long CJK overflow fixture + empty state fixture + Dark Mode luminance drop & WCAG AA contrast | `D4 >= 70` |

A submission is marked **`mergeReady = true`** only when `gate.passed && total >= 75 && d1 >= 80 && d3 >= 60 && d4 >= 70`.

This yields two signature views on the [Live Leaderboard](https://fe-alex-wei.github.io/figma-to-pr-bench/):
- **Fidelity vs. PR-Readiness Quadrant** (`X = 0.5·D2 + 0.5·D3`, `Y = 0.55·D1 + 0.45·D4`): isolates "high-pixel, zero-compliance" pixel-cheat solutions in the bottom-right trap zone.
- **Dual-Stack Parity (React 19 vs. Vue 3)**: runs the same 15 offline frozen cases and design system across both frameworks (`Gold Reference` max cross-stack delta: **0.04 pts**, avg delta: **0.00 pts**).

---

## 2. v0.1 Calibration Baselines (120 Headless Chromium Runs)

> **Data Provenance**: All 8 calibration rows below (`4 strategies × React 19 / Vue 3 × 15 cases = 120 runs`) were measured locally by `@bench/grader` in headless Chromium and exported to [`site/public/data/leaderboard.json`](./site/public/data/leaderboard.json) (`kind: "synthetic-baseline"`, evaluated against frozen v0.1 reference bundles `snapshotSource: "synthetic-v0.1-baseline"`). External LLM & MCP submissions are welcomed via `pnpm bench:run --mode llm` and PRs.

| Run | Stack | Type | Total | D1 | D2 | D3 | D4 | Merge-Ready |
|---|---|---|---|---|---|---|---|---|
| **Gold Reference (SSOT)** | React 19 | `synthetic-baseline` | **99.74** | 100.0 | 99.9 | 100.0 | 98.87 | **100% (15/15)** |
| **Gold Reference (SSOT)** | Vue 3 | `synthetic-baseline` | **99.74** | 100.0 | 99.9 | 100.0 | 98.86 | **100% (15/15)** |
| **Baseline: Naive One-Shot** | React 19 | `synthetic-baseline` | **51.90** | 52.49 | 42.24 | 17.41 | 100.0 | **0% (0/15)** |
| **Baseline: Naive One-Shot** | Vue 3 | `synthetic-baseline` | **51.90** | 52.49 | 42.24 | 17.41 | 100.0 | **0% (0/15)** |
| **Baseline: Pixel-Cheat (Absolute)** | Vue 3 | `synthetic-baseline` | **48.82** | 1.46 | 91.36 | 53.42 | 51.42 | **0% (0/15)** |
| **Baseline: Pixel-Cheat (Absolute)** | React 19 | `synthetic-baseline` | **48.38** | 0.00 | 91.36 | 53.42 | 51.42 | **0% (0/15)** |
| **Baseline: No Design System** | React 19 | `synthetic-baseline` | **33.33** | 25.00 | 31.10 | 0.00 | 82.50 | **0% (0/15)** |
| **Baseline: No Design System** | Vue 3 | `synthetic-baseline` | **33.33** | 25.00 | 31.10 | 0.00 | 82.50 | **0% (0/15)** |

**Key takeaway**: `Baseline: Pixel-Cheat (Absolute)` scores **91.36** on D2 DOM geometry and **53.42** on D3 pixels, yet gets rejected with **0% Merge-Ready** due to D1 violations (`0.00` / `1.46`) and D4 mobile overflow / Dark Mode contrast failures (`51.42`).

---

## 3. Repository Structure

```text
figma-to-pr-bench/
├── .github/workflows/       # ci.yml (full test & build suite), pages.yml (Leaderboard Pages deploy), docker.yml (font image verification)
├── cases/c01..c15/          # 15 offline frozen CaseBundles (figma*.json + references/*.png + expected-spec.json + props.fixtures.json)
├── docker/                  # Playwright + Chromium + Inter / Noto Sans SC / JetBrains Mono image (Dockerfile + 60-bench-fonts.conf + verify-fonts.sh)
├── packages/
│   └── grader/              # @bench/grader: Gate + D1–D4 deterministic grader, feedback.md generator & 12 test suites (incl. M1–M6 mutations)
├── runners/                 # @bench/runners: read-only Figma cache proxy, compressor, prompt builder, LLM providers, baselines & site exporter
├── sandbox/
│   ├── shared/              # design-system.json SSOT, case-definitions.json, token/AGENTS-DS.md/SHA-256 manifest generator
│   ├── react/               # React 19 + TypeScript + Tailwind v4 sandbox (15 UI primitives + c01..c15 Gold submissions)
│   └── vue/                 # Vue 3 + TypeScript + Tailwind v4 sandbox (15 symmetric UI primitives + c01..c15 Gold submissions)
├── site/                    # Vite + React 19 + Tailwind v4 static Leaderboard site (quadrant, dual-stack parity, slider/diff modal, catalog)
├── tools/
│   ├── build-case-bundles.mjs / validate-cases.mjs  # Offline CaseBundle builder & validator
│   ├── figma-exporter/      # Zero-REST-quota Figma Desktop plugin (CaseBundle export + Bench UI Kit Variable sync)
│   └── probes/              # Pre-build technical probes (Figma structure / Tailwind v4 oklch & WCAG / font baselines)
├── docs/
│   ├── images/              # Screenshots embedded in README
│   ├── grader-design.md     # Detailed grader design specification (Chinese)
│   ├── case-creation-guide.md  # Case creation & dual-license isolation guide (Chinese)
│   └── probe-results.md     # Pre-build empirical probe report (Chinese)
├── CONTRIBUTING.md          # Guide for adding tokens, cases, Figma exports, and LLM runs
├── LICENSE-CODE             # Code & tooling license (MIT)
└── LICENSE-CASES            # Benchmark cases license (CC BY 4.0)
```

---

## 4. Quick Start & Evaluating Real Models

```bash
# 1. Install all workspace dependencies (requires Node >= 20, pnpm 10)
pnpm install

# 2. Verify Design System SSOT, build sandboxes, and validate all 15 CaseBundles
pnpm check:tokens
pnpm build:sandboxes
pnpm validate:cases

# 3. Run full typechecks and tests (incl. M1–M6 adversarial mutations, Figma cache proxy & compressor)
pnpm typecheck
pnpm test:grader
pnpm test:runners

# 4. Re-run the 120 Chromium calibration baselines and build the static Leaderboard site
pnpm bench:baselines
pnpm bench:export-site
pnpm build:site
```

To run real commercial or open-weight models (`OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY`):

```bash
# Preview prompt size and estimated tokens first (no API calls)
pnpm bench:run --mode llm --provider openai --model gpt-4.1 --cases seed3 --dry-run

# Run Seed-3 with up to 3 automated grader-feedback repair rounds across React & Vue
pnpm bench:run --mode llm --provider openai --model gpt-4.1 --cases seed3 --rounds 3 --input figma-compressed --ds-context agents-md --stack both
pnpm bench:export-site
```

---

## 5. Roadmap & Contributions

### v0.1 (Current)
- [x] Symmetric React 19 & Vue 3 sandboxes (15 minimal UI primitives + Tailwind v4 `@theme inline` SSOT)
- [x] Deterministic `@bench/grader` engine (Gate + D1–D4, 12 unit & M1–M6 adversarial mutation suites)
- [x] 15 offline frozen `CaseBundle` tasks (`c01..c15`, `synthetic-v0.1-baseline` snapshots) + 120 measured calibration baselines
- [x] Local zero-REST-quota Figma plugin ([`tools/figma-exporter`](./tools/figma-exporter))
- [x] Interactive static Leaderboard ([Live Site](https://fe-alex-wei.github.io/figma-to-pr-bench/), deployed via GitHub Pages)
- [x] Font-locked Linux Docker environment (`Inter` / `Noto Sans SC` / `JetBrains Mono`) verified via GitHub Actions ([`docker.yml`](./.github/workflows/docker.yml))

### v0.2 (Planned — PRs Welcome)
- [ ] **Commercial & Open-Weight LLM Matrix**: Controlled-variable comparisons across GPT / Claude / Gemini / open-weight models (`screenshot` vs. `figma-json` vs. `figma-compressed`, with/without `AGENTS-DS.md`, and 1–3 feedback repair rounds)
- [ ] **Real Designer Figma Exports**: Upgrade and expand benchmark tasks from live Figma files using `tools/figma-exporter`
- [ ] **Standalone Packaging**: Publish `@bench/grader` to npm and the font-locked runner image to GHCR for drop-in PR gating

---

## 6. Documentation & Licenses

- [packages/grader Usage Guide](./packages/grader/README.md)
- [Contributing Guide](./CONTRIBUTING.md)
- Detailed Technical Specs (Chinese): [Grader Design](./docs/grader-design.md) · [Case Creation Guide](./docs/case-creation-guide.md) · [Pre-build Probe Results](./docs/probe-results.md)
- Dual-licensed: code & tooling under [MIT](./LICENSE-CODE), benchmark cases & fixtures under [CC BY 4.0](./LICENSE-CASES).
