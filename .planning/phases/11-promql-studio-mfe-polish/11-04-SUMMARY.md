---
phase: 11-promql-studio-mfe-polish
plan: 04
subsystem: ui
tags: [react, stylex, virtual-table, drawer, kpi-spark-card, status-pill, cytoscape, vitest]

requires:
  - phase: 11-promql-studio-mfe-polish
    provides: VirtualTable primitive (11-02) and PromQL Studio / demo-mode lifecycle pattern (11-03)
  - phase: 07-charcoal-saas-design-system-shell-auth
    provides: Charcoal/Alabaster StyleX tokens, native Drawer, KpiSparkCard, StatusPill, ToastRegion, and uiShell.dataMode
provides:
  - 10,000+ row VirtualTable, KpiSparkCard strip, StatusPill, native Drawer, and demo/live parity in mfe-hosts and mfe-logs
  - Native <dialog closedby="any"> Drawer in AiEvidenceDrawer and KpiSparkCard/StatusPill/demo parity in mfe-incidents
  - KpiSparkCard, StatusPill, ToastRegion, native Drawer rule preview, and demo/live parity in mfe-alerts
  - SLA & Capacity Reports KpiSparkCard strip, StatusPill, and demo/live parity in mfe-admin
  - Preserved 2D Cytoscape default topology (activeTab='map', layoutName='cose') with demo/live parity in mfe-topology
affects: [11-05, verify_critical_flows, mfe-hosts, mfe-logs, mfe-alerts, mfe-incidents, mfe-admin, mfe-topology]

actuals:
  tasks: 2
  commits: 4
  plan_head_before: a45bb5b5b748ff5ae8f10b6db5591bfa2f215389
  plan_head_after: 5d4cc0ee86742e559f7a26b35b971cb67d7b74d7

tech-stack:
  added: []
  patterns:
    - "VirtualTable 10,000-host client-side deterministic generator (prod-core-00001..prod-core-10000) in demo mode with O(viewport) DOM nodes"
    - "Native <dialog closedby='any'> Drawer for host/log/alert-rule/AI-RCA inspection across operational MFEs"
    - "prevDataModeRef + epochRef + AbortController demo/live reload lifecycle across all operational MFEs"

key-files:
  created:
    - ui/packages/mfe-hosts/src/HostInventoryView.test.tsx
    - ui/packages/mfe-incidents/src/IncidentListView.test.tsx
  modified:
    - ui/packages/mfe-hosts/src/HostInventoryView.tsx
    - ui/packages/mfe-hosts/src/hosts.stylex.ts
    - ui/packages/mfe-logs/src/LogExplorerView.tsx
    - ui/packages/mfe-logs/src/logs.stylex.ts
    - ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx
    - ui/packages/mfe-alerts/src/alerts.stylex.ts
    - ui/packages/mfe-incidents/src/IncidentListView.tsx
    - ui/packages/mfe-incidents/src/AiEvidenceDrawer.tsx
    - ui/packages/mfe-incidents/src/incidents.stylex.ts
    - ui/packages/mfe-admin/src/AdminView.tsx
    - ui/packages/mfe-admin/src/admin.stylex.ts
    - ui/packages/mfe-topology/src/TopologyView.tsx

key-decisions:
  - "Kept 2D Cytoscape (activeTab='map', layoutName='cose') as default in TopologyView while adding deterministic demo topology + CMDB diff fixtures for offline Pitch Demo parity"
  - "Converted all margin/padding/inset shorthands in hosts.stylex.ts, logs.stylex.ts, alerts.stylex.ts, incidents.stylex.ts, and admin.stylex.ts to StyleX longhand properties"

patterns-established:
  - "Operational MFE polish: KpiSparkCard top strip + StatusPill health indicators + native Drawer detail inspection + uiShell.dataMode demo/live parity"

requirements-completed: [SAAS-05a, SAAS-05b]

