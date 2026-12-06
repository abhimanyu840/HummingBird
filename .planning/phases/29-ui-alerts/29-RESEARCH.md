# Phase 29 (U8): Alert Rules (replaces Alert Policies) - Research

**Researched:** 2026-12-07
**Domain:** Enterprise Alerting, Notification Channels, Guided Rule Builder, Backtest Preview, Silences, Firing Alerts & Evaluation Error Surfacing
**Baseline Commit:** `4958786`
**Confidence:** HIGH

## Summary

Phase 29 (`U8: Alert Rules`) replaces the minimal prototype in `ui/packages/mfe-alerts` (`AlertRuleBuilderView.tsx`, 457 lines; 0 test files) with an operational, plain-language, verified Alert Rules experience covering `U8-01` through `U8-10` (with `U8-08` Escalation explicitly deferred per `03-improvement-ui.md:351`).

The backend (`api/app/routers/alerts.py`, 564 lines) and Postgres schema (`00001_init_core.sql`, `00003_alerting_extensions.sql`, `00010_host_maintenance_and_metadata.sql`) already provide basic `alert_rules`, `webhook_targets`, `incidents`, `incident_alerts`, and `maintenance_windows` tables with `FORCE ROW LEVEL SECURITY` and SSRF validation (`api/app/ssrf.py:187`). However, significant gaps exist:
1. `alert_rules` lacks `description`, `runbook_url`, `target_type`/`target_value`, `channel_ids`, `owner`, `last_triggered_at`, `last_eval_error`, and `last_eval_at` columns.
2. `webhook_targets` only models generic HTTP webhooks; it lacks `channel_type` (`email`, `webhook`, `slack`, `teams`, `pagerduty`, `servicenow`, `jira`), `config` (non-secret routing metadata), and delivery test/status (`last_test_status`, `last_tested_at`, `last_test_error`), and has no `/test` endpoint.
3. `alerts.py` has **zero** `audit.log(...)` calls (`PostgresAuditLogger` is completely unused in `alerts.py`, unlike `hosts.py`, `connections.py`, and `enterprise.py`), and `evaluator.py` does not surface evaluation errors (e.g., `"Metric not found"`, `"No data"`) back onto `alert_rules` or filter by rule target scope.
4. `mfe-alerts` has a raw PromQL-style form (`aggregation(metric_name) operator threshold`), no notification channel manager, no guided sentence builder (`F-18`), only 1 hardcoded template button in the empty state, no 7-day backtest/preview chart, no firing alerts or silences views, no rule filters/duplicate/status, and **0 unit tests**.

**Primary recommendation:** Extend Postgres with migration `00011_alert_rules_u8.sql` (new columns on `alert_rules` and `webhook_targets`, plus RLS-enforced `alert_silences` or unified silence/maintenance support), expand `api/app/routers/alerts.py` + `api/app/evaluator.py` with channel test-send (SSRF-pinned + `secret_ref`-only), rule backtest/preview over ClickHouse, firing alerts + silences with `PostgresAuditLogger`, and rebuild `ui/packages/mfe-alerts` into tabbed/structured views (`Rules`, `Firing Alerts`, `Notification Channels`, `Silences`) reusing `@hummingbird/design-system`, `@hummingbird/mfe-metrics` (`KNOWN_METRIC_CATALOG`), and `echarts`.

---

## User Constraints (from CONTEXT.md)

<user_constraints>
### Locked Decisions
- **U8-01 (Notification channels):** Manage notification channels (email, webhook, Slack/Teams, PagerDuty, ServiceNow/Jira ticket) with `"Send test"` and delivery status; warn clearly that no rule can be saved `"critical"` without a destination (enforce/warn in UI and validate cleanly). Keep secrets/webhook URLs/tokens safe (`[HUMAN REVIEW]` if any secret/SSRF/webhook validation is added).
- **U8-02 (Rule builder — F-18):** Guided sentence builder: `"Notify **[channel]** when **[CPU usage]** on **[servers: group/tag]** is **[above 85%]** for **[5 minutes]**"`; friendly metric/target pickers (reusing or aligning with U6 metric catalog); severity; description; runbook link.
- **U8-03 (Templates):** Built-in templates (`"High CPU"`, `"Low disk space"`, `"Host not reporting"`, `"Service down"`, `"High memory"`, `"Network interface errors"`); one-click create with editable defaults.
- **U8-04 (Preview and backtest):** Chart showing the threshold line on recent metric data and `"this rule would have fired N times in the last 7 days"` before saving.
- **U8-05 (Rule list):** Name, condition in plain words, scope, severity, status (`OK` / `Firing` / `Muted` / `Error`), last triggered, owner; filters; enable/disable; duplicate.
- **U8-06 (Firing alerts view):** Current firing alerts with `since`/impact; acknowledge, mute, and link to the related Problem (`#/problems/...` or `#/incidents/...` — check existing router path!).
- **U8-07 (Silences and maintenance):** Mute by schedule/target; list active silences; expire automatically; audited (`PostgresAuditLogger`).
- **U8-08 (Escalation — deferred):** Escalation steps and on-call schedule integration (PagerDuty) — explicitly `"deferred until U8-01..07 are stable"` in `03-improvement-ui.md:351` (document as deferred / out-of-scope for Phase 29 unless a lightweight placeholder/note is appropriate).
- **U8-09 (Error handling):** Rule evaluation errors surfaced directly on the rule (`"Metric not found"`, `"No data"`) with actionable fix guidance.
- **U8-10 (Real KPIs only):** Summary KPI cards show real counts (`Firing now`, `Rules enabled`, `Muted`); zero fake/zero-value sparklines (`F-06`/`F-34`).

