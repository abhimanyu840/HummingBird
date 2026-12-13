---
phase: 37
plan: 03
subsystem: ui/shell
tags: [shell, density, white-label, light-theme, stylex, accessibility, vitest]
requires:
  - 37-01
  - 37-02
provides:
  - "Global uiDensity ('comfortable' | 'compact') persisted to hummingbird.uiDensity and synced with hostsDensity"
  - "Memoized selectBrandConfig(state) selector and resolveBrandConfig() helper driven by whiteLabel settings"
  - "AppShell data-density, --hb-brand-accent CSS custom property, Banner demo notice, and dynamic BrandLogo/brand.name"
  - "LoginPage light-theme token parity (zero hardcoded dark hexes in LoginPage.stylex.ts) and F-31 non-overlap layout"
  - "Shell >= 12px typography, reduced-motion media queries, and parameterized brand strings across KeyboardShortcutsModal, helpDocs, and HelpPage"
affects: [ui/packages/shell]
tech-stack:
  added: []
  patterns:
    - "Memoized RTK createSelector for selectBrandConfig to preserve referential stability in useSelector"
    - "Dynamic CSS custom property (--hb-brand-accent) applied via inline style on root container (no dynamic values in stylex.create)"
    - "useSyncExternalStore reading primitive brandName in HelpPage for Redux-optional compatibility"
key-files:
  created: []
  modified:
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/config/brand.ts
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/layout/AppShell.stylex.ts
    - ui/packages/shell/src/layout/LoginPage.tsx
    - ui/packages/shell/src/layout/LoginPage.stylex.ts
    - ui/packages/shell/src/components/KeyboardShortcutsModal.tsx
    - ui/packages/shell/src/data/helpDocs.ts
    - ui/packages/shell/src/layout/HelpPage.tsx
    - ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx
decisions:
  - "Memoized selectBrandConfig with Redux Toolkit createSelector so useSelector receives a stable object reference."
  - "Kept HELP_GUIDE_SECTIONS and HELP_FAQ_ITEMS exported alongside getHelpGuideSections(brandName) and getHelpFaqItems(brandName) for backward compatibility."
metrics:
  tasks: 3
  commits: 3
  completed: "2026-12-13"
status: complete
---

# Phase 37 Plan 03: Global Density, White-Label Brand & LoginPage Polish Summary

Implemented global Comfortable/Compact `uiDensity` (`hummingbird.uiDensity`), memoized `selectBrandConfig` white-label brand resolution, `AppShell` density/brand/`Banner` wiring, `LoginPage` light-theme token parity and `F-31` footer non-overlap layout, and `>= 12px` / `prefers-reduced-motion` typography & motion cleanup across `@hummingbird/shell`.

## What Was Built

1. **Global `uiDensity` & `selectBrandConfig` (`uiShellSlice.ts`, `brand.ts`, `AppShell.*`)** — Commit `922b146`
   - Added `UI_DENSITY_STORAGE_KEY = 'hummingbird.uiDensity'` (seeded from `hb.hostsDensity` when unset, defaulting to `'comfortable'`), `uiDensity` state, and `setUiDensity` reducer syncing `hostsDensity`.
   - Added `resolveBrandConfig()` in `brand.ts` and memoized `selectBrandConfig` in `uiShellSlice.ts` reading `brandName`, `sanitizeBrandLogoDataUri(brandLogoDataUri)`, and `brandAccent`.
   - Wired `AppShell.tsx` with `data-density={uiDensity}` (and `document.documentElement.dataset.density`), `style={{ '--hb-brand-accent': brand.accent }}`, `<BrandLogo />`, dynamic `brand.name`, user-menu density toggle (`toggle-density`), and `<Banner tone="demo" />`.
   - Updated `AppShell.stylex.ts` to raise all 12 sub-12px `fontSize` declarations to `'12px'`, removed `textTransform: 'uppercase'` on `railSectionLabel`, and added `@media (prefers-reduced-motion: reduce)` rules.

