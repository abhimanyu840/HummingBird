---
phase: 37
plan: 02
subsystem: ui/design-system
tags: [design-system, stylex, accessibility, echarts, svg, vitest]
requires: []
provides:
  - "Unified StatusPill with 6 canonical StatusKind values (icon + color + text)"
  - "U16-03 primitives: IconButton, FilterBar, Tooltip, Tabs, Stepper, Banner"
  - "Offline inline SVG EmptyIllustration and XSS-safe BrandLogo"
  - "Shared color-blind-safe chartTheme (dark/light + prefers-reduced-motion)"
  - "Vitest unit suites ChartTheme.test.ts and StatusAndPrimitives.test.tsx"
affects: [ui/packages/design-system]
tech-stack:
  added: []
  patterns:
    - "Icon + color + text status badge enforcement via STATUS_CONFIG"
    - "Pure ECharts theme helper (no echarts/DOM side effects at import)"
    - "Defense-in-depth raster-only data URI allowlist in BrandLogo"
key-files:
  created:
    - ui/packages/design-system/src/primitives/IconButton.tsx
    - ui/packages/design-system/src/primitives/FilterBar.tsx
    - ui/packages/design-system/src/primitives/Tooltip.tsx
    - ui/packages/design-system/src/primitives/Tabs.tsx
    - ui/packages/design-system/src/primitives/Stepper.tsx
    - ui/packages/design-system/src/primitives/Banner.tsx
    - ui/packages/design-system/src/primitives/EmptyIllustration.tsx
    - ui/packages/design-system/src/primitives/BrandLogo.tsx
    - ui/packages/design-system/src/charts/chartTheme.ts
    - ui/packages/design-system/src/__tests__/ChartTheme.test.ts
    - ui/packages/design-system/src/__tests__/StatusAndPrimitives.test.tsx
  modified:
    - ui/packages/design-system/src/primitives/StatusPill.tsx
    - ui/packages/design-system/src/index.ts
    - ui/packages/design-system/src/__tests__/DropdownAndDataTable.test.tsx
decisions:
  - "Enforced safe raster data URI regex inside BrandLogo.tsx in addition to upstream sanitizeBrandLogoDataUri (T-37-02 defense-in-depth)."
  - "Exported KpiSparkCard as KpiCard directly from index.ts to avoid any file conflict with Plan 37-01."
metrics:
  tasks: 3
  commits: 3
  completed: "2026-12-13"
status: complete
---

# Phase 37 Plan 02: Design System Primitives, Status Language & Chart Theme Summary

Unified `StatusPill` with mandatory icon + color + text across 6 canonical statuses, added 8 missing `@hummingbird/design-system` primitives (`IconButton`, `FilterBar`, `Tooltip`, `Tabs`, `Stepper`, `Banner`, `EmptyIllustration`, `BrandLogo`) plus shared color-blind-safe `chartTheme.ts`, and verified all additions with TypeScript lint and Vitest.

## What Was Built

1. **Unified Status Language (`StatusPill.tsx`)** — Commit `09da981`
   - Exported `StatusKind` (`healthy | warning | critical | unknown | muted | not_reporting`) and `STATUS_CONFIG`.
   - Mapped every `StatusKind` and legacy `StatusPillTone` to a default `IconName` so `StatusPill` always renders `<Icon size={14} />` + color + text, while preserving `data-tone` for backward compatibility.
