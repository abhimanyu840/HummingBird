---
phase: 28-ui-logs
verified: 2026-12-07T01:49:16Z
status: passed
score: 9/9 must-haves verified
covered_files:
  - .planning/phases/28-ui-logs/28-01-PLAN.md
  - .planning/phases/28-ui-logs/28-01-SUMMARY.md
  - .planning/phases/28-ui-logs/28-02-PLAN.md
  - .planning/phases/28-ui-logs/28-02-SUMMARY.md
  - .planning/phases/28-ui-logs/28-03-PLAN.md
  - .planning/phases/28-ui-logs/28-03-SUMMARY.md
  - .planning/phases/28-ui-logs/28-04-PLAN.md
  - .planning/phases/28-ui-logs/28-04-SUMMARY.md
  - .planning/phases/28-ui-logs/28-05-PLAN.md
  - .planning/phases/28-ui-logs/28-05-SUMMARY.md
  - api/app/rbac.py
  - api/app/routers/logs.py
  - api/app/storage.py
  - api/tests/test_logs_u7.py
  - e2e/logs.spec.ts
  - ui/packages/design-system/src/primitives/DataTable.tsx
  - ui/packages/mfe-hosts/src/HostDetailView.tsx
  - ui/packages/mfe-logs/package.json
  - ui/packages/mfe-logs/src/LogDetailDrawer.tsx
  - ui/packages/mfe-logs/src/LogExplorerView.test.tsx
  - ui/packages/mfe-logs/src/LogExplorerView.tsx
  - ui/packages/mfe-logs/src/LogHistogram.tsx
  - ui/packages/mfe-logs/src/logs.stylex.ts
  - ui/packages/mfe-logs/src/logsApi.ts
  - ui/packages/mfe-logs/src/logsSlice.ts
  - ui/packages/mfe-logs/src/logsUtils.ts
  - ui/packages/shell/src/i18n/en.json
covered_digest: "v4:sha256:d903d147bf3e7a34f421c8e932ef1a7c03576a7d14bfde9d7cb400f88876f30d"
behavior_unverified: 0
overrides_applied: 0
---

# Phase 28 (U7): Logs Verification Report

**Phase Goal:** Deliver an operational, air-gapped, tenant-isolated, and PII-safe Logs Explorer (`ui/packages/mfe-logs`) backed by real ClickHouse/API/SSE endpoints covering `U7-01`..`U7-09`.
**Verified:** 2026-12-07T01:49:16Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths & Requirements Coverage (`U7-01`..`U7-09`)

