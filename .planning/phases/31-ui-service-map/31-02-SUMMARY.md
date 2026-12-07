---
phase: 31
plan: 02
subsystem: ui-topology
tags: [service-map, topology, redux, i18n, typescript]
requires: []
provides:
  - Normalized TopologyNode contract and blast-radius/sparkline/CMDB write-back API clients
  - Extended topologySlice state for U10-01..U10-10 controls, grouping, blast radius, and problem path
  - Updated en.json copy for U10-10 empty state and plain Service Map terminology
affects:
  - ui/packages/mfe-topology/src/TopologyGraph.tsx
  - ui/packages/mfe-topology/src/TopologyView.tsx
  - ui/packages/mfe-topology/src/CmdbDiffTab.tsx
tech-stack:
  added: []
  patterns:
    - Defensive API payload normalization in fetchTopology and fetchBlastRadius (T-31-05)
    - Backward-compatible optional fields on TopologyNode for legacy demo/test fixtures paired with NormalizedTopologyNode
key-files:
  created: []
  modified:
    - ui/packages/mfe-topology/src/topologyApi.ts
    - ui/packages/mfe-topology/src/topologySlice.ts
    - ui/packages/shell/src/i18n/en.json
decisions:
  - Kept label non-optional and name/health/incident_count optional on TopologyNode so existing DEMO_TOPOLOGY in TopologyView.tsx compiles cleanly before Wave 2, while exporting NormalizedTopologyNode and normalizeTopologyNode for guaranteed runtime normalization.
metrics:
  duration: ~4m
  completed: 2026-12-07
status: complete
commits: 3
plan_head_before: b4c9e15
plan_head_after: 135eb56
---

# Phase 31 Plan 02: Frontend Service Map Contracts, State & i18n Summary

Normalized `TopologyNode` API contracts (`name`/`max_severity`/`active_incident_count` + legacy `label`/`severity`/`incident_count`), added blast-radius, CPU sparkline, and CMDB write-back clients, extended `topologySlice` for `U10-01`..`U10-10`, and updated `en.json` with plain Service Map copy and the `U10-10` empty state.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Normalize TopologyNode contract and add blast-radius, mini-chart, and CMDB write-back clients | `b485df4` | `ui/packages/mfe-topology/src/topologyApi.ts` |
| 2 | Extend topologySlice with search, filters, grouping, blast-radius, and problem-path state | `b1b801d` | `ui/packages/mfe-topology/src/topologySlice.ts` |
| 3 | Update en.json for U10-10 empty state and plain Service Map terminology | `135eb56` | `ui/packages/shell/src/i18n/en.json` |

## Deviations from Plan

- **[Rule 3 - Compatibility]** Kept `name?`, `health?`, and `incident_count?` optional on the base `TopologyNode` interface (while `label: string` remains required and `NormalizedTopologyNode` guarantees all normalized fields) so `DEMO_TOPOLOGY` in `ui/packages/mfe-topology/src/TopologyView.tsx` (out of scope for Plan `31-02`, updated in Wave 2) continues to pass `tsc --noEmit` without touching files outside `31-02-PLAN.md`.

## Verification & Exact Command Outputs

1. **JSON validation (`en.json`):**
   ```powershell
   api\.venv\Scripts\python.exe -c "import json; d = json.load(open('ui/packages/shell/src/i18n/en.json', encoding='utf-8')); print(d['emptyStates']['topology']['title'], '|', d['emptyStates']['topology']['primaryAction'])"
   ```
   Output:
   ```text
   No relationships discovered yet | Connect your CMDB
   ```

2. **TypeScript lint (`npm --prefix ui run lint`):**
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit
   ```
   Exit code: `0`

3. **Existing unit tests (`npm --prefix ui test -- packages/mfe-topology/src/TopologyView.test.tsx`):**
   ```text
    ✓ packages/mfe-topology/src/TopologyView.test.tsx (5 tests) 2948ms
      ✓ @hummingbird/mfe-topology (5)
        ✓ toggles to 3D Service Twin with WebGL 2D fallback and shares selection across modes 2368ms

    Test Files  1 passed (1)
         Tests  5 passed (5)
   ```

## Self-Check: PASSED

- `ui/packages/mfe-topology/src/topologyApi.ts` — FOUND, committed at `b485df4`
- `ui/packages/mfe-topology/src/topologySlice.ts` — FOUND, committed at `b1b801d`
- `ui/packages/shell/src/i18n/en.json` — FOUND, committed at `135eb56`
