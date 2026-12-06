---
phase: 22-ui-product-story-navigation-language
plan: 02
subsystem: ui-shell
tags: [ia, navigation, rbac, header, router, i18n, brand]
status: complete
requires:
  - 22-01
provides:
  - Task-oriented role-filtered sidebar navigation (max 9 items for viewer)
  - Simplified header (conditional workspace switcher, search, notifications bell, help link, profile theme toggle)
  - AppRouter primary U1 routes, Report/Help/Admin sub-routes, RoleGuard, and legacy hash redirects
  - ReportViews (DashboardsView, ReportsView, ServiceHealthSlosView)
  - Dynamic document.title and BRAND_CONFIG favicon
  - Plain-language LoginPage copy
affects:
  - ui/packages/shell
tech-stack:
  added: []
  patterns:
    - Role-filtered navigation sections via useI18n()
    - Route-level RoleGuard rendering ErrorPanel (causeClass="permission")
    - Dynamic document.title synchronized with location.pathname
key-files:
  created:
    - ui/packages/shell/src/layout/ReportViews.tsx
  modified:
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/layout/AppShell.stylex.ts
    - ui/packages/shell/src/layout/LoginPage.tsx
    - ui/packages/shell/src/i18n/en.json
    - ui/index.html
decisions:
  - Added login.unifiedTelemetrySub, login.rcaTitle, and login.rcaSub keys to ui/packages/shell/src/i18n/en.json so LoginPage plain-language copy resolves from the central dictionary.
  - Preserved data-testid="nav-badge-incidents" and data-testid="nav-badge-alerts" on Problems and Alert Rules nav items for U0 truth test compatibility.
metrics:
  tasks: 3
  completed: "2026-12-06"
---

# Phase 22 Plan 02: IA, Role-Based Navigation, Header Simplification & Routing Summary

Implemented the Section 3.1 task-oriented Information Architecture, role-filtered sidebar, simplified header, Report/Help/Admin routing with legacy redirects, dynamic browser title/favicon, and plain-language `LoginPage` copy in `@hummingbird/shell`.

## Tasks Completed

1. **Task 1: `uiShellSlice.ts`, `ReportViews.tsx`, `AppRouter.tsx`, and `@hummingbird/shell` exports**
   - Expanded `MfeRoute` and `routeFromHash` in `ui/packages/shell/src/store/uiShellSlice.ts` to support all U1 primary routes (`/home`, `/servers`, `/service-map`, `/metrics`, `/logs`, `/problems`, `/alert-rules`, `/dashboards`, `/reports`, `/slos`, `/integrations`, `/admin/*`, `/help/*`) and legacy routes, defaulting unknown/empty routes to `'home'`.
   - Created `ui/packages/shell/src/layout/ReportViews.tsx` exporting `DashboardsView`, `ReportsView`, and `ServiceHealthSlosView` with `PageHeader`, `Card`, and honest `EmptyState` messages.
   - Updated `ui/packages/shell/src/router/AppRouter.tsx` to mount all primary, Report, Help, and Admin sub-routes, wrap `/integrations` and `/admin/*` in `RoleGuard` (`ErrorPanel` with `causeClass: 'permission'`), and redirect legacy routes (`/overview` -> `/home`, `/hosts` -> `/servers`, `/topology` -> `/service-map`, `/incidents` -> `/problems`, `/alerts` -> `/alert-rules`, `/connections` -> `/integrations`, `/admin` -> `/admin/users`).
   - Verified `ui/packages/shell/src/index.ts` already exports `HelpPage`, `BRAND_CONFIG`, `t`, `useI18n`, and `enDictionary`.

2. **Task 2: `AppShell.tsx`, `AppShell.stylex.ts`, and `ui/index.html`**
   - Replaced `NAV_ITEMS` / `NAV_SECTIONS` in `ui/packages/shell/src/layout/AppShell.tsx` with task-oriented groups (`Home` at top; `Monitor`: `Servers & Devices`, `Service Map`, `Metrics`, `Logs`; `Respond`: `Problems`, `Alert Rules`; `Report`: `Dashboards & Reports`, `Service Health (SLOs)`; `Connect`: `Add Data / Integrations`; `Admin`: `Users & Access`, `Data & Privacy`, `Audit Log`, `Settings & License`; footer: `Help`).
   - Filtered `NAV_ITEMS` and `commandItems` by `auth.role` (`viewer` sees 9 top-level items; `operator` adds `Connect`; `auditor` adds `Audit Log`; `admin` sees all).
   - Preserved `data-testid="nav-badge-incidents"` and `data-testid="nav-badge-alerts"`.
   - Simplified the top header: workspace switcher shown only when `tenants.length > 1`, kept Search (`Ctrl+K`), added Notifications bell `PopoverMenu`, added Help link, removed standalone Theme toggle and NOC Wallboard buttons from the header, and moved theme switching into the Profile `PopoverMenu`.
   - Added dynamic `document.title` (`{PageName} · {ProductName}`) and `<link rel="icon">` fallback from `BRAND_CONFIG.faviconDataUri`; updated `ui/index.html` fallback title to `Home · Hummingbird`.

3. **Task 3: `LoginPage.tsx` plain-language copy**
   - Added `login.unifiedTelemetrySub`, `login.rcaTitle`, and `login.rcaSub` to `ui/packages/shell/src/i18n/en.json`.
   - Updated `ui/packages/shell/src/layout/LoginPage.tsx` to use `BRAND_CONFIG.tagline` and `useI18n()` for plain-language descriptions without altering any authentication or LDAP logic.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing Critical Functionality] Added missing `login.*` keys to `ui/packages/shell/src/i18n/en.json`**
- **Found during:** Task 3
- **Issue:** `en.json` did not yet contain `login.unifiedTelemetrySub`, `login.rcaTitle`, or `login.rcaSub`, which would have caused `t()` to render raw key paths on `LoginPage`.
- **Fix:** Added the `login` dictionary section to `ui/packages/shell/src/i18n/en.json`.
- **Files modified:** `ui/packages/shell/src/i18n/en.json`

## Verification

- `Push-Location ui; npm run lint; npx tsc --noEmit; npm run build; Pop-Location` — **PASSED** (exit code 0; `tsc --noEmit`, `tsc -b`, and `vite build` transformed 1328 modules cleanly).
- Note: Git commit was intentionally skipped per orchestrator instructions (Wave 2 atomic commit handled by orchestrator).

## Self-Check: PASSED
- `ui/packages/shell/src/layout/ReportViews.tsx` — FOUND
- `ui/packages/shell/src/store/uiShellSlice.ts` — FOUND
- `ui/packages/shell/src/router/AppRouter.tsx` — FOUND
- `ui/packages/shell/src/layout/AppShell.tsx` — FOUND
- `ui/packages/shell/src/layout/AppShell.stylex.ts` — FOUND
- `ui/packages/shell/src/layout/LoginPage.tsx` — FOUND
- `ui/packages/shell/src/i18n/en.json` — FOUND
- `ui/index.html` — FOUND
