---
phase: 38-accessibility-internationalization-responsive
plan: 03
subsystem: ui
tags: [a11y, i18n, rtl, responsive, kiosk, stylex, intl]
status: complete
requires:
  - phase: 38-01
    provides: highContrastDarkTheme, highContrastLightTheme
  - phase: 38-02
    provides: es.json locale, setActiveLocale, useFormatters, formatDateTime, formatDate, formatTime, formatNumber
provides:
  - Shell skip-to-content link, id="main-content", lang/dir sync, High Contrast / Reduced Motion / Color-Blind / en-es / RTL controls
  - Mobile on-call Problems card list (<= 768px) and sticky 44px+ Ack/Resolve bar in mfe-incidents
  - NOC distance-readable KioskDashboardView with High Contrast toggle and user-timezone clock
  - Centralized Intl formatting across all 7 MFE packages
commits: 1
plan_head_before: ff678eb
plan_head_after: de42471
---

# Phase 38 Plan 03: Shell Wiring, Mobile On-Call, Kiosk NOC & Intl Migration Summary

Wired Shell accessibility/i18n/RTL preferences, built the mobile on-call Problems view and NOC Kiosk upgrade, and migrated all remaining hardcoded `toLocale*` / `toISOString().slice` display calls across the 7 MFE packages to centralized `Intl` formatters.

## What Was Built

1. **Shell Accessibility, i18n & RTL (`ui/packages/shell`)**
   - `uiShellSlice.ts` & `index.ts`: Added persisted `highContrast`, `reducedMotion`, `colorBlindMode`, and `directionOverride` preferences with strict allowlist validation, plus BCP-47 language validation (`en`, `es`) and `Intl.DateTimeFormat` timezone validation.
   - `base.css`: Added `:root[data-reduced-motion="true"]` animation/transition disabling rules and `:focus-visible` / `[data-contrast="high"] *:focus-visible` outlines.
   - `AppShell.stylex.ts`: Added `skipLink` and `wallboardHighContrast` styles and converted physical `borderRight*`, `marginLeft`/`marginRight`, `textAlign: 'left'`, and `right` properties to CSS logical properties.
   - `AppShell.tsx`: Added `<a href="#main-content">` skip link, `id="main-content"` + `tabIndex={-1}` on `<main>`, `lang`/`dir`/`data-contrast`/`data-reduced-motion`/`data-color-blind` syncing, high-contrast theme switching, and user menu toggles for `en`/`es`, High Contrast, Reduced Motion, Color-Blind Mode, and Direction (`AUTO`/`RTL`/`LTR`).

2. **Mobile On-Call & NOC Kiosk (`mfe-incidents`, `mfe-dashboards`)**
   - `incidents.stylex.ts`, `IncidentListView.tsx`, `ProblemDetailView.tsx`: Added `@media (max-width: 768px)` responsive card list (`mobileOnCallList`) with 1-tap `Acknowledge` (`minHeight: 44px`) and a sticky bottom `Acknowledge` / `Resolve` action bar (`mobileStickyActionBar`).
   - `KioskDashboardView.tsx`: Added `highContrastDarkTheme`/`highContrastLightTheme` support with a header toggle, distance-readable typography (`30px` title, `18px` body, `16px` metadata), and `useFormatters().formatTime(nowMs)` replacing hardcoded UTC `toISOString().slice(11, 19)`.

3. **Centralized Intl Formatting Across 7 MFEs**
   - Migrated all UI display `toLocaleString` / `toLocaleDateString` / `toLocaleTimeString` calls in `mfe-dashboards`, `mfe-overview`, `mfe-hosts`, `mfe-admin`, `mfe-logs`, `mfe-alerts`, and `mfe-metrics` to `useFormatters()` / `formatDateTime` / `formatDate` / `formatTime` / `formatNumber` from `@hummingbird/shell`.
   - Updated `useFormatters()` in `ui/packages/shell/src/i18n/format.ts` to read `ReactReduxContext` safely when components are rendered standalone without `<Provider>`.

## Deviations from Plan

- Updated `ui/packages/shell/src/i18n/format.ts` to use `useContext(ReactReduxContext)` instead of `useAppSelector` so standalone MFE unit tests without a Redux `<Provider>` continue to pass.
- Updated `AppShell.test.tsx:360` and `IncidentListView.test.tsx:56,244,305` to use `findAllByText` / `getAllByText(...)[0]` because `IncidentListView` renders both desktop `DataTable` and `mobileOnCallList` in jsdom.

## Verification

- `npm --prefix ui run lint` (`tsc --noEmit`): exited `0`.
- `npm --prefix ui test -- --run --maxWorkers=4`: `33` test files passed, `244` tests passed.
- `npm --prefix ui run build`: `vite build` succeeded in `7.71s`.
- Commit: `de42471` (`30 files changed, 545 insertions(+), 101 deletions(-)`).

## Self-Check: PASSED