### Hard Constraints & Architecture Conventions
- **Multi-tenancy & RBAC:** Every Postgres/ClickHouse query, channel/silence/rule CRUD, test-send, and acknowledge/mute action must enforce `tenant_id` (`FORCE ROW LEVEL SECURITY` in Postgres) and `require_permission` / RBAC.
- **Security `[HUMAN REVIEW]`:** Any SSRF protection on webhook/channel test-send, secret/credential handling (`secret_ref` / masking), RBAC changes, or `audit_logs` writes must be tagged `[HUMAN REVIEW]`.
- **Air-gapped / Offline UI:** Zero external CDNs, fonts, scripts, or images.
- **Shared Primitives:** Reuse `@hummingbird/design-system` (`PageHeader`, `TechnicalDetails`, `EmptyState`, `ErrorPanel`, `FreshnessBadge`, `DataTable`, `Drawer`, `Modal`, `StatusPill`) and `@hummingbird/shell` (`en.json`, `useI18n()`, `echarts` already in `ui/package.json`).
- **Testing & Tooling:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`).
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - UI lint/test/build from `ui/`: `npm --prefix ui run lint`, `npm --prefix ui test -- ...`, `npm --prefix ui run build`.
  - Playwright E2E in repo-root `e2e/` (`$env:NODE_PATH=(Resolve-Path ui\node_modules).Path`).
  - Zero `U9+` scope creep (do not refactor Problems/Incidents, Service Map, or Admin views).
</user_constraints>

---

## Current State Inventory

### 1. Frontend (`ui/packages/mfe-alerts`)
`ui/packages/mfe-alerts` contains 6 files and **0 test files**:
- `ui/packages/mfe-alerts/package.json:1-16`: Depends on `@hummingbird/design-system`, `@hummingbird/shell`, `@reduxjs/toolkit`, `@stylexjs/stylex`, `react`, `react-redux` (does not yet list `@hummingbird/mfe-metrics` or `echarts`).
- `ui/packages/mfe-alerts/src/index.ts:1-10`: Exports `AlertRuleBuilderView`, `alertsSlice`, and `fetchAlertRules`/`createAlertRule`/`toggleAlertRule`/`deleteAlertRule`.
- `ui/packages/mfe-alerts/src/alertsApi.ts:3-57`: Defines `AlertRule` with only `{ id, name, metric_name, aggregation ('avg'|'max'|'min'|'sum'), operator, threshold, window_seconds, severity, enabled }`. Note: `aggregation` includes `'sum'`, whereas backend `alerts.py:25` defines `Literal["avg", "max", "min", "count"]` (a contract mismatch!). Only 4 endpoints are wrapped: `GET/POST /api/v1/alerts/rules`, `PATCH/DELETE /api/v1/alerts/rules/{id}`.
- `ui/packages/mfe-alerts/src/alertsSlice.ts:5-57`: Redux slice (`alerts`) holding only `rules`, `loading`, `error`, `lastFetchedAt`.
- `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx:44-457`:
  - `DEMO_RULES` (`lines 44-78`) has 3 static rules.
  - KPI strip (`lines 253-277`) renders 4 `KpiSparkCard`s (`Active Rules`, `Critical Rules`, `Warning Rules`, `Muted / Disabled`) without `sparkline` props (`KpiSparkCard.tsx:13,161` makes `sparkline` optional).
  - Create form (`lines 283-356`) is a flat grid of raw inputs (`Rule Name`, `Metric Name`, `Aggregation`, `Operator`, `Threshold`, `For (seconds)`, `Severity`) — not a guided sentence builder.
  - Empty state (`lines 371-392`) has a single `applyHighCpuTemplate` button (`lines 117-126`).
  - Rule cards (`lines 395-424`) show `aggregation(metric_name) operator threshold over window_seconds`, `severity`, `enabled/disabled`, `Preview` (opens a `Drawer` with a raw PromQL string at `lines 427-449`), `Disable/Enable`, and `Delete`.
- **Cross-MFE Entry Point:** `ui/packages/mfe-metrics/src/MetricsView.tsx:821-828` navigates to `/alert-rules?metric=...&threshold=...` on `"Create alert from this"`, but `AlertRuleBuilderView.tsx` never reads `useSearchParams()` to pre-fill the builder.
- **Reusable U6 Catalog:** `ui/packages/mfe-metrics/src/metricCatalog.ts:14-78` exports `KNOWN_METRIC_CATALOG` (9 entries with friendly `label`, `category`, `unit`, `description`), `findCatalogMetric`, `formatMetricValue`, and `mergeLiveMetricCatalog`. Note: `metricCatalog.ts:37` uses `system.disk.utilization` while `api/app/storage.py:126` and `AlertRuleBuilderView.tsx:70` use `system.filesystem.utilization` — the rule builder/templates should map/support both cleanly.

### 2. Backend (`api/app/routers/alerts.py`, `evaluator.py`, `ssrf.py`, `storage.py`, `hosts.py`)
- `api/app/routers/alerts.py:24-27`: `AlertOperator = Literal[">", ">=", "<", "<=", "=="]`, `AlertAggregation = Literal["avg", "max", "min", "count"]`, `AlertSeverity = Literal["info", "warning", "critical"]`, `IncidentStatus = Literal["open", "acknowledged", "resolved"]`.
- `api/app/routers/alerts.py:32-91`: Pydantic models `AlertRuleCreate`, `AlertRuleUpdate`, `AlertRule`, `WebhookCreate`, `WebhookTarget`, `Incident`, `IncidentStatusUpdate`. `WebhookCreate` validates `secret_ref` via `validate_secret_ref` (`connections.py:59-85`).
- `api/app/routers/alerts.py:431-564`: Endpoints:
  - `GET/POST /api/v1/alerts/rules` (`alerts:read` / `alerts:write`)
  - `PATCH/DELETE /api/v1/alerts/rules/{rule_id}` (`alerts:write`)
  - `GET /api/v1/alerts/webhooks` (`alerts:read`), `POST/DELETE /api/v1/alerts/webhooks` (`webhooks:write`) — calls `validate_webhook_url(body.url, allow_private=_allow_private_webhooks())` (`alerts.py:490-492`).
  - `GET /api/v1/incidents`, `PATCH /api/v1/incidents/{id}`, `POST /api/v1/incidents/{id}/acknowledge`, `POST /api/v1/incidents/{id}/resolve` (`incidents:read` / `incidents:write`).
- `api/app/evaluator.py:167-350`: `evaluate_once()` loops over `list_active_tenant_ids()`, sets `app.tenant_id`, reads enabled `alert_rules`, enabled `webhook_targets`, and active `maintenance_windows` (`_load_suppressed_hosts`, `lines 110-164`). Queries ClickHouse (`_evaluate_rule_ch`, `lines 75-108`), correlates via `correlate_alert_firing()` (`ai/correlation/engine.py`), and dispatches webhooks with `validate_webhook_url`.
  - **Gap:** `evaluator.py` does not filter `host_values` by rule target scope (`host`/`group`/`tag`), does not record `last_triggered_at`, `last_eval_at`, or `last_eval_error` on `alert_rules`, does not check `alert_silences` (only `maintenance_windows` on `host`/`group`/`tag`), and dispatches to *all* enabled `webhook_targets` rather than rule-assigned `channel_ids` (falling back to all enabled channels if none assigned).
- `api/app/routers/hosts.py:680-737`: Already implements `GET/POST /api/v1/hosts/maintenance` and `DELETE /api/v1/hosts/maintenance/{window_id}` backed by `maintenance_windows` and audited via `PostgresAuditLogger`.
- `api/app/storage.py:352-370`: `TelemetryStorage.query_series(tenant_id, metric_name, host_id, window_minutes)` queries ClickHouse `metrics_samples` joined with `metrics_series FINAL`. `api/app/routers/metrics.py:22-26` restricts `window` to `Literal["15m", "1h", "6h"]`, whereas `storage.py` accepts arbitrary `window_minutes: int` (so 7 days = `10080` minutes can be queried directly via ClickHouse or `promql/query_range`).

### 3. Postgres Schema (`storage/postgres/migrations/`)
- `00001_init_core.sql:95-105`: `alert_rules` (`id, tenant_id, name, metric_name, condition_expr, severity, enabled, created_at, updated_at`) with `FORCE ROW LEVEL SECURITY` (`lines 208-213`).
- `00003_alerting_extensions.sql:2-7`: Adds `operator`, `threshold`, `window_seconds`, `aggregation` to `alert_rules`.
- `00003_alerting_extensions.sql:20-39`: Creates `webhook_targets` (`id, tenant_id, name, url, secret_ref, enabled, created_at, updated_at`) with `FORCE ROW LEVEL SECURITY`.
- `00004_topology_correlation.sql:2-18`: Creates `incident_alerts` linking `incident_id`, `rule_id`, `entity_id`, `host_id`, `metric_name`, `value`, `threshold`, `severity`, `fired_at` with `FORCE ROW LEVEL SECURITY`.
- `00010_host_maintenance_and_metadata.sql:2-13`: Creates `maintenance_windows` (`id, tenant_id, target_type IN ('host','group','tag'), target_value, reason, starts_at, ends_at, created_by, cancelled_at, created_at`) with `FORCE ROW LEVEL SECURITY`.

### 4. RBAC & Audit (`api/app/rbac.py`, `api/app/audit.py`)
- `api/app/rbac.py:14-64`:
  - `viewer`: `alerts:read`, `incidents:read`, `hosts:read`, `metrics:read`
  - `operator`: `viewer` + `alerts:write`, `incidents:write`
  - `admin`: `operator` + `auditor` + `webhooks:write`
  - Note: `webhooks:write` is **admin-only** (`rbac.py:55`), while `alerts:write` is **operator + admin** (`rbac.py:30`). Keep this separation for channel management (`webhooks:write`) vs rule/silence management (`alerts:write`).
- `api/app/audit.py:120-147`: `PostgresAuditLogger` (`get_audit_logger`) writes to `audit_logs` under tenant RLS. Currently **0** calls in `api/app/routers/alerts.py`.

### 5. Navigation, i18n, and E2E (`shell`, `e2e/`)
- `ui/packages/shell/src/router/AppRouter.tsx:144-158,293-294`:
  - Problems route is `/problems` (`#/problems`) with legacy redirect `/incidents` -> `/problems`.
  - Alert Rules route is `/alert-rules` (`#/alert-rules`) with legacy redirect `/alerts` -> `/alert-rules`.
