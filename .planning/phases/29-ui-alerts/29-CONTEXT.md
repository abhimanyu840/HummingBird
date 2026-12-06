# Phase 29 (U8): Alert Rules (replaces Alert Policies) — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 5: Phase U8 `U8-01`..`U8-10`, lines 340–353; Section 4 Global UI Rules, lines 175–192; Section 9 Rules for AI, lines 602–627).
**Milestone:** `v2.5 UI/UX Overhaul` (Phase 29 of 35).
**Previous Phase:** Phase 28 (`U7: Logs`) — complete and merged.

## Phase Goal & Requirements

Replace the old "Alert Policies" page with an operational, plain-language, verified **Alert Rules** experience (`ui/packages/mfe-alerts`) backed by real Postgres/ClickHouse/FastAPI endpoints covering `U8-01`..`U8-10`:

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

## Hard Constraints & Architecture Conventions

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