2. **`LoginPage` Light-Theme Parity, `F-31` Fix & Brand Parameterization** — Commit `53f2c42`
   - Replaced all hardcoded dark hex colors in `LoginPage.stylex.ts` with semantic `tokens.*`, raised all 3 sub-12px `fontSize` declarations to `'12px'`, added `@media (prefers-reduced-motion: reduce)` transitions, and updated `authPanel` (`minHeight: '100vh'`, `overflowY: 'auto'`, `gap: tokens.spaceLg`) + `authFooter` (`flexShrink: 0`, `marginTop: 'auto'`, `paddingTop: tokens.spaceMd`) to prevent `F-31` overlap.
   - Updated `LoginPage.tsx`, `KeyboardShortcutsModal.tsx`, `helpDocs.ts`, and `HelpPage.tsx` to render `brand.name`, `brand.tagline`, and `<BrandLogo />` dynamically; removed `textTransform: 'uppercase'` and raised `kbd` `fontSize` to `'12px'` in `KeyboardShortcutsModal.tsx`.

3. **Unit Tests & Selector Memoization** — Commit `4b55146`
   - Memoized `selectBrandConfig` with `createSelector` in `uiShellSlice.ts` to eliminate Redux `useSelector` reference-stability warnings.
   - Extended `NavigationAndI18n.test.tsx` with 2 tests covering `setUiDensity('compact')` persistence + `AppShell` `data-density="compact"` and `setWhiteLabelSettings` + `selectBrandConfig` + `AppShell` custom `brandName` header/title rendering.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Memoized `selectBrandConfig` with `createSelector`**
- **Found during:** Task 3 Vitest run (`NavigationAndI18n.test.tsx`).
- **Issue:** `selectBrandConfig` initially called `resolveBrandConfig(...)` directly, returning a fresh object reference per call and triggering React-Redux `useSelector` memoization warnings.
- **Fix:** Wrapped `selectBrandConfig` in `createSelector` keyed on `brandName`, `brandLogoDataUri`, and `brandAccent`.
- **Files modified:** `ui/packages/shell/src/store/uiShellSlice.ts`
- **Commit:** `4b55146`

### Deferred Pre-existing Issues (Out of Scope)

- `ui/packages/design-system/src/__tests__/TruthPrimitives.test.tsx` (`ErrorPanel truth primitive > renders plain-language copy for network, permission, not_found, and server causes without raw HTTP status strings`) is still failing on `"Unable to reach the platform service"` (changed in Plan `37-01`) vs the test's expected `"Unable to reach the Hummingbird service"`. Left untouched per scope boundary so Wave 2/3 resolves it cleanly.

## Verification Output

```text
> hummingbird-ui@0.2.0 lint
> tsc --noEmit


> hummingbird-ui@0.2.0 test
> vitest run --run packages/shell/src/__tests__/NavigationAndI18n.test.tsx


 RUN  v5.1.2 C:/Users/abhim/code_playground/Hummingbird/ui

 ✓ packages/shell/src/__tests__/NavigationAndI18n.test.tsx (14 tests) 3843ms
   ✓ NavigationAndI18n — U1 Role-Based Nav, Workspace Switcher, Help & Title (14)
     ✓ enforces role-based nav for viewer (<=9 items, no Connect/Admin) 579ms
     ✓ hides workspace switcher when tenants.length <= 1 and shows it when > 1 (U1-06) 349ms
     ✓ renders Help > Scope (3 promises, 4 non-goals) and filters Help > Glossary (U1-03, U1-07) 452ms
     ✓ updates document.title to "{PageName} · Hummingbird" across routes (U1-08) 553ms
     ✓ opens CommandPalette via Ctrl+K with quick actions, keyboard hints, and persists recent items (U15-03) 400ms

 Test Files  1 passed (1)
      Tests  14 passed (14)
   Start at  12:21:06
   Duration  5.39s (tests 74%, environment 12%, import 10%, transform 4%)
```

## Self-Check: PASSED

- All 10 modified files exist on disk and are committed across `922b146`, `53f2c42`, and `4b55146`.
- `npm --prefix ui run lint` exited `0`.
- `npm --prefix ui test -- --run packages/shell/src/__tests__/NavigationAndI18n.test.tsx` passed (`14 passed (14)`).
