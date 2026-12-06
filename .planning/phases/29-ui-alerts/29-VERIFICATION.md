---
phase: 29-ui-alerts
verified: 2026-12-06T22:07:30Z
status: passed
score: 9/9 must-haves verified
covered_files:
  - ".planning/phases/29-ui-alerts/29-01-PLAN.md"
  - ".planning/phases/29-ui-alerts/29-01-SUMMARY.md"
  - ".planning/phases/29-ui-alerts/29-02-PLAN.md"
  - ".planning/phases/29-ui-alerts/29-02-SUMMARY.md"
  - ".planning/phases/29-ui-alerts/29-03-PLAN.md"
  - ".planning/phases/29-ui-alerts/29-03-SUMMARY.md"
  - ".planning/phases/29-ui-alerts/29-04-PLAN.md"
  - ".planning/phases/29-ui-alerts/29-04-SUMMARY.md"
  - ".planning/phases/29-ui-alerts/29-05-PLAN.md"
  - ".planning/phases/29-ui-alerts/29-05-SUMMARY.md"
  - ".planning/phases/29-ui-alerts/29-06-PLAN.md"
  - ".planning/phases/29-ui-alerts/29-06-SUMMARY.md"
  - "api/app/evaluator.py"
  - "api/app/routers/alerts.py"
  - "api/tests/test_alerts.py"
  - "e2e/alerts-u8.spec.ts"
  - "storage/postgres/migrations/00011_alert_rules_u8.sql"
  - "ui/packages/mfe-alerts/package.json"
  - "ui/packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx"
  - "ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx"
  - "ui/packages/mfe-alerts/src/FiringAlertsPanel.tsx"
  - "ui/packages/mfe-alerts/src/GuidedRuleBuilder.tsx"
  - "ui/packages/mfe-alerts/src/NotificationChannelsPanel.tsx"
  - "ui/packages/mfe-alerts/src/RuleBacktestChart.tsx"
  - "ui/packages/mfe-alerts/src/SilencesPanel.tsx"
  - "ui/packages/mfe-alerts/src/alerts.stylex.ts"
  - "ui/packages/mfe-alerts/src/alertsApi.ts"
  - "ui/packages/mfe-alerts/src/alertsSlice.ts"
  - "ui/packages/mfe-alerts/src/index.ts"
  - "ui/packages/mfe-alerts/src/ruleTemplates.ts"
  - "ui/packages/mfe-metrics/src/metricCatalog.ts"
  - "ui/packages/shell/src/i18n/en.json"
covered_digest: "v4:sha256:c9d1000fa0a2b49c014aebd3dbc6958136564e21ba86f4afe8afdc1335652222"
behavior_unverified: 0
overrides_applied: 0
---

# Phase 29 (U8: Alert Rules) Verification Report

