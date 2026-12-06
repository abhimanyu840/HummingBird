---
phase: 30-ui-problems
verified: 2026-12-07T04:16:05Z
status: passed
score: 10/10 must-haves verified
covered_files:
  - ".planning/phases/30-ui-problems/30-01-PLAN.md"
  - ".planning/phases/30-ui-problems/30-01-SUMMARY.md"
  - ".planning/phases/30-ui-problems/30-02-PLAN.md"
  - ".planning/phases/30-ui-problems/30-02-SUMMARY.md"
  - ".planning/phases/30-ui-problems/30-03-PLAN.md"
  - ".planning/phases/30-ui-problems/30-03-SUMMARY.md"
  - ".planning/phases/30-ui-problems/30-04-PLAN.md"
  - ".planning/phases/30-ui-problems/30-04-SUMMARY.md"
  - ".planning/phases/30-ui-problems/30-05-PLAN.md"
  - ".planning/phases/30-ui-problems/30-05-SUMMARY.md"
  - ".planning/phases/30-ui-problems/30-06-PLAN.md"
  - ".planning/phases/30-ui-problems/30-06-SUMMARY.md"
  - ".planning/phases/30-ui-problems/30-07-PLAN.md"
  - ".planning/phases/30-ui-problems/30-07-SUMMARY.md"
  - "api/app/config.py"
  - "api/app/main.py"
  - "api/app/routers/alerts.py"
  - "api/app/routers/incidents.py"
  - "api/app/routers/rca.py"
  - "api/tests/test_incidents_u9.py"
  - "e2e/problems-u9.spec.ts"
  - "storage/postgres/migrations/00012_problems_u9.sql"
  - "ui/packages/mfe-incidents/src/IncidentListView.test.tsx"
  - "ui/packages/mfe-incidents/src/IncidentListView.tsx"
  - "ui/packages/mfe-incidents/src/ProblemDetailView.test.tsx"
  - "ui/packages/mfe-incidents/src/ProblemDetailView.tsx"
  - "ui/packages/mfe-incidents/src/incidents.stylex.ts"
  - "ui/packages/mfe-incidents/src/incidentsApi.ts"
  - "ui/packages/mfe-incidents/src/incidentsSlice.ts"
  - "ui/packages/mfe-incidents/src/index.ts"
  - "ui/packages/mfe-incidents/src/rcaApi.ts"
  - "ui/packages/shell/src/i18n/en.json"
  - "ui/packages/shell/src/router/AppRouter.tsx"
covered_digest: "v4:sha256:9b676c0629781f47d293a96090bbf69d3f01a6e544fced1d1dfd95a82e2e8e1f"
behavior_unverified: 0
overrides_applied: 0
---

# Phase 30: U9 Problems Verification Report

