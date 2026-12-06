---
phase: 29
plan: 06
subsystem: ui-alerts
tags: [mfe-alerts, vitest, playwright, e2e, u8, testing]
requires:
  - 29-05
provides:
  - "Vitest + RTL suite in ui/packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx covering U8-01..U8-10"
  - "Playwright E2E suite in e2e/alerts-u8.spec.ts verifying #/alert-rules flows and air-gap compliance"
affects: []
tech-stack:
  added: []
  patterns:
    - "Dropdown (role='combobox' + role='listbox' option click) testing helper for @hummingbird/design-system Select"
    - "Playwright assertLocalUrl air-gap guard + zero console/pageerror checks on #/alert-rules"
key-files:
  created:
    - ui/packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx
    - e2e/alerts-u8.spec.ts
  modified: []
decisions:
  - "Tested @hummingbird/design-system Select controls via role='combobox' + listbox option clicks (since Select wraps Dropdown)."
  - "Used exact: true on 'Delivered' status pill assertion in e2e/alerts-u8.spec.ts to avoid strict-mode collision with the 'Test notification delivered' toast."
metrics:
  duration: ~7m
  completed_date: 2026-12-07
  status: complete
  commits: 2
  plan_head_before: 704bc0c4102a46566666b1745fe61259dfacd8a6
  plan_head_after: 54ba3967c86d85d4917426d9ac626677ac8b4a21
---

# Phase 29 Plan 06: U8 Alert Rules Test & E2E Verification Summary

Closed the Wave 0 test gap for `mfe-alerts` with `ui/packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx` (6 Vitest + RTL tests covering `U8-01`..`U8-07`, `U8-09`, and `U8-10`) and added Playwright E2E coverage in `e2e/alerts-u8.spec.ts`, verifying all backend, frontend, and E2E suites pass with zero errors.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Create AlertRuleBuilderView.test.tsx covering U8-01..U8-10 | `d394307` | `ui/packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx` |
| 2 | Add e2e/alerts-u8.spec.ts and run full backend, frontend, and Playwright verification | `54ba396` | `e2e/alerts-u8.spec.ts`, `ui/packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx` |

## Verification Outputs

Ran in Windows PowerShell:

1. `api\.venv\Scripts\python.exe -m pytest api\tests\test_alerts.py -v`:
   ```text
   ======================= 28 passed, 4 warnings in 3.99s ========================
   ```
   Exit code: `0`.

2. `api\.venv\Scripts\ruff.exe check api\app\routers\alerts.py api\app\evaluator.py api\tests\test_alerts.py`:
   ```text
   All checks passed!
   ```
   Exit code: `0`.

3. `npm --prefix ui run lint`:
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit
   ```
   Exit code: `0`.

4. `npm --prefix ui test -- packages/mfe-alerts`:
   ```text
   ✓ packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx (6 tests) 1380ms
   Test Files  1 passed (1)
        Tests  6 passed (6)
   ```
   Exit code: `0`.

5. `npm --prefix ui run build`:
   ```text
   > hummingbird-ui@0.2.0 build
   > tsc -b && vite build
   ✓ 1355 modules transformed.
   ✓ built in 8.82s
   ```
   Exit code: `0`.

6. `Push-Location ui; try { $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test ../e2e/alerts-u8.spec.ts ../e2e/truth.spec.ts ../e2e/navigation.spec.ts ../e2e/a11y.spec.ts } finally { Pop-Location }`:
   ```text
   Running 28 tests using 2 workers
   ...
     28 passed (50.0s)
   ```
   Exit code: `0`.

## Deviations from Plan

None - plan executed as written.

## Self-Check: PASSED

- `ui/packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx`: FOUND
- `e2e/alerts-u8.spec.ts`: FOUND
- Commit `d394307`: FOUND
- Commit `54ba396`: FOUND