| # | Requirement / Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | **U7-01 (Live tail):** Real-time SSE log streaming with Pause/Resume, rate-safe 200ms batched flush / 500-row cap, and smart auto-scroll (`Jump to latest`) | ✓ VERIFIED | `api/app/routers/logs.py:153-198` (`GET /api/v1/logs/stream` SSE with `mask_pii()`), `ui/packages/mfe-logs/src/logsApi.ts:263-317` (`fetchEventSource` Bearer SSE), `ui/packages/mfe-logs/src/logsSlice.ts:15,154-181` (`MAX_LOG_ENTRIES = 500`), `ui/packages/mfe-logs/src/LogExplorerView.tsx:415-498,826-843,915-922` (200ms batch flush, `MAX_FLUSH_BATCH = 100`, `Pause`/`Resume`, `Jump to latest`), `ui/packages/design-system/src/primitives/DataTable.tsx:93-94,307-314,555-556` (`onScroll`, `scrollContainerRef`). Verified by `test_stream_logs_yields_sse_masked_events_and_enforces_tenant` and `e2e/logs.spec.ts` (`U7-01`). |
| 2 | **U7-02 (Search & filters):** Free-text search, severity chips, host/service/source pickers, time range selector, per-tenant saved searches, `<mark>` match highlighting, URL hash hydration, and `HostDetailView` deep-link | ✓ VERIFIED | `api/app/storage.py:496-643` (`query_logs_extended` with `severities`, `source`, `service`, `start`, `end`, `facets`), `ui/packages/mfe-hosts/src/HostDetailView.tsx:323-326` (`/logs?host=<encoded>`), `ui/packages/mfe-logs/src/logsUtils.ts:3,60-119,199-227` (`SAFE_ID_RE`, `parseLogsHashParams`, `splitHighlightParts`), `ui/packages/mfe-logs/src/logsSlice.ts:16,59-98,102,244-260` (`hostFilter: ''`, per-tenant `hb.logs.savedSearches.<tenantId>`), `ui/packages/mfe-logs/src/LogExplorerView.tsx:293-311,653-670,722-902`. |
| 3 | **U7-03 (Auto-run queries):** Debounced auto-run on filter/search/time-range changes without mandatory `"Query Logs"` click, plus explicit `Refresh` and `FreshnessBadge` | ✓ VERIFIED | `ui/packages/mfe-logs/src/LogExplorerView.tsx:79,337-405,682,844-846` (`DEBOUNCE_MS = 300`, `AbortController` + `epochRef`, `FreshnessBadge`, `Refresh` button). Verified in `LogExplorerView.test.tsx` and `e2e/logs.spec.ts`. |
| 4 | **U7-04 (Log detail panel):** Clicking a log row opens `LogDetailDrawer` with full wrapped message, structured attributes, clickable `#/servers/:hostId` link, surrounding before/after context, copy message/JSON, and `#/metrics` deep-link | ✓ VERIFIED | `api/app/routers/logs.py:207-236` & `api/app/storage.py:679-740` (`GET /api/v1/logs/context` bounded `before`/`after` & `window_seconds`), `ui/packages/mfe-logs/src/LogDetailDrawer.tsx:40-52,95-157,190-220` (`buildMetricsTimeLink`, `fetchLogContext`, `handleCopy`, `#/servers/...`). |
| 5 | **U7-05 (Volume histogram):** Stacked severity ECharts bar chart over time buckets; clicking a bar filters explorer to that bucket (and optional severity) with clear-bucket control | ✓ VERIFIED | `api/app/storage.py:549-560,619-630` (`toStartOfInterval` histogram buckets), `ui/packages/mfe-logs/src/LogHistogram.tsx:18-30,63-200` (ECharts stacked bars + `chart.on('click', ...)`), `ui/packages/mfe-logs/src/LogExplorerView.tsx:924-938`. |
| 6 | **U7-06 (Empty state with setup help):** Zero tenant logs (`has_any_logs === false`) shows `EmptyState` (`"Logs aren't being collected from any server yet"`) with `"Enable log collection"` & copyable agent/OTLP setup snippets; 0 filter matches shows `"Clear filters"` | ✓ VERIFIED | `api/app/storage.py:546-548,618` (`has_any_logs`), `ui/packages/mfe-logs/src/logsUtils.ts:229-238` (`AGENT_LOG_SETUP_SNIPPET`, `OTLP_LOG_SETUP_SNIPPET`), `ui/packages/mfe-logs/src/LogExplorerView.tsx:942-1017`. Verified in `LogExplorerView.test.tsx` and `e2e/logs.spec.ts` (`U7-06`). |
| 7 | **U7-07 (Real KPIs):** Summary KPI strip renders real ClickHouse `summary` counts (`total`, `errors`, `warns`, `distinct_hosts`, `distinct_sources`) with no fabricated numbers | ✓ VERIFIED | `api/app/storage.py:538-545,608-617` (`LogSummary`), `ui/packages/mfe-logs/src/LogExplorerView.tsx:687-717` (`KpiSparkCard` strip rendered only when `summary` is present). |
| 8 | **U7-08 (Export & share):** CSV (formula-injection sanitized) and JSONL download with explicit row-limit notice, plus `"Copy link to query"` hash URL sharing | ✓ VERIFIED | `ui/packages/mfe-logs/src/logsUtils.ts:121-188` (`buildLogsHashQuery`, `sanitizeCsvCell`, `buildLogsCsv`, `buildLogsJsonl`), `ui/packages/mfe-logs/src/LogExplorerView.tsx:544-592,847-855,906-913`. |
| 9 | **U7-09 (PII safety):** Server-side `mask_pii()` redaction on `/query`, `/stream`, `/context`; explicit `"Masked for privacy"` badge; role-gated (`auditor`, `admin` only) `POST /api/v1/logs/reveal` with fail-closed `audit_logs` write and ephemeral drawer-only reveal state | ✓ VERIFIED | `api/app/rbac.py:40-48` (`logs:reveal_pii` on `auditor` & `admin` only), `api/app/routers/logs.py:37-61,256-300` (`_mask_log_entry`, fail-closed `audit.log` -> `503` on failure), `ui/packages/mfe-logs/src/LogDetailDrawer.tsx:35-38,67-85,159-188,222-260` (ephemeral state, cleared on entry change/close). Verified by `test_reveal_pii_*` (4 tests) and `e2e/logs.spec.ts` (`U7-05 & U7-09`). |

