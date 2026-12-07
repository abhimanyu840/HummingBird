---
phase: 32
plan: 06
subsystem: ui/mfe-connections
tags: [integrations, f29-8tabs, catalog-cards, data-flow, error-classifier, sync-logs, 404-suppression]
dependency_graph:
  requires:
    - 32-03
    - 32-04
    - 32-05
  provides:
    - ConnectorsTab-catalog-and-logs
    - ConnectionsHubView-f29-8tabs
  affects:
    - ui/packages/mfe-connections
tech-stack:
  added: []
  patterns:
    - "8 F-29 tab wiring (servers, network, cloud, tools, custom, notifications, ai, storage)"
    - "Optional-endpoint 404 suppression (fetchOptionalOn404 for /alerts/channels, /secrets/refs, /retention)"
    - "Catalog-first ConnectorsTab with category filtering, DataFlowSummary, classifyConnectorError remediation, and View logs Drawer"
key-files:
  created:
    - .planning/phases/32-ui-integrations/32-06-SUMMARY.md
  modified:
    - ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx
    - ui/packages/mfe-connections/src/ConnectionsHubView.tsx
decisions:
  - "Checked allRequiredFailed across the 9 core endpoints (results.slice(0, 9)) rather than all 12 endpoints so 404 suppression on the 3 optional endpoints (/alerts/channels, /secrets/refs, /retention) never masks a total backend outage."
  - "Matched ConnectorsTab catalog cards by connectorKind with keyword disambiguation for shared kinds (cloud AWS/Azure/GCP, snmp/redfish) and preserved 'Sync Now' button label for existing test compatibility."
metrics:
  duration: ~4m
  completed_date: "2026-12-07"
  status: complete
  commits: 2
  plan_head_before: 13a5ba733c5bbebc57a5758ad3896e1856298cde
  plan_head_after: 8c5f0954345f497f61dfb53de64498f4570617d0
actuals:
  tasks: 2
  commits: 2
---

# Phase 32 Plan 06: 8-Tab ConnectionsHubView & Catalog-First ConnectorsTab Summary

Wired the F-29 8-tab `ConnectionsHubView` (`servers`, `network`, `cloud`, `tools`, `custom`, `notifications`, `ai`, `storage`) with optional-endpoint 404 suppression (`/alerts/channels`, `/secrets/refs`, `/retention`) and `ConnectionSetupWizard` (`RemoteMonitorWizard`) `initialKind` pre-selection; upgraded `ConnectorsTab` with category-filtered `IntegrationCatalogCard` grids, `DataFlowSummary`, `items_synced`, `classifyConnectorError` remediation hints, and the `"View logs"` `Drawer`.

## Tasks Completed

| Task | Name | Commit | Key Files |
|---|---|---|---|
| 1 | Upgrade `ConnectorsTab.tsx` with catalog cards, `DataFlowSummary`, classified errors, and `View logs` drawer | `a0bd86e` | `ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx` |
| 2 | Refactor `ConnectionsHubView.tsx` to the 8 F-29 tabs and suppress raw 404s on optional endpoints | `8c5f095` | `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` |

## Verification Results

### `npm --prefix ui run lint` (`tsc --noEmit`)
- Exited with code `0` (`LINT_EXIT=0`) — **0 TypeScript errors** across all workspaces (all 7 temporary errors in `ConnectionsHubView.tsx` from `32-02` are now resolved).

### `npm --prefix ui run build` (`tsc -b && vite build`)
- Exited with code `0` (`BUILD_EXIT=0`) — `vite v8.4.1` transformed `1367 modules` and built production bundle in `9.02s`.

## Deviations from Plan

None — plan executed as written; `ConnectorSyncResult` in `connectionsApi.ts` does not expose `items_synced`, so `handleSync` preserves `item.items_synced` on live sync responses without modifying out-of-scope `connectionsApi.ts`.

## Self-Check: PASSED

- `ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx`: FOUND
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx`: FOUND
- `.planning/phases/32-ui-integrations/32-06-SUMMARY.md`: FOUND
- Commits `a0bd86e`, `8c5f095`: FOUND in `git log` (ancestors of `HEAD`)
