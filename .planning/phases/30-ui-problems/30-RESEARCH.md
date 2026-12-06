# Phase 30 (U9): Problems — Research

**Researched:** 2026-12-06
**Domain:** Enterprise Problem Management, Deterministic-First RCA, Evidence-Gated AI Explanation, Collaboration, ITSM Ticketing, Sandbox Simulation (React 19 + StyleX + FastAPI + PostgreSQL RLS + ClickHouse)
**Confidence:** HIGH

## Summary

Phase 30 replaces the minimal "Problems & RCA" card list in `ui/packages/mfe-incidents/` with an evidence-backed, deterministic-first **Problems** experience covering `U9-01` through `U9-10`. On disk, the current implementation (`IncidentListView.tsx` + `AiEvidenceDrawer.tsx`) only supports a basic card list, 4 hardcoded status-filter buttons, single-item `Acknowledge`/`Resolve` transitions, and a side drawer calling `GET/POST /api/v1/incidents/{id}/rca`. Critically, `api/app/routers/rca.py` currently drops `evidence_items` when persisting and returning `rca_results`, and PostgreSQL lacks tables/columns for problem owners/assignment, muted state, comments/mentions, status history, AI feedback (`AI-16`), and ITSM tickets (`DIFF-02`).

**Primary recommendation:** Add migration `00012_problems_u9.sql` (extending `incidents` and `rca_results`, plus `incident_comments`, `incident_status_history`, `incident_tickets`, and `rca_feedback` with `FORCE ROW LEVEL SECURITY`), expand `api/app/routers/alerts.py` and `api/app/routers/rca.py` (or a dedicated `incidents.py` router) with full problem detail, collaboration, feedback, ticketing, KPI/noise-reduction summary, and `HUMMINGBIRD_SANDBOX_MODE`-gated simulation endpoints, and rebuild `ui/packages/mfe-incidents/` into a `DataTable`-backed Problems list (`/problems`) + dedicated Problem Detail page (`/problems/:id`).

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **U9-01 (Problems list):** Columns: title in plain words, severity, status (`Open` / `Acknowledged` / `Resolved`), affected items, started, duration, alerts grouped, owner; filters and saved views; bulk acknowledge.
- **U9-02 (Honest KPIs — F-06):** `Open`, `Critical`, `Acknowledged`, `Resolved (24h)` with real MTTR (hidden if no resolved problems); zero fake/zero-value sparklines.
- **U9-03 (Problem detail page):** Header with status and actions (`Acknowledge`, `Assign`, `Mute`, `Resolve`, `Create ticket`); **"What happened"** (plain summary), **"Likely cause"** (with confidence and `"How we know"` evidence), **"Affected"** (services/hosts/users impact), **"Timeline"** (alerts, metric changes, deploys/changes), **"Related alerts"** (grouped), **"Similar past problems"** (RAG), **"Suggested next steps"**.
- **U9-04 (Evidence view):** Every AI/RCA statement has expandable evidence (metrics chart, topology path, log lines) and a `"This was wrong"` feedback button (`AI-16`).
- **U9-05 (Explainer toggle):** `"Plain-English summary"` (LLM or template) always labeled `"Generated from the evidence below"`; fallback to deterministic text; never shown without evidence.
- **U9-06 (Collaboration):** Comments, mentions, assignment, status history, shareable link.
- **U9-07 (Ticket integration):** `"Create ticket"` in ServiceNow/Jira/ServiceDesk Plus with approval where required; linked ticket shown (`DIFF-02`).
- **U9-08 (Noise reduction proof):** Real counts: `"37 alerts grouped into 3 problems (92% fewer notifications)"` computed from data; hidden when no data.
- **U9-09 (Empty state):** `"No problems right now. Everything monitored looks healthy."` plus a `"Simulate a problem"` button in sandbox mode only (never in production mode).
- **U9-10 (Post-incident summary):** Resolved problems show duration, cause, impact; export as report (Markdown/JSON/text download).

