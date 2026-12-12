---
phase: 34-ui-dashboards
plan: 06
subsystem: ui-mfe-dashboards
tags: [react, redux-toolkit, stylex, dashboards, reports, kiosk, u13]
requires:
  - 34-04
provides:
  - "DashboardModals.tsx with CreateDashboardModal (4 templates + team picker), WidgetEditorModal (6 widget types), ShareDashboardModal (visibility + team_id), VersionHistoryDrawer (preview/restore), and copy-once KioskTokensModal"
  - "DashboardsView.tsx with dashboard directory, 4 built-in template cards, interactive 12-col editor/viewer with time range + host/group variables, RBAC gating, and automatic delegation to KioskDashboardView when kiosk=1"
  - "KioskDashboardView.tsx chrome-free read-only NOC wall view authenticating strictly via X-Kiosk-Token header with 30s auto-refresh, UTC clock, and zero leaked data on 401/403"
  - "ReportsView.tsx for 100% offline scheduled PDF/CSV reports (weekly_health, sla_slo, top_problems, capacity) with Run Now, run history table, offline artifact download, and honest SLA copy"
  - "Public @hummingbird/mfe-dashboards barrel (index.ts) and workspace aliases in ui/vite.config.ts and ui/tsconfig.base.json"
affects: [34-08]
tech-stack:
  added: []
  patterns:
    - "Copy-once kiosk token state held strictly in ephemeral modal component state, cleared on close, never persisted to localStorage/sessionStorage (T-34-16)"
    - "KioskDashboardView authenticates exclusively via X-Kiosk-Token HTTP header via fetchKioskDashboard and clears rendered dashboard state on 401/403 (T-34-16)"
    - "UI write controls (Create, Use template, Edit, Duplicate, Delete, Share, Kiosk mint/revoke, Report schedule/run) gated behind role === 'operator' || role === 'admin' backed by server-side RBAC (T-34-17)"
    - "100% offline PDF/CSV scheduled report UI with explicit offline badge, client-side email validation (<= 50 recipients), and zero fabricated 99.98% SLA literals"
key-files:
  created:
    - ui/packages/mfe-dashboards/src/DashboardModals.tsx
    - ui/packages/mfe-dashboards/src/DashboardsView.tsx
    - ui/packages/mfe-dashboards/src/KioskDashboardView.tsx
    - ui/packages/mfe-dashboards/src/ReportsView.tsx
    - ui/packages/mfe-dashboards/src/index.ts
  modified:
    - ui/vite.config.ts
    - ui/tsconfig.base.json
key-decisions:
  - "Kept @hummingbird/mfe-dashboards at zero new npm dependencies and imported React Router hooks exclusively from 'react-router'."
  - "Delegated #/dashboards/:id?kiosk=1 immediately from DashboardsView to KioskDashboardView so both #/dashboards/:id?kiosk=1&token=... and #/kiosk/dashboards/:id?token=... share one strictly read-only X-Kiosk-Token implementation."
  - "Wired @hummingbird/mfe-dashboards alias in ui/vite.config.ts and ui/tsconfig.base.json only after index.ts existed so tsc --noEmit and vite build stayed green throughout."
patterns-established:
  - "All top-level views in @hummingbird/mfe-dashboards handle all 6 UI states (loading, empty, partial, error, stale, populated) and empty {} API mock responses gracefully."
requirements-completed: [U13-01, U13-02, U13-03, U13-05, U13-06, U13-07]
status: complete
metrics:
  duration: ~6m
  completed: 2026-12-12
actuals:
  tokens: 33433
  tasks: 3
  commits: 3
  plan_head_before: 27b62fdab23825506913285bc08dba697c80016c
  plan_head_after: d05a82fae7cbbaf0a67aede59820c5d8cdd369c9
---

# Phase 34 Plan 06: Dashboards, Offline Reports & Kiosk Views Summary

