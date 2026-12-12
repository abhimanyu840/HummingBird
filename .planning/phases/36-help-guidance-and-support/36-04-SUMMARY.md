---
phase: 36-help-guidance-and-support
plan: 04
subsystem: ui
tags: [accessibility, vitest, playwright, e2e, tooltips, keyboard-shortcuts, command-palette]
requires:
  - phase: 36-01
    provides: Workspace status API and Help Center foundation
  - phase: 36-03
    provides: Contextual help deep-links, CommandPalette upgrade, and '?' shortcuts modal
provides:
  - Icon-only button aria-label + title tooltip parity across AppShell, PopoverMenu, and PageHeader (U15-08)
  - Expanded Vitest coverage for 12 contextual help topics, '?' shortcuts modal, 'g s' chord, CommandPalette recents, and icon-only button accessibility
  - Playwright E2E suite e2e/help-support-u15.spec.ts verifying U15-01..U15-08 end-to-end
affects: [phase-36-verification]
tech-stack:
  added: []
  patterns: [icon-only-button-aria-and-title-parity, playwright-offline-airgap-assertions]
key-files:
  created:
    - e2e/help-support-u15.spec.ts
  modified:
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/design-system/src/primitives/Popover.tsx
    - ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx
    - ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx
key-decisions:
  - "Added title={triggerAriaLabel} on PopoverMenu trigger button in Popover.tsx so icon-only PopoverMenu triggers (such as the header notifications bell in AppShell.tsx) satisfy both aria-label and title tooltip requirements."
patterns-established:
  - "Playwright E2E tests in e2e/ run from ui/ with NODE_PATH=ui/node_modules so @playwright/test resolves cleanly."
requirements-completed: [U15-08, U15-01, U15-02, U15-03, U15-04, U15-05, U15-06, U15-07]
status: complete
completed: 2026-12-12
---

# Phase 36 Plan 04: Tooltips, Unit Tests, and E2E Verification Summary

**Audited icon-only button `aria-label` + `title` tooltips across shell/design-system controls, expanded Vitest unit/integration coverage for contextual help and keyboard navigation, and added `e2e/help-support-u15.spec.ts` passing all 31 Playwright E2E tests.**

## Performance

- **Tasks:** 3
- **Files modified:** 4 modified, 1 created

## Accomplishments

- **Task 1 (`2d7983b`):** Audited `PageHeader.tsx` (already had `aria-label` and `title` on `?` button), `AppShell.tsx` (added `title` to sidebar collapse/expand button and mobile menu button), and `Popover.tsx` (added `title={triggerAriaLabel}` to `PopoverMenu` trigger button so the notifications bell icon button has both `aria-label` and `title`).
- **Task 2 (`e72dba3`):** Expanded `OnboardingAndTour.test.tsx` to assert `/help/guides?section=<slug>` deep-links for all 12 contextual help topics (`home`, `hosts`, `problems`, `alerts`, `logs`, `topology`, `connections`, `admin`, `metrics`, `dashboards`, `reports`, `slos`), and expanded `NavigationAndI18n.test.tsx` to verify `<= 9` viewer nav links, `?` shortcuts modal (including ignoring `?` inside `<input>`), `g` -> `s` chord navigation, `Ctrl+K` CommandPalette quick actions + `Recent` persistence, and `aria-label` + `title` on all icon-only buttons in `AppShell`.
- **Task 3 (`559855b`):** Created `e2e/help-support-u15.spec.ts` covering `U15-01..U15-08` and ran the Phase 36 verification gate.

## Task Commits

1. `2d7983b` — `fix(36-04): add missing title tooltips on icon-only shell controls` (`ui/packages/shell/src/layout/AppShell.tsx`, `ui/packages/design-system/src/primitives/Popover.tsx`)
2. `e72dba3` — `test(36-04): expand Vitest coverage for help deep-links, shortcuts, palette, and icon a11y` (`ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx`, `ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx`)
3. `559855b` — `test(36-04): add Playwright E2E suite for Phase 36 U15-01..U15-08` (`e2e/help-support-u15.spec.ts`)

## Deviations from Plan

- **Additional file modified (`Popover.tsx`):** `AppShell.tsx` renders the header notifications bell via `<PopoverMenu triggerAriaLabel={...} triggerLabel={<Icon name="bell" />} />`. Added `title={triggerAriaLabel}` in `ui/packages/design-system/src/primitives/Popover.tsx` so the notifications icon-only button also has a `title` tooltip.
- **Verification environment notes:**
  - `tests/api/pytest/test_rbac_matrix_api.py` requires a live FastAPI server on `http://127.0.0.1:8000` (48 failed with `ConnectError: [WinError 10061]` because no backend server was running). `api/tests/test_workspace_status_u15.py` passed (`8 passed`).
  - `api/app/routers/workspace_status.py` and `ui/packages/shell/tsconfig.json` do not exist at those exact paths (`tsc -b` runs via `npm --prefix ui run build` using `ui/tsconfig.json`).

## Verification Output

- **Pytest (`api/tests/test_workspace_status_u15.py`):**
  `8 passed, 2 warnings in 2.12s`
- **Pytest (`tests/api/pytest/test_rbac_matrix_api.py`):**
  `48 failed` (`httpcore.ConnectError: [WinError 10061]` — no live API server running on `127.0.0.1:8000`)
- **Ruff (`api/tests/test_workspace_status_u15.py`):**
  `All checks passed!`
- **Vitest (`HelpPage.test.tsx`, `OnboardingAndTour.test.tsx`, `NavigationAndI18n.test.tsx`):**
  `Test Files  3 passed (3)` / `Tests  25 passed (25)`
- **Full UI Vitest (`npm --prefix ui test`):**
  Exited `0` (all suites passed)
- **TypeScript + Vite build (`npm --prefix ui run build`):**
  `tsc -b && vite build` — `✓ 1398 modules transformed.` / `✓ built in 7.11s`
- **Playwright E2E (`e2e/help-support-u15.spec.ts`, `e2e/navigation.spec.ts`, `e2e/truth.spec.ts`, `e2e/a11y.spec.ts`):**
  `31 passed (39.5s)`

## Self-Check: PASSED

- All created/modified files exist on disk and are committed (`2d7983b`, `e72dba3`, `559855b`).