### Hard Constraints & Architecture Conventions
- **AI & Evidence Discipline (`AGENTS.md` + `03-improvement-ui.md`):** Deterministic topology/ML RCA first; LLM only summarizes with PII masking and cited evidence; never show AI summary without evidence; never auto-execute destructive actions.
- **Multi-tenancy, RBAC & Audit `[HUMAN REVIEW]`:** Every Postgres/ClickHouse query, acknowledge/assign/mute/resolve, comment, feedback, ticket creation, and sandbox simulation must enforce `tenant_id` (`FORCE ROW LEVEL SECURITY` in Postgres), `require_permission` / RBAC, and `PostgresAuditLogger` (`audit_logs`).
- **Air-gapped / Offline UI:** Zero external CDNs, fonts, scripts, or images.
- **Shared Primitives:** Reuse `@hummingbird/design-system` (`PageHeader`, `TechnicalDetails`, `EmptyState`, `ErrorPanel`, `FreshnessBadge`, `DataTable`, `Drawer`, `Modal`, `StatusPill`) and `@hummingbird/shell` (`en.json`, `useI18n()`).
- **Testing & Tooling:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`).
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - UI lint/test/build from `ui/`: `npm --prefix ui run lint`, `npm --prefix ui test -- ...`, `npm --prefix ui run build`.
  - Playwright E2E in repo-root `e2e/` (`$env:NODE_PATH=(Resolve-Path ui\node_modules).Path`).
  - Zero `U10+` scope creep (do not refactor Service Map, Integrations, or Admin views).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U9-01 | Problems list with plain-words title, severity, status, affected items, started, duration, alerts grouped, owner; filters, saved views, bulk acknowledge | Replace card list in `IncidentListView.tsx` with `@hummingbird/design-system` `DataTable`; extend `GET /api/v1/incidents` with `owner`, `muted_until`, `affected_count`, `alerts_grouped`, `resolved_at`; add `POST /api/v1/incidents/bulk-acknowledge` |
| U9-02 | Honest KPIs: Open, Critical, Acknowledged, Resolved (24h) with real MTTR (hidden if no resolved problems); zero fake sparklines | `KpiSparkCard` omits sparkline when `sparkline` prop is omitted (`KpiSparkCard.tsx:161`); compute `resolved_24h` and `mttr_seconds` in backend summary + frontend memo |
| U9-03 | Problem detail page (`/problems/:id`) with header actions + 7 structured sections | Add `/problems/:id` route in `AppRouter.tsx`; build `ProblemDetailView.tsx` backed by `GET /api/v1/incidents/{id}` detail endpoint |
| U9-04 | Expandable evidence (metrics chart, topology path, log lines) + `"This was wrong"` feedback (`AI-16`) | Persist & return `evidence_items` in `rca_results` (`rca.py`); add `rca_feedback` table + `POST /api/v1/incidents/{id}/rca/feedback`; query `/api/v1/metrics/query` and `/api/v1/logs/query` for inline evidence |
| U9-05 | `"Plain-English summary"` toggle labeled `"Generated from the evidence below"`, deterministic fallback, never shown without evidence | Gate toggle & summary rendering on `evidence_items.length > 0 && cited_evidence_ids.length > 0`; `RcaExplainer` already validates `[ev:...]` citations (`explainer.py:34-56`) |
| U9-06 | Collaboration: comments, mentions, assignment, status history, shareable link | Add `incident_comments` and `incident_status_history` tables; `POST /api/v1/incidents/{id}/comments`, `PATCH /api/v1/incidents/{id}/assign`, `#/problems/:id` copy-link |
| U9-07 | Ticket integration: `"Create ticket"` (ServiceNow/Jira/ServiceDesk Plus) with approval where required; linked ticket shown (`DIFF-02`) | Add `incident_tickets` table + `POST /api/v1/incidents/{id}/tickets` & `POST .../approve`; SSRF-validated outbound HTTP when channel configured, approval-gated when `requires_approval=true` |
| U9-08 | Noise reduction proof: `"N alerts grouped into M problems (X% fewer notifications)"` hidden when no data | Compute `alerts_grouped_total` and `problems_total` from `incident_alerts` + `incidents`; hide banner when `alerts_grouped_total === 0` |
| U9-09 | Empty state + `"Simulate a problem"` button in sandbox mode only | Add `sandbox_mode: bool = False` (`HUMMINGBIRD_SANDBOX_MODE`) to `api/app/config.py`; gate `POST /api/v1/incidents/simulate` with 403 in production; show button only when `sandbox_mode \|\| dataMode === 'demo'` |
| U9-10 | Post-incident summary for resolved problems + report export | Render post-incident summary card when `status === 'resolved'`; client-side Blob export in Markdown, JSON, and plain text (100% offline) |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- **Multi-tenancy everywhere:** Every table, Kafka topic, query, Valkey key, and API endpoint enforces `tenant_id` (`FORCE ROW LEVEL SECURITY` in Postgres) `[VERIFIED: AGENTS.md:30]`.
- **Bounded resources:** All buffers, queues, retries, JSON bodies (`<= 16 MiB` gateway), and label budgets (`<= 16` labels, `<= 128` bytes/value) are hard-capped `[VERIFIED: AGENTS.md:32]`.
- **AI discipline:** Deterministic topology/ML RCA first; LLM only summarizes with PII masking and cited evidence; never auto-execute destructive actions `[VERIFIED: AGENTS.md:35]`.
- **Security human-review gate:** Auth/SSO/SAML, agent enrollment/tokens, update/check signing, RBAC/RLS tenancy, Vault `secret_ref`, collector connect-time SSRF, and `cel-go` sandbox rules require human review before merge `[VERIFIED: AGENTS.md:36]`.
- **Honest reporting:** Never claim scale, accuracy, HA, or test results that were not run end to end; always report failures and skipped checks `[VERIFIED: AGENTS.md:37]`.