**Assembled the complete top-level user views, modals/drawers, public barrel export, and Vite/TypeScript workspace aliases for `@hummingbird/mfe-dashboards` (`DashboardModals`, `DashboardsView`, `KioskDashboardView`, `ReportsView`, `index.ts`) with zero new npm dependencies.**

## Performance

- **Duration:** ~6m
- **Completed:** 2026-12-12
- **Tasks:** 3 / 3
- **Files created:** 5 (`DashboardModals.tsx`, `DashboardsView.tsx`, `KioskDashboardView.tsx`, `ReportsView.tsx`, `index.ts`)
- **Files modified:** 2 (`ui/vite.config.ts`, `ui/tsconfig.base.json`)

## Accomplishments

- **Task 1 (`DashboardModals.tsx`) [HUMAN REVIEW]:** Implemented all 5 modal/drawer workflows reusing `@hummingbird/design-system` primitives: `CreateDashboardModal` (blank or 4 built-in templates + team picker from `fetchDashboardTeams`), `WidgetEditorModal` (all 6 widget types with safe-Markdown hint and 3..12 x 2..6 grid sizing), `ShareDashboardModal` (Private/Team/Workspace visibility + team selector + shareable `#/dashboards/<id>` link with permission notice), `VersionHistoryDrawer` (immutable snapshots with inline Preview toggle and Restore action), and `KioskTokensModal` (copy-once `role="alert"` banner with `"This token will not be shown again"`, zero `localStorage`/`sessionStorage` persistence, zero hashes rendered, and per-token Revoke).
- **Task 2 (`DashboardsView.tsx`, `KioskDashboardView.tsx`) [HUMAN REVIEW]:** Built the Dashboards directory (4 built-in template cards with 1-click `"Use template"`, search/visibility filters, dashboard cards with `Open`/`Duplicate`/`Delete`, `<TechnicalDetails>` limits section, and all 6 UI states), interactive detail/editor mode (time range `15m..7d`, dynamic Host & Group variables, `Edit layout`/`Save changes`/`Add widget`/`Duplicate`/`Share`/`Version history`/`Kiosk / NOC link`/`Open fullscreen preview`, `<DashboardGridCanvas />` wired to theme and live data), and chrome-free `KioskDashboardView` (delegated when `kiosk=1`, authenticating strictly via `X-Kiosk-Token` header, 30s auto-refresh with Pause/Refresh HUD + live UTC clock + `FreshnessBadge`, and clear 401/403 `<ErrorPanel>` states with zero leaked data).
- **Task 3 (`ReportsView.tsx`, `index.ts`, `ui/vite.config.ts`, `ui/tsconfig.base.json`):** Built the scheduled offline PDF/CSV reports UI (`weekly_health`, `sla_slo`, `top_problems`, `capacity`; cadence + UTC cron; email validation capped at 50 recipients; honest `SLA / SLO` note referencing Service Health Phase U14 with zero fabricated `99.98%` values; `"Run now"`, expandable Run History table, and authenticated offline artifact download), exported the public `@hummingbird/mfe-dashboards` barrel in `index.ts`, and registered `@hummingbird/mfe-dashboards` in `ui/vite.config.ts` and `ui/tsconfig.base.json`.

## Task Commits

1. **Task 1: Create DashboardModals.tsx** — `edd595a` (`feat(34-06): create DashboardModals for templates, widgets, sharing, versions, and kiosk tokens`)
2. **Task 2: Build DashboardsView.tsx and KioskDashboardView.tsx** — `1e7b690` (`feat(34-06): add DashboardsView and read-only KioskDashboardView`)
3. **Task 3: Build ReportsView.tsx, index.ts, and wire workspace aliases** — `d05a82f` (`feat(34-06): add ReportsView, mfe-dashboards barrel export, and workspace aliases`)