2. **Missing `U16-03` Primitives** — Commit `09da981`
   - `IconButton.tsx`: `34x34` (`md`) / `28x28` (`sm`), required `aria-label`, `title` fallback, `:focus-visible` ring, reduced-motion support.
   - `FilterBar.tsx`: wrapping horizontal filter region with optional right-aligned `actions`.
   - `Tooltip.tsx`: accessible hover/focus/Escape tooltip with `role="tooltip"` and `top`/`bottom` placement.
   - `Tabs.tsx`: `role="tablist"` / `role="tab"` with `aria-selected` and `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation.
   - `Stepper.tsx`: numbered/completed step indicator with `check` icon and `aria-current="step"`.
   - `Banner.tsx`: semantic `info`/`warn`/`demo`/`crit` banner with `role="status"` / `role="alert"` and optional dismiss action.
3. **Offline Illustrations, BrandLogo, Chart Theme & Exports** — Commit `9323bd8`
   - `EmptyIllustration.tsx`: 5 offline inline SVG illustrations (`no-data`, `no-results`, `no-alerts`, `no-hosts`, `error`) using `currentColor` with zero external URLs.
   - `BrandLogo.tsx`: renders sanitized raster `data:image/(png|jpeg|jpg|webp|gif|avif);base64,...` URIs or falls back to `HummingbirdLogo` SVG.
   - `charts/chartTheme.ts`: pure module exporting `COLORBLIND_DARK_PALETTE`, `COLORBLIND_LIGHT_PALETTE`, `prefersReducedMotion()`, and `getBaseChartTheme(theme, { reducedMotion })` with WCAG AA axis colors (`#8B94A3` dark / `#475569` light).
   - `index.ts`: exported all new primitives, `KpiSparkCard as KpiCard`, and `chartTheme` helpers.
4. **Vitest Unit Suites** — Commit `a40231a`
   - `ChartTheme.test.ts` (4 tests) and `StatusAndPrimitives.test.tsx` (10 tests).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated legacy `StatusPill` dot-only assertion in `DropdownAndDataTable.test.tsx`**
- **Found during:** Full `packages/design-system` Vitest run after Task 3.
- **Issue:** `DropdownAndDataTable.test.tsx:299` asserted `expect(container.querySelector('svg')).toBeNull()` when `icon` prop was omitted, which contradicted the `37-02` requirement that `StatusPill` always renders an icon + color + text.
- **Fix:** Updated the `StatusPill` test in `ui/packages/design-system/src/__tests__/DropdownAndDataTable.test.tsx` to assert default icon `check` when `icon` is omitted and `shield` when overridden.
- **Files modified:** `ui/packages/design-system/src/__tests__/DropdownAndDataTable.test.tsx`
- **Commit:** `a40231a`

### Deferred Pre-existing Issues (Out of Scope)

- `ui/packages/design-system/src/__tests__/TruthPrimitives.test.tsx` (`ErrorPanel truth primitive > renders plain-language copy...`) failed because `ErrorPanel.tsx` (modified by Plan `37-01`) now renders `"Unable to reach the platform service"` while `TruthPrimitives.test.tsx` still expects `"Unable to reach the Hummingbird service"`. Left untouched per scope boundary.

## Verification Output

```text
> hummingbird-ui@0.2.0 lint
> tsc --noEmit


> hummingbird-ui@0.2.0 test
> vitest run --run packages/design-system/src/__tests__/ChartTheme.test.ts packages/design-system/src/__tests__/StatusAndPrimitives.test.tsx packages/design-system/src/__tests__/DropdownAndDataTable.test.tsx


 RUN  v5.1.2 C:/Users/abhim/code_playground/Hummingbird/ui

 ✓ packages/design-system/src/__tests__/ChartTheme.test.ts (4 tests) 24ms
 ✓ packages/design-system/src/__tests__/StatusAndPrimitives.test.tsx (10 tests) 913ms
   ✓ StatusPill and U16-03/04/08/11 primitives (10)
     ✓ StatusPill renders an SVG icon and label for all 6 canonical StatusKind values 333ms
 ✓ packages/design-system/src/__tests__/DropdownAndDataTable.test.tsx (8 tests) 1364ms
   ✓ Dropdown (3)
     ✓ renders selected value, toggles aria-expanded, and closes on outside click and Esc 731ms

 Test Files  3 passed (3)
      Tests  22 passed (22)
   Start at  12:15:17
   Duration  8.38s (environment 67%, import 14%, tests 12%, transform 4%, worker 1%, setup 1%)
```

## Self-Check: PASSED

- All 14 created/modified files exist on disk and are committed across `09da981`, `9323bd8`, `a40231a`.
- `npm --prefix ui run lint` exited `0`.
- All 3 targeted Vitest files (22 tests) passed after the final edit.