- `ui/packages/shell/src/i18n/en.json:18-19,52-59,508-511,545-551`: Already uses `"Alert Rules"` and `"Problems"` labels.
- `e2e/navigation.spec.ts:10,25`: Asserts sidebar link `'Alert Rules'` -> `/#\/alert-rules/` and redirect `/#/alerts` -> `/#\/alert-rules/`.
- `e2e/a11y.spec.ts:10`: Runs Axe WCAG 2.2 AA on `/#/alerts` in dark & light themes.
- `e2e/truth.spec.ts:74-85,151-157,233-236`: Mocks `**/api/v1/alerts/rules*` with `SEEDED_RULES` (7 items, `{ id, name, metric_name, aggregation, operator, threshold, window_seconds, severity, enabled, state }`) and asserts `Truth Alert Rule 1` and `Truth Alert Rule 7` are visible on `#/alert-rules`. **Critical compatibility constraint:** The rule list must render all rules (including `Truth Alert Rule 1`..`7` without hiding them behind pagination < 10 or collapsed sections) when `GET /api/v1/alerts/rules` returns that shape!

### 6. Baseline Test & Lint Verification (Observed)
- `api\.venv\Scripts\python.exe -m pytest api/tests/test_alerts.py -q` → **17 passed** in 1.93s.
- `npm --prefix ui run lint` (`tsc --noEmit`) → **exit code 0**.

