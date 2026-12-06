# Phase 28 (U7): Logs — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 5: Phase U7 `U7-01`..`U7-09`, lines 324–337; Section 4 Global UI Rules, lines 175–192; Section 6 Backend Dependencies, line 563; Section 9 Rules for AI, lines 602–627).
**Milestone:** `v2.5 UI/UX Overhaul` (Phase 28 of 34).
**Previous Phase:** Phase 27 (`U6: Metrics & Queries`) — complete and merged; note `MetricsView` cross-links to `#/logs?host=...` (`U6` chart action `"Open related logs for this time range"`).

## Phase Goal & Requirements

Deliver an operational, air-gapped, tenant-isolated, and PII-safe Logs Explorer (`ui/packages/mfe-logs`) backed by real ClickHouse/API/SSE endpoints covering all 9 U7 requirements:

- **U7-01 (Live tail):** `"Live"` toggle streams new logs in real time (SSE/WebSocket with backpressure); pause/resume; smart auto-scroll (pause auto-scroll when user scrolls up, resume button to jump back); rate-safe buffering/cap so high-volume streams do not freeze the browser.
- **U7-02 (Search and filters):** Free-text search, severity chips (`ERROR`, `WARN`, `INFO`, `DEBUG`, etc.), host/service/source pickers, time range selector, saved searches (per-tenant `localStorage` or API), and match highlighting in displayed log messages; hydrate URL hash query params (`host`, `start`, `end`, `severity`, `search`) for cross-MFE links (e.g. from Metrics or Servers).
- **U7-03 (Auto-run queries):** Remove mandatory `"Query Logs"` click; auto-run on filter/search/time-range changes with debounce; provide an explicit `"Run"` (or `"Refresh"`) button for manual/expensive re-runs and show loading/freshness state clearly.
- **U7-04 (Log detail panel):** Clicking a log line opens a `Drawer` (or detail panel) showing full message, parsed structured fields (`attributes`/`labels`), clickable host link (`#/hosts/...`), surrounding logs (`"context"` before/after the selected timestamp for the host/service), one-click copy (message + JSON), and `"View metrics at this time"` deep-link (`#/metrics?host=...&start=...&end=...`).
- **U7-05 (Volume histogram):** Bar chart of log counts by severity over time buckets; clicking a bar (or bucket) filters the explorer to that time bucket (and/or severity).
- **U7-06 (Empty state with setup help):** When no logs are collected yet for the tenant (or total un-filtered count is zero), render `@hummingbird/design-system` `EmptyState` (`"Logs aren't being collected from any server yet"`) with `"Enable log collection"` instructions and copyable sample agent/collector config. Distinguish `"no logs collected at all"` from `"no logs match current filters"` (`"Clear filters"`).
- **U7-07 (Real KPIs):** Summary KPI strip showing real counts: total logs in range, errors, warnings, distinct sources/hosts; hide or omit any KPI that is not computable from real backend data (per Global Rule `F-34` — never fabricate numbers).
- **U7-08 (Export and share):** Download results (CSV/JSONL) with explicit limit awareness (e.g. exported row count vs total matched count / capped limit notice) and `"Copy link to query"` sharing URL hash state.
- **U7-09 (PII safety):** Masked fields are rendered explicitly as masked with clear explanation (`"Masked for privacy"` / policy badge); reveal action is available only for permitted roles and goes through an audited backend endpoint (recording `tenant_id`, `user_id`, log reference, reason/timestamp) — never reveal PII client-side from already-stripped data or bypass RBAC/audit.

## Hard Constraints & Architecture Conventions

- **Multi-tenancy & RBAC:** Every ClickHouse/Postgres query, SSE stream, and PII reveal endpoint must enforce `tenant_id` and `require_role` / `require_permission` (`[HUMAN REVIEW]` gate on PII reveal + RBAC + audit log).
- **Air-gapped / Offline UI:** Zero external CDNs, fonts, scripts, or images.
- **Shared Primitives:** Reuse `@hummingbird/design-system` (`PageHeader`, `TechnicalDetails`, `EmptyState`, `ErrorPanel`, `FreshnessBadge`, `DataTable`, `Drawer`, `Modal`, `StatusPill`, `KpiCard` or existing card tokens) and `@hummingbird/shell` (`en.json` + `useI18n()` / `t()`, per-tenant preferences).
- **Design/Engineering Discipline:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`).
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - Frontend typecheck/lint/test/build from `ui/`: `npm run lint`, `npm test`, `npm run build`.
  - E2E Playwright specs in repo-root `e2e/` (`$env:NODE_PATH = (Resolve-Path ui\node_modules).Path`).
  - Zero `U8+` scope creep (do not touch Alerts, Incidents, Topology, or Admin beyond shared i18n keys if needed).
