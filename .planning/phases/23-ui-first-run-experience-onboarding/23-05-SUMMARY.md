---
phase: 23-ui-first-run-experience-onboarding
plan: 05
subsystem: ui
tags: [react, stylex, redux-toolkit, i18n, empty-state, in-context-help]
requires:
  - phase: 23-02
    provides: "EmptyState rich mode, PageHeader '?' onInContextHelpClick, InContextHelpDrawer, openHelpDrawer, en.json emptyStates"
provides:
  - "Contextual EmptyState and '?' in-context help wiring across mfe-hosts, mfe-incidents, mfe-alerts, mfe-logs, mfe-topology, and mfe-admin"
affects: [mfe-hosts, mfe-incidents, mfe-alerts, mfe-logs, mfe-topology, mfe-admin]
tech-stack:
  added: []
  patterns:
    - "PageHeader onInContextHelpClick -> dispatch(openHelpDrawer(topic))"
    - "Contextual EmptyState with icon, en.json copy, canonical U1 hash route CTA, Learn more drawer trigger, and sample data mode switch"
key-files:
  created:
    - .planning/phases/23-ui-first-run-experience-onboarding/23-05-SUMMARY.md
  modified:
    - ui/packages/mfe-hosts/src/HostInventoryView.tsx
    - ui/packages/mfe-incidents/src/IncidentListView.tsx
    - ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx
    - ui/packages/mfe-logs/src/LogExplorerView.tsx
    - ui/packages/mfe-topology/src/TopologyView.tsx
    - ui/packages/mfe-admin/src/AdminView.tsx
decisions:
  - "Preserved AdminView candidates empty-state title ('No possible duplicate servers to review.') so existing AdminView.test.tsx assertions remain green while adding contextual icon, description, and 'Learn more' action."
  - "Removed ref prop on Design System Input in AlertRuleBuilderView.tsx because Input does not forward refs; applyHighCpuTemplate populates all High CPU starter fields and surfaces a toast."
metrics:
  duration: ~4m
  completed: 2026-12-06
status: complete
---

# Phase 23 Plan 05: Contextual Empty States & In-Context Help Across 6 MFE Views Summary

Wired contextual `EmptyState` cards and `PageHeader` `'?'` `InContextHelpDrawer` triggers across `HostInventoryView`, `IncidentListView`, `AlertRuleBuilderView`, `LogExplorerView`, `TopologyView`, and `AdminView` using canonical U1 routes (`#/integrations?wizard=add-server`, `#/alert-rules`, `#/integrations`).

## Tasks Completed

### Task 1: `HostInventoryView`, `IncidentListView`, and `AlertRuleBuilderView`
- **`ui/packages/mfe-hosts/src/HostInventoryView.tsx`**: Wired `onInContextHelpClick={() => dispatch(openHelpDrawer('hosts'))}` on `PageHeader`. Added contextual `<EmptyState>` (`icon="hosts"`, `emptyStates.servers.*` copy, `"Add your first server"` -> `#/integrations?wizard=add-server`, `"Learn more"` -> `openHelpDrawer('hosts')`, `"Explore with sample data"` -> `setDataMode('demo')`) when `!loading && !error && hosts.length === 0`, while preserving `DataTable` `emptyMessage` when hosts exist but filters exclude them.
- **`ui/packages/mfe-incidents/src/IncidentListView.tsx`**: Wired `onInContextHelpClick={() => dispatch(openHelpDrawer('problems'))}` on `PageHeader`. Upgraded `<EmptyState>` (`icon="incidents"`, `emptyStates.problems.*` copy, `"View Alert Rules"` -> `#/alert-rules`, `"Learn more"` -> `openHelpDrawer('problems')`, and sample data CTA when not in demo mode).
- **`ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx`**: Wired `onInContextHelpClick={() => dispatch(openHelpDrawer('alerts'))}` on `PageHeader`. Upgraded `<EmptyState>` (`icon="alerts"`, `emptyStates.alerts.*` copy, `"Create rule from template"` calling `applyHighCpuTemplate` to populate the High CPU starter rule, `"Learn more"` -> `openHelpDrawer('alerts')`, and sample data CTA when not in demo mode).

### Task 2: `LogExplorerView`, `TopologyView`, and `AdminView`
- **`ui/packages/mfe-logs/src/LogExplorerView.tsx`**: Wired `onInContextHelpClick={() => dispatch(openHelpDrawer('logs'))}` on `PageHeader`. Added contextual `<EmptyState>` (`icon="logs"`, `emptyStates.logs.*` copy, `"Add a server"` -> `#/integrations?wizard=add-server`, `"Learn more"` -> `openHelpDrawer('logs')`, and sample data CTA) when `!loading && !error && entries.length === 0 && !search && !hostId`.
- **`ui/packages/mfe-topology/src/TopologyView.tsx`**: Wired `onInContextHelpClick={() => dispatch(openHelpDrawer('topology'))}` on `PageHeader`. Upgraded `<EmptyState>` (`icon="topology"`, `emptyStates.topology.*` copy, `"Connect your CMDB"` -> `#/integrations`, `"Learn more"` -> `openHelpDrawer('topology')`, and sample data CTA).
- **`ui/packages/mfe-admin/src/AdminView.tsx`**: Wired `onInContextHelpClick={() => dispatch(openHelpDrawer('admin'))}` on `PageHeader`. Upgraded empty states for entity resolution candidates, confirmed merge links, audit logs (when `auditLogs.length === 0`), SSO providers, and LDAP servers to contextual `<EmptyState>` components with `"Learn more"` opening `openHelpDrawer('admin')`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Removed unsupported `ref` prop from Design System `Input` in `AlertRuleBuilderView.tsx`**
- **Found during:** Task 1 verification (`tsc --noEmit`)
- **Issue:** `Input` in `@hummingbird/design-system` is typed as `InputHTMLAttributes<HTMLInputElement>` without `forwardRef`, causing `TS2322` when passing `ref={nameInputRef}`.
- **Fix:** Removed `nameInputRef` and kept `applyHighCpuTemplate` populating all High CPU starter fields and displaying an informational toast.
- **Files modified:** `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx`

## Verification

- `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`):
  - **0 TypeScript errors** in all 6 modified MFE packages (`mfe-hosts`, `mfe-incidents`, `mfe-alerts`, `mfe-logs`, `mfe-topology`, `mfe-admin`).
  - Note: `tsc --noEmit` exited with code `2` due to 6 pre-existing/parallel-wave errors in `packages/mfe-connections` (`AddServerWizard.tsx`, `RemoteMonitorWizard.tsx`, `ConnectionsHubView.tsx`), which are outside Plan `23-05`.
- `Push-Location ui; npx vitest run packages/mfe-hosts packages/mfe-incidents packages/mfe-topology packages/mfe-admin; Pop-Location`:
  - **4 test files passed, 14 tests passed** (`IncidentListView.test.tsx`: 3, `AdminView.test.tsx`: 3, `HostInventoryView.test.tsx`: 3, `TopologyView.test.tsx`: 5), exit code `0`.

## Self-Check: PASSED

- All 6 target MFE view files modified on disk; `23-05-SUMMARY.md` written.
- No `git commit` or `git push` executed per orchestrator instructions.
