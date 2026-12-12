# Phase 34 (U13): Dashboards and Reports — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 5: Phase U13 `U13-01`..`U13-07`, lines 428–439; Section 4 Global UI Rules, lines 175–192; Section 9 Rules for AI, lines 602–627).
**Milestone:** `v2.5 UI/UX Overhaul` (Phase 34 of 37).
**Previous Phase:** Phase 33 (`U12: Admin`) — complete and merged.

## Phase Goal & Requirements

Deliver an offline-first, multi-tenant, RBAC-gated **Dashboards and Reports** experience (`U13-01`..`U13-07`) backed by real Postgres/ClickHouse/FastAPI endpoints and integrated with the shell navigation and cross-MFE saved views:

- **U13-01 (Custom dashboards):** Create from scratch or template; widgets: `chart`, `table`, `number`, `health list`, `problem list`, `text`; drag/resize layout; per-dashboard time range and filter variables (e.g., `host`, `group`).
- **U13-02 (Templates):** Built-in templates: `"Server overview"`, `"Network overview"`, `"Executive health"`, `"NOC wall"`.
- **U13-03 (Sharing and permissions):** Visibility (`private` / `team` / `workspace`), shareable link respecting permissions, duplicate dashboard, version history (with restore/preview).
- **U13-04 (Saved views everywhere):** Saved filters on Servers, Logs, Problems, and Metrics; ability to pin saved views to sidebar navigation or Home.
- **U13-05 (Reports):** Scheduled PDF/CSV reports (`weekly health`, `SLA/SLO`, `top problems`, `capacity`); recipients; generated completely offline (zero external services/CDNs); run history and download.
- **U13-06 (Export):** PNG / CSV / JSON export from any chart or table widget with explicit row-limit warnings and CSV formula injection protection.
- **U13-07 (Embedding for NOC):** Fullscreen/kiosk dashboard URL (`?kiosk=1` / `#/dashboards/:id?kiosk=1&token=...` or dedicated kiosk route) with scoped, revocable kiosk token for wall displays (`[HUMAN REVIEW]`).

## Hard Constraints & Architecture Conventions

- **Security `[HUMAN REVIEW]`:**
  - Postgres `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) on any new `dashboards`, `dashboard_versions`, `saved_views`, `scheduled_reports`, `report_runs`, and `dashboard_kiosk_tokens` tables.
  - RBAC enforcement (`require_permission` / `require_role`) on dashboard CRUD, visibility sharing (`private` owner checks), report schedules, and kiosk token minting/revocation.
  - Kiosk/embedding tokens MUST be scoped strictly read-only to a single dashboard + tenant, copy-once (hashed in DB via SHA-256), have expiry + revocation, and reject cross-dashboard/cross-tenant access (`403`/`404`).
  - `PostgresAuditLogger` (`audit_logs`) on dashboard sharing/visibility changes, kiosk token creation/revocation, and report schedule mutations.
  - CSV formula-injection escaping (`=`, `+`, `-`, `@`) on all CSV exports; safe Markdown/plain-text rendering (zero `dangerouslySetInnerHTML`) on `text` widgets.
- **Air-gapped / Offline UI:** Zero external CDNs, fonts, scripts, or images; PDF report generation must run completely offline (e.g., pure Python PDF generator or server-side HTML/print-safe offline PDF bytes, zero cloud APIs).
- **Shared Primitives:** Reuse `@hummingbird/design-system` (`PageHeader`, `TechnicalDetails`, `EmptyState`, `ErrorPanel`, `FreshnessBadge`, `DataTable`, `Drawer`, `Modal`, `StatusPill`, `Card`) and `@hummingbird/shell` (`en.json`, `useI18n()`, `echarts` already in `ui/package.json`).
- **Testing & Tooling:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`).
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - UI lint/test/build from `ui/`: `npm --prefix ui run lint`, `npm --prefix ui test -- ...`, `npm --prefix ui run build`.
  - Playwright E2E in repo-root `e2e/` (`Set-Location ui; $env:NODE_PATH=(Resolve-Path node_modules).Path; npx playwright test ...; Set-Location ..`).
  - Import React Router from `'react-router'` (not `'react-router-dom'`).
  - Zero `U14+` scope creep (do not implement Service Health/SLOs/Capacity engine, Help Center, or Design System overhaul).