## Current State Inventory

### 1. Frontend (`ui/packages/mfe-incidents/`)
- **`ui/packages/mfe-incidents/package.json:1-16`**: Depends on `@hummingbird/design-system`, `@hummingbird/shell`, `@reduxjs/toolkit`, `@stylexjs/stylex`, `react`, `react-redux` (no external chart/markdown/export dependencies needed).
- **`ui/packages/mfe-incidents/src/incidentsApi.ts:3-38`**:
  - `IncidentStatus = 'open' | 'acknowledged' | 'resolved'` (`incidentsApi.ts:3`).
  - `Incident` interface has only `{ id, title, severity, status, host_id?, created_at }` (`incidentsApi.ts:5-12`).
  - Only `fetchIncidents` (`GET /api/v1/incidents`) and `updateIncidentStatus` (`PATCH /api/v1/incidents/${id}`) exist (`incidentsApi.ts:18-38`).
- **`ui/packages/mfe-incidents/src/rcaApi.ts:3-71`**:
  - Defines `RcaEvidenceItem`, `RcaCandidate`, `RcaResultDto` (`rcaApi.ts:3-36`) and `fetchIncidentRca` (`GET /api/v1/incidents/${id}/rca`) + `runIncidentRca` (`POST /api/v1/incidents/${id}/rca`) (`rcaApi.ts:38-71`).
- **`ui/packages/mfe-incidents/src/incidentsSlice.ts:5-61`**:
  - `IncidentsState` tracks `{ incidents, statusFilter, loading, error, lastFetchedAt }` (`incidentsSlice.ts:5-11`). No detail state, no saved views, no bulk selection, no summary/MTTR/sandbox flags.
- **`ui/packages/mfe-incidents/src/IncidentListView.tsx:40-312`**:
  - Renders 4 `KpiSparkCard` components without sparklines (`IncidentListView.tsx:170-192`): `"Open Incidents"`, `"Critical"`, `"Acknowledged"`, `"Resolved (24h)"` — computed only from the loaded `incidents` array (`IncidentListView.tsx:132-144`), with no MTTR and no 24h window filter on `Resolved (24h)`.
  - Renders a card list (`filtered.map((inc) => <Card key={inc.id}>...)`, `IncidentListView.tsx:262-300`) instead of `DataTable`.
  - Empty state (`IncidentListView.tsx:232-259`) shows `t('emptyStates.problems.title')` (`"No active problems right now"` in `en.json:539`) and `"Explore with sample data"` (`setDataMode('demo')`), not `"No problems right now. Everything monitored looks healthy."` or `"Simulate a problem"`.
  - Opens `AiEvidenceDrawer` on `"AI Evidence"` click (`IncidentListView.tsx:279-281`, `303-309`); there is no `/problems/:id` detail page.
- **`ui/packages/mfe-incidents/src/AiEvidenceDrawer.tsx:69-326`**:
  - Displays `llm_summary` (`AiEvidenceDrawer.tsx:192-194`), clickable `[evId]` badges (`AiEvidenceDrawer.tsx:201-217`), `candidates` with `topology_path` (`AiEvidenceDrawer.tsx:240-289`), and `evidence_items` (`AiEvidenceDrawer.tsx:292-320`).
  - Has no `"Plain-English summary"` toggle, no `"Generated from the evidence below"` label, no `"This was wrong"` feedback button, and no expandable metric chart / log lines.
