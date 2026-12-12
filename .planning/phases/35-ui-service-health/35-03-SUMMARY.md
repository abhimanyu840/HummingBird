---
phase: 35
plan: 03
subsystem: ui
tags: [mfe-service-health, stylex, echarts, slo, services, react-router]
requires:
  - phase: 35-01
    provides: FastAPI /api/v1/services, /api/v1/slos, /api/v1/capacity/forecasts, /api/v1/changes, and /api/v1/services/executive-summary endpoints
provides:
  - "@hummingbird/mfe-service-health workspace package with Vite and TypeScript path aliases"
  - "Typed serviceHealthApi.ts client with sanitizeCsvCell formula-injection mitigation"
  - "5-tab ServiceHealthSlosView shell synced with ?tab=services|slos|capacity|changes|executive"
  - "ServicesTab (U14-01) with real health, SLO compliance, open problems, and role-gated CRUD"
  - "SlosTab (U14-02, DIFF-03) and ECharts SloBurnChart with honest 'No data yet' states"
affects: [35-04, 35-05]
tech-stack:
  added: []
  patterns:
    - "Workspace MFE package mirroring @hummingbird/mfe-dashboards with zero new npm dependencies"
    - "Exclusive 'react-router' imports (zero 'react-router-dom')"
key-files:
  created:
    - ui/packages/mfe-service-health/package.json
    - ui/packages/mfe-service-health/src/index.ts
    - ui/packages/mfe-service-health/src/serviceHealthApi.ts
    - ui/packages/mfe-service-health/src/ServiceHealthSlosView.tsx
    - ui/packages/mfe-service-health/src/tabs/ServicesTab.tsx
    - ui/packages/mfe-service-health/src/tabs/SlosTab.tsx
    - ui/packages/mfe-service-health/src/charts/SloBurnChart.tsx
  modified:
    - ui/vite.config.ts
    - ui/tsconfig.base.json
decisions:
  - "Used existing @hummingbird/design-system primitives (PageHeader, Card, Drawer, Modal, StatusPill, ErrorPanel, TableRegion, EmptyState) and echarts ^6.1.0 with zero new npm packages."
  - "Created minimal placeholder ServicesTab and SlosTab in Task 1 so the tracer shell typechecked cleanly before full implementation in Tasks 2 and 3."
metrics:
  tasks: 3
  commits: 3
  plan_head_before: b21e0e2
  plan_head_after: b29f718
status: complete
completed: 2026-12-13
---

# Phase 35 Plan 03: Service Health & SLOs MFE Core Summary

**Scaffolded `@hummingbird/mfe-service-health` with Vite/TypeScript aliases, typed FastAPI client, 5-tab `ServiceHealthSlosView` shell, `ServicesTab` (U14-01), `SlosTab` (U14-02, DIFF-03), and ECharts `SloBurnChart` using zero new npm packages.**

## Tasks & Commits

1. **Task 1 — Scaffold `@hummingbird/mfe-service-health`, aliases, API client, and 5-tab shell** (`9defd36`)
   - Created `ui/packages/mfe-service-health/package.json`, `src/index.ts`, `src/serviceHealthApi.ts` (including `sanitizeCsvCell`), and `src/ServiceHealthSlosView.tsx` (5 ARIA tabs synced via `useSearchParams` from `'react-router'`).
   - Registered `@hummingbird/mfe-service-health` in `ui/vite.config.ts` and `ui/tsconfig.base.json`.
2. **Task 2 — Implement `ServicesTab` (U14-01)** (`17ff700`)
   - Implemented `ui/packages/mfe-service-health/src/tabs/ServicesTab.tsx` with search filter, health `StatusPill`, tier `Badge`, SLO compliance (`"No SLOs"` / `"No data"` / real `%`), open problems count, owner, loading skeleton, `ErrorPanel`, empty state, and role-gated (`admin` | `operator`) Create/Edit/Delete drawer and modal.
3. **Task 3 — Implement `SlosTab` (U14-02, DIFF-03) and `SloBurnChart`** (`b29f718`)
   - Implemented `ui/packages/mfe-service-health/src/charts/SloBurnChart.tsx` using `echarts` (`^6.1.0`) with ResizeObserver/dispose cleanup, plain-text tooltips, burn-rate thresholds (`<=1x`, `>2x`, `>=6x`), and honest `"No data yet"` fallback when `observed_pct` is null.
   - Implemented `ui/packages/mfe-service-health/src/tabs/SlosTab.tsx` with service filter, SLO evaluation cards, and role-gated Create/Edit/Delete SLO drawer.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added minimal placeholder `ServicesTab.tsx` / `SlosTab.tsx` in Task 1**
- **Found during:** Task 1
- **Issue:** `ServiceHealthSlosView.tsx` imports `ServicesTab` and `SlosTab` directly, so `tsc --noEmit` in Task 1 required those files to exist before Tasks 2 and 3.
- **Fix:** Created minimal valid placeholder components in Task 1 and replaced them with the full implementations in Tasks 2 and 3.
- **Commit:** `9defd36`

**2. [Rule 1 - Bug] Fixed `CardListSkeleton` prop name in `SlosTab.tsx`**
- **Found during:** Task 3 verification (`npm --prefix ui run lint`)
- **Issue:** `CardListSkeleton` expects `cards={4}` rather than `count={4}`.
- **Fix:** Updated `SlosTab.tsx` to pass `cards={4}`.
- **Commit:** `b29f718`

## Verification

- `npm --prefix ui run lint` (`tsc --noEmit`): exited with code 0 (zero TypeScript errors across all workspaces).
- `Get-ChildItem -Recurse -File ui\packages\mfe-service-health | Select-String -Pattern "react-router-dom"`: `OK: 0 react-router-dom references`.

## Self-Check: PASSED

- All 7 created files and 2 modified files verified on disk.
- All 3 task commits (`9defd36`, `17ff700`, `b29f718`) verified in `git log`.
