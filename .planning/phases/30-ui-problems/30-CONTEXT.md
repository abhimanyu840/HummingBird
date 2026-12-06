# Phase 30 (U9): Problems (replaces Problems & RCA) — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 5: Phase U9 `U9-01`..`U9-10`, lines 357–371; Section 4 Global UI Rules, lines 175–192; Section 9 Rules for AI, lines 602–627).
**Milestone:** `v2.5 UI/UX Overhaul` (Phase 30 of 35).
**Previous Phase:** Phase 29 (`U8: Alert Rules`) — complete and merged; Firing Alerts link to `#/problems`.

## Phase Goal & Requirements

Replace the old "Problems & RCA" page with an evidence-backed, deterministic-first **Problems** experience (`ui/packages/mfe-incidents`) backed by real Postgres/ClickHouse/AI/RCA endpoints covering `U9-01`..`U9-10`:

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

## Hard Constraints & Architecture Conventions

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