- **`ui/packages/mfe-incidents/src/IncidentListView.test.tsx:1-106`**:
  - 3 Vitest unit tests covering demo mode rendering, `AiEvidenceDrawer` `<dialog>` opening, and demo->live mode fetch transition.

### 2. Backend (`api/app/`, `ai/`, `connectors/`)
- **`api/app/routers/alerts.py:300-315, 965-1021, 1532-1617`**:
  - `Incident` Pydantic model (`alerts.py:300-310`): `{ id, tenant_id, title, status, severity, host_id, summary, rule_id, created_at, resolved_at }`.
  - Endpoints: `GET /api/v1/incidents` (`alerts.py:1532`), `PATCH /api/v1/incidents/{incident_id}` (`alerts.py:1542`), `POST /api/v1/incidents/{incident_id}/acknowledge` (`alerts.py:1572`), `POST /api/v1/incidents/{incident_id}/resolve` (`alerts.py:1596`).
  - All 4 endpoints enforce `require_permission("incidents:read")` or `require_permission("incidents:write")` and write to `PostgresAuditLogger` via `_safe_audit_log` (`alerts.py:1559-1615`).
- **`api/app/routers/rca.py:217-261`**:
  - `POST /api/v1/incidents/{incident_id}/rca` (`rca.py:217`) uses `require_role("operator", "admin")` and audits `"rca.execute"`.
  - `GET /api/v1/incidents/{incident_id}/rca` (`rca.py:249`) uses `require_role("viewer", "operator", "admin", "auditor")`.
  - **Gap:** `PostgresRcaStore.run_and_persist_rca` (`rca.py:195-205`) and `_get_latest_sync` (`rca.py:140-173`) do **not** persist or return `evidence_items` from `rca_result.evidence_items`, even though `DeterministicRcaEngine` produces them (`ai/rca/models.py:43`).
- **`api/app/routers/overview.py:165-182, 353-358`**:
  - Already queries `incidents` and `incident_alerts` and computes `noise_reduction_ratio = round(max(0.0, 1.0 - (open_incidents / alerts_total)), 4)` (`overview.py:356`).
- **`api/app/routers/metrics.py:36` & `api/app/routers/logs.py:75`**:
  - `GET /api/v1/metrics/query` and `GET /api/v1/logs/query` already exist for querying ClickHouse metric series and log lines by `host_id` / time window.
- **`api/app/config.py:14-73`**:
  - `Settings` has `ai_provider`, `ai_base_url`, `ai_model`, `allow_private_sso_urls`, `saml_enabled`, etc., but **no `sandbox_mode` flag** (`HUMMINGBIRD_SANDBOX_MODE`).
- **`ai/rca/engine.py`, `ai/llm/explainer.py`, `ai/llm/rag.py`, `ai/llm/pii.py`, `ai/llm/provider.py`**:
  - `DeterministicRcaEngine` (`ai/rca/engine.py`) performs upstream BFS (`max_hops=4`) over `entity_relationships`, computes ClickHouse z-score/EWMA, correlates change events (`deployment`, `config_change`, `restart`), and builds `EvidenceItem` (`kind: 'topology' | 'metric' | 'change' | 'alert'`).
  - `RcaExplainer` (`ai/llm/explainer.py:59-119`) retrieves top-k `rag_documents` via `RagRetriever` (`ai/llm/rag.py:56-119`), masks PII with `mask_pii()` (`ai/llm/pii.py:38`), calls `VLLMProvider` / `OllamaProvider` / `DeterministicTemplateProvider` (`ai/llm/provider.py`), and runs `validate_citations()` (`explainer.py:34-56`) to strip any sentence without valid `[ev:...]` tokens.
- **`connectors/servicenow/client.py` & `connectors/manageengine/client.py`**:
  - Both are currently read-only incremental sync clients (`fetch_cis`, `fetch_relationships`, `fetch_devices`, `fetch_alarms`). Neither has outbound ticket creation methods yet.