---

## Gap Analysis (`U8-01` .. `U8-10`)

| Req ID | Requirement | Current State | Gap / Work Required |
|---|---|---|---|
| **U8-01** | **Notification channels** (email, webhook, Slack/Teams, PagerDuty, ServiceNow/Jira) with `"Send test"`, delivery status, critical-rule destination warning | Only `webhook_targets` (`id, name, url, secret_ref, enabled`) in `alerts.py` + no UI in `mfe-alerts`. | Extend `webhook_targets` (migration `00011`) with `channel_type`, `config_json` (non-secret: email recipients, Slack channel, Jira project, PagerDuty routing key ref), `last_test_status`, `last_tested_at`, `last_test_error`. Add `POST /api/v1/alerts/channels/{id}/test` (`[HUMAN REVIEW]` SSRF-pinned + `secret_ref` masking). Build Notification Channels tab/panel in `mfe-alerts`. Warn clearly when saving a `critical` rule with no destination channel. |
| **U8-02** | **Rule builder (F-18)** guided sentence, metric/target pickers, severity, description, runbook link | Raw form (`Rule Name`, `Metric Name`, `Aggregation`, `Operator`, `Threshold`, `For (seconds)`, `Severity`). | Add `description`, `runbook_url`, `target_type`, `target_value`, `channel_ids`, `owner` to `alert_rules` (migration `00011`). Build guided sentence UI: `"Notify [channel] when [metric] on [scope] is [operator + threshold] for [duration]"` with friendly `MetricCatalog` picker + target scope picker (`All servers`, `Group`, `Tag`, `Specific host`), severity, description, runbook URL. Support `?metric=&threshold=` query params from `MetricsView.tsx:821`. |
| **U8-03** | **Templates** (6 named presets, one-click create with editable defaults) | Only 1 hardcoded `applyHighCpuTemplate` button in empty state (`AlertRuleBuilderView.tsx:117`). | Add 6 built-in templates (`High CPU`, `Low disk space`, `Host not reporting`, `Service down`, `High memory`, `Network interface errors`) accessible from a template bar/drawer; clicking pre-fills the guided builder with editable defaults (or one-click save). |
| **U8-04** | **Preview and backtest** (chart with threshold line + `"this rule would have fired N times in the last 7 days"`) | `Preview` drawer only shows raw PromQL text (`AlertRuleBuilderView.tsx:444-446`). | Add `POST /api/v1/alerts/rules/preview` (ClickHouse 7-day bucketed query, computes `would_fire_count` + `points` series). Render ECharts line chart with `markLine` threshold in the builder preview / drawer + `"This rule would have fired N times in the last 7 days"`. Provide deterministic demo-mode preview series when `dataMode === 'demo'`. |
| **U8-05** | **Rule list** (name, plain-words condition, scope, severity, status `OK`/`Firing`/`Muted`/`Error`, last triggered, owner; filters; enable/disable; duplicate) | Basic cards showing `aggregation(metric) op threshold over Ns`, severity, enabled/disabled, Preview/Disable/Delete. | Compute/return `status` (`OK` / `Firing` / `Muted` / `Error`), `last_triggered_at`, `owner`, `target_type`/`target_value`, `last_eval_error`. Render plain-English condition, scope badge, status pill, owner, last triggered, search/status/severity filters, enable/disable, duplicate (pre-fills builder or clones via POST), edit, delete. Preserve `Truth Alert Rule 1..7` visibility for `truth.spec.ts`. |
| **U8-06** | **Firing alerts view** (`since`/impact, acknowledge, mute, link to Problem) | `mfe-alerts` does not fetch `/api/v1/incidents` or firing alerts; only `mfe-incidents` renders incidents. | Add `GET /api/v1/alerts/firing` (joins open/acknowledged `incidents` + `incident_alerts` with `rule_id`, `host_id`, `since`, `impact_count`, `summary`) or enrich from `incidents`. Render Firing Alerts tab/section with `since`, affected hosts/impact, `Acknowledge` (`POST /incidents/{id}/acknowledge`), `Mute` (opens Silence modal pre-filled for rule/host), and `<Link to="/problems">` (canonical route per `AppRouter.tsx:144`). |
| **U8-07** | **Silences and maintenance** (mute by schedule/target, list active, auto-expire, audited) | `maintenance_windows` exists for hosts (`hosts.py:680-737`), but no alert silences table/UI for rules or `mfe-alerts` integration. | Add `alert_silences` table (migration `00011`, `FORCE ROW LEVEL SECURITY`) supporting `rule_id` (optional), `target_type` (`all`, `rule`, `host`, `group`, `tag`), `target_value`, `reason`, `starts_at`, `ends_at`, `cancelled_at`, `created_by`. Wire `evaluator.py` to suppress silenced rules/targets and auto-expire when `ends_at <= now()`. Audit create/cancel via `PostgresAuditLogger`. |
| **U8-08** | **Escalation (later)** | Deferred per `03-improvement-ui.md:351` (`"deferred until U8-01..07 are stable"`). | **Explicitly out of scope / deferred** for Phase 29. Document in UI/research as deferred. |
| **U8-09** | **Error handling** (evaluation errors surfaced on rule: `"Metric not found"`, `"No data"`, fix guidance) | `evaluator.py` silently skips or returns empty `host_values` without recording errors; `alert_rules` has no error columns. | Add `last_eval_at`, `last_eval_error`, `last_eval_error_code` (`metric_not_found`, `no_data`, `query_error`) to `alert_rules`. Update `evaluator.py` to check metric existence / data availability and persist error state. Surface `Error` status + actionable fix guidance in UI rule row and drawer. |
| **U8-10** | **Real KPIs only** (`Firing now`, `Rules enabled`, `Muted`; no zero-value sparklines) | `AlertRuleBuilderView.tsx:253-277` shows `Active Rules`, `Critical Rules`, `Warning Rules`, `Muted / Disabled` (no `Firing now` count). | Replace KPI strip with 3 real-count cards: `Firing now` (count of currently firing rules/alerts), `Rules enabled` (count of `enabled === true`), `Muted` (count of silenced/disabled rules). Pass no `sparkline` prop (verified `KpiSparkCard.tsx:161` omits `<Sparkline>` when undefined). |

