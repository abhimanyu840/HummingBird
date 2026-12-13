---
phase: 40-pitch-kit-and-demo-mode
plan: 01
subsystem: ui-shell
tags: [demo-mode, scenario-engine, evaluation-workspace, i18n, redux]
requires: []
provides:
  - Deterministic 6-stage "Checkout is slow" scenario state in uiShellSlice.ts
  - Permanent Demo Banner with Play/Pause/Step/Reset/Presenter/Exit Demo controls in AppShell.tsx
  - "Try with sample data" evaluation workspace CTA in LoginPage.tsx
  - Admin opt-in Demo Mode toggle and 1-click Reset in DataPrivacySection.tsx
affects: [ui/packages/shell, ui/packages/mfe-admin]
tech-stack:
  added: []
  patterns: [Redux Toolkit slice state, StyleX, react-router useNavigate, en/es i18n parity]
key-files:
  created:
    - ui/packages/shell/src/__tests__/DemoModeAndScenario.test.tsx
  modified:
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/index.ts
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/i18n/es.json
    - ui/packages/shell/src/layout/LoginPage.tsx
    - ui/packages/mfe-admin/src/sections/DataPrivacySection.tsx
decisions:
  - Kept loadStoredDataMode() defaulting to 'live' and cleared scenarioPlaying, presenterMode, and evalWorkspaceActive when switching back to 'live'.
  - Re-exported new scenario/presenter/evaluation actions and types from @hummingbird/shell index.ts so MFEs (e.g., mfe-admin) can import them cleanly.
metrics:
  tasks: 3
  commits: 3
  plan_head_before: 1f02398890b1675e0897f3e7ded1edd3cc5ebc91
  plan_head_after: c4c3b12
  completed_date: 2026-12-13
status: complete
---

# Phase 40 Plan 01: Opt-in Demo Mode, Scripted Scenario & Evaluation Workspace Summary

Unified opt-in Demo Mode (`U19-01`), added the deterministic 6-stage `"Checkout is slow"` scenario controller (`U19-02`), and wired the isolated `"Try with sample data"` evaluation workspace (`U19-05`) with 1-click reset.

## What Was Built

1. **Deterministic Scenario & Evaluation Workspace State (`ui/packages/shell/src/store/uiShellSlice.ts`, `ui/packages/shell/src/index.ts`):**
   - Extended `UiShellState` with `scenarioPlaying`, `scenarioStep` (`0..5`), `scenarioElapsedSec` (`0..600`), `evalWorkspaceActive`, `presenterMode`, and `presenterAudience` (`'noc' | 'sre' | 'executive' | 'security'`).
   - Added and exported `setScenarioPlaying`, `stepScenario`, `resetDemoWorkspace`, `enterEvaluationWorkspace`, `setPresenterMode`, and `setPresenterAudience` (plus `ScenarioStep` and `PresenterAudience` types).
   - Preserved `loadStoredDataMode()` defaulting to `'live'`.

2. **Demo Banner Controls & i18n Parity (`ui/packages/shell/src/layout/AppShell.tsx`, `en.json`, `es.json`):**
   - Updated `onboarding.demoBanner.text` to `"DEMO DATA, not your production environment"` (and Spanish `"DATOS DE DEMO, no es su entorno de producción"`), and added `play`, `pause`, `step`, `reset`, `presenter`, `stepLabel`, and `evalWorkspaceCta` keys in both `en.json` and `es.json`.
   - Added a 5-second deterministic interval in `AppShell.tsx` when `dataMode === 'demo' && scenarioPlaying` that advances `scenarioStep` and stops at step 5.
   - Added Play/Pause, Step, Reset, Presenter, and Exit Demo controls inside `data-testid="demo-data-banner"`.

3. **Evaluation Workspace Entry & Admin Reset (`ui/packages/shell/src/layout/LoginPage.tsx`, `ui/packages/mfe-admin/src/sections/DataPrivacySection.tsx`):**
   - Added `"Try with sample data"` (`data-testid="try-sample-data-btn"`) on `LoginPage.tsx` dispatching `enterEvaluationWorkspace()` and navigating to `/`.
   - Added the `Demo & Evaluation Workspace` card in `DataPrivacySection.tsx` with an explicit opt-in Demo Mode toggle (`setDataMode`) and 1-click `"Reset sample workspace"` button (`resetDemoWorkspace()`).

## Commits

- `d9e7888` — `feat(40-01): add deterministic scenario and evaluation workspace state to uiShellSlice`
- `e071aa9` — `feat(40-01): wire demo banner scenario controls and i18n parity in AppShell`
- `c4c3b12` — `feat(40-01): add Try with sample data CTA and admin demo/reset controls`

## Verification Output

```text
> hummingbird-ui@0.2.0 lint
> tsc --noEmit && node scripts/lint-i18n-content.mjs

i18n content lint passed (C:\Users\abhim\code_playground\Hummingbird\ui\packages\shell\src\i18n\en.json).

> hummingbird-ui@0.2.0 test
> vitest run --run --maxWorkers=4

 Test Files  34 passed (34)
      Tests  247 passed (247)
   Start at  15:50:43
   Duration  24.56s
```

## Deviations from Plan

- `ui/packages/shell/tsconfig.json` does not exist in this monorepo (`ui/tsconfig.json` is the workspace tsconfig), so `npx tsc --noEmit` was run from `ui/` (via `npm --prefix ui run lint`).
- Added `ui/packages/shell/src/__tests__/DemoModeAndScenario.test.tsx` (3 tests) to verify the new slice actions, `AppShell` demo banner controls, and `LoginPage` evaluation workspace CTA.

## Self-Check: PASSED
