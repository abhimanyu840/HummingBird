---
phase: 40-pitch-kit-and-demo-mode
plan: 02
subsystem: ui
tags: [react, stylex, redux, presenter-mode, architecture-diagram, roi-panel]
requires:
  - phase: 40-pitch-kit-and-demo-mode
    provides: Demo mode state, scenario engine, and presenterMode/presenterAudience slice fields (40-01)
provides:
  - PresenterOverlay floating guided demo overlay with NOC/SRE/Executive/Security tracks (U19-04)
  - Interactive "How it works" 4-stage architecture diagram bound to /api/v1/workspace-status (U19-06)
  - Truthful RoiValuePanel in OverviewView hidden in empty live mode and badged "Demo sample" in demo mode (U19-07)
affects: [ui/packages/shell, ui/packages/mfe-overview]
tech-stack:
  added: []
  patterns:
    - "Truthful ROI gating: hide operational value KPIs when live workspace has 0 active hosts and 0 alerts"
    - "Live-status architecture binding: map workspace-status component probes to 4-stage pipeline cards"
key-files:
  created:
    - ui/packages/shell/src/layout/PresenterOverlay.tsx
    - ui/packages/mfe-overview/src/RoiValuePanel.tsx
  modified:
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/layout/HelpPage.tsx
    - ui/packages/mfe-overview/src/OverviewView.tsx
    - ui/packages/shell/src/__tests__/DemoModeAndScenario.test.tsx
    - ui/packages/shell/src/__tests__/HelpPage.test.tsx
    - ui/packages/mfe-overview/src/OverviewView.test.tsx
decisions:
  - "Added /how-it-works route in AppRouter.tsx and sectionFromPathname() in HelpPage.tsx so PresenterOverlay step 6 lands directly on the interactive architecture diagram."
  - "Used existing Design System Badge tones (ok, warn, neutral) and Button variants (primary, secondary) with zero new npm dependencies."
metrics:
  duration: "~10m"
  completed: "2026-12-13"
status: complete
---

# Phase 40 Plan 02: Presenter Mode, How-It-Works Diagram, and Truthful ROI Panel Summary

**Implemented PresenterOverlay guided demo overlay (`U19-04`), live-status "How it works" architecture diagram (`U19-06`), and truthful `RoiValuePanel` (`U19-07`) with zero fabricated live metrics.**

## What Was Built

1. **Task 1 — `PresenterOverlay.tsx` (`5c4c91b`):**
   - Created `ui/packages/shell/src/layout/PresenterOverlay.tsx` using StyleX and `useNavigate()` from `'react-router'`.
   - Renders a floating, non-blocking bottom-right card (`data-testid="presenter-overlay"`) only when `dataMode === 'demo' && presenterMode === true`.
   - Includes audience selector pills (`NOC`, `SRE`, `Executive`, `Security`), step-specific talking points (`scenarioStep` `0..5`), next-step hints, `"Jump to ..."` navigation, `"Next step"` / `"Restart"` progression, and a Close button.
   - Mounted `<PresenterOverlay />` in `ui/packages/shell/src/layout/AppShell.tsx` and added `/how-it-works` route in `ui/packages/shell/src/router/AppRouter.tsx`.

2. **Task 2 — `"How it works"` Architecture Diagram in `HelpPage.tsx` (`098b7e5`):**
   - Added a 4-stage interactive architecture diagram (`Collection` -> `Ingestion Gateway` -> `Storage & Stream` -> `Deterministic RCA & Air-Gapped AI`) to `HelpPage.tsx` (`activeSection === 'status'`, reachable via `/help/status`, `/status`, and `/how-it-works`).
   - Bound each stage's status pill (`healthy`, `degraded`, `unavailable`) to `GET /api/v1/workspace-status` (`statusData.components`) in live mode, or displays a `"Demo sample"` badge when `dataMode === 'demo'`.
   - Clicking any stage updates the inspection detail panel with bound live component probes.

3. **Task 3 — `RoiValuePanel.tsx` & `OverviewView.tsx` (`15e59b1`):**
   - Created `ui/packages/mfe-overview/src/RoiValuePanel.tsx` displaying **Alerts grouped**, **Time to find cause**, and **Servers covered**.
   - Enforced the truthfulness rule: returns `null` in `live` mode when `activeHosts === 0 && alertsTotal === 0`, and displays a `"Demo sample"` badge when `dataMode === 'demo'`.
   - Mounted `<RoiValuePanel />` in `ui/packages/mfe-overview/src/OverviewView.tsx`.

## Verification Output

### `npm --prefix ui run lint`
```text
> hummingbird-ui@0.2.0 lint
> tsc --noEmit && node scripts/lint-i18n-content.mjs

i18n content lint passed (C:\Users\abhim\code_playground\Hummingbird\ui\packages\shell\src\i18n\en.json).
```

### `npm --prefix ui test -- --run --maxWorkers=4`
```text
 Test Files  34 passed (34)
      Tests  250 passed (250)
   Start at  15:57:37
   Duration  31.80s (tests 54%, environment 26%, import 19%, transform 1%, setup 1%, worker 1%)
```

## Deviations from Plan

- Added `/how-it-works` route to `ui/packages/shell/src/router/AppRouter.tsx` and matched `/how-it-works` in `HelpPage.tsx` `sectionFromPathname()` so PresenterOverlay step 6 navigates directly to the `"How it works"` diagram instead of hitting the fallback `*` redirect.

## Self-Check: PASSED

- Created files exist on disk (`PresenterOverlay.tsx`, `RoiValuePanel.tsx`).
- Commits `5c4c91b`, `098b7e5`, and `15e59b1` exist on `main`.
- `npm --prefix ui run lint` and `npm --prefix ui test -- --run --maxWorkers=4` passed after final edits.
