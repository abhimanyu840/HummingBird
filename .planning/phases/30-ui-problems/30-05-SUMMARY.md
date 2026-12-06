---
phase: 30-ui-problems
plan: 05
subsystem: ui
tags: [react, redux, stylex, datatable, incidents, problems, kpi, vitest]
requires:
  - 30-03
  - 30-04
provides:
  - "ui/packages/mfe-incidents/src/incidentsApi.ts (U9 typed DTOs and API clients)"
  - "ui/packages/mfe-incidents/src/rcaApi.ts (AI-16 submitRcaFeedback client)"
  - "ui/packages/mfe-incidents/src/incidentsSlice.ts (summary, selection, filters, localStorage savedViews)"
  - "ui/packages/mfe-incidents/src/IncidentListView.tsx (DataTable, honest KPIs, noise reduction banner, bulk ack, sandbox empty state)"
  - "ui/packages/mfe-incidents/src/IncidentListView.test.tsx (6 Vitest unit tests)"
affects:
  - ui/packages/mfe-incidents
key-files:
  created: []
  modified:
    - ui/packages/mfe-incidents/src/incidentsApi.ts
    - ui/packages/mfe-incidents/src/rcaApi.ts
    - ui/packages/mfe-incidents/src/incidentsSlice.ts
    - ui/packages/mfe-incidents/src/incidents.stylex.ts
    - ui/packages/mfe-incidents/src/IncidentListView.tsx
    - ui/packages/mfe-incidents/src/IncidentListView.test.tsx
decisions:
  - "Updated fetchIncidents to return { incidents, summary } while still supporting legacy array payloads for e2e/truth.spec.ts compatibility."
  - "Used @hummingbird/design-system DataTable with controlled rowSelection keyed by row.id for bulk acknowledge."
  - "Rendered empty-state title 'No problems right now. Everything monitored looks healthy.' directly in IncidentListView.tsx so Wave 3 passes cleanly before Wave 4 (30-06) en.json updates."
requirements: [U9-01, U9-02, U9-08, U9-09]
status: complete
commits: 3
plan_head_before: cdfef595c745499f6b8dd5ea82911b8c90fb00c8
plan_head_after: 2655ef6d65819f1b83edf576ee8fd3ec37b8a2ec
completed: 2026-12-07
---

# Phase 30 Plan 05: Problems List DataTable, Honest KPIs, Noise Reduction & Sandbox Empty State Summary

**Rebuilt `mfe-incidents` (`incidentsApi.ts`, `rcaApi.ts`, `incidentsSlice.ts`, `incidents.stylex.ts`, `IncidentListView.tsx`, `IncidentListView.test.tsx`) with a `DataTable`-backed Problems list, honest KPIs + real MTTR, noise reduction proof banner, saved views, bulk acknowledge, and sandbox-gated empty state.**

## Tasks Completed

1. **Task 1: Expand `incidentsApi.ts`, `rcaApi.ts`, and `incidentsSlice.ts` for U9 contracts**
   - Commit: `ec57c03` (`feat(30-05): expand incidentsApi, rcaApi, and incidentsSlice for U9 contracts`)
   - Extended `Incident` with `summary`, `rule_id`, `resolved_at`, `owner`, `muted_until`, `mute_reason`, `is_simulated`, `affected_count`, `alerts_grouped`.
   - Exported `IncidentsSummary`, `IncidentDetailDto`, `IncidentAlertDto`, `AffectedEntityDto`, `TimelineEventDto`, `SimilarProblemDto`, `SuggestedNextStepDto`, `IncidentCommentDto`, `StatusHistoryDto`, `IncidentTicketDto`, and `SavedProblemView`.
   - Updated `fetchIncidents` to return `{ incidents, summary }` (preserving array fallback), and added `fetchIncidentDetail`, `bulkAcknowledgeIncidents`, `muteIncident`, `assignIncident`, `addIncidentComment`, `createIncidentTicket`, `approveIncidentTicket`, and `simulateProblem`.
   - Added `submitRcaFeedback` (`AI-16`) to `rcaApi.ts`.
   - Extended `incidentsSlice.ts` with `summary`, `selectedIds`, `severityFilter`, `ownerFilter`, `searchQuery`, `savedViews` (persisted in `localStorage` `'hb.problems.savedViews.v1'` with try/catch), and `activeViewId`.

