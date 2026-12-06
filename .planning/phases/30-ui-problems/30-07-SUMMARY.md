---
phase: 30-ui-problems
plan: 07
subsystem: e2e
tags: [playwright, e2e, problems, incidents, rca, a11y, pytest, ruff, vitest]
requires:
  - 30-05
  - 30-06
provides:
  - "e2e/problems-u9.spec.ts (Playwright E2E suite for U9-01..U9-10 + air-gap + dark/light screenshots)"
affects:
  - e2e
key-files:
  created:
    - e2e/problems-u9.spec.ts
  modified: []
decisions:
  - "Used assertLocalUrl request listener in e2e/problems-u9.spec.ts matching e2e/alerts-u8.spec.ts to verify air-gap compliance alongside zero pageerror and zero console error assertions."
  - "Captured dark and light #/problems screenshots plus dark #/problems/:id screenshot to gitignored ai-workspace/screenshots/u9/."
requirements: [U9-01, U9-02, U9-03, U9-04, U9-05, U9-06, U9-07, U9-08, U9-09, U9-10]
status: complete
commits: 1
plan_head_before: 3c013f5f2180c63d9d6f4e2e7fa26a085094d991
plan_head_after: c915c54b180fb48faaf1ea665a13fb2e8828a03f
completed: 2026-12-07
---

# Phase 30 Plan 07: Phase 30 E2E & Full Regression Verification Summary

**Created `e2e/problems-u9.spec.ts` covering `U9-01..U9-10` (list KPIs, noise reduction banner, 8-column `DataTable`, saved views, bulk acknowledge, sandbox-gated empty state, 7-section detail view, evidence-gated Plain-English summary, `AI-16` feedback, `@mention` comments, `DIFF-02` ticketing, `U9-10` export, air-gap URL checks, and dark/light screenshots) and verified all backend, UI, and Playwright regression suites pass.**

## Tasks Completed

1. **Task 1: Create `e2e/problems-u9.spec.ts` covering `U9-01..U9-10` and dark/light screenshots**
   - Commit: `c915c54` (`test(30-07): add Playwright E2E coverage for Phase 30 Problems U9-01..U9-10`)
   - Verified `#/problems` honest KPIs (`Open`, `Critical`, `Acknowledged`, `Resolved (24h)` with `MTTR 14m` and zero sparklines), noise reduction proof banner (`20 alerts grouped into 2 problems (90% fewer notifications)`), 8-column `DataTable`, saved views, bulk acknowledge (`POST /api/v1/incidents/bulk-acknowledge`), and dark/light screenshots (`ai-workspace/screenshots/u9/problems-list-dark.png`, `problems-list-light.png`).
   - Verified `#/problems/inc-u9-1` all 7 sections (`What happened`, `Likely cause`, `Affected`, `Timeline`, `Related alerts`, `Similar past problems`, `Suggested next steps`), Plain-English summary toggle (`Generated from the evidence below`), expandable evidence (`Show details` / `Hide details`) + `AI-16` `"This was wrong"` feedback, `@mention` comments, `DIFF-02` ticket creation/approval (`INC00999`), and `problem-detail-dark.png`.
   - Verified `#/problems/inc-u9-2` resolved `Post-incident summary` + `Export Markdown`, `Export JSON`, `Export Text` buttons (`U9-10`).
   - Verified empty-state `sandbox_mode: false` hides `"Simulate a problem"` (`T-30-13`) and `sandbox_mode: true` shows `"Simulate a problem"` (`U9-09`).
   - Verified zero external network requests (`assertLocalUrl`), zero `pageerror`, and zero `console.error`.

2. **Task 2: Run full Phase 30 backend, UI, and E2E regression suite**
   - Executed `pytest`, `ruff`, `tsc --noEmit`, `vitest`, `vite build`, and Playwright (`problems-u9.spec.ts`, `truth.spec.ts`, `navigation.spec.ts`, `a11y.spec.ts`) — all passed with exit code `0`.

## Verification & Exact Command Outputs

1. **Backend `pytest` & `ruff`:**
   ```powershell
   api\.venv\Scripts\python.exe -m pytest api\tests\test_incidents_u9.py api\tests\test_alerts.py -v ; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } ; api\.venv\Scripts\ruff.exe check api\app\routers\incidents.py api\app\routers\alerts.py api\app\routers\rca.py api\app\config.py api\app\main.py api\tests\test_incidents_u9.py
   ```
   Output:
   ```text
   35 passed, 5 warnings in 5.23s
   All checks passed!
   ```
   Exit code: `0`

2. **UI Lint, Vitest, and Build:**
   ```powershell
   npm --prefix ui run lint ; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } ; npm --prefix ui test -- packages/mfe-incidents ; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } ; npm --prefix ui run build
   ```
   Output:
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit

   > hummingbird-ui@0.2.0 test
   > vitest run packages/mfe-incidents

    ✓ packages/mfe-incidents/src/IncidentListView.test.tsx (6 tests) 1114ms
    ✓ packages/mfe-incidents/src/ProblemDetailView.test.tsx (5 tests) 1268ms

    Test Files  2 passed (2)
         Tests  11 passed (11)

   > hummingbird-ui@0.2.0 build
   > tsc -b && vite build

   vite v8.4.1 building client environment for production...
   transforming...
   ✓ 1356 modules transformed.
   ✓ built in 11.31s
   ```
   Exit code: `0`

3. **Playwright E2E Suite (`problems-u9.spec.ts`, `truth.spec.ts`, `navigation.spec.ts`, `a11y.spec.ts`):**
   ```powershell
   Push-Location ui ; $env:NODE_PATH = (Resolve-Path node_modules).Path ; npx playwright test problems-u9.spec.ts truth.spec.ts navigation.spec.ts a11y.spec.ts ; Pop-Location
   ```
   Output:
   ```text
   Running 29 tests using 2 workers
   ...
     29 passed (53.4s)
   ```
   Exit code: `0`

## Deviations from Plan

- Note: `e2e/fixtures.ts` referenced in the dispatch prompt does not exist in `e2e/`; `e2e/alerts-u8.spec.ts` was used as the `assertLocalUrl` reference alongside `e2e/truth.spec.ts`.

## Self-Check: PASSED

- `e2e/problems-u9.spec.ts`: FOUND
- `ai-workspace/screenshots/u9/problems-list-dark.png`, `problems-list-light.png`, `problem-detail-dark.png`: FOUND
- Commit `c915c54`: FOUND in `HEAD`
