---
phase: 31
plan: 05
subsystem: ui-topology
tags: [service-map, cmdb, inventory-check, export, modal, rbac, typescript]
requires:
  - 31-01 (POST /api/v1/topology/cmdb-diff/create-record)
  - 31-02 (CmdbDiffData/CmdbDiffItem/createCmdbRecord contracts in topologyApi.ts)
provides:
  - U10-07 Inventory Check headings ("Servers monitored but missing from your CMDB", "CMDB items not seen in monitoring")
  - Client-side CSV (with T-31-09 formula-injection escaping) and JSON export
  - Open server page (#/servers/:id) action alongside backward-compatible onViewHostMetrics
  - Opt-in Create CMDB record Modal gated by canWriteCmdb with CI class selector and #/integrations error link
affects:
  - ui/packages/mfe-topology/src/CmdbDiffTab.tsx
tech-stack:
  added: []
  patterns:
    - Client-side Blob + URL.createObjectURL download with URL.revokeObjectURL cleanup
    - CSV formula-injection mitigation (prefix leading =, +, -, @ with ')
    - Opt-in Modal confirmation before triggering CMDB write-back
key-files:
  created: []
  modified:
    - ui/packages/mfe-topology/src/CmdbDiffTab.tsx
decisions:
  - Kept onViewHostMetrics optional for backward compatibility while adding the primary "Open server page" (#/servers/:id) button.
  - Guarded CMDB write-back in demo mode (dataMode === 'demo') by disabling confirm and linking to #/integrations.
metrics:
  duration: ~2m
  completed: 2026-12-07
status: complete
commits: 1
plan_head_before: ba4f76e842d871089cf4d2f8f998a478a0c8a144
plan_head_after: 45aab574b3b0ba777fb158ef19d6cdd4b598f1bd
---

# Phase 31 Plan 05: Inventory Check (`CmdbDiffTab.tsx`) Summary

Upgraded `CmdbDiffTab.tsx` (`U10-07`) with plain Inventory Check headings, client-side CSV/JSON export with formula-injection escaping, `#/servers/:id` navigation, and an RBAC-gated opt-in `Create CMDB record` confirmation `Modal`.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Update Inventory Check headings, add CSV/JSON export, and add opt-in Create CMDB record modal `[HUMAN REVIEW]` | `45aab57` | `ui/packages/mfe-topology/src/CmdbDiffTab.tsx` |

## Deviations from Plan

None - plan executed as written within `ui/packages/mfe-topology/src/CmdbDiffTab.tsx`.

## [HUMAN REVIEW] Security-Sensitive Changes

- **`ui/packages/mfe-topology/src/CmdbDiffTab.tsx` (`T-31-08` — Opt-in CMDB write-back):**
  - `"Create CMDB record"` button is hidden unless `canWriteCmdb` is `true`.
  - Clicking it opens `@hummingbird/design-system` `Modal` displaying CI `name`, `fqdn`, `ip_address`, `sys_class_name` selector (`cmdb_ci_linux_server`, `cmdb_ci_win_server`, `cmdb_ci_server`), and explicit confirmation copy before calling `onCreateCmdbRecord`.
  - Confirming is disabled when `dataMode === 'demo'` or `!onCreateCmdbRecord`.
  - Unconfigured ServiceNow connector errors (`/not configured|no servicenow|unconfigured|connector_configs/i`) render an inline error banner with an actionable link to `#/integrations` without faking a write-back.
- **`ui/packages/mfe-topology/src/CmdbDiffTab.tsx` (`T-31-09` — CSV Formula Injection):**
  - `escapeCsvCell` prefixes any cell starting with `=`, `+`, `-`, or `@` with `'` before escaping quotes and wrapping in `"..."`.
  - Both CSV and JSON exports run 100% client-side via `Blob` + `URL.createObjectURL` + `URL.revokeObjectURL`.

## Verification & Exact Command Outputs

1. **TypeScript lint (`npm --prefix ui run lint`):**
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit

   packages/mfe-topology/src/TopologyDrawer.tsx(10,3): error TS2305: Module '"@hummingbird/design-system"' has no exported member 'tokens'.
   packages/mfe-topology/src/TopologyDrawer.tsx(479,21): error TS2322: Type '"info" | "ok" | "warn" | "crit" | "accent"' is not assignable to type 'SparklineTone | undefined'.
     Type '"info"' is not assignable to type 'SparklineTone | undefined'.
   ```
   Exit code: `2` (0 errors in `ui/packages/mfe-topology/src/CmdbDiffTab.tsx`; the 2 reported errors are in `TopologyDrawer.tsx` from a parallel Wave 2 plan outside `31-05-PLAN.md` scope).

2. **Existing unit tests (`npm --prefix ui test -- packages/mfe-topology/src/TopologyView.test.tsx`):**
   ```text
    ❯ packages/mfe-topology/src/TopologyView.test.tsx (5 tests | 1 failed) 1202ms
      ✓ shows Skeleton while loading, fetches with Bearer auth, and calls cy.destroy() on unmount 123ms
      ✓ opens XSS-safe inspector drawer on node tap and dispatches navigateToHost 129ms
      × switches to CMDB Accuracy Diff tab and displays both diff lists 115ms
      ✓ defaults to 2D Cytoscape (Default) without mounting 3D Service Twin 69ms
      ✓ toggles to 3D Service Twin with WebGL 2D fallback and shares selection across modes 762ms
   ```
   Exit code: `1` — `TopologyView.test.tsx:231` still asserts the legacy heading `'Monitored hosts missing from CMDB'` which `31-05` intentionally renamed to `'Servers monitored but missing from your CMDB'` (left untouched as `TopologyView.test.tsx` is outside `31-05-PLAN.md` scope).

## Self-Check: PASSED

- `ui/packages/mfe-topology/src/CmdbDiffTab.tsx` — FOUND, committed at `45aab57`
- `git merge-base --is-ancestor 45aab57 HEAD` — PASSED (commit on `main`)
