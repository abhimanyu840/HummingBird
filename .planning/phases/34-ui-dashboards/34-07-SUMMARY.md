---
phase: 34-ui-dashboards
plan: 07
subsystem: ui-shell
tags: [react, stylex, react-router, saved-views, kiosk, accessibility, u13]
requires:
  - phase: 34-ui-dashboards
    provides: "savedViewsSlice (fetchSavedViews, selectPinnedNavViews), buildSavedViewUrl, U13 i18n keys, and routeFromHash dashboard route matching from 34-02"
provides:
  - "Separate <nav aria-label='Pinned views'> sidebar landmark in AppShell (hidden when empty or rail collapsed)"
  - "URL-driven chrome-free kiosk shell mode (<main data-testid='kiosk-main'>) for /kiosk/dashboards/* and ?kiosk=1"
  - "resolvePageTitle() handling for /dashboards/*, /kiosk/dashboards/*, /servers/*, and /problems/*"
  - "Shell unit tests in SavedViewsAndKiosk.test.tsx covering U13-04 and U13-07"
affects: [34-08]
tech-stack:
  added: []
  patterns:
    - "Separate ARIA navigation landmark (<nav aria-label='Pinned views'>) sibling to <nav aria-label='Primary sections'> to preserve viewer <= 9 primary nav invariant"
    - "Chrome-free kiosk shell mode gating all overlays/modals/idle timers and skipping unauthenticated summary/saved-views fetches (T-34-18)"
    - "Wave 3 AppRouter isolation via vi.mock('../router/AppRouter', ...) prior to Wave 4 route wiring"
key-files:
  created:
    - ui/packages/shell/src/__tests__/SavedViewsAndKiosk.test.tsx
  modified:
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/layout/AppShell.stylex.ts
key-decisions:
  - "Rendered <nav aria-label='Pinned views' data-testid='pinned-views-nav'> as a sibling below <nav aria-label='Primary sections'> (and in mobile Drawer) only when !collapsed && pinnedNavViews.length > 0, keeping Primary sections <= 9 viewer links intact."
  - "Gated all shell chrome, modals (SignInModal, IdleTimeoutModal), drawers (mobile Drawer, InContextHelpDrawer), CommandPalette, GuidedTourOverlay, keyboard shortcuts, wallboard rotation, and idle timers when isKioskMode is active."
  - "Skipped fetchSummary() and fetchSavedViews() whenever isKioskMode && !token so unauthenticated NOC wall displays never issue 401 requests against authenticated endpoints."
patterns-established:
  - "Shell-level kiosk isolation activates via /kiosk/dashboards/* or ?kiosk=1 and renders <main data-testid='kiosk-main'><AppRouter /></main>."
requirements-completed: [U13-04, U13-07]
status: complete
metrics:
  duration: ~4m
  completed: 2026-12-12
actuals:
  tokens: 16878
  tasks: 2
  commits: 2
  plan_head_before: 27b62fdab23825506913285bc08dba697c80016c
  plan_head_after: e81de7fa12c9118005f18ebcb79ab3ee73f1fff1
---

# Phase 34 Plan 07: AppShell Pinned Views Landmark and Kiosk Shell Mode Summary

**Separate `<nav aria-label="Pinned views">` sidebar landmark, URL-driven chrome-free kiosk shell mode (`<main data-testid="kiosk-main">`), `/dashboards/*` & `/kiosk/dashboards/*` page titles, and isolated Wave 3 shell tests with zero new npm packages.**

## Performance

- **Duration:** ~4m
- **Completed:** 2026-12-12
- **Tasks:** 2 / 2
- **Files created:** 1 (`SavedViewsAndKiosk.test.tsx`)
- **Files modified:** 2 (`AppShell.tsx`, `AppShell.stylex.ts`)

## Accomplishments

- **Task 1 (`AppShell.tsx`, `AppShell.stylex.ts` — `[HUMAN REVIEW]`):**
  - Updated `resolvePageTitle()` to handle `/dashboards/*`, `/kiosk/dashboards/*` (`Dashboards`), `/servers/*` (`Servers & Devices`), and `/problems/*` (`Problems`) before the exact-path `switch`.
  - Added URL-driven `isKioskMode` detection (`location.pathname.startsWith('/kiosk/dashboards/') || new URLSearchParams(location.search).get('kiosk') === '1'`). When active, `AppShell` renders `<main data-testid="kiosk-main"><AppRouter /></main>` with no sidebar rail, header, wallboard HUD, `SignInModal`, `IdleTimeoutModal`, `CommandPalette`, `Drawer`, `InContextHelpDrawer`, or `GuidedTourOverlay`; disables idle-timeout and wallboard timers; and skips `fetchSummary()` and `fetchSavedViews()` when `!token`.
  - Dispatched `fetchSavedViews()` on `activeTenantId`, `dataMode`, or `token` changes (skipped when `isKioskMode && !token`) and rendered `<nav aria-label="Pinned views" data-testid="pinned-views-nav">` as a sibling below `<nav aria-label="Primary sections">` (in both desktop rail and mobile drawer) only when `!collapsed && pinnedNavViews.length > 0`, with each `<NavLink to={buildSavedViewUrl(view)}>` showing the view name and scope badge (`Servers`, `Logs`, `Problems`, `Metrics`).
  - Added StyleX tokens-backed `pinnedNav` and `pinnedScopeTag` rules to `AppShell.stylex.ts`.
