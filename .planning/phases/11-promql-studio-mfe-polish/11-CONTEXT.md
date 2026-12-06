# Phase 11: Problems & RCA Hub, Performance Explorer, Estate & SLA Reports - Context

**Gathered:** 2026-12-06
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver the Customer-First Performance Explorer & PromQL Studio (`#/metrics`, `@hummingbird/mfe-metrics`) wired to `api/app/routers/promql.py` + Live Push SSE, apply Charcoal/Alabaster StyleX polish, native `<dialog closedby="any">` `Drawer`/`Modal` primitives, and `uiShell.dataMode === 'demo'` Pitch Demo parity across operational MFEs (`mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents` including `IncidentListView` & `AiEvidenceDrawer`, and `mfe-admin` with SLA & Capacity summary cards), implement zero-dependency `10,000+`-row table virtualization in `@hummingbird/design-system` for `mfe-hosts` and `mfe-logs`, preserve 2D Cytoscape as default in `mfe-topology`, and verify all critical flows in `ui/e2e/verify_critical_flows.py` (`SAAS-05a`, `SAAS-05b`). Existing draft [11-01-PLAN.md](.planning/phases/11-promql-studio-mfe-polish/11-01-PLAN.md) is kept intact and supplemented with verified wave plans (`11-02..11-0N-PLAN.md`) during `/gsd-plan-phase 11`.

</domain>

<decisions>
## Implementation Decisions

### Performance Explorer & PromQL Studio (`#/metrics` — `SAAS-05a`)
- **D-01:** Present a **Visual Metric Builder** (metric selector, aggregation, host/label filters) as the default view in `#/metrics`, with a toggleable **PromQL Studio** drawer/mode providing raw PromQL expression input and autocomplete/discovery wired to `GET /api/v1/promql/labels` and `GET /api/v1/promql/series`.
- **D-02:** Support both **Range Chart** (`GET|POST /api/v1/promql/query_range`) and **Instant Table** (`GET|POST /api/v1/promql/query`) result views, plus a toggleable **Live Push SSE** switch (`/api/v1/metrics/stream?source=gateway`) and `ClickHouse` historical backfill parity.
- **D-03:** Honor `uiShell.dataMode === 'demo'` in `#/metrics` with deterministic client-side range/instant series and label/series autocomplete fixtures (re-fetching live endpoints immediately when switched back to `'live'`).

### 10,000+ Host & Log Table Virtualization (`#/hosts`, `#/logs` — `SAAS-05b`)
- **D-04:** Implement a shared zero-dependency `VirtualTable` primitive in `@hummingbird/design-system` using fixed-row-height windowing with keyboard navigation (`ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`) and ARIA `rowindex` attributes — **Reversibility:** `costly` — adding a shared primitive in `@hummingbird/design-system` exports a new public component consumed by both `mfe-hosts` and `mfe-logs`.
- **D-05:** Wire `VirtualTable` into `HostInventoryView.tsx` (`mfe-hosts`) and `LogExplorerView.tsx` (`mfe-logs`), and include a deterministic `10,000+`-host Pitch Demo dataset when `uiShell.dataMode === 'demo'` so smooth virtualized scrolling and filtering work offline.

### Operational MFE Polish, SLA Cards & Demo Parity (`#/incidents`, `#/alerts`, `#/admin`, `#/topology`)
- **D-06:** Apply full Charcoal Dark / Alabaster Light StyleX polish, `StatusPill`/`KpiSparkCard` summary strips, native `Drawer`/`Modal` inspection, and `uiShell.dataMode === 'demo'` Pitch Demo fixtures across `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents` (`IncidentListView.tsx` + `AiEvidenceDrawer.tsx`), and `mfe-admin` (`AdminView.tsx`).
- **D-07:** Add **SLA & Capacity Reports** summary cards (`KpiSparkCard` / `StatusPill` compliance & headroom view) to `AdminView.tsx` (`mfe-admin`) alongside existing entity resolution controls.
- **D-08:** Preserve **2D Cytoscape** as the default topology view with blast-radius highlighting in `@hummingbird/mfe-topology` (`01-improvements.md §9`).

