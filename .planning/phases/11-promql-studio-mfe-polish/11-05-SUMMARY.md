---
phase: 11-promql-studio-mfe-polish
plan: 05
subsystem: ui
tags: [playwright, e2e, vite-preview, air-gap, promql, virtual-table, stylex, vitest]

requires:
  - phase: 11-promql-studio-mfe-polish
    provides: PromQL Studio & Visual Metric Builder (11-03), 10k VirtualTable & operational MFE polish (11-04)
  - phase: 10-connections-data-sources-hub
    provides: verify_phase10_connections.py air-gap Playwright harness pattern
provides:
  - Consolidated 6-journey offline Playwright E2E verifier (`ui/e2e/verify_critical_flows.py`)
  - Full Phase 11 UI verification gate pass (lint, 53/53 Vitest, 785-module Vite build, 6-journey Playwright E2E)
affects: [phase-11-verification, saas-ui-gate]

actuals:
  tasks: 2
  commits: 1
  plan_head_before: ffd3ba36e2841f924330d9e7b7abfb9126412742
  plan_head_after: 9624a35ef39bd17fd70b44a78fbcecee23ea7097

tech-stack:
  added: []
  patterns:
    - "6-journey consolidated offline Playwright E2E verifier against vite preview with stateful /api/v1/** mock backend"
    - "Air-gap gate asserting woff2_200=6, external=0, console_errors=0, page_errors=0, Charcoal Dark rgb(18, 20, 23), Alabaster Light rgb(245, 246, 248), and 0 horizontal overflow at 1440x900 & 375x812"

key-files:
  created:
    - ui/e2e/verify_critical_flows.py
  modified: []

key-decisions:
  - "Matched verify_critical_flows.py PromQL mock routes to metricsApi.ts actual endpoints (/api/v1/query, /api/v1/query_range, /api/v1/labels, /api/v1/series, /api/v1/metrics/query, /api/v1/metrics/stream)"
  - "Verified Journey 1 MNC Demo activation via AppShell Pitch Demo button aria-pressed='true' and Journey 4 10,000-row VirtualTable scroll/filter in Pitch Demo mode"

patterns-established:
  - "Single-command UI release gate: tsc --noEmit + vitest run + vite build + python ui/e2e/verify_critical_flows.py"

requirements-completed: [SAAS-05a, SAAS-05b]

coverage:
  - id: D1
    description: "Consolidated 6-journey Playwright E2E verifier covers SignInModal, #/connections, #/metrics PromQL Studio + Live Push, #/hosts 10,000-row VirtualTable, #/alerts -> #/incidents -> AiEvidenceDrawer, and #/admin SLA cards + #/topology 2D Cytoscape"
    requirement: SAAS-05a
    verification:
      - kind: e2e
        ref: "python ui/e2e/verify_critical_flows.py"
        status: pass
    human_judgment: false
  - id: D2
    description: "Air-gap, Dark/Light theme, responsive viewport (1440x900 & 375x812), lint, Vitest, and Vite production build all pass with exit code 0"
    requirement: SAAS-05b
    verification:
      - kind: automated_ui
        ref: "npm --prefix ui run lint; npm --prefix ui test; npm --prefix ui run build; python ui/e2e/verify_critical_flows.py"
        status: pass
    human_judgment: false

duration: 5min
completed: 2026-12-06
status: complete
---

# Phase 11 Plan 05: Critical-Flow Playwright E2E & Full UI Gate Summary