*(Note: Wave 3 plan `34-07` ran concurrently on `main` and interleaved commits between `edd595a` and `1e7b690`; `34-06`'s 3 commits touched strictly the 7 files in `34-06-PLAN.md`.)*

## Verification Outputs

1. **Task 1 lint (`npm --prefix ui run lint`):**
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit
   (exit 0)
   ```
2. **Task 2 lint (`npm --prefix ui run lint`):**
   - Initial run caught `CardListSkeleton` prop name (`count` -> `cards`) in `DashboardsView.tsx:1146`; fixed inline and re-ran:
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit
   (exit 0)
   ```
3. **Task 3 lint (`npm --prefix ui run lint`), production build (`npm --prefix ui run build`), and static alias / SLA checks:**
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit
   (exit 0)

   > hummingbird-ui@0.2.0 build
   > tsc -b && vite build
   ✓ 1375 modules transformed.
   ✓ built in 9.10s
   MFE_DASHBOARDS_ALIAS_OK
   NO_FABRICATED_SLA_IN_34_06_OK
   (exit 0)
   ```
   *(Note: A repo-wide scan of `ui/packages/mfe-dashboards/src/` found `99.98%` only inside a comment in `34-04`'s `dashboardsApi.ts:1055` (`// Never fabricates synthetic SLA percentages (e.g. 99.98%).`); `dashboardsApi.ts` is outside `34-06`'s file scope and was left untouched. All 5 new `34-06` source files have zero `99.98%` literals.)*

## Security & `[HUMAN REVIEW]` Notes

- **`[HUMAN REVIEW]` T-34-16 (`ui/packages/mfe-dashboards/src/DashboardModals.tsx` & `KioskDashboardView.tsx`):**
  - `KioskTokensModal` holds newly minted raw `hbk_` kiosk tokens strictly in ephemeral React state (`newlyMinted`), displays a `role="alert"` copy-once banner warning `"This token will not be shown again"`, clears `newlyMinted` in `useEffect` whenever the modal closes, never renders token hashes, and never writes tokens to `localStorage` or `sessionStorage`.
  - `KioskDashboardView` reads the kiosk token exclusively from the hash query parameter in memory, passes it strictly via the `X-Kiosk-Token` header through `fetchKioskDashboard`, never sends Bearer session credentials, and clears `dashboard` and `liveData` state on `401`/`403` so zero dashboard data leaks.
- **`[HUMAN REVIEW]` T-34-17 (`ui/packages/mfe-dashboards/src/DashboardsView.tsx`, `ReportsView.tsx`, `DashboardModals.tsx`):**
  - All write controls (New dashboard, Use template, Edit layout, Add/Edit/Remove widget, Duplicate, Delete, Share visibility, Restore version, Mint/Revoke kiosk token, New/Edit/Pause/Delete/Run scheduled report) are gated behind `role === 'operator' || role === 'admin'` (plus `activeDashboard.can_edit !== false` for dashboard mutations), backed by authoritative backend RBAC.
  - `ShareDashboardModal` submits explicit `team_id: string | null` from `GET /api/v1/dashboards/teams` when `visibility === 'team'` and warns that shareable links require viewer permission.
- **T-34-SC (Supply Chain):** Zero new npm packages installed.

## Deviations from Plan

None — plan executed exactly as written (one inline TypeScript prop fix `CardListSkeleton` `count` -> `cards` during Task 2 verification).

## Known Stubs

None.

## Self-Check: PASSED

- Verified all 7 files in `34-06-PLAN.md` exist on disk (`FILES_OK=7`, `CHARS=133734`, `EST_TOKENS=33433`).
- Verified all 3 task commits (`edd595a`, `1e7b690`, `d05a82f`) are ancestors of `HEAD` (`d05a82fae7cbbaf0a67aede59820c5d8cdd369c9`).
- Verified `npm --prefix ui run lint` (0 errors), `npm --prefix ui run build` (`tsc -b && vite build`, 1375 modules built in 9.10s), `MFE_DASHBOARDS_ALIAS_OK`, and `NO_FABRICATED_SLA_IN_34_06_OK`.