---

## Architecture & Contract Decisions

### 1. Database Migration (`storage/postgres/migrations/00011_alert_rules_u8.sql`)
- **`alert_rules` extensions:**
  - `description TEXT NOT NULL DEFAULT ''`
  - `runbook_url TEXT NOT NULL DEFAULT ''`
  - `target_type TEXT NOT NULL DEFAULT 'all'` (`CHECK (target_type IN ('all', 'host', 'group', 'tag'))`)
  - `target_value TEXT NOT NULL DEFAULT ''`
  - `channel_ids JSONB NOT NULL DEFAULT '[]'::jsonb`
  - `owner TEXT NOT NULL DEFAULT ''`
  - `last_triggered_at TIMESTAMPTZ`
  - `last_eval_at TIMESTAMPTZ`
  - `last_eval_error TEXT`
  - `last_eval_error_code TEXT`
- **`webhook_targets` extensions (backward-compatible with existing `/api/v1/alerts/webhooks`):**
  - `channel_type TEXT NOT NULL DEFAULT 'webhook'` (`CHECK (channel_type IN ('webhook', 'email', 'slack', 'teams', 'pagerduty', 'servicenow', 'jira'))`)
  - `config JSONB NOT NULL DEFAULT '{}'::jsonb` (non-secret routing metadata: `recipient`, `channel`, `project_key`, etc.)
  - `last_test_status TEXT` (`'ok' | 'error' | null`)
  - `last_tested_at TIMESTAMPTZ`
  - `last_test_error TEXT`
