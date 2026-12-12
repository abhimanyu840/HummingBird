---
phase: 34-ui-dashboards
plan: 02
subsystem: ui-shell
tags: [react, redux-toolkit, i18n, saved-views, routing, u13]
requires: []
provides:
  - "U13 i18n copy keys (dashboards.*, reports.*, savedViews.*, kiosk.*) in @hummingbird/shell"
  - "Unified savedViewsApi client (CRUD, buildSavedViewUrl, tenant-scoped localStorage fallback)"
  - "Redux Toolkit savedViewsSlice registered in shell rootReducer with memoized selectors"
  - "routeFromHash() support for /dashboards/* and /kiosk/dashboards/* sub-routes"
affects: [34-04, 34-05, 34-06]
tech-stack:
  added: []
  patterns:
    - "Static path allowlist + URLSearchParams encoding in buildSavedViewUrl() (T-34-06)"
    - "Tenant-scoped localStorage fallback key hb.savedViews.<tenantId> with reset on tenant switch (T-34-05)"
    - "Defensive Array.isArray normalization on API responses for empty-object test mocks"
key-files:
  created:
    - ui/packages/shell/src/api/savedViewsApi.ts
    - ui/packages/shell/src/store/savedViewsSlice.ts
  modified:
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/store/store.ts
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/index.ts
key-decisions:
  - "Kept all savedViewsApi fallback persistence strictly keyed by activeTenantId (hb.savedViews.<tenantId>) and cleared state on setActiveTenantId/setDataMode to prevent cross-tenant leakage."
  - "Normalized both { saved_view } and direct SavedViewItem API responses plus empty {} responses to [] so existing mocked shell and Axe tests never crash."
  - "Preserved zero new npm packages and left AppShell.tsx, AppRouter.tsx, ui/vite.config.ts, and ui/tsconfig.base.json untouched for Wave 2/3 plans."
patterns-established:
  - "Cross-MFE saved views use @hummingbird/shell savedViewsSlice (fetchSavedViews, createSavedView, togglePinSavedView, removeSavedView) and buildSavedViewUrl()."
requirements-completed: [U13-01, U13-04, U13-07]
status: complete
metrics:
  duration: ~4m
  completed: 2026-12-12
actuals:
  tokens: 6862
  tasks: 3
  commits: 3
  plan_head_before: be48ab861b8e30d50a315bc9fbb6ceaca9d6d250
  plan_head_after: 8b32cfcac8629b3032b93851de758a839347af97
---

# Phase 34 Plan 02: Shell i18n, Saved Views Store, and Dashboard Route Matching Summary

**Shared `@hummingbird/shell` U13 i18n dictionary, tenant-scoped Saved Views Redux store + safe URL builder, and `/dashboards/*` + `/kiosk/dashboards/*` hash route resolution with zero new npm packages.**

## Performance

- **Duration:** ~4m
- **Completed:** 2026-12-12
- **Tasks:** 3 / 3
- **Files created:** 2 (`savedViewsApi.ts`, `savedViewsSlice.ts`)
- **Files modified:** 4 (`en.json`, `store.ts`, `uiShellSlice.ts`, `index.ts`)

## Accomplishments

- **Task 1 (`en.json`):** Added structured `dashboards`, `reports`, `savedViews`, and `kiosk` i18n sections to `ui/packages/shell/src/i18n/en.json` covering templates (`Server overview`, `Network overview`, `Executive health`, `NOC wall`), all 6 widget types, layout editing, time ranges (`15m`..`7d`), variables (`Host`, `Group`), visibility (`Private`, `Team`, `Workspace`), sharing, duplication, version history/preview/restore, PNG/CSV/JSON exports with row-limit warning, offline scheduled reports (`Weekly health`, `SLA / SLO`, `Top problems`, `Capacity`), saved view pinning, and kiosk tokens.
- **Task 2 (`savedViewsApi.ts`, `savedViewsSlice.ts`, `store.ts`, `index.ts`):** Implemented unified cross-MFE Saved Views client (`listSavedViews`, `createSavedViewApi`, `patchSavedViewApi`, `deleteSavedViewApi`, `loadLocalSavedViews`, `saveLocalSavedViews`, `buildSavedViewUrl`) and Redux Toolkit slice (`fetchSavedViews`, `createSavedView`, `togglePinSavedView`, `removeSavedView`, `selectSavedViewsByScope`, `selectPinnedNavViews`, `selectPinnedHomeViews`), registered in `rootReducer` and re-exported from `@hummingbird/shell`.
- **Task 3 (`uiShellSlice.ts`):** Extended `routeFromHash()` so `dashboards/*` and `kiosk/dashboards/*` resolve to `'dashboards'` (and `servers/*` / `problems/*` resolve to `'servers'` / `'problems'`) instead of falling back to `'home'`.

