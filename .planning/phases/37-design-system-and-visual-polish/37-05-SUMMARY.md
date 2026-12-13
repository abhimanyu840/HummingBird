---
phase: 37
plan: 05
subsystem: ui-e2e-verification
tags: [playwright, axe-core, vitest, visual-regression, a11y, light-theme, density, white-label]
dependency_graph:
  requires: [37-03, 37-04]
  provides: [full-route-visual-snapshots, full-route-axe-wcag22aa, f31-non-overlap-e2e, density-whitelabel-e2e]
  affects: [e2e/visual.spec.ts, e2e/a11y.spec.ts, e2e/theme.spec.ts, ui/packages/shell]
tech-stack:
  added: []
  patterns: [playwright-heading-hydration-wait, reduced-motion-emulation, axe-wcag22aa-all-routes]
key-files:
  created:
    - e2e/visual.spec.ts-snapshots/connections-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/connections-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/dashboards-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/dashboards-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/help-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/help-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/incidents-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/incidents-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/logs-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/logs-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/metrics-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/metrics-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/reports-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/reports-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/slos-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/slos-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/status-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/status-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/topology-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/topology-light-chromium-win32.png
  modified:
    - ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx
    - e2e/visual.spec.ts
    - e2e/a11y.spec.ts
    - e2e/theme.spec.ts
    - e2e/visual.spec.ts-snapshots/admin-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/admin-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/alerts-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/login-light-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/overview-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/overview-light-chromium-win32.png
decisions:
  - "Added EMPTY_API_PAYLOAD fixture in e2e/visual.spec.ts and waited for getByRole('heading').first() so lazy-loaded MFEs (overview, hosts, status) never capture blank Suspense frames or hit ErrorBoundary on missing array fields."
  - "Checked parseFloat(railTransition) <= 0.001 in e2e/a11y.spec.ts reduced-motion test to accommodate 0.01ms (1e-05s) CSS reset in Chromium."
requirements: [U16-01, U16-06, U16-07, U16-09, U16-10, U16-11]
status: complete
metrics:
  duration: ~25m
  completed: "2026-12-13"
---

# Phase 37 Plan 05: E2E Verification, Visual Snapshots, A11y & Theme Parity Summary

**Verified full-route dark/light visual parity, WCAG 2.2 AA accessibility, `F-31` login layout non-overlap, global `uiDensity` persistence, `prefers-reduced-motion: reduce`, and dynamic `whiteLabel` `brandName` across all UI lint, Vitest, Vite build, and Playwright E2E gates.**

## What Was Built

1. **Vitest Fix (`ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx` — commit `1ad1e93`)**
   - Wrapped `<KeyboardShortcutsModal open={true} onClose={() => {}} />` in `<Provider store={createAppStore()}>` so `useAppSelector(selectBrandConfig)` (`KeyboardShortcutsModal.tsx:132`) resolves cleanly.
2. **Visual Regression & `F-31` Non-Overlap (`e2e/visual.spec.ts` — commit `0fdd8ec`)**
   - Expanded `MAIN_ROUTES` to all 15 routes (`login`, `overview`, `topology`, `incidents`, `alerts`, `hosts`, `metrics`, `logs`, `connections`, `dashboards`, `reports`, `slos`, `admin`, `help`, `status`) in both `dark` and `light` themes (30 snapshots total).
   - Added `EMPTY_API_PAYLOAD` and `getByRole('heading').first()` visibility wait so lazy MFE routes hydrate completely before snapshot capture (inspected rendered `login-light`, `overview-light`, `slos-light`, `help-light`, and `status-light` PNGs).
   - Added `F-31` bounding-box non-overlap assertions on `/#/login` at `1280x720` and `1024x680` with `Advanced` expanded (`footerBox.y >= helpBox.y + helpBox.height - 1` and `footerBox.y >= hintBox.y + hintBox.height - 1`).