**Score:** 9/9 must-haves verified (0 behavior-unverified).

### `[HUMAN REVIEW]` Security Gate Items

Per `AGENTS.md` and `28-CONTEXT.md`, the following security-sensitive changes are verified by automated tests and flagged for human review prior to merge:
1. **RBAC permission assignment (`api/app/rbac.py:40-48`):** `"logs:reveal_pii"` granted only to `_AUDITOR_PERMISSIONS` and `_ADMIN_PERMISSIONS` (excluded from `viewer` and `operator`).
2. **Fail-closed audit logging (`api/app/routers/logs.py:256-300`):** `POST /api/v1/logs/reveal` enforces `require_permission("logs:reveal_pii")`, scopes lookup to `auth.tenant_id`, writes `action="logs.pii.reveal"` with `actor_id=auth.actor_id` to `audit_logs`, and raises `503 Service Unavailable` without returning PII if `audit.log(...)` fails.
3. **Ephemeral UI PII state (`ui/packages/mfe-logs/src/LogDetailDrawer.tsx:67-85,180-182`):** Unmasked PII from `/api/v1/logs/reveal` is held only in component `useState` and reset whenever `entry` changes or the drawer closes — never persisted to Redux or `localStorage`.

### Verification Commands Executed

All commands were executed directly in this verification session with exit code `0`:

| Check | Command | Outcome |
| --- | --- | --- |
| Backend `pytest` | `api\.venv\Scripts\python.exe -m pytest api\tests\test_logs_u7.py api\tests\test_alerts.py api\tests\test_hosts_u5.py -v` | **37 passed** in `4.90s` (9 in `test_logs_u7.py`, 17 in `test_alerts.py`, 11 in `test_hosts_u5.py`) |
| Backend `ruff` | `api\.venv\Scripts\ruff.exe check api\app\rbac.py api\app\storage.py api\app\routers\logs.py api\tests\test_logs_u7.py` | **All checks passed!** (0 errors) |
| Frontend `lint` | `npm --prefix ui run lint` (`tsc --noEmit`) | **exited 0** (0 errors) |
| Frontend `vitest` | `npm --prefix ui test -- packages/mfe-logs packages/design-system` | **Test Files 5 passed (5), Tests 32 passed (32)** in `5.19s` |
| Frontend `build` | `npm --prefix ui run build` (`tsc -b && vite build`) | **exited 0** (`1349 modules transformed`, `✓ built in 9.94s`) |
| Playwright E2E | `Push-Location ui ; $env:NODE_PATH = (Resolve-Path node_modules).Path ; npx playwright test logs.spec.ts ; Pop-Location` | **4 passed** in `12.4s` (zero external requests, zero console/page errors) |
| Anti-pattern & Scope check | `Select-String` debt/URL scan + `git diff --name-only 2d7edd2..HEAD` | **0 debt markers** (`TBD`/`FIXME`/`XXX`), **0 external CDNs**, **0 `U8+` scope creep** |

### Gaps Summary

None — all 9 `U7-01`..`U7-09` requirements, backend/frontend builds, unit tests, and Playwright E2E checks passed.

---

_Verified: 2026-12-07T01:49:16Z_
_Verifier: the agent (gsd-verifier)_
