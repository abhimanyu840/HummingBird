---
phase: 37
plan: 01
subsystem: ui-design-system
tags: [stylex, wcag-aa, typography, reduced-motion, vitest]
dependency_graph:
  requires: []
  provides:
    - WCAG AA contrast-verified darkTheme and lightTheme tokens (chartAxis, dark accentSecondary)
    - ">= 12px typography and fontSans chips across shared design-system primitives"
    - "Button size ('sm' | 'md'), EmptyState illustration prop, KpiCard alias, and prefers-reduced-motion guards"
  affects:
    - ui/packages/design-system
tech_stack:
  added: []
  patterns:
    - "StyleX @media (prefers-reduced-motion: reduce) transition/animation guards"
    - "Sentence-case fontSans badges/headers with tabular-nums for numeric/ID cells"
key_files:
  created: []
  modified:
    - ui/packages/design-system/src/themes.stylex.ts
    - ui/packages/design-system/src/primitives/Controls.tsx
    - ui/packages/design-system/src/primitives/Dialog.tsx
    - ui/packages/design-system/src/primitives/ErrorPanel.tsx
    - ui/packages/design-system/src/primitives/CommandPalette.tsx
    - ui/packages/design-system/src/primitives/DataTable.tsx
    - ui/packages/design-system/src/primitives/KpiSparkCard.tsx
    - ui/packages/design-system/src/primitives/Popover.tsx
    - ui/packages/design-system/src/__tests__/Primitives.test.tsx
decisions:
  - "Kept index.ts and StatusPill.tsx untouched for Wave 1 zero-overlap with Plan 37-02."
  - "Preserved KpiSparkCard sparkline as strictly optional with no synthetic fallback; added KpiCard/KpiCardProps aliases."
metrics:
  duration: "~4m"
  tasks: 3
  commits: 3
  completed_date: "2026-12-13"
status: complete
plan_head_before: b053ca2
plan_head_after: 18ed121
---

# Phase 37 Plan 01: Design System Tokens, Typography & Motion Guards Summary

WCAG AA contrast tokens, >= 12px readable UI typography with `fontSans` chips, `prefers-reduced-motion` guards, and `Primitives.test.tsx` coverage across `@hummingbird/design-system`.

## What Was Built

1. **Task 1 (`ad747c0`) — Contrast tokens, Controls & Dialog motion/typography:**
   - `ui/packages/design-system/src/themes.stylex.ts`: updated `darkTheme.accentSecondary` to `#60A5FA` (`accentSecondarySoft` to `rgba(96, 165, 250, 0.14)`), `darkTheme.chartAxis` to `#8B94A3`, and `lightTheme.chartAxis` to `#475569`.
   - `ui/packages/design-system/src/primitives/Controls.tsx`: added `Button` `size?: 'sm' | 'md'` prop, `@media (prefers-reduced-motion: reduce)` guards on `button` and `field`, switched `Badge` to `tokens.fontSans` (keeping `tabular-nums`), and added optional `illustration?: ReactNode` to `EmptyState`.
   - `ui/packages/design-system/src/primitives/Dialog.tsx`: added `@media (prefers-reduced-motion: reduce)` guards on dialog/backdrop and close button transitions.

2. **Task 2 (`4ff3b46`) — Typography >= 12px & sentence-case chips:**
   - `ui/packages/design-system/src/primitives/ErrorPanel.tsx`: updated `causeTag` to `12px` `tokens.fontSans` sentence-case and replaced hardcoded `"Hummingbird"` network headline with `"Unable to reach the platform service"`.
   - `ui/packages/design-system/src/primitives/CommandPalette.tsx`: raised `escHint`, `itemSubtitle`, `itemGroup`, `shortcut`, and `footer` from `11px` to `12px`.
   - `ui/packages/design-system/src/primitives/DataTable.tsx`: raised `th`, `sortBadge`, and `endOfList` from `11px` to `12px`, switched `th` to sentence-case `fontWeight: 600` (`tokens.fontSans`) and `endOfList` to `tokens.fontSans`.
   - `ui/packages/design-system/src/primitives/KpiSparkCard.tsx`: raised `deltaBadge` to `12px` and exported `KpiCard` / `KpiCardProps` aliases with optional `sparkline`.
   - `ui/packages/design-system/src/primitives/Popover.tsx`: raised `itemDescription` to `12px` and added `prefers-reduced-motion: reduce` guard on `popoverPanel`.

3. **Task 3 (`18ed121`) — Unit tests in `Primitives.test.tsx`:**
   - Added tests for `Button` `sm`/`md` sizes, `EmptyState` custom `illustration` + `Icon` fallback, `KpiSparkCard` omitting `<svg>` when `sparkline` is undefined, and `ErrorPanel` `causeTag` + `onRetry`.

## Verification Output

```text
> hummingbird-ui@0.2.0 lint
> tsc --noEmit

> hummingbird-ui@0.2.0 test
> vitest run --run packages/design-system/src/__tests__/Primitives.test.tsx

 RUN  v5.1.2 C:/Users/abhim/code_playground/Hummingbird/ui

 ✓ packages/design-system/src/__tests__/Primitives.test.tsx (15 tests) 231ms

 Test Files  1 passed (1)
      Tests  15 passed (15)
```

## Deviations from Plan

None - plan executed as written.

## Self-Check: PASSED

- All 9 planned files modified and committed across `ad747c0`, `4ff3b46`, `18ed121`.
- `npm --prefix ui run lint` (`tsc --noEmit`) passed with exit code 0.
- `npm --prefix ui test -- --run packages/design-system/src/__tests__/Primitives.test.tsx` passed `15/15` tests.
