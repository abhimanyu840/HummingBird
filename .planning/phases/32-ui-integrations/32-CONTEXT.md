# Phase 32 (U11): Add Data / Integrations (replaces Integrations Hub) — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 5: Phase U11 `U11-01`..`U11-10`, lines 391–405; Section 4 Global UI Rules, lines 175–192; Section 9 Rules for AI, lines 602–627).
**Milestone:** `v2.5 UI/UX Overhaul` (Phase 32 of 35).
**Previous Phase:** Phase 31 (`U10: Service Map`) — complete and merged (`"Connect your CMDB"` deep-links to `#/integrations`).

## Phase Goal & Requirements

Replace the old "Integrations Hub" with an intuitive, secret-safe, test-first **Add Data / Integrations** experience (`ui/packages/mfe-admin` or integrations MFE — verify exact package) backed by real connections, telemetry-profile, collector, agent fleet, and secrets APIs covering `U11-01`..`U11-10`:

- **U11-01 (Reorder tabs by user need — F-29):** Exact tab order:
  1. **Servers (agents)**
  2. **Network & devices**
  3. **Cloud**
  4. **Existing tools** (ServiceNow, Dynatrace, ManageEngine)
  5. **Custom data (JSON/OTLP/Prometheus)**
  6. **Notifications**
  7. **AI engine**
  8. **Storage & retention (admin)**
- **U11-02 (Catalog cards):** Each integration is a card: logo/icon (offline SVG, zero external CDNs), what it gives you, setup time, status (`Not connected` / `Connected` / `Error`), `"Connect"` button.
- **U11-03 (Connection setup wizard):** 5-step wizard: Step 1 choose, Step 2 enter details (`secret_ref` only, never inline secrets), Step 3 **Test connection** with specific errors, Step 4 what data was found, Step 5 schedule/scope; saves only after a successful test or explicit override.
- **U11-04 (Connection health):** Status, last sync, items synced, errors with remediation, `"Sync now"`, `"View logs"`.
- **U11-05 (Universal Telemetry Studio — renamed "Custom data sources"):** Presets (Redfish/storage arrays/switches), a sample-response viewer, point-and-click field mapping, live preview of resulting metrics, validation messages in plain language; expression editor (CEL) hidden under `"Advanced"`.
- **U11-06 (Secrets UX):** Pick from secret store/reference; never display secrets; clear explanation of where secrets live; rotate button.
- **U11-07 (Agent fleet tab):** Enrollment tokens (create, expire, revoke), agent versions, update rollout controls, health.
- **U11-08 (Data flow diagram per source):** `"Data from X arrives here every N min, last success 2 min ago, N items"`.
- **U11-09 (Copy and docs):** Each integration has a `"How it works / what we access (read-only)"` panel for security reviewers.
- **U11-10 (Error handling):** No raw 404s; connector errors map to causes (`bad credentials`, `TLS`, `firewall`, `rate limit`, `permission`) with actionable remediation.

## Hard Constraints & Architecture Conventions

- **Security `[HUMAN REVIEW]`:** `secret_ref`-only validation (never accept, store, or return inline secrets), SSRF checks (`validate_webhook_url` / collector URL guards), CEL sandbox limits (`cel-go` cost/bounds or backend telemetry profile validation), enrollment token creation/revocation + `require_permission` RBAC + Postgres `FORCE ROW LEVEL SECURITY` + `PostgresAuditLogger` on mutations/rotations/overrides.
- **Air-gapped / Offline UI:** Zero external CDNs, fonts, scripts, or images.
- **Shared Primitives:** Reuse `@hummingbird/design-system` (`PageHeader`, `TechnicalDetails`, `EmptyState`, `ErrorPanel`, `FreshnessBadge`, `DataTable`, `Drawer`, `Modal`, `StatusPill`) and `@hummingbird/shell` (`en.json`, `useI18n()`).
- **Testing & Tooling:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`).
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - UI lint/test/build from `ui/`: `npm --prefix ui run lint`, `npm --prefix ui test -- ...`, `npm --prefix ui run build`.
  - Playwright E2E in repo-root `e2e/` (`$env:NODE_PATH=(Resolve-Path ui\node_modules).Path`).
  - Zero `U12+` scope creep (do not refactor Users/Roles/SSO/Audit/Settings/License/Entity-Duplicates Admin pages, Dashboards, or SLOs — only the Integrations / Add Data surfaces, including Storage & retention tab under `U11-01`).
