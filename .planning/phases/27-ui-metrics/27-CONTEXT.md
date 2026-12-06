# Phase 27 (U6): Metrics (replaces Performance) — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 1 `F-16`, `F-17`, `F-25`, `F-35`, Section 3.2, Section 4, Section 5 Phase U6, Section 9)
**Milestone:** v2.5 UI/UX Overhaul (User-First, SaaS-Grade, Pitch-Ready)
**Goal:** Turn Metrics into a friendly, zero-jargon metric explorer with human-readable catalog names, searchable host/group/tag multi-select, rich time/compare/auto-refresh controls, plain aggregations, upgraded ECharts interactions (legend toggles, exact tooltips, units, alert thresholds, zoom/brush, anomaly/change markers), automatic live-vs-history streaming, chart actions, Query Studio behind "Advanced query", sortable Table view, and starter views.

## Scope (Phase U6 Tasks: `U6-01..U6-10`)

- **U6-01: Friendly metric picker (`F-16`)**
  - Searchable catalog with human names (`"CPU usage"`, `"Memory usage"`, `"Disk free space"`, `"Network received"`, `"Load average"`, etc.), categories (`CPU`, `Memory`, `Disk`, `Network`, `Process`, `Custom`), units (`%`, `bytes/s`, `ms`, `count`), and description; raw metric name (`system.cpu.utilization`) available in details/tooltip.
- **U6-02: Target picker (`F-17`)**
  - Searchable multi-select of hosts / groups / tags instead of free text (`dev-host-01`); supports `"Compare servers"` (multi-host overlay on the chart).
- **U6-03: Time controls**
  - Presets (`5m`, `15m`, `1h`, `6h`, `24h`, `7d`, `30d`), custom range picker, `"Compare to previous period / yesterday"` overlay toggle, and auto-refresh toggle with interval selector (`10s`, `30s`, `1m`, `Off`).
- **U6-04: Plain aggregation**
  - `"Show: Each reading / Average / Max / Min / 95th percentile"` (replacing `"Raw (none)"`); `"Group by: None / Host / Tag"`.
- **U6-05: Chart upgrades (`F-25`, `F-35`)**
  - Legend with series toggles, hover tooltip with exact value + formatted timestamp, units on Y-axis, threshold lines (loaded from `/api/v1/alerts/rules` matching the selected metric), zoom/pan + brush-to-select-range, and anomaly/deploy/change markers when events exist.
- **U6-06: Live vs history made automatic (`F-14`)**
  - Remove `"Live Push / ClickHouse"` source selector; auto-use live SSE stream for recent windows (`5m` / `15m` when enabled/available) and historical queries for longer windows; show `"Live"` indicator via `FreshnessBadge` ONLY when stream is connected and error-free.
- **U6-07: Actions from the chart**
  - `"Create alert from this"` (deep-links to `#/alert-rules?metric=...&threshold=...`), `"Add to dashboard"` (saves/pins view or opens feedback), `"Copy link"` (encodes metric/targets/window/agg into URL hash query params), `"Export CSV / PNG"`, and `"Open related logs for this time range"` (deep-links to `#/logs?host=...`).
- **U6-08: Query Studio (advanced)**
  - PromQL editor (`PromqlStudio`) behind an `"Advanced query"` toggle with autocomplete, explain, examples, plain-English error messages, and unsupported-function notes (from `docs/promql-support.md`).
- **U6-09: Table view**
  - `"Instant table"` renamed `"Table"`; sortable, with `Series / Host`, `Latest`, `Min`, `Max`, `Avg` columns.
- **U6-10: Starter views**
  - Prebuilt `"Server health"`, `"Network interface traffic"`, and `"Disk space"` starter views per target type.

## Constraints & Hard Rules
- **Truthful data only:** Zero hardcoded metrics/thresholds/anomalies — thresholds come from real `/api/v1/alerts/rules` (or `none` if none exist), hosts/tags come from `/api/v1/hosts`, and metrics catalog merges known friendly definitions with live `/api/v1/metrics/labels` / PromQL series names.
- **Offline / Air-gapped:** Zero external CDNs, fonts, scripts, or images.
- **Preserve U0–U5 guarantees:** Keep `MetricsView.test.tsx`, `ErrorPanel`, `FreshnessBadge`, `PageHeader`, `TechnicalDetails`, `DEMO DATA` isolation, and all Playwright E2E specs passing.
