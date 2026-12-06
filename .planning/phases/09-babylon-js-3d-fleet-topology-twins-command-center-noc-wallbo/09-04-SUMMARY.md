---
phase: 09-babylon-js-3d-fleet-topology-twins-command-center-noc-wallbo
plan: 04
subsystem: ui-shell
tags: [react, react-router, redux, stylex, noc-wallboard, command-center]
status: complete
requires:
  - phase: 09-02
    provides: "@hummingbird/mfe-overview (OverviewView) and uiShellSlice NOC Wallboard state"
  - phase: 09-03
    provides: "3D Service Topology Twin on #/topology"
provides:
  - "Lazy #/overview Command Center route in AppRouter.tsx"
  - "Chrome-free NOC Wallboard auto-rotate HUD (/overview -> /topology -> /incidents -> /metrics) in AppShell.tsx"
  - "Unit tests for #/overview and NOC Wallboard in AppShell.test.tsx"
affects: [09-05]
tech-stack:
  added: []
  patterns:
    - "Longhand-only StyleX rules with tokens.* for wallboard HUD and full-bleed wallboardMain"
    - "Escape key + visible Exit Wallboard HUD button preventing UI trap (T-09-07)"
    - "Appending action:toggle-wallboard at end of commandItems to preserve NAV_ITEMS indices"
key-files:
  created: []
  modified:
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/layout/AppShell.stylex.ts
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/AppShell.test.tsx
key-decisions:
  - "Asserted wallboard route transitions in AppShell.test.tsx via wallboard-hud badge text (driven by location.pathname) rather than uiShell.route, since existing routeFromHash in uiShellSlice.ts only strips leading #/."
  - "Kept <Route path='*' element={<Navigate to='/metrics' replace />} /> untouched to preserve Phase 7/10/11 E2E route assertions."
requirements: [SAAS-03a, SAAS-03c]
commits: 2
plan_head_before: 78db7f98a7de5e2cbdb6fb068d1407e5129dd934
plan_head_after: a25a546aaba02fb7bd85d978d0e458421a2737b5
metrics:
  duration: 4m
  completed: 2026-12-06
---

# Phase 09 Plan 04: Lazy #/overview Route & NOC Wallboard HUD Summary

**Mounted `#/overview` lazily to `OverviewView` in `AppRouter.tsx` and implemented chrome-free NOC Wallboard auto-rotate mode (`/overview` -> `/topology` -> `/incidents` -> `/metrics`) with `15s`/`30s`/`60s` intervals, Pause/Resume, `Next`, `Escape` exit, and `action:toggle-wallboard` in `AppShell.tsx`.**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-06T07:37:45Z
- **Completed:** 2026-12-06T07:41:40Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments

- **Task 1 (`d950864`):** Added lazy `OverviewView` import from `@hummingbird/mfe-overview` in `ui/packages/shell/src/router/AppRouter.tsx`, replaced the `/overview` redirect with `<Suspense fallback={<CardListSkeleton cards={4} label="Loading command center" />}><OverviewView /></Suspense>`, and preserved `<Route path="*" element={<Navigate to="/metrics" replace />} />`.
- **Task 2 (`a25a546`):**
  - Added longhand StyleX styles (`wallboardToggleBtn`, `wallboardMain`, `wallboardHud`, `wallboardHudBadge`, `wallboardHudBtn`, `wallboardHudBtnActive`) using `tokens.*` in `ui/packages/shell/src/layout/AppShell.stylex.ts`.
  - Updated `ui/packages/shell/src/layout/AppShell.tsx` with `WALLBOARD_ROUTES` auto-rotation (`15s`/`30s`/`60s`), chrome-free `<main>` rendering when `wallboardActive` is true, floating `data-testid="wallboard-hud"` with Pause/Resume, interval selector, `Next`, and `Exit Wallboard (Esc)`, global `Escape` handler, header `NOC Wallboard` button, and `action:toggle-wallboard` appended at the end of `commandItems`.
  - Extended `ui/packages/shell/src/AppShell.test.tsx` with full `/api/v1/overview` mock response and 4 new tests covering `#/overview` lazy rendering, Wallboard chrome hiding + HUD, fake-timer auto-rotation + Pause/Resume + `15s` interval, and `Escape` / button exit.

## Task Commits

1. **Task 1: Mount lazy #/overview Command Center route in AppRouter.tsx** - `d950864` (`feat(ui): mount lazy #/overview Command Center route in AppRouter`)
2. **Task 2: Implement NOC Wallboard chrome-free auto-rotate HUD in AppShell and extend AppShell.test.tsx** - `a25a546` (`feat(ui): implement NOC Wallboard chrome-free auto-rotate HUD in AppShell`)

## Verification Results

- `npm --prefix ui run lint` (`tsc --noEmit`): **exit 0**
- `npm --prefix ui test -- --run packages/shell`: **exit 0** (`Test Files 2 passed (2)`, `Tests 16 passed (16)`: `SignInModal.test.tsx` 4/4, `AppShell.test.tsx` 12/12)

## Deviations from Plan

None - plan executed as written.

## Known Stubs

None.

## Self-Check: PASSED

- All 4 modified files exist on disk (`AppRouter.tsx`, `AppShell.stylex.ts`, `AppShell.tsx`, `AppShell.test.tsx`).
- Both task commits (`d950864`, `a25a546`) are ancestors of `HEAD` (`a25a546`).
- `npm --prefix ui run lint` and `npm --prefix ui test -- --run packages/shell` both passed after the final edit.