- **Task 2 (`SavedViewsAndKiosk.test.tsx`):**
  - Created isolated Wave 3 shell test suite mocking `../router/AppRouter` to `<div data-testid="mock-router-outlet" />`.
  - Verified empty pinned views omits `<nav aria-label="Pinned views">` while keeping viewer `Primary sections` `<= 9` links.
  - Verified two pinned views (`servers` and `logs`) render inside `<nav aria-label="Pinned views">` with expected `buildSavedViewUrl` query parameters and scope badges while viewer `Primary sections` remains `<= 9` links, and verified rail collapse hides/restores the pinned landmark.
  - Verified both `/dashboards/dash-1?kiosk=1&token=hbk_test` and `/kiosk/dashboards/dash-1?token=hbk_test` render `<main data-testid="kiosk-main">` with `mock-router-outlet`, omit nav/wallboard HUD/dialogs even when `signInModalOpen` and `wallboardActive` are true, skip unauthenticated fetches (`fetchMock` 0 calls), and set `document.title` to `Dashboards · Hummingbird`.
  - Verified `routeFromHash('#/dashboards/abc-123')` and `routeFromHash('#/kiosk/dashboards/abc-123?token=xyz')` both return `'dashboards'`.

## Task Commits

1. **Task 1: Add separate Pinned views nav landmark and chrome-free kiosk shell mode to AppShell.tsx [HUMAN REVIEW]** — `6b11e7b` (`feat(34-07): add separate Pinned views nav landmark and chrome-free kiosk mode in AppShell`)
2. **Task 2: Add SavedViewsAndKiosk.test.tsx verifying pinned nav landmark, viewer <= 9 link count, and kiosk chrome-free mode** — `e81de7f` (`test(34-07): add SavedViewsAndKiosk tests for pinned views nav and kiosk shell mode`)

*(Note: Wave 3 sibling `34-06` and `34-03` summary ran concurrently on `main` and interleaved commits `17ad45f` and `edd595a`; `34-07`'s 2 commits touched strictly the 3 files in `34-07-PLAN.md`.)*

## Verification Outputs

1. **Task 1 lint + `NavigationAndI18n.test.tsx`:**
   ```text
   npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test -- --run packages/shell/src/__tests__/NavigationAndI18n.test.tsx
   -> tsc --noEmit: 0 errors
   -> Test Files  1 passed (1)
   -> Tests  9 passed (9) (exit 0)
   ```
2. **Task 2 lint + full `packages/shell` suite:**
   ```text
   npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test -- --run packages/shell
   -> tsc --noEmit: 0 errors
   -> Test Files  10 passed (10)
   -> Tests  62 passed (62) (exit 0)
   ```

## Security & `[HUMAN REVIEW]` Notes

- **T-34-18 (Information Disclosure — `AppShell.tsx` `isKioskMode`) `[HUMAN REVIEW]`:** Kiosk routes (`/kiosk/dashboards/*` and `?kiosk=1`) omit all workspace chrome (sidebar rail, header, tenant switcher, command palette, wallboard HUD, `SignInModal`, `IdleTimeoutModal`, `InContextHelpDrawer`, `GuidedTourOverlay`) and suppress `fetchSummary()` and `fetchSavedViews()` whenever `isKioskMode && !token`.
- **T-34-SC (Supply Chain):** Zero new npm packages were installed.

## Deviations from Plan

None — plan executed exactly as written. (Note: during Task 2 test authoring, `authSlice` initializes `token` to `DEFAULT_DEV_TOKEN`, so the unauthenticated kiosk test explicitly dispatches `signOut()` to verify `isKioskMode && !token` suppresses all fetches.)

## Known Stubs

None.

## Self-Check: PASSED

- Verified all 3 files in `34-07-PLAN.md` exist on disk (`AppShell.tsx`, `AppShell.stylex.ts`, `SavedViewsAndKiosk.test.tsx`).
- Verified both task commits (`6b11e7b`, `e81de7f`) are ancestors of `HEAD` (`e81de7f`).
- Verified `npm --prefix ui run lint` (0 TypeScript errors) and `npm --prefix ui test -- --run packages/shell` (10 files / 62 tests passed).
