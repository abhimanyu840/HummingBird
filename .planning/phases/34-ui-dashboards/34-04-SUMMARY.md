---
phase: 34-ui-dashboards
plan: 04
subsystem: ui-mfe-dashboards
tags: [react, redux-toolkit, echarts, stylex, exports, markdown, css-grid, u13]
requires:
  - 34-02
provides:
  - "@hummingbird/mfe-dashboards workspace package with zero new npm dependencies"
  - "Typed dashboardsApi.ts client (dashboards, templates, teams, versions, kiosk tokens/snapshots, scheduled reports, live telemetry) with defensive response normalization and honest demo fixtures"
  - "Lazy-injected Redux Toolkit dashboardsSlice registered via rootReducer"
  - "Offline PNG/CSV/JSON export engine (exportUtils.ts) with CSV formula-injection neutralization and 1,000-row cap warnings"
  - "Pure React SafeTextRenderer.tsx for text widgets with #/ and https:// link allowlisting and zero raw HTML sinks"
  - "StyleX stylesheet (dashboards.stylex.ts), 6-widget renderer (DashboardWidgetCard.tsx), and native 12-column CSS Grid drag/resize canvas (DashboardGridCanvas.tsx)"
affects: [34-06]
tech-stack:
  added: []
  patterns:
    - "Client-side CSV formula neutralization via FORMULA_PREFIX_RE (/^[=+\\-@\\t\\r]/) + RFC-4180 quoting and DEFAULT_EXPORT_ROW_LIMIT = 1000 warning banner (T-34-13)"
    - "Pure React-node Markdown rendering with strict #/ and https:// href allowlist and zero HTML sinks (T-34-12)"
    - "Native 12-column CSS Grid (110px rows, 12px gap) with pointer drag/resize and keyboard-accessible Move/Resize controls"
    - "Kiosk dashboard snapshot authentication strictly via X-Kiosk-Token HTTP header (never query string)"
key-files:
  created:
    - ui/packages/mfe-dashboards/package.json
    - ui/packages/mfe-dashboards/src/dashboardsApi.ts
    - ui/packages/mfe-dashboards/src/dashboardsSlice.ts
    - ui/packages/mfe-dashboards/src/exportUtils.ts
    - ui/packages/mfe-dashboards/src/SafeTextRenderer.tsx
    - ui/packages/mfe-dashboards/src/dashboards.stylex.ts
    - ui/packages/mfe-dashboards/src/DashboardWidgetCard.tsx
    - ui/packages/mfe-dashboards/src/DashboardGridCanvas.tsx
  modified: []
key-decisions:
  - "Kept @hummingbird/mfe-dashboards at zero new npm dependencies by reusing installed echarts (^6.1.0), react-router (^8.5.3), @reduxjs/toolkit, @stylexjs/stylex, @hummingbird/design-system, and @hummingbird/shell."
  - "Defensively normalized every API response (empty {} mocks -> empty arrays/default shapes) and kept demo fixtures strictly isolated for dataMode === 'demo' with zero fabricated SLA percentages."
  - "Implemented native 12-column CSS Grid drag/resize with clamping (x in [0, 12-w], y >= 0, w in [3, 12-x], h in [2, 6]) plus full keyboard Move/Resize toolbar buttons hidden in kioskMode."
patterns-established:
  - "All 6 dashboard widget types (chart, table, number, health_list, problem_list, text) consume DashboardLiveData filtered by active dashboard variables (host, group)."
requirements-completed: [U13-01, U13-02, U13-06]
status: complete
metrics:
  duration: ~5m
  completed: 2026-12-12
actuals:
  tokens: 27336
  tasks: 3
  commits: 3
  plan_head_before: 4ea970582573ad7f910a4e9980fb48489e390ee8
  plan_head_after: 10ba94bd6de5f072ebd724edf90f5606ccfed868
---

# Phase 34 Plan 04: mfe-dashboards Core Package, Exports, SafeText, Widgets & Grid Summary

**Created the `@hummingbird/mfe-dashboards` core workspace package with typed API clients, lazy Redux slice, offline PNG/CSV/JSON export engine with formula-injection protection, pure-React `SafeTextRenderer`, all 6 widget renderers, and a native 12-column CSS Grid drag/resize canvas with zero new npm packages.**

## Performance

- **Duration:** ~5m
- **Completed:** 2026-12-12
- **Tasks:** 3 / 3
- **Files created:** 8 (`package.json`, `dashboardsApi.ts`, `dashboardsSlice.ts`, `exportUtils.ts`, `SafeTextRenderer.tsx`, `dashboards.stylex.ts`, `DashboardWidgetCard.tsx`, `DashboardGridCanvas.tsx`)
- **Files modified:** 0

## Accomplishments