### 3. PostgreSQL Schema (`storage/postgres/migrations/`)
- **`00001_init_core.sql:107-117`**: `incidents (id, tenant_id, title, status, severity, root_cause_entity_id, summary, created_at, resolved_at)` with `FORCE ROW LEVEL SECURITY` (`00001_init_core.sql:215-220`).
- **`00003_alerting_extensions.sql:9-18`**: Adds `rule_id`, `host_id`, `dedup_key`, `acknowledged_at`, `updated_at` to `incidents` and unique index `idx_incidents_open_dedup` (`WHERE status = 'open'`).
- **`00004_topology_correlation.sql:2-18`**: `incident_alerts (id, tenant_id, incident_id, rule_id, entity_id, host_id, metric_name, value, threshold, severity, hop_distance, correlation_reason, fired_at, created_at)` with `FORCE ROW LEVEL SECURITY`.
- **`00005_rca_resolution_enterprise.sql:2-16, 88-103`**: `rca_results (id, tenant_id, incident_id, root_cause_entity_id, candidates, evidence_ids, llm_summary, llm_provider, cited_evidence_ids, created_at)` with `FORCE ROW LEVEL SECURITY`; `audit_logs` has immutability trigger `trg_audit_logs_immutable`.
- **`00011_alert_rules_u8.sql:17-50`**: `webhook_targets` extended with `channel_type IN ('webhook', 'email', 'slack', 'teams', 'pagerduty', 'servicenow', 'jira')`; `alert_silences` table added.
- **Missing schema:** `incidents` lacks `owner`, `muted_until`, `mute_reason`, `is_simulated`; `rca_results` lacks `evidence_items`; and there are no `incident_comments`, `incident_status_history`, `incident_tickets`, or `rca_feedback` tables.

### 4. RBAC & Audit (`api/app/rbac.py`, `api/app/audit.py`)
- `api/app/rbac.py:14-64`: Defines `"incidents:read"`, `"rca:read"` on `viewer` (`rbac.py:21-22`), `"incidents:write"`, `"rca:run"` on `operator` (`rbac.py:31-32`), and inherits all on `admin` (`rbac.py:48`).
- `api/app/audit.py:120-147`: `PostgresAuditLogger` writes append-only records to `audit_logs` under `set_config('app.tenant_id', ..., true)`.

### 5. Navigation, i18n & E2E
- **`ui/packages/shell/src/router/AppRouter.tsx:144-150, 293`**: Route `/problems` renders `<IncidentListView />`; `/incidents` redirects to `/problems`. No `/problems/:id` route exists.
- **`ui/packages/shell/src/i18n/en.json:18, 52-54, 538-544`**: Has `nav.problems`, `pages.problems`, `emptyStates.problems`, `common.likelyCause`, `common.howWeKnow`.
- **`ui/packages/mfe-overview/src/components/HealthSummaryStrip.tsx:173`** and **`ui/packages/mfe-alerts/src/FiringAlertsPanel.tsx`**: Link to `#/problems`.
- **`e2e/truth.spec.ts:55-72, 228-232`**: Mocks `**/api/v1/incidents*` with `SEEDED_INCIDENTS` and navigates to `#/problems`, asserting both seeded incident titles are visible.
- **`e2e/navigation.spec.ts:9, 24`**: Verifies `Problems` nav link -> `#/problems` and legacy `/#/incidents` -> `/#/problems`.
- **`e2e/a11y.spec.ts:9`**: Audits `/#/incidents` (dark & light) with Axe `wcag2a..wcag22aa`.

## Gap Analysis (U9-01 .. U9-10)