**Phase Goal:** Replace the old "Alert Policies" page with an operational, plain-language, verified **Alert Rules** experience (`ui/packages/mfe-alerts`) backed by real Postgres/ClickHouse/FastAPI endpoints covering `U8-01`..`U8-07`, `U8-09`, and `U8-10` (`U8-08` explicitly deferred per `ai-workspace/prompts/specs/03-improvement-ui.md:351`).
**Verified:** 2026-12-06T22:07:30Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
| --- | --- | --- | --- |
| 1 | **U8-01 (Notification channels):** Manage email, webhook, Slack, Teams, PagerDuty, ServiceNow, and Jira channels with `"Send test"`, delivery status, `secret_ref`-only secret handling, and clear warning when saving a `"critical"` rule without a destination | ✓ VERIFIED | `storage/postgres/migrations/00011_alert_rules_u8.sql:17-24`; `api/app/routers/alerts.py:36-38,155-161,189-229,1292-1457`; `ui/packages/mfe-alerts/src/NotificationChannelsPanel.tsx:128-207,331-418`; `AlertRuleBuilderView.test.tsx` + `e2e/alerts-u8.spec.ts` passed |
| 2 | **U8-02 (Rule builder F-18):** Guided sentence builder (`"Notify [channel] when [metric] on [scope] is [condition] for [duration]"`), friendly metric/target pickers aligned with U6 metric catalog, severity, description, and runbook link | ✓ VERIFIED | `ui/packages/mfe-metrics/src/metricCatalog.ts:44,86,93`; `ui/packages/mfe-alerts/src/GuidedRuleBuilder.tsx:12-14,259-281,548,793`; `ui/packages/mfe-alerts/src/ruleTemplates.ts:143-199`; `api/app/routers/alerts.py:59-66,83-102`; Vitest + Playwright passed |
| 3 | **U8-03 (Templates):** 6 built-in templates (`"High CPU"`, `"Low disk space"`, `"Host not reporting"`, `"Service down"`, `"High memory"`, `"Network interface errors"`) with one-click create and editable defaults | ✓ VERIFIED | `ui/packages/mfe-alerts/src/ruleTemplates.ts:25-111` defines all 6 templates; `GuidedRuleBuilder.tsx` renders template bar and populates editable form fields; verified in Vitest & Playwright |
| 4 | **U8-04 (Preview and backtest):** 7-day chart showing threshold line on recent metric data and `"this rule would have fired N times in the last 7 days"` before saving | ✓ VERIFIED | `api/app/routers/alerts.py:232-252,1061-1122,1211` (`POST /api/v1/alerts/rules/preview` querying ClickHouse `metrics_samples` over 10,080 min); `ui/packages/mfe-alerts/src/RuleBacktestChart.tsx:1-120` (ECharts `markLine` + `would_fire_count`); `test_rule_preview_7_day_clickhouse_and_graceful_fallback` passed |
| 5 | **U8-05 (Rule list):** Name, plain-English condition, scope, severity, status (`OK` / `Firing` / `Muted` / `Error`), last triggered, owner, filters, enable/disable, and duplicate | ✓ VERIFIED | `ui/packages/mfe-alerts/src/ruleTemplates.ts:143-183`; `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx:228-245,554,912,991-1055`; Vitest & Playwright (`truth.spec.ts` + `alerts-u8.spec.ts`) passed |
| 6 | **U8-06 (Firing alerts view):** Current firing alerts with `since`/impact, acknowledge, mute, and link to related Problem (`/problems`) | ✓ VERIFIED | `api/app/routers/alerts.py:254-265,846-896,1220` (`GET /api/v1/alerts/firing`); `ui/packages/mfe-alerts/src/FiringAlertsPanel.tsx:81-200` (`Link to="/problems"`, Acknowledge, Mute, `formatSinceDuration`, `impact_count`); Vitest & Playwright passed |
| 7 | **U8-07 (Silences and maintenance):** Mute by schedule/target, list active silences, auto-expire, and audit via `PostgresAuditLogger` | ✓ VERIFIED | `storage/postgres/migrations/00011_alert_rules_u8.sql:26-50`; `api/app/routers/alerts.py:268-297,898-963,1229-1280`; `api/app/evaluator.py:233-237`; `ui/packages/mfe-alerts/src/SilencesPanel.tsx:196-199,401-433`; `test_firing_alerts_and_silences_crud_with_audit` passed |
| 8 | **U8-09 (Error handling):** Rule evaluation errors (`"Metric not found"`, `"No data"`) surfaced directly on the rule with actionable fix guidance | ✓ VERIFIED | `api/app/evaluator.py:559-560` records `last_eval_error` and `last_eval_error_code`; `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx:228,1035-1044` renders inline `role="alert"` callout with `getEvalErrorGuidance(rule.last_eval_error)`; Vitest passed |
| 9 | **U8-10 (Real KPIs only):** 3 summary KPI cards (`Firing now`, `Rules enabled`, `Muted`) with real counts and zero fake/zero-value sparklines | ✓ VERIFIED | `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx:422-429,743-763` renders 3 `KpiSparkCard` items with no `sparkData` / sparkline props; Vitest (`U8-10`) & Playwright passed |

**Score:** 9/9 truths verified (`U8-08` explicitly deferred per `ai-workspace/prompts/specs/03-improvement-ui.md:351` and documented in `AlertRuleBuilderView.tsx:1136`).

### Verification Command Outputs

All verification commands were executed directly in this session:

1. **Backend pytest (`api\tests\test_alerts.py`):**
   - Command: `api\.venv\Scripts\python.exe -m pytest api\tests\test_alerts.py -v`
   - Result: `28 passed, 4 warnings in 3.72s` (exit code `0`).