- **Task 1 (`package.json`, `dashboardsApi.ts`, `dashboardsSlice.ts`):** Created `@hummingbird/mfe-dashboards` manifest (zero new npm packages), complete typed API client with defensive normalization for empty `{}` mocks, `X-Kiosk-Token`-only `fetchKioskDashboard`, honest demo fixtures for all 4 canonical templates (`Server overview`, `Network overview`, `Executive health`, `NOC wall`) without fabricated SLA figures, and lazy-injected Redux Toolkit `dashboardsSlice` (`injectInto(rootReducer)`).
- **Task 2 (`exportUtils.ts`, `SafeTextRenderer.tsx`):** Implemented offline PNG (`echarts.getDataURL`), CSV (neutralizing `^[=+\-@\t\r]` via `FORMULA_PREFIX_RE` + RFC-4180 escaping), and JSON exports capped at `DEFAULT_EXPORT_ROW_LIMIT = 1000` with explicit truncation warning text; built pure-React `SafeTextRenderer` supporting `#`/`##`/`###` headings, `- `/` * ` lists, `**bold**`, `` `code` ``, and strictly `#/` / `https://` allowlisted links with zero raw HTML sinks.
- **Task 3 (`dashboards.stylex.ts`, `DashboardWidgetCard.tsx`, `DashboardGridCanvas.tsx`):** Built design-token StyleX stylesheet for dark/light WCAG 2.2 AA contrast, all 6 widget types (`chart`, `table`, `number`, `health_list`, `problem_list`, `text`) with per-widget PNG/CSV/JSON export buttons and `role="status"` row-limit warning banners, and a native 12-column CSS Grid (`110px` rows, `12px` gap) with pointer drag/resize (`widget-drag-<id>`, `widget-resize-<id>`) and keyboard-accessible Move/Resize controls (suppressed in `kioskMode`).

## Task Commits

1. **Task 1: Create mfe-dashboards package.json, dashboardsApi.ts, and dashboardsSlice.ts** — `7fd5e4e` (`feat(34-04): create mfe-dashboards package, typed API client, and Redux slice`)
2. **Task 2: Create exportUtils.ts and SafeTextRenderer.tsx** — `f3d8087` (`feat(34-04): add offline exportUtils and SafeTextRenderer`)
3. **Task 3: Create dashboards.stylex.ts, DashboardWidgetCard.tsx, and DashboardGridCanvas.tsx** — `10ba94b` (`feat(34-04): add dashboards.stylex, DashboardWidgetCard, and DashboardGridCanvas`)

*(Note: Wave 2 plans `34-03` and `34-05` ran concurrently on `main` and interleaved commits; `34-04`'s 3 commits touched strictly the 8 files in `34-04-PLAN.md`.)*

## Verification Outputs

1. **Task 1 lint (`npm --prefix ui run lint`):**
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit
   (exit 0)
   ```
2. **Task 2 lint + static security check:**
   ```text
   npm --prefix ui run lint; api\.venv\Scripts\python.exe -c "from pathlib import Path; s = Path('ui/packages/mfe-dashboards/src/SafeTextRenderer.tsx').read_text(encoding='utf-8'); assert 'innerHTML' not in s and 'dangerously' not in s, 'forbidden HTML sink found'; e = Path('ui/packages/mfe-dashboards/src/exportUtils.ts').read_text(encoding='utf-8'); assert 'DEFAULT_EXPORT_ROW_LIMIT' in e and 'FORMULA_PREFIX_RE' in e; print('SAFE_TEXT_AND_EXPORT_OK')"
   -> tsc --noEmit: 0 errors
   -> SAFE_TEXT_AND_EXPORT_OK (exit 0)
   ```
3. **Task 3 lint (`npm --prefix ui run lint`):**
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit
   (exit 0)
   ```

## Security & `[HUMAN REVIEW]` Notes

- **`[HUMAN REVIEW]` T-34-12 (`ui/packages/mfe-dashboards/src/SafeTextRenderer.tsx`):** Parses headings, lists, bold, inline code, and links strictly into typed React elements with zero raw HTML sinks. `isAllowedLinkHref()` allows only `#/` and `https://` targets (adding `rel="noopener noreferrer"` on `https://`); all other schemes (`javascript:`, `data:`, `http:`, etc.) render as inert plain text.
- **`[HUMAN REVIEW]` T-34-13 (`ui/packages/mfe-dashboards/src/exportUtils.ts`):** `sanitizeCsvCell()` neutralizes leading `=`, `+`, `-`, `@`, `\t`, `\r` (`FORMULA_PREFIX_RE`) with a leading `'` and applies RFC-4180 quoting. `buildCsvContent()` and `buildJsonExportPayload()` cap exports at `DEFAULT_EXPORT_ROW_LIMIT = 1000` and return explicit `truncated` + `warning` metadata surfaced in a `role="status"` banner in `DashboardWidgetCard.tsx`.
- **`[HUMAN REVIEW]` Kiosk Auth (`ui/packages/mfe-dashboards/src/dashboardsApi.ts`):** `fetchKioskDashboard(dashboardId, kioskToken)` sends the kiosk token exclusively via the `X-Kiosk-Token` HTTP header (never query string, never `localStorage`).
- **T-34-SC (Supply Chain):** Zero new npm packages installed.

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- Verified all 8 files in `34-04-PLAN.md` exist on disk (`FILES_OK=8`, `CHARS=109344`, `EST_TOKENS=27336`).
- Verified all 3 task commits (`7fd5e4e`, `f3d8087`, `10ba94b`) are ancestors of `HEAD`.
- Verified `npm --prefix ui run lint` (0 TypeScript errors) and static security assertions (`SAFE_TEXT_AND_EXPORT_OK`).
