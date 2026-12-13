---
phase: 39-quality-testing-and-measurement
plan: 01
subsystem: testing
tags: [vitest, playwright, ci, e2e, u18]
status: complete
key-files:
  modified:
    - ui/packages/shell/src/SignInModal.test.tsx
    - .github/workflows/ci.yml
  created:
    - e2e/journeys.spec.ts
commits:
  - b50f272
  - b2bb406
  - dfa0680
---

# Phase 39 Plan 01: Quality, Testing and Measurement Summary

**Fixed 5 pre-existing `SignInModal.test.tsx` failures (`U18-10`), wired `e2e/truth.spec.ts` into `.github/workflows/ci.yml` (`U18-02`), and added `e2e/journeys.spec.ts` covering all 6 core user journeys (`U18-01`).**

## Tasks Completed

1. **Task 1 (`b50f272`): Fix 5 pre-existing `SignInModal.test.tsx` failures**
   - Updated `ui/packages/shell/src/SignInModal.test.tsx` to select the single `Workspace authentication menu` button via `screen.getByRole('button', { name: /Workspace authentication menu/i })` and click the `Profile` menuitem to open the `Workspace Authentication` dialog.
2. **Task 2 (`b2bb406`): Wire `e2e/truth.spec.ts` into `.github/workflows/ci.yml`**
   - Added `NODE_PATH=./node_modules npx playwright test ../e2e/truth.spec.ts` alongside `a11y.spec.ts` in the `ui` job of `.github/workflows/ci.yml`.
3. **Task 3 (`dfa0680`): Create `e2e/journeys.spec.ts` for 6 core user journeys**
   - Created `e2e/journeys.spec.ts` with `page.route('**/api/v1/**', ...)` mocks covering:
     1. First login -> add first server -> see it online
     2. Create alert rule from template with notification channel + test
     3. Problem appears -> open detail -> see RCA cause/evidence -> acknowledge/resolve
     4. Create dashboard + export
     5. Configure integration + test connection and see items
     6. Invite user + assign role and verify role limits + wallboard open/exit

## Verification Output

- `npm --prefix ui test -- --run --maxWorkers=4`:
  - `Test Files  33 passed (33)`
  - `Tests  244 passed (244)` (24.12s)
- `npm --prefix ui run build`:
  - `tsc -b && vite build` -> `1409 modules transformed`, `built in 7.65s`
- `Push-Location ui; $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test ../e2e/journeys.spec.ts ../e2e/truth.spec.ts; ...`:
  - `8 passed (16.4s)` (6/6 in `e2e/journeys.spec.ts`, 2/2 in `e2e/truth.spec.ts`)

## Self-Check: PASSED