2. **Task 2: Rebuild `IncidentListView.tsx` and `incidents.stylex.ts`**
   - Commit: `6cc1595` (`feat(30-05): rebuild IncidentListView with DataTable, honest KPIs, and sandbox empty state`)
   - Rendered 4 `KpiSparkCard` components (`Open`, `Critical`, `Acknowledged`, `Resolved (24h)`) with zero fake sparklines and real MTTR subtitle (`MTTR <duration>`) strictly when `resolved_24h > 0 && mttr_seconds != null`.
   - Rendered the noise reduction proof banner (`"{alerts_grouped_total} alerts grouped into {problems_total} problems ({noise_reduction_pct}% fewer notifications)"`) strictly when `alerts_grouped_total > 0 && problems_total > 0`.
   - Added search, status, severity, and owner filters, `localStorage`-backed Saved Views bar, bulk acknowledge bar (`Acknowledge selected (N)`), and `@hummingbird/design-system` `DataTable` with all 8 columns + row actions (`View details`, `AI Evidence`).
   - Gated `"Simulate a problem"` on `effectiveSummary.sandbox_mode || dataMode === 'demo'` in the empty state (`"No problems right now. Everything monitored looks healthy."`).

3. **Task 3: Update `IncidentListView.test.tsx` for U9-01, U9-02, U9-08, U9-09**
   - Commit: `2655ef6` (`test(30-05): add Vitest coverage for U9-01, U9-02, U9-08, U9-09`)
   - Added 6 Vitest tests covering demo mode 8-column `DataTable` + honest KPIs + noise reduction banner, `AiEvidenceDrawer` `<dialog closedby="any">`, empty live mode with `sandbox_mode: false` vs `sandbox_mode: true` (`POST /api/v1/incidents/simulate`), bulk selection (`POST /api/v1/incidents/bulk-acknowledge`), and demo-to-live transition (`GET /api/v1/incidents`).

## Verification & Exact Command Outputs

1. **Lint & Build (`npm --prefix ui run lint ; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } ; npm --prefix ui run build`):**
   ```text
   > hummingbird-ui@0.2.0 lint
   > tsc --noEmit

   > hummingbird-ui@0.2.0 build
   > tsc -b && vite build

   vite v8.4.1 building client environment for production...
   transforming...
   ✓ 1355 modules transformed.
   ✓ built in 9.96s
   ```
   Exit code: `0`

2. **Vitest (`npm --prefix ui test -- packages/mfe-incidents`):**
   ```text
   > hummingbird-ui@0.2.0 test
   > vitest run packages/mfe-incidents

    ✓ packages/mfe-incidents/src/IncidentListView.test.tsx (6 tests) 859ms

    Test Files  1 passed (1)
         Tests  6 passed (6)
   ```
   Exit code: `0`

## Deviations from Plan

None - plan executed as written (with direct English empty-state title string in `IncidentListView.tsx` so Wave 3 tests pass before Wave 4 `30-06` `en.json` updates).

## Self-Check: PASSED

- `ui/packages/mfe-incidents/src/incidentsApi.ts`: FOUND
- `ui/packages/mfe-incidents/src/rcaApi.ts`: FOUND
- `ui/packages/mfe-incidents/src/incidentsSlice.ts`: FOUND
- `ui/packages/mfe-incidents/src/incidents.stylex.ts`: FOUND
- `ui/packages/mfe-incidents/src/IncidentListView.tsx`: FOUND
- `ui/packages/mfe-incidents/src/IncidentListView.test.tsx`: FOUND
- Commits `ec57c03`, `6cc1595`, `2655ef6`: FOUND in `HEAD`