| ID | Requirement | Current State | Gap to Close |
|---|---|---|---|
| **U9-01** | Problems list (plain-words title, severity, status, affected items, started, duration, alerts grouped, owner; filters, saved views, bulk acknowledge) | Card list with 4 status buttons; `Incident` DTO has 6 fields; no bulk acknowledge or saved views | Backend: enrich `GET /api/v1/incidents` with `owner`, `muted_until`, `affected_count`, `alerts_grouped`; add `POST /api/v1/incidents/bulk-acknowledge`. Frontend: `DataTable` with all 8 columns, search/severity/status/owner filters, `localStorage` saved views, row checkboxes + bulk acknowledge |
| **U9-02** | Honest KPIs (`Open`, `Critical`, `Acknowledged`, `Resolved (24h)` + real MTTR hidden if none; no fake sparklines) | 4 `KpiSparkCard`s without sparklines; `Resolved (24h)` counts all resolved regardless of 24h; no MTTR | Backend: return `summary` (`open`, `critical`, `acknowledged`, `resolved_24h`, `mttr_seconds`) in `GET /api/v1/incidents`. Frontend: display real MTTR in `Resolved (24h)` subtitle only when `mttr_seconds !== null && resolved_24h > 0` |
| **U9-03** | Problem detail page (`/problems/:id`) with header actions + 7 sections | Only `AiEvidenceDrawer` exists; no `/problems/:id` route; no `Assign`, `Mute`, `Create ticket`, `Affected`, `Timeline`, `Related alerts`, `Similar past problems`, `Suggested next steps` | Backend: `GET /api/v1/incidents/{id}` returning full detail (alerts, timeline, affected entities, RAG similar problems, suggested next steps, comments, status history, tickets); `POST /incidents/{id}/mute`, `PATCH /incidents/{id}/assign`. Frontend: `ProblemDetailView.tsx` + `/problems/:id` route |
| **U9-04** | Expandable evidence (metrics chart, topology path, log lines) + `"This was wrong"` (`AI-16`) | `rca.py` drops `evidence_items`; no `rca_feedback` table; no inline metric chart or log lines | Migration `00012`: add `rca_results.evidence_items` + `rca_feedback` table. Backend: persist/return `evidence_items`, add `POST /api/v1/incidents/{id}/rca/feedback`. Frontend: expandable evidence panels (SVG/table metric series, topology hop path, log lines) + `"This was wrong"` modal/inline feedback |
| **U9-05** | `"Plain-English summary"` toggle labeled `"Generated from the evidence below"`, deterministic fallback, never shown without evidence | Always shows `rca.llm_summary` directly without toggle or label | Frontend: toggle switch (`Plain-English summary`), badge `"Generated from the evidence below"`, hidden completely when `evidence_items.length === 0` or `cited_evidence_ids.length === 0` |
| **U9-06** | Collaboration (comments, mentions, assignment, status history, shareable link) | None | Migration `00012`: `incident_comments`, `incident_status_history`, `incidents.owner`. Backend: comment CRUD + `@mention` extraction + status history auto-recording. Frontend: Collaboration tab/section + copy shareable `#/problems/:id` link |
| **U9-07** | Ticket integration (`ServiceNow`/`Jira`/`ServiceDesk Plus`, approval where required, linked ticket `DIFF-02`) | None | Migration `00012`: `incident_tickets`. Backend: `POST /api/v1/incidents/{id}/tickets` & `POST .../approve`; SSRF-safe dispatch when channel configured, approval gate when `requires_approval=true`. Frontend: `"Create ticket"` modal + linked ticket badge/actions |
| **U9-08** | Noise reduction proof (`"37 alerts grouped into 3 problems (92% fewer notifications)"`, hidden when no data) | Computed in `overview.py` only, not shown on Problems page | Backend: include `alerts_grouped_total` and `problems_total` in `GET /api/v1/incidents` `summary`. Frontend: render banner only when `alerts_grouped_total > 0 && problems_total > 0` |
| **U9-09** | Empty state (`"No problems right now. Everything monitored looks healthy."` + `"Simulate a problem"` in sandbox mode only) | Shows `"No active problems right now"` + `"Explore with sample data"` | Backend: `sandbox_mode: bool` in `Settings` (`HUMMINGBIRD_SANDBOX_MODE`) + `POST /api/v1/incidents/simulate` (403 when not sandbox). Frontend: exact copy + `"Simulate a problem"` button rendered strictly when `sandboxMode \|\| dataMode === 'demo'` |
| **U9-10** | Post-incident summary + export as report | None | Frontend: for `status === 'resolved'`, render duration, root cause, impact summary, and client-side Blob export (`Markdown`, `JSON`, `Text`) |

## Architecture & Contract Decisions

1. **Additive `GET /api/v1/incidents` response (backwards-compatible with `truth.spec.ts` & `test_alerts.py`):**
   - Keep `{"incidents": [...]}` top-level key so existing callers (`e2e/truth.spec.ts`, `api/tests/test_alerts.py`) continue to pass unchanged.
   - Add optional `summary` object on `GET /api/v1/incidents`:
     ```json
     {
       "incidents": [...],
       "summary": {
         "open": 2,
         "critical": 1,
         "acknowledged": 0,
         "resolved_24h": 1,
         "mttr_seconds": 840.5,
         "alerts_grouped_total": 37,
         "problems_total": 3,
         "noise_reduction_pct": 91.9,
         "sandbox_mode": false
       }
     }
     ```
   - `mttr_seconds` is `AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)))` over resolved incidents in the last 24h (or `None` when `resolved_24h == 0`).
   - `noise_reduction_pct` is `round((1.0 - (problems_total / alerts_grouped_total)) * 100, 1)` when `alerts_grouped_total > 0 and problems_total > 0`, else `0.0` (and UI hides the banner when `alerts_grouped_total === 0`).