## Task Commits

1. **Task 1: Add U13 i18n keys to en.json** — `b5d8e37` (`feat(34-02): add U13 i18n keys for dashboards, reports, savedViews, and kiosk`)
2. **Task 2: Create unified savedViewsApi and savedViewsSlice and wire into shell store** — `c4ba929` (`feat(34-02): add unified savedViewsApi and savedViewsSlice to shell store`)
3. **Task 3: Extend uiShellSlice.routeFromHash() for dashboards/* and kiosk/dashboards/* routes** — `8b32cfc` (`feat(34-02): extend routeFromHash for dashboards/* and kiosk/dashboards/* routes`)

*(Note: Wave 1 plan `34-01` ran concurrently on `main` and interleaved commits `37a796a`, `7c2ab6d`, and `99f26cc`; `34-02`'s 3 commits touched strictly the 6 files in `34-02-PLAN.md`.)*

## Verification Outputs

1. **Task 1 i18n JSON check:**
   ```text
   api\.venv\Scripts\python.exe -c "import json; from pathlib import Path; d = json.loads(Path('ui/packages/shell/src/i18n/en.json').read_text(encoding='utf-8')); assert all(k in d for k in ('dashboards','reports','savedViews','kiosk')), 'missing i18n sections'; print('SHELL_I18N_OK')"
   -> SHELL_I18N_OK (exit 0)
   ```
2. **Task 2 lint + `NavigationAndI18n.test.tsx`:**
   ```text
   npm --prefix ui run lint; npm --prefix ui test -- --run packages/shell/src/__tests__/NavigationAndI18n.test.tsx
   -> tsc --noEmit: 0 errors
   -> Test Files  1 passed (1) | Tests  9 passed (9) (exit 0)
   ```
3. **Task 3 lint + full `packages/shell` suite:**
   ```text
   npm --prefix ui run lint; npm --prefix ui test -- --run packages/shell
   -> tsc --noEmit: 0 errors
   -> Test Files  9 passed (9) | Tests  57 passed (57) (exit 0)
   ```

## Security & `[HUMAN REVIEW]` Notes

- **T-34-05 (Information Disclosure — localStorage fallback):** `savedViewsApi.ts` keys local fallback strictly by `hb.savedViews.<activeTenantId>` (`localStorageKeyForTenant`), and `savedViewsSlice.ts` clears in-memory items on `setActiveTenantId` and `setDataMode` so switching workspaces cannot leak saved views across tenants.
- **T-34-06 (Tampering — hash URL construction):** `buildSavedViewUrl()` constrains route prefixes to the static allowlist `{ servers: '/servers', logs: '/logs', problems: '/problems', metrics: '/metrics' }` and encodes all filter values through `URLSearchParams`.
- **T-34-SC (Supply Chain):** Zero new npm packages were installed.
- **`[HUMAN REVIEW]`:** No auth/SSO/SAML, RBAC/RLS policy, or kiosk token minting/verification code was modified in `34-02` (those live in `34-01`/`34-03` backend plans and `34-06` shell kiosk mode). Standard review applies to `savedViewsApi.ts` tenant scoping and `buildSavedViewUrl()` URL allowlisting.

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- Verified all 6 files in `34-02-PLAN.md` exist on disk and match scope.
- Verified all 3 task commits (`b5d8e37`, `c4ba929`, `8b32cfc`) are ancestors of `HEAD` (`8b32cfc`).
- Verified `npm --prefix ui run lint` (0 TypeScript errors) and `npm --prefix ui test -- --run packages/shell` (9 files / 57 tests passed).