- **`alert_silences` table (new, with `FORCE ROW LEVEL SECURITY` + `GRANT ... TO hummingbird_app`):**
  - `id UUID PRIMARY KEY DEFAULT gen_random_uuid()`
  - `tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`
  - `rule_id UUID REFERENCES alert_rules(id) ON DELETE CASCADE`
  - `target_type TEXT NOT NULL CHECK (target_type IN ('all', 'rule', 'host', 'group', 'tag'))`
  - `target_value TEXT NOT NULL DEFAULT ''`
  - `reason TEXT NOT NULL`
  - `starts_at TIMESTAMPTZ NOT NULL DEFAULT now()`
  - `ends_at TIMESTAMPTZ NOT NULL`
  - `created_by UUID`
  - `cancelled_at TIMESTAMPTZ`
  - `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`

### 2. Channels, SSRF, Secret Safety & Audit `[HUMAN REVIEW]`
- **Backward Compatibility:** Keep `/api/v1/alerts/webhooks` working for existing tests (`test_alerts.py:376-401`) and add `/api/v1/alerts/channels` (aliased/backed by the same `webhook_targets` table) supporting all 7 `channel_type`s.
- **URL & Secret Validation `[HUMAN REVIEW]`:**
  - HTTP-backed channels (`webhook`, `slack`, `teams`, `pagerduty`, `servicenow`, `jira`) **must** validate `url` via `validate_webhook_url(url, allow_private=_allow_private_webhooks())` (`api/app/ssrf.py:187`) on create, update, and test-send.
  - `email` channels do not use an HTTP URL (allow empty `url` when `channel_type == 'email'` and require `config.recipient` email format).
  - `secret_ref` **must** pass `validate_secret_ref()` (`api/app/routers/connections.py:59`) — never store or return raw tokens/passwords/API keys.
  - `runbook_url` on `alert_rules` must be validated to `http://` or `https://` (or empty) to prevent `javascript:` XSS links in the UI.
- **Channel Test-Send (`POST /api/v1/alerts/channels/{id}/test`) `[HUMAN REVIEW]`:**
  - Requires `webhooks:write` (admin) or `alerts:write`? Keep channel CRUD + test-send on `webhooks:write` (`admin`) or `alerts:write` — since `rbac.py:55` already gates `webhooks:write` to `admin`, keep `POST/DELETE /channels` on `webhooks:write` and allow `POST /channels/{id}/test` on `webhooks:write` (consistent with `connections.py`).
  - Re-validates URL with `validate_webhook_url` at test-send time (TOCTOU/DNS-rebinding protection), sends a bounded 5s timeout synthetic test payload (for HTTP channels; for `email`, validates SMTP config / records simulated or SMTP test status without leaking credentials), updates `last_test_status`, `last_tested_at`, `last_test_error`, and logs `alert.channel.test` to `PostgresAuditLogger`.