2. **Database Migration (`storage/postgres/migrations/00012_problems_u9.sql`):**
   - `ALTER TABLE incidents`: add `owner TEXT NOT NULL DEFAULT ''`, `muted_until TIMESTAMPTZ`, `mute_reason TEXT NOT NULL DEFAULT ''`, `is_simulated BOOLEAN NOT NULL DEFAULT false`.
   - `ALTER TABLE rca_results`: add `evidence_items JSONB NOT NULL DEFAULT '[]'::jsonb`.
   - `CREATE TABLE incident_comments (id, tenant_id, incident_id, author_id, author_name, body, mentions JSONB, created_at)` + `FORCE ROW LEVEL SECURITY`.
   - `CREATE TABLE incident_status_history (id, tenant_id, incident_id, actor_id, actor_name, event_type, from_status, to_status, detail JSONB, created_at)` + `FORCE ROW LEVEL SECURITY`.
   - `CREATE TABLE incident_tickets (id, tenant_id, incident_id, provider, external_key, external_url, title, description, status, requires_approval, requested_by, approved_by, approved_at, created_at)` + `FORCE ROW LEVEL SECURITY` (`provider IN ('servicenow', 'jira', 'servicedesk_plus')`, `status IN ('pending_approval', 'created', 'rejected', 'failed')`).
   - `CREATE TABLE rca_feedback (id, tenant_id, incident_id, rca_result_id, evidence_id, verdict, reason, actor_id, created_at)` + `FORCE ROW LEVEL SECURITY` (`verdict IN ('wrong', 'helpful')`).
   - Grant `SELECT, INSERT, UPDATE, DELETE` on all 4 new tables to `hummingbird_app`.

3. **Deterministic-First RCA + Evidence-Gated Explainer (`U9-04`, `U9-05`):**
   - Update `PostgresRcaStore._run_rca_sync` / `run_and_persist_rca` and `_get_latest_sync` in `api/app/routers/rca.py` to persist and return `evidence_items`.
   - Align `rca.py` RBAC with `require_permission("rca:read")` and `require_permission("rca:run")` (same role matrix in `rbac.py:14-64`, consistent with `alerts.py`).
   - In `ProblemDetailView.tsx`: `"Plain-English summary"` toggle is only enabled/rendered when `rca.evidence_items.length > 0 && citedIds.length > 0`, always displays `"Generated from the evidence below"`, and falls back to deterministic candidate/evidence summary when `llm_summary` is empty.

4. **Sandbox-Only Problem Simulation (`U9-09`):**
   - Add `sandbox_mode: bool = False` to `Settings` (`HUMMINGBIRD_SANDBOX_MODE`, parsed like `saml_enabled` in `api/app/config.py:69-72`).
   - `POST /api/v1/incidents/simulate` checks `if not settings.sandbox_mode: raise HTTPException(403, "Simulation is only available in sandbox mode")`, requires `incidents:write`, inserts a synthetic incident (`is_simulated=true`), 3 correlated `incident_alerts`, and a deterministic `rca_results` row with `evidence_items`, and logs `"incident.simulate"` to `audit_logs`.
   - In UI: `"Simulate a problem"` button renders ONLY when `summary.sandbox_mode === true || dataMode === 'demo'`.

5. **ITSM Ticket Integration & Approval (`U9-07` / `DIFF-02`):**
   - `POST /api/v1/incidents/{id}/tickets` accepts `{ provider: 'servicenow' | 'jira' | 'servicedesk_plus', title, description, requires_approval: bool }`.
   - When `requires_approval=true`, persists row with `status='pending_approval'` without calling external API; `POST /api/v1/incidents/{id}/tickets/{ticket_id}/approve` transitions to `'created'` (or dispatches SSRF-validated webhook/channel if configured) and audits `"incident.ticket.approve"`.

## Open Questions (RESOLVED)

