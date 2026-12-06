---
phase: 29
plan: 02
subsystem: ui-alerts
tags: [mfe-alerts, mfe-metrics, i18n, redux, typescript, u8]
requires: []
provides:
  - "@hummingbird/mfe-metrics and echarts ^6.1.0 dependencies in mfe-alerts"
  - "system.filesystem.utilization, agent.heartbeat, and service.up entries in KNOWN_METRIC_CATALOG"
  - "alertRules i18n copy in ui/packages/shell/src/i18n/en.json"
  - "Backward-compatible AlertRule U8 types, normalizeAlertRule, isSafeRunbookUrl, and CRUD/preview/channel/firing/silence APIs"
  - "Expanded alertsSlice with channels, firing, silences, and non-blocking error fields"
affects: [29-03, 29-04]
tech-stack:
  added: []
  patterns:
    - "Optional AlertRule U8 fields + normalizeAlertRule('sum' -> 'avg') for SEEDED_RULES compatibility"
    - "Non-blocking secondary slice errors (channelsError, firingError, silencesError)"
    - "isSafeRunbookUrl allowing http:/https: only (T-29-07)"
    - "secret_ref-only NotificationChannel payload typing (T-29-06)"
key-files:
  created: []
  modified:
    - ui/packages/mfe-alerts/package.json
    - ui/packages/mfe-metrics/src/metricCatalog.ts
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/mfe-alerts/src/alertsApi.ts
    - ui/packages/mfe-alerts/src/alertsSlice.ts
    - ui/packages/mfe-alerts/src/index.ts
decisions:
  - "Kept all new AlertRule U8 fields optional and added normalizeAlertRule so e2e/truth.spec.ts SEEDED_RULES works without modification."
  - "Added system.filesystem.utilization, agent.heartbeat, and service.up directly to KNOWN_METRIC_CATALOG plus alias fallback in findCatalogMetric."
  - "Added non-blocking channelsError, firingError, and silencesError fields to AlertsState so secondary endpoint failures never hide the rule list."
metrics:
  duration: ~3m
  completed_date: 2026-12-07
status: complete
commits: 2
plan_head_before: 3e5197c8b1ddd655c591b911880887db05fe7151
plan_head_after: ccb6aa9
---

# Phase 29 Plan 02: Wave 1 Frontend Data Contracts, Metric Catalog, and i18n Copy Summary

Wave 1 frontend contracts for U8 Alert Rules: wired `@hummingbird/mfe-metrics` and `echarts` into `mfe-alerts`, added friendly catalog entries (`system.filesystem.utilization`, `agent.heartbeat`, `service.up`), added `alertRules` copy to `en.json`, and expanded `alertsApi.ts`, `alertsSlice.ts`, and `index.ts` with backward-compatible U8 types and actions.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Wire mfe-alerts dependencies, metricCatalog aliases, and en.json copy | `3608846` | `ui/packages/mfe-alerts/package.json`, `ui/packages/mfe-metrics/src/metricCatalog.ts`, `ui/packages/shell/src/i18n/en.json` |
| 2 | Expand alertsApi.ts, alertsSlice.ts, and index.ts for U8 contracts | `ccb6aa9` | `ui/packages/mfe-alerts/src/alertsApi.ts`, `ui/packages/mfe-alerts/src/alertsSlice.ts`, `ui/packages/mfe-alerts/src/index.ts` |

## Verification Results

1. `npm --prefix ui run lint` (`tsc --noEmit`):
   - Exited with code `0` after Task 1 and after Task 2.
2. `npm --prefix ui test -- packages/mfe-metrics/src/MetricsView.test.tsx`:
   - `Test Files  1 passed (1)`
   - `Tests  5 passed (5)`
   - Duration: `3.07s` (after Task 2)

## Deviations from Plan

None - plan executed exactly as written.

## Security & Threat Mitigations

- **T-29-06 (`[HUMAN REVIEW]`):** `NotificationChannel` and `CreateChannelInput` in `ui/packages/mfe-alerts/src/alertsApi.ts` type `secret_ref` only (no raw `api_key`, `token`, or `password` fields).
- **T-29-07:** Added `isSafeRunbookUrl(url)` in `ui/packages/mfe-alerts/src/alertsApi.ts` allowing only `http:` and `https:` protocols.

## Self-Check: PASSED

- All 6 modified files exist on disk (`ui/packages/mfe-alerts/package.json`, `ui/packages/mfe-metrics/src/metricCatalog.ts`, `ui/packages/shell/src/i18n/en.json`, `ui/packages/mfe-alerts/src/alertsApi.ts`, `ui/packages/mfe-alerts/src/alertsSlice.ts`, `ui/packages/mfe-alerts/src/index.ts`).
- Both task commits (`3608846`, `ccb6aa9`) are present in `git log`.