**Consolidated 6-journey offline Playwright E2E verifier (`ui/e2e/verify_critical_flows.py`) passing all 6 critical journeys against `vite preview` with `woff2_200=6`, `external=0`, `errors=0`, Charcoal Dark / Alabaster Light parity, and full `lint` + `vitest` (`53/53`) + `vite build` (`785` modules) gate**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-06T07:59:41Z
- **Completed:** 2026-12-06T08:04:47Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments
- Created `ui/e2e/verify_critical_flows.py` modeled on `ui/e2e/verify_phase10_connections.py`, with a stateful `MockCriticalFlowsBackend` covering `/api/v1/query`, `/api/v1/query_range`, `/api/v1/labels`, `/api/v1/series`, `/api/v1/metrics/query`, `/api/v1/metrics/stream` (SSE), `/api/v1/hosts`, `/api/v1/logs/query`, `/api/v1/alerts/rules`, `/api/v1/incidents`, `/api/v1/incidents/*/rca`, `/api/v1/resolution/*`, `/api/v1/audit-logs`, `/api/v1/sso/providers`, `/api/v1/topology`, `/api/v1/topology/cmdb-diff`, and `/api/v1/connections/*` + `/api/v1/telemetry/*`.
- Executed all 6 critical user journeys against `vite preview`:
  - Journey 1: `SignInModal` (`API Token` + `MNC Demo` -> `Live`)
  - Journey 2: `#/connections` Universal Telemetry Studio (`Seed 5 Built-In Presets` + `Run Dry-Run Test`)
  - Journey 3: `#/metrics` Visual Metric Builder + `PromQL Studio` (`dialog[open][closedby="any"]`) + Instant Table + `Live Push` toggle
  - Journey 4: `#/hosts` `10,000`-row `VirtualTable` (`aria-rowcount="10000"`, `< 80` mounted `<tr>` nodes before/after scroll, `prod-core-00042` filter)
  - Journey 5: `#/alerts` rule preview drawer -> `#/incidents` -> `AiEvidenceDrawer` (`dialog[open][closedby="any"]`)
  - Journey 6: `#/admin` SLA & Capacity Reports cards (`Fleet SLA Uptime` `99.98%`) + `#/topology` 2D Cytoscape default canvas
- Verified full Phase 11 UI gate (`npm --prefix ui run lint`, `npm --prefix ui test`, `npm --prefix ui run build`, `python ui/e2e/verify_critical_flows.py`) with exit code 0 (`woff2_200=6`, `external=0`, `errors=0`, Dark `rgb(18, 20, 23)`, Light `rgb(245, 246, 248)`, `1440x900` & `375x812` zero horizontal overflow).

## Task Commits

1. **Task 1 & 2: Create `ui/e2e/verify_critical_flows.py` and run full Phase 11 UI gate** - `9624a35` (test)

## Files Created/Modified
- `ui/e2e/verify_critical_flows.py` - Consolidated 6-journey offline Playwright E2E verifier against `vite preview`

## Decisions Made
- Disambiguated Playwright strict-mode locators (`get_by_label("Metric", exact=True)` vs `ChartSkeleton` `aria-label="Loading metrics chart"`, and `studio.get_by_role("button", name="Close", exact=True).last` vs dialog header close icon) to match exact DOM attributes.

## Deviations from Plan

None - plan executed as written.

## Issues Encountered
- Initial E2E run hit three strict-mode locator mismatches (`Pitch Demo Mode — simulated local state` banner is scoped to `#/connections` rather than `AppShell`, `get_by_label("Metric")` matched `ChartSkeleton`, and `PromQL Studio` had two `Close` buttons); updated selectors in `ui/e2e/verify_critical_flows.py` and re-ran the full gate to green.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Phase 11 (`11-02`..`11-05`) is complete and ready for phase verification (`SAAS-05a`, `SAAS-05b`).
- `11-01-PLAN.md` and `ROADMAP.md` were left untouched per dispatch instructions.

## Self-Check: PASSED
- `ui/e2e/verify_critical_flows.py` exists on disk.
- Commit `9624a35` verified in `git log` (`plan_head_before: ffd3ba36e2841f924330d9e7b7abfb9126412742`, `plan_head_after: 9624a35ef39bd17fd70b44a78fbcecee23ea7097`).
- Full gate passed after final edit: `tsc --noEmit` (exit 0), `vitest run` (`11` files, `53/53` tests), `vite build` (`785` modules, `3.59s`), `python ui/e2e/verify_critical_flows.py` (`woff2_200=6, external=0, errors=0`).

---
*Phase: 11-promql-studio-mfe-polish*
*Completed: 2026-12-06*