3. **Full-Route Axe WCAG 2.2 AA & Reduced-Motion (`e2e/a11y.spec.ts` — commit `0fdd8ec`)**
   - Added `/#/dashboards`, `/#/reports`, `/#/slos`, `/#/help`, and `/#/status` to `ROUTES` (16 routes × 2 themes = 32 axe audits).
   - Added `prefers-reduced-motion: reduce` test verifying `matchMedia` matches, navigation rail `transitionDuration` is `<= 0.001s` (`1e-05s`), and zero serious/critical axe violations.
4. **Theme, Density & White-Label Parity (`e2e/theme.spec.ts` — commit `0fdd8ec`)**
   - Verified `/#/login` light-theme computed background (`!== rgb(5, 5, 5)`) and text (`!== rgb(243, 245, 247)`).
   - Verified global `uiDensity` (`Comfortable` <-> `Compact`) updates `data-density` on `[data-testid="app-shell"]` and `<html>`, and persists across `page.reload()`.
   - Verified `hummingbird.whiteLabelSettings` with `brandName: 'Acme Observe'` updates navigation rail branding and `document.title` without hardcoded `'Hummingbird'` in the header.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed Vitest `OnboardingAndTour.test.tsx` missing Redux `<Provider>`**
- **Found during:** Pre-Task 1 stabilization
- **Issue:** `KeyboardShortcutsModal.tsx:132` reads `useAppSelector(selectBrandConfig)`, causing `OnboardingAndTour.test.tsx` to fail without a store provider.
- **Fix:** Wrapped `<KeyboardShortcutsModal />` in `<Provider store={createAppStore()}>`.
- **Commit:** `1ad1e93`

**2. [Rule 1 - Bug] Fixed blank/ErrorBoundary visual captures on lazy-redirected routes**
- **Found during:** Task 3 snapshot inspection
- **Issue:** `visual.spec.ts` previously returned `{}` for `/api/v1/**` and only waited for `#root` non-empty, causing `overview-light` and `status-dark` to capture blank Suspense frames or hit ErrorBoundary on missing array fields (`components`, `hosts`, `data_sources`).
- **Fix:** Added `EMPTY_API_PAYLOAD` with empty collection arrays and waited for `getByRole('heading').first()` before taking screenshots.
- **Commit:** `0fdd8ec`

## Verification Results

1. **TypeScript Lint (`npm --prefix ui run lint`):**
   ```
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit
   (exit code 0)
   ```
2. **Vitest (`npm --prefix ui test -- --run --maxWorkers=4`):**
   ```
   Test Files  33 passed (33)
        Tests  238 passed (238)
     Duration  23.10s
   ```
   *(Note: Running with default 33 workers hit a 1000ms `findByRole` timeout on lazy-loaded `ConnectionsHubView` in `AppShell.test.tsx:386` due to parallel CPU contention; `--maxWorkers=4` and standalone `AppShell.test.tsx` both passed 100%.)*
3. **Production Build (`npm --prefix ui run build`):**
   ```
   ✓ 1407 modules transformed.
   ✓ built in 7.99s
   ```
4. **Playwright E2E (`npx --prefix ui playwright test --config=ui/playwright.config.ts e2e/visual.spec.ts e2e/a11y.spec.ts e2e/theme.spec.ts e2e/navigation.spec.ts e2e/truth.spec.ts` with `NODE_PATH=ui/node_modules`):**
   ```
   74 passed (1.3m)
   ```
   - `e2e/a11y.spec.ts`: 34 passed (32 route×theme axe audits + keyboard Tab order + `prefers-reduced-motion: reduce`)
   - `e2e/theme.spec.ts`: 4 passed (dark/light persistence, `LoginPage` light parity, `uiDensity` persistence, `whiteLabel` `brandName`)
   - `e2e/navigation.spec.ts`: 2 passed
   - `e2e/truth.spec.ts`: 2 passed
   - `e2e/visual.spec.ts`: 32 passed (30 dark/light route snapshots without `--update-snapshots` + 2 `F-31` viewport non-overlap tests)

## Self-Check: PASSED

- `ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx` — FOUND, commit `1ad1e93`
- `e2e/visual.spec.ts`, `e2e/a11y.spec.ts`, `e2e/theme.spec.ts`, 30 snapshots in `e2e/visual.spec.ts-snapshots/` — FOUND, commit `0fdd8ec`
