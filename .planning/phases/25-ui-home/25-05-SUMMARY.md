---
phase: 25-ui-home
plan: 05
subsystem: ui
tags: [vitest, playwright, e2e, visual-regression, a11y, testing]
requires:
  - phase: 25-03
    provides: HealthSummaryStrip, NeedsAttentionCard, RecentChangesCard, DataFreshnessCard, CompactFleetMap, SetupChecklistCard
  - phase: 25-04
    provides: OverviewView U4 Home integration, Customize Home personalization, EmptyWorkspaceHero
provides:
  - Unit and component tests for U4-01..U4-10 in HomeSections.test.tsx
  - Updated OverviewView.test.tsx and SummaryAndTruth.test.tsx aligned with U4 Home labels and collapsible DataFreshnessCard / SetupChecklistCard
  - Updated Playwright specs (truth.spec.ts, onboarding.spec.ts) and visual snapshots passing all 46 E2E/visual/a11y checks
affects: []
tech-stack:
  added: []
  patterns:
    - "HomeSections.test.tsx covers all 10 U4 requirements (ranking, Acknowledge, 403/empty audit logs, Setup X/6 collapse, CompactFleetMap gating, localStorage personalization, EmptyWorkspaceHero)"
    - "Playwright truth.spec.ts and onboarding.spec.ts use exact label/region scoping to avoid strict-mode collisions across Home cards and sidebar nav"
key-files:
  created:
    - ui/packages/mfe-overview/src/HomeSections.test.tsx
    - .planning/phases/25-ui-home/25-05-SUMMARY.md
  modified:
    - ui/packages/mfe-overview/src/OverviewView.test.tsx
    - ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx
    - e2e/truth.spec.ts
    - e2e/onboarding.spec.ts
    - e2e/visual.spec.ts-snapshots/login-dark-chromium-win32.png
    - e2e/visual.spec.ts-snapshots/login-light-chromium-win32.png
key-decisions:
  - "No git commit executed per caller instruction; changes remain staged/unstaged in working tree."
metrics:
  duration: ~11m
  completed_date: 2026-12-06
status: complete
---

# Phase 25 Plan 05: Home Unit, Integration & E2E Verification Summary

Added `HomeSections.test.tsx` covering `U4-01..U4-10`, updated `OverviewView.test.tsx`, `SummaryAndTruth.test.tsx`, `e2e/truth.spec.ts`, and `e2e/onboarding.spec.ts` for the U4 Home layout, and verified `tsc`, Vitest (136/136), Vite build, and Playwright (46/46) all pass with zero external network requests.

## Tasks Completed

1. **Task 1 — Unit & integration tests (`HomeSections.test.tsx`, `OverviewView.test.tsx`, `SummaryAndTruth.test.tsx`)**
   - Created `ui/packages/mfe-overview/src/HomeSections.test.tsx` (8 tests) verifying:
     - `U4-01`: `HealthSummaryStrip` renders 4 clickable cards (`Servers & devices`, `Open problems`, `Alerts firing`, `Data flowing`) with real counts and zero non-icon sparkline SVGs.
     - `U4-02`: `rankAttentionItems` ranks critical incident > offline host > warning incident > stale host > degraded source > expiring token; `NeedsAttentionCard` shows relative + ISO `title` timestamp and triggers `onAcknowledge`.
     - `U4-03`: `RecentChangesCard` handles `ok`, `forbidden` (403), and `empty` states honestly.
     - `U4-04`: `SetupChecklistCard` collapses to `"Setup 4/6"` chip when `completedCount >= 4` and expands via `"Expand checklist"`.
     - `U4-05`, `U4-06`, `U4-09`: `OverviewView` omits fake Service Health / SLO rows and 3D `Fleet Cluster Twin`; `CompactFleetMap` returns `null` at 0 hosts and renders 2D summary when `activeHosts > 0`; `"Customize Home"` toggles sections and persists to `localStorage` (`hummingbird.homeSections.default`).
     - `U4-07`: `DataFreshnessCard` shows `"Data flowing"` and expands per-source breakdown on click.
     - `U4-10`: Empty live workspace renders `empty-workspace-hero` with `"Add your first server"` and `"Explore with sample data"`.
   - Updated `ui/packages/mfe-overview/src/OverviewView.test.tsx` (7 tests) to preserve the initial single `GET /api/v1/overview` assertion, assert U4-01 KPI labels, expand `DataFreshnessCard` (`Per-source breakdown`) and `SetupChecklistCard` (`Setup 6/6` -> `Expand checklist`), and verify `CompactFleetMap` + demo-mode `Acknowledge`.
   - Updated `ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx` (4 tests) to assert `3 / 5`, `Yes`, expand `DataFreshnessCard` for `ClickHouse Live`, and re-render for `FreshnessBadge` stale-timer verification.

2. **Task 2 — Playwright E2E & visual specs (`e2e/truth.spec.ts`, `e2e/onboarding.spec.ts`, `e2e/visual.spec.ts`)**
   - Updated `e2e/truth.spec.ts` KPI assertions to `Servers & devices` (`3 / 5`), `Open problems` (`2`), `Alerts firing` (`3`), and `Data flowing` (`Yes`) with `{ exact: true }`, and scoped sidebar navigation clicks to `getByRole('navigation', { name: 'Primary sections' })` and `getByText('truth-host-01', { exact: true })`.
   - Updated `e2e/onboarding.spec.ts` to verify `empty-workspace-hero` and scope `SetupChecklistCard` assertions to the `Workspace setup checklist` region.
   - Regenerated `e2e/visual.spec.ts-snapshots/login-dark-chromium-win32.png` and `login-light-chromium-win32.png` via `npx playwright test visual.spec.ts --update-snapshots` (`overview-dark` and `overview-light` already matched).

3. **Task 3 — Verification Commands & Observed Results**
   - `Push-Location ui; npm run lint; npm test; npm run build; Pop-Location` → exit code `0` (`tsc --noEmit` clean; Vitest `23 passed (23)`, `136 passed (136)`; Vite production build `built in 7.17s`).
   - `Push-Location ui; $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test truth.spec.ts onboarding.spec.ts visual.spec.ts navigation.spec.ts auth.spec.ts a11y.spec.ts theme.spec.ts; Pop-Location` → exit code `0` (`46 passed (1.1m)`).

## Deviations from Plan

- **Snapshot updates in `visual.spec.ts`**: `overview-dark` and `overview-light` already passed; `login-dark` and `login-light` snapshots were out of date from prior login changes and were updated via `npx playwright test visual.spec.ts --update-snapshots`.
- **No git commit**: Skipped `git commit` / `git push` per caller instruction.

## Self-Check: PASSED

- All created and modified files verified on disk via `git status --short`.
- All unit, lint, build, and Playwright checks ran after final edits and exited `0`.
