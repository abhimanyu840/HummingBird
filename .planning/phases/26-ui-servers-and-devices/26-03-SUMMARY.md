---
phase: 26-ui-servers-and-devices
plan: 03
subsystem: ui
tags: [mfe-hosts, react, stylex, redux, echarts, csv, rbac]
requires:
  - phase: 26-ui-servers-and-devices
    plan: 01
    provides: "U5 backend host inventory, detail, metadata, maintenance, and agent update endpoints"
  - phase: 26-ui-servers-and-devices
    plan: 02
    provides: "StatusPill icon prop, DataTable density/selection/visibility, servers.* i18n copy, and uiShellSlice state"
provides:
  - "Typed U5 API client functions in hostsApi.ts"
  - "HostsFilters and filter reducers in hostsSlice.ts"
  - "StyleX styles for resource bars, filter/bulk bars, host detail tabs, diagnostic banner, and modals"
  - "HostDetailView (#/servers/:hostId) with Overview, 6 tabs, not-reporting diagnostics, and role-gated actions"
  - "HostInventoryModals (MaintenanceWindowModal, AddTagModal, CsvImportExportModal, AgentManagementModal)"
affects:
  - phase-26-ui-servers-and-devices-plan-04
tech-stack:
  added: []
  patterns:
    - "Client-side RFC-4180 CSV export with formula-injection prefix neutralization (T-26-07)"
    - "Role-gated UI controls for viewer vs operator vs admin with descriptive tooltips (T-26-08)"
key-files:
  created:
    - ui/packages/mfe-hosts/src/HostDetailView.tsx
    - ui/packages/mfe-hosts/src/HostInventoryModals.tsx
  modified:
    - ui/packages/mfe-hosts/src/hostsApi.ts
    - ui/packages/mfe-hosts/src/hostsSlice.ts
    - ui/packages/mfe-hosts/src/hosts.stylex.ts
    - ui/packages/mfe-hosts/src/index.ts
decisions:
  - "Used local ECharts instances in HostDetailView ResourceMiniChart with truthful n/a fallback when cpu_pct/memory_pct/disk_pct are null"
  - "Grouped tag import rows by host_id and dispatched bulkUpdateHostTags per host batch in CsvImportExportModal"
metrics:
  tasks: 3
  completed_date: "2026-12-06"
status: complete
---

# Phase 26 Plan 03: mfe-hosts API/State Layer, HostDetailView & Inventory Modals Summary

**Implemented the typed U5 API client and Redux filter state, built the `#/servers/:hostId` `HostDetailView` with Overview + 6 tabs + not-reporting diagnostics, and created `HostInventoryModals` for maintenance windows, tagging, RFC-4180 CSV export/tag import, and admin-gated agent updates.**

## Tasks Completed

### Task 1: `hostsApi.ts`, `hostsSlice.ts`, `hosts.stylex.ts`
- **`ui/packages/mfe-hosts/src/hostsApi.ts`**: Extended `HostSummary` with `hostname`, `ip_address`, `host_type`, `os`, `cpu_pct`, `memory_pct`, `disk_pct`, `agent_version`, `tags`, `group`, `owner`, `open_problems`, `maintenance_until`, and `maintenance_reason`. Added `fetchHostDetail`, `updateHostMetadata`, `bulkUpdateHostTags`, `decommissionHost`, `fetchMaintenanceWindows`, `createMaintenanceWindow`, `cancelMaintenanceWindow`, `fetchEnrolledAgents`, `requestAgentUpdate`, and `fetchCmdbSyncStatus`.
- **`ui/packages/mfe-hosts/src/hostsSlice.ts`**: Added `HostsFilters`, `DEFAULT_HOSTS_FILTERS`, `setHostsFilters`, and `resetHostsFilters` while preserving existing `setHosts`, `setHostsLoading`, `setHostsError`, and `setHostsSearch`.
- **`ui/packages/mfe-hosts/src/hosts.stylex.ts`**: Added StyleX styles for mini resource bars (`barCell`, `barTrack`, `barFillOk`, `barFillWarn`, `barFillCrit`), `filterBar`, `bulkBar`, `groupHeaderRow`, `tabBar`/`tabButton`/`tabButtonActive`, `overviewGrid`, `miniChartBox`, `notReportingBanner`, and modal form layouts.

### Task 2: `HostDetailView.tsx`
- **`ui/packages/mfe-hosts/src/HostDetailView.tsx`**:
  - Supports both `demo` mode (deterministic detail from `hostId`) and `live` mode (`fetchHostDetail` + `ErrorPanel` + `FreshnessBadge` + `SkeletonBlock`).
  - Renders `PageHeader` with `StatusPill` (`icon`), back navigation to `/servers`, `Open metrics`, `Open logs`, `Mute / Maintenance window` (disabled for `viewer`), and `Update agent` (disabled for non-`admin`).
  - Renders the not-reporting diagnostic banner (`U5-06`) when `status === 'stale' || status === 'offline'` with elapsed minutes, causes, `openHelpDrawer('hosts')` button, and `#/help/guides` link.
  - Implements `Overview` (ECharts mini-charts or `n/a`, open problems, topology neighbors, recent logs, recent changes) plus `Metrics`, `Logs`, `Processes / Services`, `Connections` (topology + agent update panel), `Properties / Tags` (editable metadata form), and `History` tabs.

### Task 3: `HostInventoryModals.tsx` & `index.ts`
- **`ui/packages/mfe-hosts/src/HostInventoryModals.tsx`**:
  - `MaintenanceWindowModal` (`U5-07`): Preset/custom duration, required reason, active windows list with cancel action.
  - `AddTagModal` (`U5-05`): Single-host (`updateHostMetadata`) or bulk (`bulkUpdateHostTags`) tag, group, and owner editor.
  - `CsvImportExportModal` (`U5-08`): RFC-4180 CSV export (`buildHostsCsv`, `sanitizeCsvCell`) neutralizing `=`, `+`, `-`, `@`, `\t`, `\r` prefixes (`T-26-07`), CSV/JSON tag import preview & submit, and CMDB sync status badge.
  - `AgentManagementModal` (`U5-09`): Enrolled agent list with version/update/config state and admin-gated `Update agent` action (`T-26-08`).
- **`ui/packages/mfe-hosts/src/index.ts`**: Exported `HostDetailView`, `HostInventoryModals` components/helpers, `hostsSlice` actions/types, and `hostsApi` functions/types.

## Deviations from Plan
- Fixed `SkeletonBlock` `height` prop in `HostDetailView.tsx` from `"180px"` to `"h320"` to match `@hummingbird/design-system`'s `SkeletonBlock` union type.
- Left changes uncommitted (`git commit` / `git push` not run per orchestrator instruction).

## Verification
Ran from `ui/`:
- `npm run lint` (`tsc --noEmit`): exited 0.
- `npm run build` (`tsc -b && vite build`): exited 0 (1342 modules transformed, built in 7.76s).

## Self-Check: PASSED
- All 6 target files exist on disk and compile/bundle cleanly with zero TypeScript or Vite build errors.
