# Phase 26 (U5): Servers & Devices (replaces Monitored Estate) — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 1 `F-19`, `F-38`, Section 4, Section 5 Phase U5, Section 6, Section 9)
**Milestone:** v2.5 UI/UX Overhaul (User-First, SaaS-Grade, Pitch-Ready)
**Goal:** Turn Servers & Devices into a rich, truthful inventory and host-operations workspace with matching Home KPIs, useful columns & resource bars, grouping/filtering, full Host Detail view, bulk/row actions, not-reporting diagnostics, maintenance windows, CSV/tag import-export, and agent management.

## Scope (Phase U5 Tasks: `U5-01..U5-10`)

- **U5-01: Real KPI strip**
  - Total, Healthy, Warning, Not reporting, plus `"Add server"` button (`#/integrations?wizard=add-server`).
  - Numbers match Home (`summarySlice` / `useFleetSummary()` when unfiltered in live mode).
- **U5-02: Useful table columns (`F-19`, `F-38`)**
  - Columns: Name, Status (icon + text, never color-only), Type (`Server` / `Network device` / `Database` / `Container host`), OS + version, CPU %, Memory %, Disk % (mini bars or `n/a` when not yet reported), Last seen (relative `"12 s ago"` with exact ISO on hover), Agent version, Tags/Group, Owner.
  - Column chooser, saved views, and density toggle (`Comfortable` / `Compact`).
- **U5-03: Filters and grouping**
  - Filter by status, type, OS, tag, group, source (`agent` / `remote` / `simulated`), `"has open problem"`.
  - Group by tag / site / environment; search by name / IP.
- **U5-04: Host detail page**
  - Overview (health, key metrics mini-charts, open problems, recent logs, recent changes, topology neighbors), tabs: `Metrics`, `Logs`, `Processes/Services`, `Connections`, `Properties/Tags`, `History`.
  - Accessible via clicking a host or `#/servers/:hostId` (and drawer/detail view).
- **U5-05: Row actions**
  - `View`, `Open metrics`, `Open logs`, `Add tag`, `Mute / Maintenance window`, `Remove`, `Copy ID`; bulk actions for selected rows.
- **U5-06: Not-reporting explanation**
  - If a host is stale/offline: `"No data for X min. Possible causes: agent stopped, network blocked, host down"` with a troubleshooting link (`InContextHelpDrawer` or `#/help/guides`).
- **U5-07: Maintenance windows**
  - Schedule a mute/maintenance window for hosts/groups with reason; shown on rows, suppresses alerts, and audited.
- **U5-08: Inventory import/export**
  - CSV export, tag import, and CMDB sync status shown if connected.
- **U5-09: Agent management panel**
  - Version, update status, config state; `"Update agent"` action (admin-gated); fleet filter `"outdated agents"`.
- **U5-10: Empty state**
  - Illustration and `"Add your first server"` wizard launch (`#/integrations?wizard=add-server`).

## Constraints & Hard Rules
- **Truthful data only:** Do NOT invent CPU/Mem/Disk percentages or agent versions on live hosts if not returned by backend — show `n/a` when unavailable, or extend `api/app/routers/hosts.py` + `api/app/storage.py` cleanly to return real host inventory/metric summaries when available!
- **Multi-tenancy & RBAC:** Any new backend endpoints (host detail, tags/owner, maintenance windows, agent update) MUST enforce `tenant_id` (PostgreSQL `FORCE ROW LEVEL SECURITY` / ClickHouse `tenant_id` binding) and `require_role` / `require_permission` + audit logging.
- **Offline / Air-gapped:** Zero external CDNs, fonts, scripts, or images.
- **Preserve U0–U4 guarantees:** Keep `e2e/truth.spec.ts`, `e2e/navigation.spec.ts`, `e2e/onboarding.spec.ts`, `HostInventoryView.test.tsx`, `ErrorPanel`, `FreshnessBadge`, and `DataTable` virtualization working.