coverage:
  - id: D1
    description: "HostInventoryView and LogExplorerView use VirtualTable for 10,000+ rows with O(viewport) DOM nodes and deterministic demo datasets"
    requirement: SAAS-05b
    verification:
      - kind: unit
        ref: "ui/packages/mfe-hosts/src/HostInventoryView.test.tsx#generates 10,000 deterministic hosts in demo mode with O(viewport) DOM nodes and filters by host ID"
        status: pass
      - kind: unit
        ref: "ui/packages/mfe-hosts/src/HostInventoryView.test.tsx#opens native Drawer when a host row is activated and provides metrics/logs drill buttons"
        status: pass
      - kind: unit
        ref: "ui/packages/mfe-hosts/src/HostInventoryView.test.tsx#triggers /api/v1/hosts fetch immediately when switching from demo to live mode"
        status: pass
    human_judgment: false
  - id: D2
    description: "AiEvidenceDrawer uses native <dialog closedby='any'> Drawer and mfe-incidents supports demo/live parity"
    requirement: SAAS-05a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-incidents/src/IncidentListView.test.tsx#renders deterministic incidents with KpiSparkCard strip and StatusPill in demo mode with zero network calls"
        status: pass
      - kind: unit
        ref: "ui/packages/mfe-incidents/src/IncidentListView.test.tsx#opens AiEvidenceDrawer inside native <dialog closedby='any'> Drawer with deterministic RCA evidence in demo mode"
        status: pass
      - kind: unit
        ref: "ui/packages/mfe-incidents/src/IncidentListView.test.tsx#triggers /api/v1/incidents fetch immediately when switching from demo to live mode"
        status: pass
    human_judgment: false
  - id: D3
    description: "AdminView renders SLA & Capacity Reports KpiSparkCard strip and TopologyView preserves 2D Cytoscape default with demo/live parity"
    requirement: SAAS-05b
    verification:
      - kind: unit
        ref: "ui/packages/mfe-admin/src/AdminView.test.tsx"
        status: pass
      - kind: unit
        ref: "ui/packages/mfe-topology/src/TopologyView.test.tsx"
        status: pass
    human_judgment: false

duration: 5min
completed: 2026-12-06
status: complete
---

# Phase 11 Plan 04: Operational MFE Polish, VirtualTable & SLA Reports Summary

**Operational MFE Charcoal/Alabaster StyleX polish across `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents`, `mfe-admin`, and `mfe-topology`: `VirtualTable` for 10,000+ hosts/logs, native `<dialog closedby="any">` `Drawer` in `AiEvidenceDrawer` & detail views, SLA & Capacity Reports cards in `AdminView`, preserved 2D Cytoscape default in `TopologyView`, and `uiShell.dataMode === 'demo'` parity**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-06T07:53:40Z
- **Completed:** 2026-12-06T07:58:45Z
- **Tasks:** 2
- **Files modified:** 14

## Accomplishments
- Wired `VirtualTable`, `KpiSparkCard` strip, `StatusPill`, native `Drawer`, and `generateDemoHosts(10_000)` (`prod-core-00001`..`prod-core-10000`) into `HostInventoryView.tsx` and `LogExplorerView.tsx`, converting `hosts.stylex.ts` and `logs.stylex.ts` to StyleX longhand-only rules.
- Replaced the custom `<aside>` backdrop in `AiEvidenceDrawer.tsx` with `@hummingbird/design-system` `Drawer` (`<dialog closedby="any">`) and added deterministic demo RCA + `KpiSparkCard`/`StatusPill` polish to `IncidentListView.tsx`.
- Added `KpiSparkCard` summary strip, `StatusPill`, `ToastRegion`, native `Drawer` rule preview, and demo/live parity to `AlertRuleBuilderView.tsx`.
- Added **SLA & Capacity Reports** `KpiSparkCard` strip (Fleet SLA Uptime `99.98%`, Ingestion Headroom `68%`, Storage Retention `30d / 7d`, Entity Resolution Match `94.2%`), `StatusPill`, and demo/live parity to `AdminView.tsx`.
- Preserved 2D Cytoscape (`activeTab = 'map'`, `layoutName = 'cose'`) as default in `TopologyView.tsx` while adding deterministic demo topology + CMDB diff fixtures.
- Verified with `tsc --noEmit` (exit 0), full Vitest suite (`11` files, `53/53` tests passing), and `vite build` (`3.28s`).

