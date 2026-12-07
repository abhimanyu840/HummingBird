# Phase 33 (U12): Admin (Users, Access, Data and Privacy, Audit, Settings, License) — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 5: Phase U12 `U12-01`..`U12-13`, lines 408–425; Section 4 Global UI Rules, lines 175–192; Section 9 Rules for AI, lines 602–627).
**Milestone:** `v2.5 UI/UX Overhaul` (Phase 33 of 35).
**Previous Phase:** Phase 32 (`U11: Add Data / Integrations`) — complete and merged.

## Phase Goal & Requirements

Deliver an enterprise-grade, RBAC-gated, audited, air-gapped **Admin** console (`ui/packages/mfe-admin`) backed by real Postgres/FastAPI admin, enterprise, license, support, entity-resolution, and health endpoints covering all 13 `U12` requirements (`U12-01`..`U12-13`):

- **U12-01 (Users and teams):** List, invite, deactivate, reset access, assign roles, teams/groups, last active; bulk import (CSV); RBAC-gated and audited.
- **U12-02 (Roles and permissions UI):** View role matrix (who can do what) in plain language; custom roles later.
- **U12-03 (Sign-in methods):** SSO (OIDC), SAML (only if kept/enabled per `SEC-10`), LDAP (only if kept/enabled per `U3-02`), API tokens; test sign-in; enforcement options (require SSO).
- **U12-04 (API tokens):** Create with scope and expiry, last used, revoke, copy once; per-user and service tokens.
- **U12-05 (Workspaces / tenants):** For platform admins: create, suspend, quotas, usage, per-workspace admins (`ADM-01`).
- **U12-06 (Data and Privacy page):** Where data is stored, retention per data type (editable by admin), PII masking rules, AI settings (on/off, model, `"data never leaves"` indicator backed by an egress check), data export/delete.
- **U12-07 (Audit log):** Searchable, filterable by user/action/date/object; export; immutable indicator; links to the changed object.
- **U12-08 (Settings):** Workspace name, logo/brand colors (white-label), time zone, language, default landing page, notification defaults.
- **U12-09 (License and usage — LIC-01):** License status, expiry, host/feature limits, usage vs limit bars, upload new license (offline), warnings before expiry.
- **U12-10 (System health — admin):** Platform's own health: ingest, queue lag, storage, collectors, with technical details (ClickHouse/Kafka/mTLS names are allowed here).
- **U12-11 (Support bundle):** `"Download diagnostics"` button (`SUP-01`) with redaction notice.
- **U12-12 (Entity duplicates review — replaces Entity Resolution page):** `"Possible duplicate servers"` with side-by-side comparison and `Confirm` / `Not the same`; undo; audit.
- **U12-13 (Backup and upgrade info):** Show version, available updates (offline-friendly), last backup status if configured.

## Hard Constraints & Architecture Conventions

- **Security `[HUMAN REVIEW]`:** Every admin mutation (user invite/deactivate/role/reset/CSV import, token create/revoke, SSO enforcement, workspace create/suspend/quotas, retention/PII/AI/export/delete, offline license upload, diagnostics bundle redaction, entity resolution confirm/reject/undo) MUST enforce strict RBAC (`require_role("admin")` / `require_permission(...)` + platform admin scope where needed), Postgres `FORCE ROW LEVEL SECURITY` (`app.tenant_id`), never return token secrets after creation (copy-once), and write immutable `PostgresAuditLogger` (`audit_logs`) entries.
- **Air-gapped / Offline UI:** Zero external CDNs, fonts, scripts, or images; white-label logo URLs must reject external origins or use safe data/local paths; offline license upload & offline upgrade info.
- **Shared Primitives:** Reuse `@hummingbird/design-system` (`PageHeader`, `TechnicalDetails`, `EmptyState`, `ErrorPanel`, `FreshnessBadge`, `DataTable`, `Drawer`, `Modal`, `StatusPill`) and `@hummingbird/shell` (`en.json`, `useI18n()`).
- **Testing & Tooling:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`).
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - UI lint/test/build from `ui/`: `npm --prefix ui run lint`, `npm --prefix ui test -- ...`, `npm --prefix ui run build`.
  - Playwright E2E in repo-root `e2e/` (`$env:NODE_PATH=(Resolve-Path ui\node_modules).Path`).
  - Zero `U13+` scope creep (do not refactor Dashboards/Reports, Service Health/SLOs/Capacity, or Help/Support center).