1. **Routing (`/problems` vs `/problems/:id`) & E2E compatibility:** Keep `/problems` rendering `IncidentListView` (using `DataTable`, clicking a row or `"View details"` navigates to `#/problems/:id`) and add `/problems/:id` rendering `ProblemDetailView` in `AppRouter.tsx`. This preserves `e2e/truth.spec.ts:228-232` and `e2e/alerts-u8.spec.ts:280` without breaking existing links.
2. **Similar past problems (`U9-03`):** Query `rag_documents` (or resolved `incidents` + `rca_results` fallback when `rag_documents` is empty) in `GET /api/v1/incidents/{id}` using `RagRetriever` (`ai/llm/rag.py`) so air-gapped environments without Ollama still get deterministic 768-d cosine matches or recent resolved problem matches.
3. **Timeline (`U9-03`):** Assemble chronologically sorted timeline items from `incident_alerts` (`fired_at`), `incident_status_history` (`created_at`), and `change_events` (if present in `rca_results.evidence_items` with `kind === 'change'`).
4. **Report export (`U9-10`):** Pure client-side Blob download (`text/markdown`, `application/json`, `text/plain`) with `URL.createObjectURL` — zero backend dependency and 100% air-gap compliant.

## Validation Architecture

### Test Framework
| Property | Value |
|---|---|
| Backend Python | `api\.venv\Scripts\python.exe -m pytest` + `api\.venv\Scripts\ruff.exe check` |
| Frontend Unit | `npm --prefix ui test -- packages/mfe-incidents/src/IncidentListView.test.tsx` (Vitest) |
| Frontend Build/Lint | `npm --prefix ui run lint` and `npm --prefix ui run build` |
| E2E | `npx playwright test` in `e2e/` (`$env:NODE_PATH=(Resolve-Path ui\node_modules).Path`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| U9-01, U9-02, U9-08, U9-09 | Problems list, KPIs/MTTR, noise reduction, bulk ack, sandbox simulate | Backend + UI Unit + E2E | `api\.venv\Scripts\python.exe -m pytest api\tests\test_incidents_u9.py` | ❌ Wave 0 |
| U9-03..U9-07, U9-10 | Problem detail, evidence/AI-16 feedback, explainer toggle, comments/mentions, tickets/approval, report export | Backend + UI Unit + E2E | `npm --prefix ui test -- packages/mfe-incidents/src/` | ✅/❌ Wave 0 |
| Regression | Truth, navigation, Axe a11y | E2E | `npx playwright test e2e/truth.spec.ts e2e/navigation.spec.ts e2e/a11y.spec.ts e2e/problems-u9.spec.ts` | ✅/❌ Wave 0 |

### Wave 0 Gaps
- [ ] `api/tests/test_incidents_u9.py` — covers `U9-01`..`U9-09` backend endpoints, RBAC, audit logging, and `HUMMINGBIRD_SANDBOX_MODE` gating
- [ ] `ui/packages/mfe-incidents/src/ProblemDetailView.test.tsx` — covers `U9-03`..`U9-07`, `U9-10`
- [ ] `e2e/problems-u9.spec.ts` — full Playwright E2E + dark/light screenshots for `#/problems` and `#/problems/:id`

## Sources

### Primary (HIGH confidence — directly read in this session)
- `ui/packages/mfe-incidents/src/*` (`IncidentListView.tsx`, `AiEvidenceDrawer.tsx`, `incidentsApi.ts`, `rcaApi.ts`, `incidentsSlice.ts`, `IncidentListView.test.tsx`)
- `api/app/routers/alerts.py`, `api/app/routers/rca.py`, `api/app/routers/overview.py`, `api/app/config.py`, `api/app/rbac.py`, `api/app/audit.py`
- `ai/rca/engine.py`, `ai/rca/models.py`, `ai/llm/explainer.py`, `ai/llm/rag.py`, `ai/llm/pii.py`, `ai/llm/provider.py`
- `storage/postgres/migrations/00001_init_core.sql`, `00003_alerting_extensions.sql`, `00004_topology_correlation.sql`, `00005_rca_resolution_enterprise.sql`, `00011_alert_rules_u8.sql`
- `ui/packages/shell/src/router/AppRouter.tsx`, `ui/packages/shell/src/i18n/en.json`, `e2e/truth.spec.ts`, `e2e/navigation.spec.ts`, `e2e/a11y.spec.ts`

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — uses existing React 19, StyleX, `@hummingbird/design-system`, FastAPI, PostgreSQL RLS, and `ai/` modules.
- Architecture: HIGH — all schema, RBAC, audit, and endpoint patterns verified directly in `alerts.py`, `rca.py`, `overview.py`, and migrations `00001`–`00011`.
- Pitfalls: HIGH — identified `rca.py` dropping `evidence_items`, missing `sandbox_mode` flag, and `truth.spec.ts` compatibility requirements.

**Research date:** 2026-12-06
**Valid until:** 2027-01-05 (30 days)
