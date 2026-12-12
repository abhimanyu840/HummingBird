---
phase: 36-help-guidance-and-support
plan: 03
subsystem: ui
tags: [react, redux-toolkit, stylex, command-palette, keyboard-shortcuts, contextual-help]
requires:
  - phase: 36-02
    provides: HELP_TOPIC_TO_SECTION mapping and /help/guides?section=<slug> deep-linking
provides:
  - All 12 HelpTopicId views wired to InContextHelpDrawer with SVG diagrams and /help/guides?section=<slug> deep-links
  - CommandPalette with subtitle display, keyboard hints footer, live entities (hosts, problems, alert rules), quick actions, and tenant-scoped localStorage recents
  - KeyboardShortcutsModal ('?') and 800ms 'g-*' navigation chords guarded against form inputs
affects: [ui-shell, design-system, mfe-metrics, mfe-dashboards, mfe-service-health]
tech-stack:
  added: []
  patterns:
    - "Tenant-scoped localStorage recent commands with shape validation and internal path allowlisting (T-36-05)"
    - "Global keydown chord state machine with 800ms timeout and input/textarea/select/isContentEditable guard (T-36-06)"
key-files:
  created:
    - ui/packages/shell/src/components/KeyboardShortcutsModal.tsx
  modified:
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/components/InContextHelpDrawer.tsx
    - ui/packages/mfe-metrics/src/MetricsView.tsx
    - ui/packages/mfe-dashboards/src/DashboardsView.tsx
    - ui/packages/mfe-dashboards/src/ReportsView.tsx
    - ui/packages/mfe-service-health/src/ServiceHealthSlosView.tsx
    - ui/packages/design-system/src/primitives/CommandPalette.tsx
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx
key-decisions:
  - "Prefixed recent command IDs with 'recent:' in CommandPalette to guarantee unique React keys while preserving raw IDs for action/route dispatch and persistence."
  - "Used root ui/tsconfig.json via `npm --prefix ui run lint` (`tsc --noEmit`) since `ui/packages/shell/tsconfig.json` does not exist."
requirements-completed: [U15-02, U15-03, U15-04]
status: complete
actuals:
  tasks: 3
  commits: 2
  plan_head_before: c4b5ff2
  plan_head_after: 55f2b1e
completed: 2026-12-12
---

# Phase 36 Plan 03: Contextual Help Deep-Links, Command Palette Entities & Keyboard Shortcuts Summary

**Wired `InContextHelpDrawer` deep-links across all 12 MFE views (`U15-02`), upgraded `CommandPalette` with live hosts/problems/alert rules, quick actions, recents, and keyboard hints (`U15-03`), and added `KeyboardShortcutsModal` (`?`) + `g-*` navigation chords (`U15-04`).**

## Accomplishments

- **Task 1 (`5d45e1d`) — Contextual Help Deep-Links (`U15-02`):**
  - Extended `HelpTopicId` in `ui/packages/shell/src/store/uiShellSlice.ts` with `'metrics' | 'dashboards' | 'reports' | 'slos'`.
  - Added inline SVG diagrams in `ui/packages/shell/src/components/InContextHelpDrawer.tsx` for `'metrics'`, `'dashboards'`, `'reports'`, and `'slos'`, and updated the "Open full guide" link to navigate to `/help/guides?section=${HELP_TOPIC_TO_SECTION[topic]}` (`href="#/help/guides?section=..."`).
  - Wired `onInContextHelpClick={() => dispatch(openHelpDrawer(...))}` on `<PageHeader>` in `MetricsView.tsx` (`'metrics'`), `DashboardsView.tsx` (detail & directory views, `'dashboards'`), `ReportsView.tsx` (`'reports'`), and `ServiceHealthSlosView.tsx` (`'slos'`).
- **Tasks 2 & 3 (`55f2b1e`) — CommandPalette Upgrade, `?` Shortcuts Modal & `g-*` Chords (`U15-03`, `U15-04`):**
  - Added optional `subtitle?: string` on `CommandItem` (included in search filtering and rendered beneath `label`) and a keyboard hints footer (`↑↓ Navigate · ↵ Select · Esc Close`) in `ui/packages/design-system/src/primitives/CommandPalette.tsx`.
  - Created `ui/packages/shell/src/components/KeyboardShortcutsModal.tsx` using `Modal` from `@hummingbird/design-system` documenting Global shortcuts (`Ctrl/Cmd + K`, `?`, `Esc`) and Go-to navigation chords (`g h`, `g s`, `g p`, `g a`, `g m`, `g l`, `g d`, `g o`, `g ?`).
  - Updated `ui/packages/shell/src/layout/AppShell.tsx` to:
    - Lazily fetch up to 25 hosts (`GET /api/v1/hosts?limit=25`), 25 problems (`GET /api/v1/incidents?limit=25`), and 25 alert rules (`GET /api/v1/alerts/rules?limit=25`) via `Promise.allSettled` with `AbortController` when `commandPaletteOpen && token && dataMode === 'live'`.
    - Add role-gated quick actions (`Create alert rule`, `Add server` for `operator`/`admin`), `Keyboard shortcuts`, `System status`, and `g-*` shortcut hints on primary nav items.
    - Persist up to 5 recent commands per tenant in `localStorage` (`hummingbird.recentCommands.<activeTenantId>`) with shape and internal-ID validation (`T-36-05`).
    - Handle `?` and `800ms` `g-*` navigation chords globally while ignoring modifier keys and `INPUT`/`TEXTAREA`/`SELECT`/`isContentEditable` targets (`T-36-06`).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated existing `OnboardingAndTour.test.tsx` assertion for deep-linked guide URL**
- **Found during:** Verification (`npm --prefix ui test`)
- **Issue:** `OnboardingAndTour.test.tsx:121` asserted `href="#/help/guides"` which changed to `href="#/help/guides?section=getting-started"` after wiring `HELP_TOPIC_TO_SECTION` deep-linking.
- **Fix:** Updated `OnboardingAndTour.test.tsx` to test all 12 `HelpTopicId`s, assert `#/help/guides?section=getting-started`, and added a unit test for `KeyboardShortcutsModal`.
- **Files modified:** `ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx`
- **Commit:** `55f2b1e`

**2. [Rule 3 - Blocking] Used root `ui/tsconfig.json` for `tsc --noEmit`**
- **Found during:** Verification
- **Issue:** `ui/packages/shell/tsconfig.json` does not exist; TypeScript project references live at `ui/tsconfig.json`.
- **Fix:** Ran `npm --prefix ui run lint` (`tsc --noEmit` against `ui/tsconfig.json`) and `npm --prefix ui run build` (`tsc -b && vite build`).

## Verification

- `npm --prefix ui run lint` (`tsc --noEmit`):
  - Exited with code `0` (zero TypeScript errors across all workspaces).
- `npm --prefix ui run build` (`tsc -b && vite build`):
  - `✓ 1398 modules transformed.`
  - `✓ built in 12.33s`
- `npm --prefix ui test` (`vitest run`):
  - `Test Files  31 passed (31)`
  - `Tests  215 passed (215)`
  - `Duration  17.08s`

## Self-Check: PASSED

- All 10 modified/created source and test files verified present on disk and committed in `5d45e1d` and `55f2b1e`.
- Pre-existing dirty/untracked files (`.planning/STATE.md`, `.planning/state.json`, `docs/onboarding.md`, `scripts/start-all.ps1`, `test-results/`) left untouched.
