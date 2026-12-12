# Phase 35 (U14): Service Health, SLOs and Capacity — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 5: Phase U14 `U14-01`..`U14-06`, lines 442–451 — "needs backend work"; Section 4 Global UI Rules, lines 175–192; Section 9 Rules for AI, lines 602–627).
**Milestone:** `v2.5 UI/UX Overhaul` (Phase 35).
**Previous Phase:** Phase 34 (`U13: Dashboards and Reports`) — complete and merged. `ServiceHealthSlosView` in `ui/packages/shell/src/layout/ReportViews.tsx` was intentionally left as a placeholder for this phase; U13 `sla_slo` / `capacity` report types exist and must consume real U14 data (or stay honest) rather than fabricated numbers.

## Phase Goal & Requirements

Deliver a truthful, deterministic, data-backed **Service Health, SLOs and Capacity** experience backed by real Postgres/ClickHouse/FastAPI computation:

- **U14-01 (Services list):** Business services with health, SLO status, open problems, owner.
- **U14-02 (SLO definition UI):** Choose a service and indicator (`availability` / `latency` / `errors`), target and window; error-budget burn shown (`DIFF-03`).
- **U14-03 (Real SLA numbers — F-08):** Replace the hardcoded `"99.98%"` and `"68% headroom"` everywhere they appear: compute from data, or hide until available. Never fabricate.
- **U14-04 (Capacity forecast view — DIFF-04):** `"Disk X full in ~12 days"` with confidence range (deterministic statistical forecast, e.g. linear regression with prediction interval; insufficient data → honest "not enough data").
- **U14-05 (Change correlation view — DIFF-01):** Problems annotated with `"started 4 min after deploy Y"` (uses real change/deploy events if they exist; otherwise define a minimal audited change-event ingest and say so).
- **U14-06 (Executive view):** One-page summary — availability vs target, problems by severity, top risks, trend; exportable (reuse U13 offline PDF/CSV writer + export utils).

## Hard Constraints & Architecture Conventions

- **Honesty (`AGENTS.md`, `F-08`, `F-34`):** Deterministic-first; never show a number that was not computed from real data. Hide/"not enough data" states instead of placeholders. No LLM involvement in SLO/forecast math.
- **Security `[HUMAN REVIEW]`:** Postgres `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) on any new tables (services, SLOs, change events, etc.); ClickHouse queries bound by `tenant_id`; RBAC (`require_permission` + new permissions in `api/app/rbac.py`); every new route must satisfy `tests/api/pytest/test_rbac_matrix_api.py::test_no_endpoint_missing_auth_dependency` (`__authz__` dependency); `PostgresAuditLogger` on SLO/service/change-event mutations.
- **Bounded resources:** Hard caps on query windows, forecast horizons, series counts, and result sizes.
- **Air-gapped / Offline UI:** Zero external CDNs; zero new npm/pip packages unless explicitly justified (prefer pure-Python stats and existing `echarts`).
- **Shared Primitives:** Reuse `@hummingbird/design-system`, `@hummingbird/shell` (`en.json`, `useI18n()`), U13 `pdf_writer.py` / `exportUtils.ts`.
- **Testing & Tooling:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`); `$env:PYTHONPATH='api;.';` when importing `app`.
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - UI: `npm --prefix ui run lint`, `npm --prefix ui test -- --run ...`, `npm --prefix ui run build`.
  - Playwright: `Set-Location ui; $env:NODE_PATH=(Resolve-Path node_modules).Path; npx playwright test ...; Set-Location ..`.
  - React Router from `'react-router'`; FastAPI route inspection via `app.openapi()['paths']`.
  - Preserve `NavigationAndI18n.test.tsx` (`Primary sections` `<= 9` viewer links), `e2e/truth.spec.ts`, `e2e/navigation.spec.ts`, `e2e/a11y.spec.ts`.
  - Zero `U15+` scope creep (no Help Center, command palette, design-system overhaul).