### Critical-Flow Playwright E2E Suite (`verify_critical_flows.py`)
- **D-09:** Create `ui/e2e/verify_critical_flows.py` covering all 6 critical journeys against `vite preview`: (1) `SignInModal` (`API Bearer` + `MNC Demo`), (2) `#/connections` onboarding/dry-run, (3) `#/metrics` Visual Builder + PromQL Studio `query_range` + Live Push toggle, (4) `#/hosts` `10,000+` virtualized scroll/filter, (5) `#/alerts` -> `#/incidents` -> `AiEvidenceDrawer` inspection, and (6) `#/admin` SLA cards + `#/topology` 2D Cytoscape default — asserting `0` external requests, `0` console/page errors, Dark & Light themes, and `1440x900` + `375x812` viewports.

### Existing Draft Plan Handling
- **D-10:** Keep `11-01-PLAN.md` intact on disk as the architectural overview draft and generate verified executable wave plans (`11-02..11-0N-PLAN.md`) during `/gsd-plan-phase 11` (matching Phase 10's approach).

### the agent's Discretion
- Exact StyleX spacing tokens, virtual overscan row count, deterministic 10k-host generator fields, and SLA/Capacity demo metric values.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Planning & Requirements Specs
- `ai-workspace/prompts/specs/01-improvements.md` §9 — 2D Cytoscape default topology requirement
- `ai-workspace/plans/hummingbird-v2-saas-ui-plan.md` — Phase 11 Performance Explorer, Problems & RCA Hub, Monitored Estate, and SLA & Capacity scope
- `.planning/phases/11-promql-studio-mfe-polish/11-01-PLAN.md` — Existing Phase 11 draft plan to keep intact and supplement
- `.planning/REQUIREMENTS.md` — `SAAS-05a`, `SAAS-05b` requirement definitions
- `.planning/phases/10-connections-data-sources-hub/10-CONTEXT.md` & `.planning/phases/07-charcoal-saas-design-system-shell-auth/07-01-SUMMARY.md` — Locked Charcoal/Alabaster StyleX, native `Drawer`, and `uiShell.dataMode` patterns

### Existing Codebase Contracts
- `api/app/routers/promql.py` — `/api/v1/promql/query`, `/query_range`, `/series`, `/labels`, `/label/{name}/values`
- `ui/packages/design-system/src/index.ts` — Design system primitives (`TableRegion`, `Drawer`, `Modal`, `KpiSparkCard`, `StatusPill`, `ToastRegion`, etc.)
- `ui/packages/mfe-metrics/src/MetricsView.tsx` — Current `#/metrics` implementation
- `ui/packages/mfe-hosts/src/HostInventoryView.tsx` — Current `#/hosts` implementation
- `ui/packages/mfe-logs/src/LogExplorerView.tsx` — Current `#/logs` implementation
- `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx` — Current `#/alerts` implementation
- `ui/packages/mfe-incidents/src/IncidentListView.tsx` & `AiEvidenceDrawer.tsx` — Current `#/incidents` implementation
- `ui/packages/mfe-admin/src/AdminView.tsx` — Current `#/admin` implementation
- `ui/packages/mfe-topology/src/TopologyView.tsx` — Current `#/topology` 2D Cytoscape view
- `ui/e2e/verify_phase10_connections.py` & `ui/e2e/verify_phase7_saas_shell.py` — Existing air-gap Playwright E2E patterns

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `@hummingbird/design-system`: `Card`, `Button`, `Input`, `Select`, `Badge`, `TableRegion`, `EmptyState`, `KpiSparkCard`, `StatusPill`, `Drawer`, `Modal`, `ToastRegion`, `Icon`.
- `@hummingbird/shell`: `apiFetch`, `resolveTheme`, `navigateToHost`, `useAppDispatch`, `useAppSelector`, `uiShell.dataMode`, `auth.token`.

### Established Patterns
- StyleX longhand-only CSS rules using `tokens.*` (zero shorthand border/margin/padding/background, zero external network assets).
- Native `<dialog closedby="any">` `Drawer`/`Modal` primitives for detail inspection and query/builder drawers.
- Offline `vite preview` Playwright E2E harness asserting `woff2_200=6`, `external=0`, `errors=0`, Dark/Light themes, and `1440x900` + `375x812` viewports.

### Integration Points
- `api/app/routers/promql.py` endpoints mounted under `/api/v1/promql/*`.
- Note: `11-01-PLAN.md` lists `IncidentsView.tsx`, whereas the actual file on disk is `ui/packages/mfe-incidents/src/IncidentListView.tsx`.

</code_context>

<specifics>
## Specific Ideas

- Keep `11-01-PLAN.md` intact on disk and add verified wave plans (`11-02..11-0N-PLAN.md`) during `/gsd-plan-phase 11`.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 11-promql-studio-mfe-polish*
*Context gathered: 2026-12-06*