2. **Backend Ruff lint:**
   - Command: `api\.venv\Scripts\ruff.exe check api\app\routers\alerts.py api\app\evaluator.py api\tests\test_alerts.py`
   - Result: `All checks passed!` (exit code `0`).
3. **Frontend TypeScript lint:**
   - Command: `npm --prefix ui run lint` (`tsc --noEmit`)
   - Result: Exited with code `0`.
4. **Frontend Vitest (`mfe-alerts`):**
   - Command: `npm --prefix ui test -- packages/mfe-alerts`
   - Result: `1 passed (1)` test file, `6 passed (6)` tests in `ui/packages/mfe-alerts/src/AlertRuleBuilderView.test.tsx` (exit code `0`).
5. **Frontend Production Build:**
   - Command: `npm --prefix ui run build` (`tsc -b && vite build`)
   - Result: `✓ 1355 modules transformed.`, `✓ built in 9.21s` (exit code `0`).
6. **Playwright E2E (`alerts-u8.spec.ts` + `truth.spec.ts`):**
   - Command: `Push-Location ui; try { $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test ../e2e/alerts-u8.spec.ts ../e2e/truth.spec.ts } finally { Pop-Location }`
   - Result: `3 passed (8.8s)` (exit code `0`).

### `[HUMAN REVIEW]` Security & Governance Checklist

All security-sensitive surfaces in Phase 29 are tagged `[HUMAN REVIEW]` in source and verified present:

1. **SSRF Validation & TOCTOU Protection (`api/app/routers/alerts.py:1308-1319,1395-1417,1476-1478`, `api/app/evaluator.py:581`):**
   - `validate_webhook_url(..., allow_private=_allow_private_webhooks())` enforced on `/api/v1/alerts/channels` creation, re-validated at `/api/v1/alerts/channels/{channel_id}/test` send time, on `/api/v1/alerts/webhooks` creation, and on outbound dispatch in `evaluator.py`.
2. **`secret_ref`-Only Channel Credentials (`api/app/routers/alerts.py:170-176,197-203`, `ui/packages/mfe-alerts/src/NotificationChannelsPanel.tsx:154,207,331-336`):**
   - Backend enforces `validate_secret_ref` from `api/app/routers/connections.py`; frontend only accepts and displays `secret_ref` (`vault://` / `env://`) and never renders raw password/API-key/token inputs.
3. **RBAC & Postgres RLS (`storage/postgres/migrations/00011_alert_rules_u8.sql:43-50`, `api/app/routers/alerts.py:1133-1607`):**
   - `alert_silences` enables `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, `tenant_isolation` policy on `app.tenant_id`, and `GRANT SELECT, INSERT, UPDATE, DELETE TO hummingbird_app`.
   - Channel CRUD & test-send require `webhooks:write`; rule & silence mutations require `alerts:write`; read/preview endpoints require `alerts:read`.
4. **Audit Logging (`api/app/routers/alerts.py:1037-1058,1148-1607`):**
   - `_safe_audit_log` wires `PostgresAuditLogger` (`get_audit_logger`) into rule create/update/delete, channel create/delete/test, silence create/cancel, and incident transitions.

### Scope Creep & Air-Gap Compliance

- **Zero `U9+` Scope Creep:** `git diff --name-only 7a12729~1..54ba396` confirms Phase 29 touched only `storage/postgres/migrations/00011_alert_rules_u8.sql`, `api/app/routers/alerts.py`, `api/app/evaluator.py`, `api/tests/test_alerts.py`, `ui/packages/mfe-alerts/**`, `ui/packages/mfe-metrics/src/metricCatalog.ts`, `ui/packages/shell/src/i18n/en.json`, and `e2e/alerts-u8.spec.ts`. No `mfe-incidents`, `mfe-topology`, or `mfe-admin` refactors were introduced.
- **Air-Gap / Zero External CDNs:** Static scan of `ui/packages/mfe-alerts/src/*` found zero external CDN URLs (only internal/placeholder URLs in tests, placeholders, and `isSafeRunbookUrl` validation); `e2e/alerts-u8.spec.ts` asserts local-only network requests via `assertLocalUrl`.

---

_Verified: 2026-12-06T22:07:30Z_
_Verifier: the agent (gsd-verifier)_