**Phase Goal:** Replace the old "Problems & RCA" page with an evidence-backed, deterministic-first **Problems** experience (`ui/packages/mfe-incidents`) backed by real Postgres/ClickHouse/AI/RCA endpoints covering `U9-01`..`U9-10`.
**Verified:** 2026-12-07T04:16:05Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Requirement / Truth | Status | Evidence |
|---|---------------------|--------|----------|
| 1 | **U9-01 (Problems list):** 8 columns, filters, saved views, bulk acknowledge | ✓ VERIFIED | `ui/packages/mfe-incidents/src/IncidentListView.tsx:575-680,768` (`DataTable`, search/status/severity/owner filters, saved views, bulk ack); `api/app/routers/incidents.py:1202` (`POST /api/v1/incidents/bulk-acknowledge`). |
| 2 | **U9-02 (Honest KPIs — F-06):** `Open`, `Critical`, `Acknowledged`, `Resolved (24h)` with real MTTR (hidden when 0 resolved) and zero fake sparklines | ✓ VERIFIED | `ui/packages/mfe-incidents/src/IncidentListView.tsx:530-553` (4 `KpiSparkCard`s, no fake sparklines); `api/app/routers/alerts.py:554-598,1664` (`compute_incidents_summary`). |
| 3 | **U9-03 (Problem detail page):** `#/problems/:id` header actions and 7 sections (`What happened`, `Likely cause`, `Affected`, `Timeline`, `Related alerts`, `Similar past problems`, `Suggested next steps`) | ✓ VERIFIED | `ui/packages/shell/src/router/AppRouter.tsx:49-51,155-160`; `ui/packages/mfe-incidents/src/ProblemDetailView.tsx:1008,1046-1248`; `api/app/routers/incidents.py:1258` (`GET /api/v1/incidents/{incident_id}`). |
| 4 | **U9-04 (Evidence view):** Expandable evidence items (`metrics`, `topology`, `log`/change) and `"This was wrong"` feedback (`AI-16`) | ✓ VERIFIED | `api/app/routers/rca.py:191-214` (`evidence_items` JSONB persistence); `ui/packages/mfe-incidents/src/ProblemDetailView.tsx:1089-1140`; `api/app/routers/incidents.py:1475` (`POST /rca/feedback`). |
| 5 | **U9-05 (Explainer toggle):** `"Plain-English summary"` labeled `"Generated from the evidence below"`, gated on non-empty evidence | ✓ VERIFIED | `ui/packages/mfe-incidents/src/ProblemDetailView.tsx:1054-1082`; `ai/llm/explainer.py:34-56,97` (`mask_pii` + `validate_citations`). |
| 6 | **U9-06 (Collaboration):** Comments with `@mentions`, assignment, mute, status history, shareable link | ✓ VERIFIED | `api/app/routers/incidents.py:1270,1301,1331`; `api/app/routers/alerts.py:1125` (`incident_status_history`); `ui/packages/mfe-incidents/src/ProblemDetailView.tsx:1284`. |
| 7 | **U9-07 (Ticket integration — DIFF-02):** Create ticket in ServiceNow/Jira/ServiceDesk Plus with approval gate & SSRF protection | ✓ VERIFIED | `api/app/routers/incidents.py:1173,1363-1465` (`requires_approval`, `validate_webhook_url(..., allow_private=False)`); `ui/packages/mfe-incidents/src/ProblemDetailView.tsx:1326,1396`. |
| 8 | **U9-08 (Noise reduction proof):** Real grouped alert counts (`X alerts grouped into Y problems (Z% fewer notifications)`), hidden when no data | ✓ VERIFIED | `api/app/routers/alerts.py:582-596`; `ui/packages/mfe-incidents/src/IncidentListView.tsx:556-564`. |
| 9 | **U9-09 (Empty state & sandbox gate):** `"No problems right now. Everything monitored looks healthy."` + `"Simulate a problem"` gated strictly on `sandbox_mode` | ✓ VERIFIED | `api/app/config.py:33,74-77` (`sandbox_mode: bool = False`); `api/app/routers/incidents.py:1228-1237` (HTTP 403 in production); `ui/packages/mfe-incidents/src/IncidentListView.tsx:705-718`; `ui/packages/shell/src/i18n/en.json:539`. |
| 10 | **U9-10 (Post-incident summary):** Resolved problems show duration, cause, impact + Markdown/JSON/Text offline export | ✓ VERIFIED | `ui/packages/mfe-incidents/src/ProblemDetailView.tsx:467-490,1017-1041` (`Post-incident summary`, `Export Markdown`, `Export JSON`, `Export Text`). |

**Score:** 10/10 truths verified (0 present, behavior-unverified)

### Required Artifacts & Key Links

| Artifact | Purpose | Status | Details |
|----------|---------|--------|---------|
| `storage/postgres/migrations/00012_problems_u9.sql` | U9 schema + 4 RLS tables | ✓ VERIFIED | `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` + `tenant_isolation` on `incident_comments`, `incident_status_history`, `incident_tickets`, `rca_feedback` (lines 13-112); `-- +goose Down` (lines 114-134). |
| `api/app/config.py` | `Settings.sandbox_mode` | ✓ VERIFIED | Defaults strictly to `False` (lines 33, 74-77). |
| `api/app/routers/rca.py` | `evidence_items` JSONB + RBAC | ✓ VERIFIED | Persists/returns `evidence_items` (lines 191-214); enforces `require_permission("rca:run")` (line 231) and `require_permission("rca:read")` (line 260). |
| `api/app/routers/alerts.py` | Enriched `Incident`, `IncidentsSummary`, `incident_status_history` | ✓ VERIFIED | Left-joins `incident_alerts` in `self._exec(tenant_id, ...)` (lines 1046-1056); records `incident_status_history` (line 1125); returns `summary` on `GET /api/v1/incidents` (line 1664). |
| `api/app/routers/incidents.py` | 9 U9 endpoints | ✓ VERIFIED | Registered in `api/app/main.py`; static `/bulk-acknowledge` & `/simulate` before `/{incident_id}`; RLS `set_config`, RBAC `require_permission`, `_safe_audit_log`, `DIFF-02`, and `validate_webhook_url`. |
| `ui/packages/mfe-incidents/src/**` | `IncidentListView`, `ProblemDetailView`, APIs, slice | ✓ VERIFIED | Wired to `/problems` and `/problems/:id` in `ui/packages/shell/src/router/AppRouter.tsx:147-160`. Zero external CDN URLs (`ProblemDetailView.tsx:376` is a demo mock string only). |
| `e2e/problems-u9.spec.ts` | Playwright E2E suite | ✓ VERIFIED | Covers `U9-01`..`U9-10`, `sandbox_mode` gating, air-gap URL checks, zero console/page errors. |

