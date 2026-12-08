# Design System Specification (Auto-Generated)

> Derived from `sandbox/shared/design-system.json` (v0.1.0, Tailwind CSS v4).

## Semantic Color Tokens

| Token | Role | CSS Variable | Light (`oklch`) | Dark (`oklch`) |
|---|---|---|---|---|
| `canvas` | `background` | `--ds-color-canvas` | `oklch(0.985 0.002 250)` | `oklch(0.15 0.012 260)` |
| `surface` | `background` | `--ds-color-surface` | `oklch(1 0 0)` | `oklch(0.19 0.014 260)` |
| `surface-muted` | `background` | `--ds-color-surface-muted` | `oklch(0.955 0.005 250)` | `oklch(0.24 0.016 260)` |
| `primary` | `action` | `--ds-color-primary` | `oklch(0.49 0.21 262)` | `oklch(0.51 0.20 262)` |
| `primary-hover` | `action` | `--ds-color-primary-hover` | `oklch(0.44 0.21 262)` | `oklch(0.46 0.20 262)` |
| `secondary` | `action` | `--ds-color-secondary` | `oklch(0.94 0.008 255)` | `oklch(0.28 0.016 260)` |
| `destructive` | `status` | `--ds-color-destructive` | `oklch(0.50 0.21 25)` | `oklch(0.52 0.20 25)` |
| `success` | `status` | `--ds-color-success` | `oklch(0.45 0.15 150)` | `oklch(0.48 0.15 150)` |
| `warning` | `status` | `--ds-color-warning` | `oklch(0.48 0.14 68)` | `oklch(0.50 0.14 68)` |
| `fg-primary` | `text` | `--ds-color-fg-primary` | `oklch(0.20 0.015 260)` | `oklch(0.96 0.005 250)` |
| `fg-secondary` | `text` | `--ds-color-fg-secondary` | `oklch(0.36 0.015 260)` | `oklch(0.85 0.010 250)` |
| `fg-muted` | `text` | `--ds-color-fg-muted` | `oklch(0.47 0.014 260)` | `oklch(0.74 0.012 250)` |
| `fg-inverse` | `text` | `--ds-color-fg-inverse` | `oklch(0.99 0 0)` | `oklch(0.99 0 0)` |
| `destructive-fg` | `text` | `--ds-color-destructive-fg` | `oklch(0.99 0 0)` | `oklch(0.99 0 0)` |
| `success-fg` | `text` | `--ds-color-success-fg` | `oklch(0.99 0 0)` | `oklch(0.99 0 0)` |
| `warning-fg` | `text` | `--ds-color-warning-fg` | `oklch(0.99 0 0)` | `oklch(0.99 0 0)` |
| `border-default` | `border` | `--ds-color-border-default` | `oklch(0.88 0.008 255)` | `oklch(0.32 0.016 260)` |
| `border-strong` | `border` | `--ds-color-border-strong` | `oklch(0.75 0.012 255)` | `oklch(0.44 0.018 260)` |
| `border-focus` | `border` | `--ds-color-border-focus` | `oklch(0.49 0.21 262)` | `oklch(0.65 0.18 262)` |
| `border-destructive` | `border` | `--ds-color-border-destructive` | `oklch(0.50 0.21 25)` | `oklch(0.62 0.20 25)` |

## Scale Tokens
- **Spacing**: `0` (0px), `1` (4px), `2` (8px), `3` (12px), `4` (16px), `5` (20px), `6` (24px), `8` (32px), `10` (40px), `12` (48px), `16` (64px)
- **Radius**: `rounded-sm` (4px), `rounded-md` (6px), `rounded-lg` (8px), `rounded-xl` (12px), `rounded-full` (9999px)
- **Font Sizes**: `text-xs` (12/16px), `text-sm` (14/20px), `text-base` (16/24px), `text-lg` (18/28px), `text-xl` (20/28px), `text-2xl` (24/32px), `text-3xl` (30/36px)
- **Allowed Fonts**: `Inter`, `Noto Sans SC`, `JetBrains Mono`

## Canonical UI Components (15 Symmetric React & Vue 3 Primitives)

| Component | Status | Import Path | Variants / Props | Forbidden Raw HTML |
|---|---|---|---|---|
| `UiButton` | `implemented` | `@/components/ui` | variant: primary | secondary | ghost | destructive; size: sm | md | lg | `<button>` |
| `UiInput` | `implemented` | `@/components/ui` | size: sm | md | lg; invalid: true | false | `<input>` |
| `UiTextarea` | `implemented` | `@/components/ui` | invalid: true | false | `<textarea>` |
| `UiSelect` | `implemented` | `@/components/ui` | size: sm | md | lg | `<select>` |
| `UiSwitch` | `implemented` | `@/components/ui` | size: sm | md | - |
| `UiBadge` | `implemented` | `@/components/ui` | variant: neutral | primary | success | warning | destructive | - |
| `UiAvatar` | `implemented` | `@/components/ui` | size: sm | md | lg | - |
| `UiCard` | `implemented` | `@/components/ui` | padding: sm | md | lg; elevated: true | false | - |
| `UiAlert` | `implemented` | `@/components/ui` | variant: info | success | warning | destructive | - |
| `UiTable` | `implemented` | `@/components/ui` | dense: true | false | `<table>` |
| `UiTabs` | `implemented` | `@/components/ui` | variant: underline | pill | - |
| `UiCheckbox` | `implemented` | `@/components/ui` | - | - |
| `UiRadio` | `implemented` | `@/components/ui` | - | - |
| `UiTooltip` | `implemented` | `@/components/ui` | - | - |
| `UiDivider` | `implemented` | `@/components/ui` | orientation: horizontal | vertical | `<hr>` |