## Task Commits

Each task was committed atomically following TDD RED -> GREEN:

1. **Task 1 (RED): Add failing tests for HostInventoryView VirtualTable, Drawer, and demo/live parity** - `bf64c4d` (test)
2. **Task 1 (GREEN): Wire VirtualTable (10k+ demo hosts & logs), KpiSparkCard, StatusPill, and Drawer** - `1de8f4c` (feat)
3. **Task 2 (RED): Add failing tests for IncidentListView, native AiEvidenceDrawer, and demo/live parity** - `5dc738d` (test)
4. **Task 2 (GREEN): Polish mfe-alerts, mfe-incidents, mfe-admin (SLA cards), and mfe-topology (2D Cytoscape + demo parity)** - `5d4cc0e` (feat)

## Files Created/Modified
- `ui/packages/mfe-hosts/src/HostInventoryView.tsx` & `hosts.stylex.ts` - `VirtualTable` 10k+ hosts, `KpiSparkCard` strip, `StatusPill`, native `Drawer`, and demo/live lifecycle
- `ui/packages/mfe-hosts/src/HostInventoryView.test.tsx` - Vitest suite for 10k-host `VirtualTable`, filtering, native `Drawer`, and live reload
- `ui/packages/mfe-logs/src/LogExplorerView.tsx` & `logs.stylex.ts` - `VirtualTable` logs, `KpiSparkCard` strip, `StatusPill`, native `Drawer` JSON inspector, and demo/live lifecycle
- `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx` & `alerts.stylex.ts` - `KpiSparkCard` strip, `StatusPill`, `ToastRegion`, native `Drawer` rule preview, and demo/live mutations
- `ui/packages/mfe-incidents/src/IncidentListView.tsx`, `AiEvidenceDrawer.tsx`, `incidents.stylex.ts` - Native `<dialog closedby="any">` `Drawer`, `KpiSparkCard` strip, `StatusPill`, and demo/live RCA
- `ui/packages/mfe-incidents/src/IncidentListView.test.tsx` - Vitest suite for `IncidentListView`, native `AiEvidenceDrawer`, and demo/live reload
- `ui/packages/mfe-admin/src/AdminView.tsx` & `admin.stylex.ts` - SLA & Capacity Reports `KpiSparkCard` strip, `StatusPill`, and demo/live governance
- `ui/packages/mfe-topology/src/TopologyView.tsx` - Preserved 2D Cytoscape default (`cose`) + deterministic demo topology & CMDB diff

## Decisions Made
- Preserved `activeTab = 'map'` and `layoutName = 'cose'` in `TopologyView.tsx` while adding deterministic demo fixtures so existing `TopologyView.test.tsx` live-mode tests and offline Pitch Demo mode both work cleanly.
- Converted all CSS shorthands (`margin`, `padding`, `inset`) in the modified `.stylex.ts` files to longhand properties.

## Deviations from Plan

None - plan executed as written.

## Issues Encountered
- `VirtualTable` places `aria-label` on the outer `role="region"` container rather than the inner `<table role="grid">`, and `adminApi.ts` / `topologyApi.ts` export `SsoProviderConfig`, `TopologyGraphData`, and `CmdbDiffData` — updated test query and type imports accordingly before final verification.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- All operational MFEs (`mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents`, `mfe-admin`, `mfe-topology`) are ready for Wave 4 Playwright E2E verification (`ui/e2e/verify_critical_flows.py` in `11-05`).
- `11-01-PLAN.md` and `ROADMAP.md` were left untouched per dispatch instructions.

## Self-Check: PASSED
- All 14 created/modified files exist on disk.
- Commits `bf64c4d`, `1de8f4c`, `5dc738d`, `5d4cc0e` verified in `git log`.
- Verification: `npm --prefix ui run lint` (`tsc --noEmit`) passed (exit 0); `npm --prefix ui test` passed (`11` files, `53/53` tests); `npm --prefix ui run build` passed (`3.28s`).

---
*Phase: 11-promql-studio-mfe-polish*
*Completed: 2026-12-06*