### Behavioral Spot-Checks (Directly Executed)

| Check | Command | Result | Status |
|-------|---------|--------|--------|
| Backend `pytest` | `$env:HUMMINGBIRD_SAML_ENABLED="true"; api\.venv\Scripts\python.exe -m pytest api\tests\test_incidents_u9.py api\tests\test_alerts.py api\tests\test_enterprise_security.py -v` | `38 passed, 6 warnings in 5.51s` | ✓ PASS |
| Backend `ruff` | `api\.venv\Scripts\ruff.exe check api\app\routers\incidents.py api\app\routers\alerts.py api\app\routers\rca.py api\app\config.py api\app\main.py api\tests\test_incidents_u9.py` | `All checks passed!` | ✓ PASS |
| UI `tsc --noEmit` | `npm --prefix ui run lint` | Exit code `0` | ✓ PASS |
| UI `vitest` (`mfe-incidents`) | `npm --prefix ui test -- packages/mfe-incidents` | `Test Files 2 passed (2)`, `Tests 11 passed (11)` (`IncidentListView.test.tsx` 6, `ProblemDetailView.test.tsx` 5) | ✓ PASS |
| UI `vite build` | `npm --prefix ui run build` | `✓ 1356 modules transformed`, `✓ built in 16.64s`, exit code `0` | ✓ PASS |
| Playwright E2E (`problems-u9.spec.ts` + `truth.spec.ts`) | `Push-Location ui ; $env:NODE_PATH = (Resolve-Path node_modules).Path ; npx playwright test problems-u9.spec.ts truth.spec.ts ; Pop-Location` | `4 passed (14.4s)` | ✓ PASS |
| Scope & Air-Gap Scan | `git diff --name-only baf851e..HEAD` + `Select-String` for `https?://` / `TBD\|FIXME\|XXX` | 0 `U10+` files modified; 0 external CDNs; 0 debt markers | ✓ PASS |

### `[HUMAN REVIEW]` Items

Per `AGENTS.md` security human-review gate and `30-CONTEXT.md`, the following security-sensitive surfaces in Phase 30 require human review before merge:

1. **PostgreSQL RLS (`storage/postgres/migrations/00012_problems_u9.sql:13-112`):** `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, and `tenant_isolation` policy (`nullif(current_setting('app.tenant_id', true), '')::uuid`) on `incident_comments`, `incident_status_history`, `incident_tickets`, and `rca_feedback`, plus `hummingbird_app` grants.
2. **`sandbox_mode` Gate (`api/app/config.py:33,74-77`, `api/app/routers/incidents.py:1228-1237`):** `Settings.sandbox_mode` defaults strictly to `False`; `POST /api/v1/incidents/simulate` returns HTTP `403` when `False`.
3. **RBAC Enforcement (`api/app/routers/rca.py:231,260`, `api/app/routers/incidents.py:1205-1479`):** `require_permission` (`rca:run`, `rca:read`, `incidents:read`, `incidents:write`) across all U9 endpoints.
4. **AI Explainer PII Masking & `[ev:...]` Gating (`ai/llm/explainer.py:34-56,97`, `api/app/routers/rca.py:189-203`, `ui/packages/mfe-incidents/src/ProblemDetailView.tsx:1054-1082`):** `mask_pii` before LLM call, `validate_citations` stripping uncited claims, and UI hiding Plain-English summary when evidence is empty.
5. **Audit Logging (`api/app/routers/incidents.py:1136,1212-1495`, `api/app/routers/alerts.py:1083-1125`):** `PostgresAuditLogger` (`_safe_audit_log`) on all mutating endpoints and `incident_status_history` recording inside tenant-scoped transactions.
6. **`DIFF-02` Ticketing Approval & SSRF (`api/app/routers/incidents.py:1173,1363-1465`):** `requires_approval=True` creates `status='pending_approval'` without outbound HTTP; outbound webhook dispatch validates targets via `validate_webhook_url(..., allow_private=False)`.

### Gaps Summary

None. All 10 requirements (`U9-01`..`U9-10`) are implemented, wired, and verified with passing backend, frontend, and Playwright E2E tests.

---

_Verified: 2026-12-07T04:16:05Z_
_Verifier: the agent (gsd-verifier)_
