---
phase: 27-ui-metrics
plan: 03
subsystem: ui
tags: [react, stylex, metrics, promql, picker]
requires:
  - phase: 27-01
    provides: metricCatalog.ts, metricsApi.ts, metricsSlice.ts
  - phase: 27-02
    provides: metricsApi.ts target & PromQL helpers
provides:
  - Searchable friendly metric catalog picker (MetricPicker.tsx)
  - Searchable multi-select host/group/tag target picker (TargetPicker.tsx)
  - Upgraded Advanced query drawer with autocomplete, explain, examples, error translation, and support notes (PromqlStudio.tsx)
affects: [ui/packages/mfe-metrics]
tech-stack:
  added: []
  patterns: [stylex-popover-picker, client-side-promql-explain]
key-files:
  created:
    - ui/packages/mfe-metrics/src/MetricPicker.tsx
    - ui/packages/mfe-metrics/src/TargetPicker.tsx
  modified:
    - ui/packages/mfe-metrics/src/PromqlStudio.tsx
decisions:
  - Kept PromqlStudioProps backward-compatible with existing MetricsView.tsx usage by making catalog optional and defaulting to KNOWN_METRIC_CATALOG.
  - Used native DOM text rendering for all metric IDs, hostnames, tags, and error messages (T-27-04).
metrics:
  duration: 2m
  completed: 2026-12-06
status: complete
---

# Phase 27 Plan 03: MetricPicker, TargetPicker, and PromqlStudio Summary

Implemented the three interactive metric/target/query components for Phase 27 (`U6-01`, `U6-02`, `U6-08`) with zero new npm dependencies and zero hardcoded host placeholders.

## Tasks Completed

1. **Task 1 — `ui/packages/mfe-metrics/src/MetricPicker.tsx` (`U6-01`):**
   - Trigger button displays human `label` and `unit` `Badge`, with `title` showing the raw metric ID and description.
   - Accessible popover (`role="dialog"` + `role="listbox"`) with search input, category filter pills (`All`, `CPU`, `Memory`, `Disk`, `Network`, `Process`, `Custom`), grouped entries showing human label, unit, one-line description, and raw metric ID in monospace, plus keyboard (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`) and click-outside dismissal.
2. **Task 2 — `ui/packages/mfe-metrics/src/TargetPicker.tsx` (`U6-02`):**
   - Trigger button summarizes `"All servers & devices"`, single hostname, or `"Compare: N hosts / M groups / K tags"`.
   - Popover includes search filter, `"Compare servers"` quick action, `"Clear selection"`, and three checkbox sections (`Servers & Devices`, `Groups`, `Tags`) with `Escape` and click-outside dismissal.
3. **Task 3 — `ui/packages/mfe-metrics/src/PromqlStudio.tsx` (`U6-08`):**
   - Updated Drawer title to `"Advanced query"` (preserving `aria-label="PromQL Expression"`).
   - Added cursor-aware autocomplete suggestions bar (`quantile(0.95, ...)`, `avg by (host_id)(...)`, `rate(...[5m])`, `avg_over_time(...[5m])`, `sum`, `min`, `max`, catalog/series metrics, and discovered labels).
   - Added clickable curated examples, `"Explain query"` plain-English breakdown (`explainPromqlExpression`), `translatePromqlError` error rendering, and collapsible `"Supported & unsupported functions"` matrix matching `docs/promql-support.md`.

## Deviations from Plan

None - plan executed as specified.

## Verification

- `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`): exited with code `0` (0 errors).

## Self-Check: PASSED