- **Critical Rule Destination Warning (U8-01):**
  - UI blocks or clearly warns with a prominent inline warning banner + confirmation when saving a `critical` rule with `channel_ids.length === 0` (and backend returns a `warnings: list[str]` or header/field if desired, without breaking `test_alerts.py:294-307` which creates a `critical` rule without `channel_ids`).
- **Audit Logging (`PostgresAuditLogger`) `[HUMAN REVIEW]`:**
  - Wire `audit: AuditLogger = Depends(get_audit_logger)` into `alerts.py` for: `alert.rule.create`, `alert.rule.update`, `alert.rule.delete`, `alert.channel.create`, `alert.channel.delete`, `alert.channel.test`, `alert.silence.create`, `alert.silence.cancel`, `incident.acknowledge`, `incident.resolve`.

### 3. Guided Rule Builder, Metric Catalog & Backtest Preview
- **Aggregation Alignment:** Support `'avg' | 'max' | 'min' | 'count'` in `mfe-alerts` (matching `api/app/routers/alerts.py:25`), and map `'sum'` gracefully if encountered in legacy data.
- **Metric Catalog Reuse:** Import `KNOWN_METRIC_CATALOG` and `findCatalogMetric` from `@hummingbird/mfe-metrics` (adding `"@hummingbird/mfe-metrics": "*"` and `"echarts": "^6.1.0"` to `ui/packages/mfe-alerts/package.json`), and include `system.filesystem.utilization` alias alongside `system.disk.utilization` plus `agent.heartbeat` / `service.up` for the `"Host not reporting"` and `"Service down"` templates.
- **6 Built-in Templates (U8-03):**
  1. `High CPU`: `system.cpu.utilization` `avg` `>` `85` for `300s` (`critical`)
  2. `Low disk space`: `system.filesystem.utilization` `max` `>=` `85` for `600s` (`warning`)
  3. `Host not reporting`: `system.cpu.utilization` `count` `==` `0` (or heartbeat age) for `300s` (`critical`)
  4. `Service down`: `process.cpu.utilization` `count` `==` `0` for `180s` (`critical`)
  5. `High memory`: `system.memory.utilization` `avg` `>` `90` for `300s` (`warning`)
  6. `Network interface errors`: `system.network.rx_bytes_per_sec` `max` `>` `100000000` for `300s` (`warning`)
- **7-Day Backtest & Preview Endpoint (`POST /api/v1/alerts/rules/preview`):**
  - Accepts `{ metric_name, aggregation, operator, threshold, window_seconds, target_type, target_value }`.
  - Queries ClickHouse `metrics_samples` over the last 7 days (`10080` minutes) bucketed into 1h intervals (`toStartOfHour(timestamp)`), evaluates the operator against `threshold` per bucket/window to compute `would_fire_count`, and returns `{ points: [{ timestamp, value }], would_fire_count: number, metric_found: boolean, data_points: number }`.
  - UI renders an ECharts line chart with a dashed `markLine` at `threshold` and displays `"This rule would have fired N times in the last 7 days"` (or `"No data found for this metric in the last 7 days"` with fix guidance).

### 4. Firing Alerts, Silences, Evaluation Errors & Truth Parity
- **Firing Alerts Endpoint (`GET /api/v1/alerts/firing`):**
  - Queries `incidents` where `status IN ('open', 'acknowledged')` joined with `alert_rules` / `incident_alerts` to return `{ id, incident_id, rule_id, rule_name, title, severity, status, host_id, summary, impact_count, since }`.
  - UI links directly to `#/problems` (using `<Link to="/problems">` from `react-router`, matching `AppRouter.tsx:144`).
- **Evaluation Errors (`U8-09`):**
  - `evaluator.py` checks if `metric_name` has any series in `metrics_series` for the tenant (`metric_not_found`) or has 0 samples in the window (`no_data`), and updates `alert_rules.last_eval_at`, `last_eval_error`, `last_eval_error_code` in Postgres.
  - UI displays `Error` status pill (`crit` tone) with the error message and actionable fix guidance (e.g. `"Check metric name in Metrics Explorer or verify host agent is reporting"`).
- **E2E Compatibility (`truth.spec.ts:233-236`):**
  - Existing `truth.spec.ts` mocks `**/api/v1/alerts/rules*` returning `{ rules: SEEDED_RULES }` (without `last_triggered_at`, `owner`, `target_type`, etc.). All new fields on `AlertRule` in TypeScript and Python **must** be optional/defaulted, and `GET /api/v1/alerts/channels`, `GET /api/v1/alerts/firing`, `GET /api/v1/alerts/silences` failures (if unmocked 404/200 `{}` in `a11y.spec.ts` or `truth.spec.ts`) **must not** block rendering the rule list!

---

## Open Questions (RESOLVED)

