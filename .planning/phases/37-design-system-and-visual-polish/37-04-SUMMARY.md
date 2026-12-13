---
phase: 37
plan: 04
subsystem: ui-mfes
tags: [echarts, chart-theme, typography, reduced-motion, status-pill, ui-density, white-label]
requires:
  - 37-01
  - 37-02
provides:
  - "Unified getBaseChartTheme + prefersReducedMotion across all 8 MFE echarts.init call sites"
  - "MFE >= 12px typography, sentence-case headings/labels, StatusPill status mapping, and global uiDensity seeding"
  - "Dynamic whiteLabel brandName across MFE UI copy"
affects: [mfe-alerts, mfe-dashboards, mfe-hosts, mfe-logs, mfe-metrics, mfe-service-health, mfe-overview, mfe-incidents, mfe-topology, mfe-connections, mfe-admin]
key-files:
  modified:
    - ui/packages/mfe-alerts/src/RuleBacktestChart.tsx
    - ui/packages/mfe-dashboards/src/DashboardWidgetCard.tsx
    - ui/packages/mfe-hosts/src/HostDetailView.tsx
    - ui/packages/mfe-logs/src/LogHistogram.tsx
    - ui/packages/mfe-metrics/src/MetricChart.tsx
    - ui/packages/mfe-service-health/src/charts/ForecastChart.tsx
    - ui/packages/mfe-service-health/src/charts/SloBurnChart.tsx
    - ui/packages/mfe-service-health/src/tabs/ExecutiveTab.tsx
    - ui/packages/mfe-dashboards/src/dashboards.stylex.ts
    - ui/packages/mfe-dashboards/src/ReportsView.tsx
    - ui/packages/mfe-hosts/src/HostInventoryView.tsx
    - ui/packages/mfe-hosts/src/hosts.stylex.ts
    - ui/packages/mfe-logs/src/logs.stylex.ts
    - ui/packages/mfe-metrics/src/MetricPicker.tsx
    - ui/packages/mfe-metrics/src/TargetPicker.tsx
    - ui/packages/mfe-metrics/src/metrics.stylex.ts
    - ui/packages/mfe-overview/src/components/HealthSummaryStrip.tsx
    - ui/packages/mfe-incidents/src/ProblemDetailView.tsx
    - ui/packages/mfe-incidents/src/incidents.stylex.ts
    - ui/packages/mfe-topology/src/TopologyDrawer.tsx
    - ui/packages/mfe-overview/src/OverviewView.tsx
    - ui/packages/mfe-connections/src/components/AddServerWizard.tsx
    - ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx
    - ui/packages/mfe-admin/src/sections/SettingsLicenseSection.tsx
    - ui/packages/design-system/src/__tests__/TruthPrimitives.test.tsx
status: complete
commits:
  - 10d7429
  - 54a3bbd
  - a53a150
plan_head_before: 5f2146f
---

# Phase 37 Plan 04: MFE Chart Theme, Typography, StatusPill & White-Label Adoption Summary

Migrated all 8 `echarts.init` call sites across 6 chart-bearing MFEs to `getBaseChartTheme` + `prefersReducedMotion`, standardized MFE typography to `>= 12px` sentence-case labels, wired `StatusPill` + global `uiDensity` + `@media (prefers-reduced-motion: reduce)`, and parameterized user-facing `"Hummingbird"` copy with `s.uiShell.brandName || 'Hummingbird'`.

## What Was Built

1. **Task 1 — Shared ECharts Theme Migration (`10d7429`)**
   - Migrated all 8 `echarts.init` sites (`RuleBacktestChart.tsx`, `DashboardWidgetCard.tsx`, `HostDetailView.tsx` `ResourceMiniChart`, `LogHistogram.tsx`, `MetricChart.tsx`, `ForecastChart.tsx`, `SloBurnChart.tsx`, `ExecutiveTab.tsx` `ExecutiveTrendChart`) to import `{ getBaseChartTheme, prefersReducedMotion }` from `@hummingbird/design-system`.
   - Spread `getBaseChartTheme(resolvedTheme, { reducedMotion: prefersReducedMotion() })` into `chart.setOption(...)` while preserving series-specific data, units, `markLine`, `markPoint`, and custom tooltips.
   - Removed unused `DARK_PALETTE` / `LIGHT_PALETTE` constants from `MetricChart.tsx` in favor of `baseTheme.color`.

2. **Task 2 — MFE Typography, Reduced Motion, `StatusPill`, and `uiDensity` (`54a3bbd`)**
   - Raised sub-12px `fontSize` (`10px`–`11px`) to `'12px'` and removed `textTransform: 'uppercase'` (and accompanying `letterSpacing`) on non-code/non-ID labels/chips across `dashboards.stylex.ts`, `ReportsView.tsx`, `hosts.stylex.ts`, `HostInventoryView.tsx`, `logs.stylex.ts`, `MetricPicker.tsx`, `TargetPicker.tsx`, `metrics.stylex.ts`, `ProblemDetailView.tsx`, `incidents.stylex.ts`, `TopologyDrawer.tsx`, and `ExecutiveTab.tsx`.
   - Added `@media (prefers-reduced-motion: reduce)` conditions to `cardLink` transitions/hover transforms and rendered a canonical `StatusPill` in `HealthSummaryStrip.tsx`.
   - Mapped host states (`online`/`healthy`, `stale`/`degraded`/`warning`, `critical`, `offline`/`not_reporting`, `muted`, `unknown`) to `StatusPill` `status` prop via `hostStatusToKind` and seeded `HostInventoryView.tsx` density from `s.uiShell.hostsDensity ?? s.uiShell.uiDensity`.

3. **Task 3 — White-Label `brandName` & `TruthPrimitives` Test Alignment (`a53a150`)**
   - Read `s.uiShell.brandName || 'Hummingbird'` in `ReportsView.tsx`, `HostDetailView.tsx`, `OverviewView.tsx`, `AddServerWizard.tsx`, `AgentOnboardingTab.tsx`, and `SettingsLicenseSection.tsx` for user-facing headings, descriptions, onboarding prompts, and demo PDF headers while keeping CLI/service/filename identifiers intact.
   - Updated `ui/packages/design-system/src/__tests__/TruthPrimitives.test.tsx` line 23 from `'Unable to reach the Hummingbird service'` to `'Unable to reach the platform service'` to match Plan 37-01's `ErrorPanel.tsx` update (`NAME-03`).

## Verification

- `npm --prefix ui run lint` (`tsc --noEmit`): **PASSED** (exit code 0, zero TypeScript errors).
- `npm --prefix ui test -- --run`: **32/33 test files passed (237/238 tests)**.
  - `packages/design-system/src/__tests__/TruthPrimitives.test.tsx`: 6/6 passed.
  - `packages/shell/src/AppShell.test.tsx`: 14/14 passed.
  - Pre-existing out-of-scope failure: `packages/shell/src/__tests__/OnboardingAndTour.test.tsx > Phase 23 Onboarding, Guided Tour & In-Context Help > KeyboardShortcutsModal renders global shortcuts and g-* navigation chords` (`Error: could not find react-redux context value; please ensure the component is wrapped in a <Provider>` at `KeyboardShortcutsModal.tsx:132` from Plan 37-03).

## Self-Check: PASSED
