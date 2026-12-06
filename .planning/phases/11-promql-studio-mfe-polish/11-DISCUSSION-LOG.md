# Phase 11: Problems & RCA Hub, Performance Explorer, Estate & SLA Reports - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-06
**Phase:** 11-promql-studio-mfe-polish
**Areas discussed:** Performance Explorer & PromQL Studio UX, 10k+ Host & Log Table Virtualization, Operational MFE Polish & Demo Parity, Critical-Flow Playwright E2E Scope

---

## Performance Explorer & PromQL Studio UX (#/metrics)

| Option | Description | Selected |
|--------|-------------|----------|
| Visual Builder default + toggleable PromQL Studio drawer/mode | Operators pick metric, aggregation, and host/label filters visually; clicking "PromQL Mode" opens raw PromQL input with `/labels` and `/series` autocomplete | ✓ |
| PromQL Studio editor always visible at top | Raw PromQL query input first with quick-insert metric chips below | |
| Split tabs (Visual Explorer tab vs PromQL Studio tab) | Separate tabs inside `#/metrics` | |

| Option | Description | Selected |
|--------|-------------|----------|
| Range Chart + Instant Table toggle + Live Push SSE switch | Supports `/api/v1/promql/query_range`, `/api/v1/promql/query`, and `v2.1` `/api/v1/metrics/stream?source=gateway` | ✓ |
| Range Chart only + Live Push SSE | Skip instant vector table view | |

**User's choice:** Visual Builder default + toggleable PromQL Studio drawer/mode; Range Chart + Instant Table toggle + Live Push SSE switch.

---

## 10k+ Host & Log Table Virtualization (#/hosts, #/logs)

| Option | Description | Selected |
|--------|-------------|----------|
| Shared zero-dependency `VirtualTable` in `@hummingbird/design-system` | Fixed row height windowing with keyboard Up/Down/PageUp/PageDown + ARIA `rowindex`, reused by both `mfe-hosts` (10,000+ hosts) and `mfe-logs` | ✓ |
| Local windowing inside `mfe-hosts` and `mfe-logs` separately | Keep `TableRegion` unchanged in design-system | |
| Add `@tanstack/react-virtual` npm dependency | Install external virtualization package | |

**User's choice:** Shared zero-dependency `VirtualTable` in `@hummingbird/design-system`.

---

## Operational MFE Polish & Demo Parity (#/incidents, #/alerts, #/admin)

| Option | Description | Selected |
|--------|-------------|----------|
| Full Charcoal/Alabaster + Pitch Demo parity across all 5 operational MFEs + SLA & Capacity summary cards in `mfe-admin` | Upgrade `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents` (`AiEvidenceDrawer`), and `mfe-admin` with native Drawers, StatusPills, KpiSparkCards, and `dataMode==='demo'` fixtures (including 10,000+ demo hosts); keep 2D Cytoscape default in `mfe-topology` | ✓ |
| Styling & Drawer polish only | Upgrade tokens and Drawers without adding demo fixtures or SLA cards to `mfe-admin` | |

**User's choice:** Full Charcoal/Alabaster + Pitch Demo parity across all 5 operational MFEs + SLA & Capacity summary cards in `mfe-admin`.

---

## Critical-Flow Playwright E2E Scope & Draft Plan Handling

| Option | Description | Selected |
|--------|-------------|----------|
| Full 6-journey air-gap Playwright suite (`verify_critical_flows.py`) | SignInModal (Bearer + MNC Demo), `#/connections` onboarding/dry-run, `#/metrics` Visual/PromQL `query_range` + Live Push, `#/hosts` 10k+ virtualized scroll/filter, `#/alerts` -> `#/incidents` -> `AiEvidenceDrawer`, `#/admin` SLA cards + `#/topology` 2D Cytoscape default, Dark/Light + `1440x900` & `375x812`, zero external requests/console errors | ✓ |
| Metrics + Incidents + Hosts E2E only | Keep E2E focused on the new Phase 11 views only | |

| Option | Description | Selected |
|--------|-------------|----------|
| Keep `11-01-PLAN.md` intact and add verified wave plans (`11-02..11-0N-PLAN.md`) during `/gsd-plan-phase 11` | Matches Phase 10's approach | ✓ |
| Replace `11-01-PLAN.md` directly during `/gsd-plan-phase 11` | Overwrite existing draft | |

**User's choice:** Full 6-journey air-gap Playwright suite; keep `11-01-PLAN.md` intact and supplement with verified wave plans.

---

## the agent's Discretion

- Exact StyleX spacing tokens, virtual overscan row count, deterministic 10k-host generator fields, and SLA/Capacity demo metric values.

## Deferred Ideas

None — discussion stayed within phase scope.