1. **Q: Should `U8-07` reuse `maintenance_windows` or create `alert_silences`?**
   - **Resolved:** Create `alert_silences` in `00011_alert_rules_u8.sql` so silences can target specific `rule_id`s as well as `host`/`group`/`tag`/`all`, while `evaluator.py` continues to respect *both* `maintenance_windows` (from `hosts.py`) and `alert_silences`.
2. **Q: Does `test_alerts.py` break if `critical` rules require a channel?**
   - **Resolved:** `test_alerts.py:294-307` posts a `critical` rule without `channel_ids`. Therefore, the backend should accept `channel_ids: list[UUID] = []` (returning an optional `warning` field when `severity == "critical"` and `channel_ids` is empty), while the **UI** enforces/warns clearly (`"Critical rules should have at least one notification channel"`) and requires explicit user confirmation or channel selection before saving.
3. **Q: What is the canonical Problems route path for `U8-06`?**
   - **Resolved:** `/problems` (`#/problems` via `HashRouter`), verified at `ui/packages/shell/src/router/AppRouter.tsx:144`.
4. **Q: Is `U8-08` (Escalation) in scope?**
   - **Resolved:** Explicitly deferred per `03-improvement-ui.md:351` and `29-CONTEXT.md:18`. Only document as deferred.

---

## Standard Stack & Environment Availability

- **Frontend:** React `19.3.1`, TypeScript, StyleX `0.19.2`, Redux Toolkit `2.16.0`, `echarts` `6.1.0` (already installed in `ui/package.json:26`), `@hummingbird/design-system`, `@hummingbird/mfe-metrics`. No new npm packages required.
- **Backend:** Python `3.11.9`, FastAPI, Pydantic v2, `psycopg`, `clickhouse_connect`, `httpx`. No new pip packages required.
- **Environment Check:** `api\.venv\Scripts\python.exe -m pytest api/tests/test_alerts.py -q` (17 passed) and `npm --prefix ui run lint` (exit 0) both verified working in this session.

---

## Validation Architecture

### Test Framework
| Property | Value |
|---|---|
| Backend Framework | `pytest` via `api\.venv\Scripts\python.exe -m pytest` |
| Frontend Framework | `vitest` via `npm --prefix ui test -- ...` |
| Typecheck / Lint | `npm --prefix ui run lint` (`tsc --noEmit`), `api\.venv\Scripts\ruff.exe check api` |
| Build | `npm --prefix ui run build` |
| E2E | Playwright in `e2e/` (`$env:NODE_PATH=(Resolve-Path ui\node_modules).Path`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| U8-01 | Channel CRUD, SSRF block, `secret_ref` validation, test-send, critical warning | unit + UI | `api\.venv\Scripts\python.exe -m pytest api/tests/test_alerts.py -q` | ✅ (extend) |
| U8-02..03 | Guided sentence builder, metric/target pickers, 6 templates, URL query pre-fill | UI unit | `npm --prefix ui test -- packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx` | ❌ Wave 0 |
| U8-04 | 7-day backtest preview endpoint + ECharts threshold chart | unit + UI | `api\.venv\Scripts\python.exe -m pytest api/tests/test_alerts.py -q` | ✅ (extend) |
| U8-05..07 | Rule list filters/duplicate, firing alerts ack/mute + `/problems` link, silences CRUD + audit | unit + UI | `api\.venv\Scripts\python.exe -m pytest api/tests/test_alerts.py -q` | ✅ (extend) |
| U8-09..10 | Evaluation error surfacing (`metric_not_found`, `no_data`), real KPIs without sparklines | unit + UI | `npm --prefix ui test -- packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx` | ❌ Wave 0 |

### Wave 0 Gaps
- [ ] `ui/packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx` — currently 0 test files in `mfe-alerts`.
- [ ] Extend `api/tests/test_alerts.py` with tests for channels, test-send SSRF, preview/backtest, firing alerts, silences, audit logging, and evaluator error recording.

---

## Security Domain

| ASVS Category | Applies | Standard Control |
|---|---|---|
| V4 Access Control | yes | `require_permission("alerts:read" | "alerts:write" | "webhooks:write" | "incidents:write")` + Postgres `FORCE ROW LEVEL SECURITY` on `alert_rules`, `webhook_targets`, `alert_silences`, `incidents` |
| V5 Input Validation | yes | Pydantic v2 models, `validate_webhook_url` (`api/app/ssrf.py:187`), `validate_secret_ref` (`api/app/routers/connections.py:59`), `http`/`https`-only `runbook_url` |
| V10 / SSRF | yes | DNS-pinned SSRF check on channel create AND test-send (`[HUMAN REVIEW]`) |
| Audit Logging | yes | `PostgresAuditLogger` (`api/app/audit.py:120`) on all rule, channel, silence, and incident mutations (`[HUMAN REVIEW]`) |
