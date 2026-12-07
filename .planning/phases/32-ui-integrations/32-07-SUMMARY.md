---
phase: 32
plan: 07
subsystem: ui/mfe-connections
tags: [integrations, vitest, playwright, e2e, f29-8tabs, 5-step-wizard, a11y, truth]
dependency_graph:
  requires:
    - 32-06
  provides:
    - phase-32-unit-and-e2e-verification
  affects:
    - ui/packages/mfe-connections/src/ConnectionsHub.test.tsx
    - ui/packages/mfe-connections/src/Wizards.test.tsx
    - ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx
    - e2e/onboarding.spec.ts
tech-stack:
  added: []
  patterns:
    - "5-step ConnectionSetupWizard Vitest & Playwright coverage (Choose -> Details -> Test -> Data Preview -> Schedule & Save)"
    - "F-29 8-tab Integrations unit coverage (U11-01..U11-10)"
key-files:
  created:
    - .planning/phases/32-ui-integrations/32-07-SUMMARY.md
  modified:
    - ui/packages/mfe-connections/src/Wizards.test.tsx
    - ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx
    - ui/packages/mfe-connections/src/ConnectionsHub.test.tsx
    - e2e/onboarding.spec.ts
decisions:
  - "Preserved all existing security/XSS/abort-epoch/SecretRef tests in ConnectionsHub.test.tsx while updating tab selectors to the F-29 8-tab labels and adding 5 new U11-01..U11-10 tests."
metrics:
  duration: ~10m
  completed_date: "2026-12-07"
  status: complete
  commits: 3
  plan_head_before: 353f03c7eafc2dbc6bbdc7cabf313f8391e0929d
  plan_head_after: 784dc38301f071a3626c15f94f481e4f4e60ba70
actuals:
  tasks: 3
  commits: 3
---

# Phase 32 Plan 07: Unit Tests, E2E & Phase 32 Verification Gate Summary

Updated `Wizards.test.tsx`, `SummaryAndTruth.test.tsx`, `ConnectionsHub.test.tsx`, and `e2e/onboarding.spec.ts` to cover all Phase 32 (`U11-01`..`U11-10`) behaviors and verified green backend, UI lint, Vitest, Vite build, and Playwright E2E gates.

## Tasks Completed

| Task | Name | Commit | Key Files |
|---|---|---|---|
| 1 | Update `Wizards.test.tsx` and `SummaryAndTruth.test.tsx` for 5-step wizard and 8 F-29 tabs | `46c21c5` | `ui/packages/mfe-connections/src/Wizards.test.tsx`, `ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx` |
| 2 | Update `ConnectionsHub.test.tsx` for `U11-01`..`U11-10` coverage | `7b90b1d` | `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx` |
| 3 | Update `e2e/onboarding.spec.ts` and run full Phase 32 verification gate | `784dc38` | `e2e/onboarding.spec.ts` |

## Verification Results

### 1. Backend Tests (`pytest`)
Command:
```powershell
api\.venv\Scripts\python.exe -m pytest api\tests\test_connections.py api\tests\test_telemetry_profiles.py -q
```
Output:
- `19 passed, 3 warnings in 12.83s` (exit code `0`)

### 2. Backend Lint (`ruff`)
Command:
```powershell
api\.venv\Scripts\ruff.exe check api\app\routers\connections.py api\tests\test_connections.py
```
Output:
- `All checks passed!` (exit code `0`)

### 3. UI Typecheck (`npm --prefix ui run lint`)
Command:
```powershell
npm --prefix ui run lint
```
Output:
- `tsc --noEmit` exited with code `0` (0 TypeScript errors)

### 4. UI Unit Tests (`vitest`)
Command:
```powershell
npm --prefix ui test -- --run packages/mfe-connections/ packages/shell/src/__tests__/SummaryAndTruth.test.tsx
```
Output:
- `Test Files  4 passed (4)` — `validation.test.ts` (7), `Wizards.test.tsx` (3), `SummaryAndTruth.test.tsx` (4), `ConnectionsHub.test.tsx` (12)
- `Tests  26 passed (26)` in `7.98s` (exit code `0`)

### 5. UI Production Build (`npm --prefix ui run build`)
Command:
```powershell
npm --prefix ui run build
```
Output:
- `tsc -b && vite build` — `✓ 1367 modules transformed.`, `✓ built in 9.38s` (exit code `0`)

### 6. Playwright E2E Suite
Command:
```powershell
Set-Location ui ; $env:NODE_PATH = (Resolve-Path node_modules).Path ; npx playwright test ../e2e/onboarding.spec.ts ../e2e/navigation.spec.ts ../e2e/a11y.spec.ts ../e2e/truth.spec.ts ; Set-Location ..
```
Output:
- `31 passed (53.4s)` across `e2e/a11y.spec.ts` (23), `e2e/navigation.spec.ts` (2), `e2e/onboarding.spec.ts` (4, including `externalRequests` === `[]` air-gap check), and `e2e/truth.spec.ts` (2) (exit code `0`)

### 7. Scope Guard (`ui/packages/mfe-admin`)
- `git diff 353f03c..HEAD -- ui/packages/mfe-admin` returned empty (0 changes).

## Deviations from Plan

None — plan executed as written.

## Self-Check: PASSED

- `ui/packages/mfe-connections/src/Wizards.test.tsx`: FOUND
- `ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx`: FOUND
- `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx`: FOUND
- `e2e/onboarding.spec.ts`: FOUND
- `.planning/phases/32-ui-integrations/32-07-SUMMARY.md`: FOUND
- Commits `46c21c5`, `7b90b1d`, `784dc38`: FOUND in `git log` (ancestors of `HEAD`)
