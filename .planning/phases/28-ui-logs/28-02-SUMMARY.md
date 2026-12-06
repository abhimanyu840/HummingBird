---
phase: 28-ui-logs
plan: 02
subsystem: ui
tags: [react, design-system, i18n, mfe-hosts, logs]
requires: []
provides:
  - "DataTable optional onScroll and scrollContainerRef props"
  - "HostDetailView /logs?host=<encoded> deep-link"
  - "logs.* i18n keys in ui/packages/shell/src/i18n/en.json for U7-01..U7-09"
affects:
  - ui/packages/mfe-logs
tech-stack:
  added: []
  patterns:
    - "Merged ref callback forwarding internal virtualization scrollRef and optional caller scrollContainerRef"
key-files:
  created: []
  modified:
    - ui/packages/design-system/src/primitives/DataTable.tsx
    - ui/packages/mfe-hosts/src/HostDetailView.tsx
    - ui/packages/shell/src/i18n/en.json
decisions:
  - "Forward DataTable scrollContainerRef via a useCallback ref merger so TanStack Virtual's internal scrollRef and external smart auto-scroll callers share the same DOM node."
  - "Keep dispatch(navigateToHost({ hostId, route })) in HostDetailView.drillTo while navigating to /logs?host=<encodeURIComponent(hostId)> for URL hash hydration."
metrics:
  duration: 2m
  completed: 2026-12-06
  tasks: 2
  commits: 2
status: complete
---

# Phase 28 Plan 02: Shared UI Primitives, i18n Keys & Host Deep-Link Summary

**Exposed optional `DataTable` scroll props, added all `logs.*` i18n keys to `en.json`, and updated `HostDetailView` to deep-link `/logs?host=<hostId>`.**

## Performance

- **Duration:** ~2m
- **Completed:** 2026-12-06
- **Tasks:** 2
- **Files modified:** 3

## Accomplishments

- **Task 1 (`bb47bcb`):** Added `onScroll?: UIEventHandler<HTMLDivElement>` and `scrollContainerRef?: RefObject<HTMLDivElement | null>` to `DataTableProps<TData>` in `ui/packages/design-system/src/primitives/DataTable.tsx`, merged with internal `scrollRef` via `setScrollContainerRef` on `datatable-scroll`. Updated `HostDetailView.drillTo` in `ui/packages/mfe-hosts/src/HostDetailView.tsx` to navigate to `/logs?host=${encodeURIComponent(hostId)}` when `route === 'logs'`.
- **Task 2 (`326d53f`):** Added top-level `"logs"` object to `ui/packages/shell/src/i18n/en.json` covering live tail, filters & saved searches, KPIs & histogram, empty states & setup snippets, detail drawer & deep-links, export & share, and PII masking/reveal controls (`U7-01`..`U7-09`).

## Verification Results

- `node -e "JSON.parse(require('fs').readFileSync('ui/packages/shell/src/i18n/en.json','utf8'))"` — exited `0` (valid JSON)
- `npm --prefix ui run lint` (`tsc --noEmit`) — exited `0`
- `npm --prefix ui test -- packages/design-system` (`vitest run packages/design-system`) — exited `0`, `Test Files 4 passed (4)`, `Tests 29 passed (29)` (note: invoking `npx --prefix ui vitest run ...` from repo root failed because Vitest did not load `ui/vitest.config.ts`; running via `npm --prefix ui test -- packages/design-system` sets `CWD` to `ui/` and loads the StyleX Babel plugin).

## Task Commits

1. **Task 1:** `bb47bcb` — `feat(28-02): expose DataTable scroll props and HostDetailView ?host= logs link`
2. **Task 2:** `326d53f` — `feat(28-02): add logs.* i18n keys for U7-01..U7-09`

## Deviations from Plan

None - plan executed as written.

## Self-Check: PASSED

- `ui/packages/design-system/src/primitives/DataTable.tsx`: FOUND (modified, committed in `bb47bcb`)
- `ui/packages/mfe-hosts/src/HostDetailView.tsx`: FOUND (modified, committed in `bb47bcb`)
- `ui/packages/shell/src/i18n/en.json`: FOUND (modified, committed in `326d53f`)
- `.planning/phases/28-ui-logs/28-02-SUMMARY.md`: FOUND
