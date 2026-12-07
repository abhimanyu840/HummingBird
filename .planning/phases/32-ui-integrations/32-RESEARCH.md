# Phase 32 (U11): Add Data / Integrations — Research

**Researched:** 2026-12-07
**Domain:** React 19 + TypeScript + StyleX MFE (`@hummingbird/mfe-connections`), FastAPI Control Plane (`connections.py`, `telemetry_profiles.py`, `alerts.py`), PostgreSQL RLS + Audit Logging
**Confidence:** HIGH (all primary frontend, backend, migration, and E2E files read directly in this session)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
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

### Hard Constraints & Architecture Conventions
- **Security `[HUMAN REVIEW]`:** `secret_ref`-only validation (never accept, store, or return inline secrets), SSRF checks (`validate_webhook_url` / collector URL guards), CEL sandbox limits (`cel-go` cost/bounds or backend telemetry profile validation), enrollment token creation/revocation + `require_permission` RBAC + Postgres `FORCE ROW LEVEL SECURITY` + `PostgresAuditLogger` on mutations/rotations/overrides.
- **Air-gapped / Offline UI:** Zero external CDNs, fonts, scripts, or images.
- **Shared Primitives:** Reuse `@hummingbird/design-system` (`PageHeader`, `TechnicalDetails`, `EmptyState`, `ErrorPanel`, `FreshnessBadge`, `DataTable`, `Drawer`, `Modal`, `StatusPill`) and `@hummingbird/shell` (`en.json`, `useI18n()`).
- **Testing & Tooling:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`).
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - UI lint/test/build from `ui/`: `npm --prefix ui run lint`, `npm --prefix ui test -- ...`, `npm --prefix ui run build`.
  - Playwright E2E in repo-root `e2e/` (`$env:NODE_PATH=(Resolve-Path ui\node_modules).Path`).
  - Zero `U12+` scope creep (do not refactor Users/Roles/SSO/Audit/Settings/License/Entity-Duplicates Admin pages, Dashboards, or SLOs — only the Integrations / Add Data surfaces, including Storage & retention tab under `U11-01`).
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U11-01 | Reorder tabs by user need (F-29: 8 tabs) | `ConnectionsHubView.tsx:50-56` & `connectionsSlice.ts:15` currently define 5 tabs (`databases`, `connectors`, `telemetry`, `agents`, `ai`). Expand to 8 F-29 tabs (`servers`, `network`, `cloud`, `tools`, `custom`, `notifications`, `ai`, `storage`) with RoleGuard/admin visibility for Storage & retention. |
| U11-02 | Catalog cards with offline SVG, value prop, setup time, status, Connect CTA | `ConnectorsTab.tsx` & `DatabasesTab.tsx` currently render only `DataTable` rows + `"Add"` buttons. Add reusable `IntegrationCatalogCard` + inline offline SVG icon registry (`Icon.tsx:3-29` / local SVG map). |
| U11-03 | 5-step Connection Setup Wizard (`secret_ref`-only, Test connection, discovered data, schedule/scope, test-or-override save gate) | `RemoteMonitorWizard.tsx:99-120` is currently a 3-step modal. Upgrade into a 5-step `ConnectionSetupWizard` supporting all catalog integrations, `POST /api/v1/connections/connectors/test` (and source probe), Step 4 discovered-data preview, Step 5 schedule/scope, and test-pass or explicit audited override gate. |
| U11-04 | Connection health (status, last sync, items synced, errors with remediation, Sync now, View logs) | `connector_configs` (`00007_saas_connections.sql:22-38`) tracks `last_sync_at` & `last_status` only; `ConnectionsTab` has `Sync now` (`connections.py:1634`) but no `items_synced`, `last_error`, or `View logs` drawer. Add connector sync log / health metadata + `GET /api/v1/connections/connectors/{id}/logs` (audit/sync-event backed). |
| U11-05 | Universal Telemetry Studio -> "Custom data sources" (presets, sample viewer, point-and-click mapping, live preview, plain-language validation, CEL under "Advanced") | `UniversalTelemetryTab.tsx` (1499 lines) already has presets (`seedPresetProfiles`), sample JSON textarea, and `testProfileMapping`. Missing: interactive JSON tree / click-to-map field picker, plain-language validation messages, and collapsing `value_expr` (CEL) under an `"Advanced"` `<details>`/`TechnicalDetails` section. |
| U11-06 | Secrets UX (pick from secret store/ref, never display secrets, clear explanation, rotate button) | `SecretRefField.tsx:1-102` supports `none` / `vault` / `env` pointer entry + validation. Missing: picker of existing workspace `secret_ref` keys, clear explanation card of Vault/env storage, and a `"Rotate"` action (`POST /api/v1/connections/secrets/rotate` updating `secret_ref` with audit log). |
| U11-07 | Agent fleet tab (enrollment tokens, agent versions, update rollout controls, health) | `AgentOnboardingTab.tsx` (601 lines) has token create/revoke, OS install scripts, footprint KPIs, and enrolled agents table (`agent_version`), and `connections.py:1798` already has `POST /api/v1/connections/agents/{host_id}/update` (`require_role("admin")`), but `AgentOnboardingTab.tsx` has **no UI** wired to agent update rollout. |
| U11-08 | Data flow diagram per source (`"Data from X arrives here every N min, last success 2 min ago, N items"`) | Not implemented anywhere in `mfe-connections`. Add a lightweight `DataFlowSummary` component rendered per connected source/connector/poll-target. |
| U11-09 | Copy & docs (`"How it works / what we access (read-only)"` panel for security reviewers) | Not implemented in `mfe-connections`. Add a collapsible/card `SecurityAccessPanel` per integration catalog item and inside Step 1/2 of the wizard. |
| U11-10 | Error handling (no raw 404s; map connector errors to causes: `bad credentials`, `TLS`, `firewall`, `rate limit`, `permission` + remediation) | `ErrorPanel.tsx:6` only has `'network' | 'permission' | 'not_found' | 'server' | 'unknown'`, and `RemoteMonitorWizard.tsx:87-90` uses a single generic string. Add `classifyConnectorError()` mapper for `bad credentials`, `TLS`, `firewall`, `rate limit`, `permission` with specific remediation, and ensure no raw 404s leak on empty/unconfigured endpoints. |
</phase_requirements>

---

## Project Constraints (from AGENTS.md)

- **Multi-tenancy everywhere:** Every table, query, and API endpoint enforces `tenant_id` (`FORCE ROW LEVEL SECURITY` in Postgres — e.g., `00007_saas_connections.sql:119-145`).
- **Bounded resources:** JSON bodies (`<= 16 MiB` gateway, `<= 1 MiB` `local-json`), `cel-go` cost (`10,000`), and label budgets (`<= 16` labels, `<= 128` bytes/value — `telemetry_presets.py:50-52`).
- **Signed execution (`SEC-15`):** Server-pushed exec/WASM checks & agent updates require Ed25519 signature verification (`connections.py:1797-1825` records admin-gated update intent).
- **AI discipline:** Deterministic topology/ML RCA first; LLM only summarizes with PII masking (`ai_engine_configs.pii_masking_enabled`).
- **Security human-review gate:** Auth/SSO/SAML, agent enrollment/tokens, update/check signing, RBAC/RLS tenancy, Vault `secret_ref`, collector connect-time SSRF, and `cel-go` sandbox rules require `[HUMAN REVIEW]` markers and human review before merge.
- **Honest reporting:** Never claim scale, accuracy, HA, or test results that were not run end to end; always report failures and skipped checks.

---

## Summary

Phase 32 (`U11: Add Data / Integrations`) does **not** start from scratch — it upgrades an existing, well-tested MFE package (`ui/packages/mfe-connections`, 19 files) and its backing FastAPI routers (`api/app/routers/connections.py`, `api/app/routers/telemetry_profiles.py`, `api/app/routers/alerts.py`). Note that `ui/packages/mfe-admin` (`AdminView.tsx:61-65`) handles Users/Access, Audit Log, and Entity Resolution (which belong to `U12+` and are explicitly out of scope), whereas `/integrations` (with legacy `/connections` redirect) is routed in `AppRouter.tsx:195-203,306` directly to `ConnectionsHubView` in `@hummingbird/mfe-connections`.

The primary work in Phase 32 is restructuring `ConnectionsHubView` from its current 5 technical tabs (`Databases & Storage`, `Enterprise Connectors & Collectors`, `Universal Telemetry Studio`, `Agent Onboarding & Fleet`, `AI & LLM Engine`) into the 8 user-need-ordered F-29 tabs, replacing raw table-first screens with catalog cards + a 5-step test-first setup wizard, adding point-and-click field mapping and collapsed `"Advanced"` CEL in Custom Data Sources, wiring Notification Channels (`/api/v1/alerts/channels`) and Agent Update Rollout (`POST /api/v1/connections/agents/{host_id}/update`), and adding small, high-trust backend extensions (connector sync logs, secret reference rotation, tenant retention policy config, and structured connector error cause classification).

**Primary recommendation:** Keep `@hummingbird/mfe-connections` as the owning package for `/integrations`, refactor `ConnectionsHubView.tsx` to the 8 F-29 tabs while preserving `connectionsSlice` state compatibility, add targeted backend endpoints in `connections.py` (with Postgres RLS + `AuditLogger` + `[HUMAN REVIEW]` tags), and update existing unit/E2E tests (`ConnectionsHub.test.tsx`, `Wizards.test.tsx`, `SummaryAndTruth.test.tsx`, `e2e/onboarding.spec.ts`) to match the new 8-tab & 5-step UX.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| F-29 8-tab layout, catalog cards, 5-step wizard, point-and-click JSON mapper, data flow summary, read-only security panel | Browser / Client (`@hummingbird/mfe-connections`) | `@hummingbird/design-system`, `@hummingbird/shell` | Pure UI presentation, client-side pre-validation (`validation.ts`), and local demo-mode simulation |
| `secret_ref` validation, SSRF IP pinning (`resolve_and_pin_url`), connector/source probes, dry-run telemetry preview, RBAC (`require_role` / `require_permission`), audit logging | API / Backend (`api/app/routers/connections.py`, `telemetry_profiles.py`, `alerts.py`) | `api/app/ssrf.py`, `api/app/audit.py`, `api/app/rbac.py` | Security boundaries cannot be trusted to the browser; all URLs, `secret_ref`s, and mutations must be validated, pinned, and audited server-side |
| Tenant-isolated persistence of sources, connectors, sync logs, enrollment tokens, AI engine, retention, and notification channels | Database / Storage (`storage/postgres/migrations/`) | — | `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) guarantees tenant isolation at the DB layer |

---

## Current State Inventory

### 1. Frontend (`ui/packages/mfe-connections`, `ui/packages/shell`, `ui/packages/design-system`)

- **Routing & Navigation:**
  - `ui/packages/shell/src/router/AppRouter.tsx:58-60,195-203,306`: Routes `/integrations` (guarded by `RoleGuard allowedRoles={['operator', 'admin']}`) to `ConnectionsHubView` from `@hummingbird/mfe-connections`, and redirects `/connections` -> `/integrations`.
  - `ui/packages/shell/src/layout/AppShell.tsx:154-161,262-264`: Sidebar item `id: 'connections'`, `path: '/integrations'`, `labelKey: 'nav.integrations'`.
  - `ui/packages/shell/src/i18n/en.json:24,92-95`: `nav.integrations = "Add Data / Integrations"`, `pages.integrations.title = "Add Data / Integrations"`.
  - `ui/packages/mfe-admin/src/AdminView.tsx:61-65`: Handles `resolution`, `audit`, `sso` (`/admin/*` routes) — **not** Integrations.
- **Hub & State (`ui/packages/mfe-connections/src/`):**
  - `ConnectionsHubView.tsx:50-56`: Currently 5 tabs: `databases` ("Databases & Storage"), `connectors` ("Enterprise Connectors & Collectors"), `telemetry` ("Universal Telemetry Studio"), `agents` ("Agent Onboarding & Fleet"), `ai` ("AI & LLM Engine").
  - `ConnectionsHubView.tsx:137-147`: Fetches 9 endpoints in parallel via `Promise.allSettled`: `fetchSources`, `fetchConnectors`, `fetchProfiles`, `fetchPollTargets`, `fetchJsonEndpoints`, `fetchEnrollmentTokens`, `fetchEnrolledAgents`, `fetchAiEngine`, `fetchOverview`.
  - `connectionsSlice.ts:15`: `export type ConnectionsTab = 'databases' | 'connectors' | 'telemetry' | 'agents' | 'ai';`
  - `connectionsApi.ts` (658 lines): Typed client functions for `/api/v1/connections/*`, `/api/v1/telemetry/*`, and `/api/v1/overview`. Does **not** yet call `/api/v1/alerts/channels` or `/api/v1/connections/agents/{host_id}/update`.
  - `validation.ts` (226 lines): Client-side `validateSecretRef`, `validateEndpointUrl` (blocks `169.254.*`, `fe80:*`, `fd00:ec2::254`, `0.0.0.0`), and `previewMappingRulesLocally`.
  - `components/SecretRefField.tsx` (102 lines): Pointer-only `none` | `vault` | `env` selector + validation + `TechnicalDetails`.
  - `components/AllowPrivateField.tsx`: Checkbox defaulting to `false` with SSRF metadata warning.
  - `components/AddServerWizard.tsx` (416 lines): 3-step modal (`Step 1` OS choice -> `Step 2` generate 15m ephemeral token + copy install command -> `Step 3` poll `/api/v1/hosts` for arrival).
  - `components/RemoteMonitorWizard.tsx` (485 lines): 3-step modal (`Step 1` choose `snmp|winrm|ssh|rest_redfish|cloud` -> `Step 2` details + `SecretRefField` -> `Step 3` `Test connection` + Save).
  - `tabs/DatabasesTab.tsx` (506 lines): `DataTable` + `Drawer` CRUD for `clickhouse`, `postgres`, `valkey`, `seaweedfs` + Test probe.
  - `tabs/ConnectorsTab.tsx` (516 lines): `DataTable` + `Drawer` CRUD for 9 `ConnectorKind`s (`servicenow`, `dynatrace`, `manageengine`, `snmp`, `winrm`, `ssh`, `k8s`, `cloud`, `otlp`) + `Sync now`.
  - `tabs/UniversalTelemetryTab.tsx` (1499 lines): Profile editor, `Seed 5 Built-In Presets`, raw `Sample JSON Payload` textarea, `Run Dry-Run Test`, `PollTarget` & `JsonIngestEndpoint` tables.
  - `tabs/AgentOnboardingTab.tsx` (601 lines): Footprint KPI cards (`<= 7.0 MiB` binary, `<= 10.0 MiB` RSS), enrollment token generator/table/revoke, OS install command tabs, enrolled agents table.
  - `tabs/AiEngineTab.tsx` (213 lines): Form for `template` | `ollama` | `vllm` with `SecretRefField`, `AllowPrivateField`, `pii_masking_enabled`, `rag_enabled`.
- **Design System Primitives (`ui/packages/design-system/src/`):**
  - `index.ts:1-73`: Exports `Card`, `Button`, `Input`, `Select`, `Badge`, `EmptyState`, `Dropdown`, `Icon`, `PageHeader`, `TechnicalDetails`, `StatusPill`, `ErrorPanel`, `FreshnessBadge`, `Modal`, `Drawer`, `ToastRegion`, `DataTable`, `KpiSparkCard`, `Skeleton*`.
  - `Icon.tsx:3-29`: Inline SVG `IconName` union (`metrics`, `hosts`, `logs`, `alerts`, `incidents`, `topology`, `admin`, `search`, `tenant`, `user`, `sun`, `moon`, `monitor`, `chevron*`, `menu`, `close`, `check`, `shield`, `key`, `help`, `bell`, `dashboard`, `report`, `info`).

### 2. Backend (`api/app/routers/`, `storage/postgres/migrations/`)

- `api/app/routers/connections.py` (1864 lines):
  - Sources: `GET/POST /sources`, `PUT/DELETE /sources/{id}`, `POST /sources/{id}/test` (`connections.py:1347-1495`).
  - Connectors: `POST /connectors/test`, `GET/POST /connectors`, `PUT/DELETE /connectors/{id}`, `POST /connectors/{id}/sync` (`connections.py:1496-1673`).
  - Agents: `GET/POST /agents/enrollment-tokens`, `DELETE /agents/enrollment-tokens/{id}`, `POST /agents/enroll`, `GET /agents`, `POST /agents/{host_id}/update` (`connections.py:1676-1825`). Note: `request_agent_update` is gated by `require_role("admin")` and logs `"agent.update.request"` to `AuditLogger`.
  - AI Engine: `GET/PUT /ai-engine` (`connections.py:1828-1864`).
  - Security: `validate_secret_ref` (`connections.py:59-106`), `_validate_url_or_422` using `app/ssrf.py`, `PostgresAuditLogger` on all mutations.
- `api/app/routers/telemetry_profiles.py` (510 lines):
  - `GET/POST /api/v1/telemetry/profiles`, `POST /profiles/seed-presets`, `POST /profiles/test`, `DELETE /profiles/{id}`, `GET/POST /targets`, `DELETE /targets/{id}`, `GET/POST /json-endpoints`.
  - Uses `require_permission("metrics:read")` / `require_permission("alerts:write")` etc.
- `api/app/routers/alerts.py:1414-1645`:
  - `GET/POST/DELETE /api/v1/alerts/channels` and `POST /api/v1/alerts/channels/{id}/test` (`NotificationChannelCreate`: `webhook`, `slack`, `pagerduty`, `teams`, `email`, `secret_ref` validated via `validate_secret_ref`, SSRF via `validate_webhook_url`).
  - `GET/POST/DELETE /api/v1/alerts/webhooks`.
- `storage/postgres/migrations/00007_saas_connections.sql` (152 lines):
  - Tables: `data_source_connections`, `connector_configs`, `agent_enrollment_tokens`, `ai_engine_configs` — all with `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`.
  - Missing in DB: `connector_sync_logs` (or `items_synced`/`last_error` columns on `connector_configs`), `tenant_retention_policies` (no retention table or endpoint exists anywhere in `api/app/` or `storage/postgres/migrations/`).

### 3. Existing Tests

- **Backend (`api/tests/`):**
  - `test_connections.py` (11 test functions, lines 379-1102): RBAC, SSRF, `secret_ref` hygiene, live source probes, enrollment token TTL/revocation/race, connector test & sync, AI engine CRUD.
  - `test_telemetry_profiles.py` (4 test functions, lines 115-163): RBAC, seed presets, SSRF, dry-run label budget.
- **UI Unit (`ui/packages/`):**
  - `mfe-connections/src/ConnectionsHub.test.tsx` (885 lines)
  - `mfe-connections/src/Wizards.test.tsx` (3 tests: `AddServerWizard`, `RemoteMonitorWizard`, `ConnectionsHubView` deep-links)
  - `mfe-connections/src/validation.test.ts`
  - `shell/src/__tests__/SummaryAndTruth.test.tsx:288-430` (asserts `ConnectionsHubView` loading/partial/error/empty states and clicks `'Universal Telemetry Studio'` in `ConnectionsHub.test.tsx:880`).
- **E2E (`e2e/`):**
  - `e2e/navigation.spec.ts:13,26`: Tests `'Add Data / Integrations'` -> `/#/integrations/` and `/#/connections` -> `/#/integrations/`.
  - `e2e/onboarding.spec.ts:257-369`: Tests `/#/integrations?wizard=add-server` and `'Monitor without installing'` 3-step flow.
  - `e2e/a11y.spec.ts:14`, `e2e/console.spec.ts:12`, `e2e/truth.spec.ts:159`: Route `/#/connections` and stub `**/api/v1/connections/**`.

---

## Gap Analysis (U11-01 .. U11-10)

| Req | Current State | Gap to Close |
|---|---|---|
| **U11-01** | 5 tabs in `ConnectionsHubView.tsx:50-56` (`databases`, `connectors`, `telemetry`, `agents`, `ai`) | Reorder & expand to exact 8 F-29 tabs: (1) Servers (agents), (2) Network & devices, (3) Cloud, (4) Existing tools, (5) Custom data (JSON/OTLP/Prometheus), (6) Notifications, (7) AI engine, (8) Storage & retention (admin). Gate Tab 8 write controls to `admin` role. |
| **U11-02** | `ConnectorsTab` & `DatabasesTab` show `DataTable` only; no catalog cards | Build `IntegrationCatalogCard` grid per category tab with offline SVG icon, plain-language value prop, setup time badge, live-computed status (`Not connected` / `Connected` / `Error`), and `"Connect"` button. |
| **U11-03** | `RemoteMonitorWizard.tsx` is 3 steps (`Choose -> Details -> Test & Save`); no discovered data preview, no schedule/scope step, no explicit override | Replace/upgrade to 5-step `ConnectionSetupWizard`: Step 1 Choose, Step 2 Enter details (`secret_ref`-only), Step 3 Test connection (with classified error cause), Step 4 Discovered data preview, Step 5 Schedule & scope; save enabled only on test pass or explicit audited override checkbox. |
| **U11-04** | `ConnectorsTab` shows `last_status`, `last_sync_at`, `"Sync now"`; no `items_synced`, no remediation on errors, no `"View logs"` | Add `items_synced`, `last_error` + classified remediation, `"Sync now"`, and `"View logs"` drawer backed by `GET /api/v1/connections/connectors/{id}/logs` (and demo fixtures). |
| **U11-05** | `UniversalTelemetryTab.tsx` has presets, raw JSON textarea, dry-run test, but `value_expr` is exposed inline and there is no click-to-map | Rename tab/heading to `"Custom data sources"`; add clickable JSON tree / key-picker in the sample viewer to populate `array_path`, `value_expr`, `timestamp_path`, and `labels`; collapse `value_expr` (CEL) under `"Advanced"`; add plain-language validation messages. |
| **U11-06** | `SecretRefField.tsx` validates `vault`/`env` pointers; no store picker, no storage explanation banner, no Rotate button | Add existing-ref quick-picker (from workspace `secret_ref`s), clear `"Where secrets live"` info panel, and `"Rotate"` modal/action (`POST /api/v1/connections/secrets/rotate`) with `AuditLogger`. |
| **U11-07** | `AgentOnboardingTab.tsx` has tokens + enrolled agents table; `POST /agents/{host_id}/update` exists in `connections.py:1798` but has zero UI | Add `"Roll out update"` modal/action per agent and bulk target-version rollout control for `admin` role in `AgentOnboardingTab`, plus agent health status & version drift indicator. |
| **U11-08** | No data flow summary component | Add `DataFlowSummary` strip on each connected integration card/row: `"Data from {name} arrives here every {interval}, last success {relTime}, {N} items"`. |
| **U11-09** | No security reviewer panel | Add `"How it works / what we access (read-only)"` `SecurityAccessPanel` (`TechnicalDetails` / `Card`) on each integration card/wizard. |
| **U11-10** | `ErrorPanel` has generic 5 causes; `RemoteMonitorWizard` has 1 generic string; 404s on missing optional endpoints aren't suppressed | Add `classifyConnectorError(err)` mapping HTTP/probe errors to `bad credentials`, `TLS`, `firewall`, `rate limit`, `permission` with actionable remediation; handle 404 gracefully on optional endpoints without raw 404 panels. |

---

## Architecture & Contract Decisions

### 1. F-29 8-Tab Architecture (`U11-01`)
Update `ConnectionsTab` in `connectionsSlice.ts:15`:
```ts
export type ConnectionsTab =
  | 'servers'
  | 'network'
  | 'cloud'
  | 'tools'
  | 'custom'
  | 'notifications'
  | 'ai'
  | 'storage';
```
Default `activeTab` becomes `'servers'` (Tab 1). Map each tab to its owning component:
1. `servers` -> `AgentOnboardingTab` (host agents, enrollment tokens, rollout, footprint)
2. `network` -> `CatalogConnectorsTab` filtered to `['snmp', 'winrm', 'ssh', 'k8s']` + `"Monitor without installing"` wizard trigger
3. `cloud` -> `CatalogConnectorsTab` filtered to `['cloud']` (AWS, Azure, GCP catalog cards mapped to `kind: 'cloud'`)
4. `tools` -> `CatalogConnectorsTab` filtered to `['servicenow', 'dynatrace', 'manageengine']`
5. `custom` -> `UniversalTelemetryTab` (renamed `"Custom data sources"`, covering Custom JSON, OTLP, Prometheus remote-write)
6. `notifications` -> `NotificationsTab` (new tab calling `/api/v1/alerts/channels` & `/api/v1/alerts/channels/{id}/test` from `alerts.py:1414-1530`)
7. `ai` -> `AiEngineTab` (vLLM / Ollama / Template RAG + PII masking)
8. `storage` -> `StorageRetentionTab` (combines `DatabasesTab` for `clickhouse`/`postgres`/`valkey`/`seaweedfs` + tenant retention policy form; write actions restricted to `admin` role via `auth.role === 'admin'`).

### 2. Catalog Cards & Offline SVG Icons (`U11-02`, `U11-09`)
- Create `ui/packages/mfe-connections/src/catalog/integrationCatalog.ts` defining static catalog metadata for each category (`servers`, `network`, `cloud`, `tools`, `custom`, `notifications`): `id`, `category`, `connectorKind` / `channelType`, `name`, `valueProp`, `setupTime` (e.g. `"~3 min"`), `iconId`, `readOnlyAccessSummary` (`U11-09`: exact scopes/ports/permissions accessed), and `defaultUrlPlaceholder`.
- Create `ui/packages/mfe-connections/src/components/IntegrationIcon.tsx` with inline `<svg>` paths (zero external URLs/CDNs, `aria-hidden="true"`).
- Compute card status dynamically from Redux state (`connectors` / `sources` / `enrolledAgents` / `channels`): `'Connected'` (`ok`), `'Error'` (`crit`), or `'Not connected'` (`neutral`).

### 3. 5-Step Connection Setup Wizard (`U11-03`)
Upgrade `RemoteMonitorWizard.tsx` (keep `RemoteMonitorWizard` export alias or export both `ConnectionSetupWizard` and `RemoteMonitorWizard` so `e2e/onboarding.spec.ts` / `Wizards.test.tsx` remain clean) to a 5-step flow:
- **Step 1 — Choose integration:** Select category/integration card (pre-selected when opened from a catalog card `"Connect"` button). Shows `"How it works / what we access (read-only)"` (`U11-09`).
- **Step 2 — Enter details:** Name, Endpoint URL (`validateEndpointUrl`), `AllowPrivateField`, `SecretRefField` (`secret_ref`-only, never inline secrets).
- **Step 3 — Test connection:** Calls `POST /api/v1/connections/connectors/test` (or `POST /sources/{id}/test` / `POST /alerts/channels/{id}/test`). Displays latency + resolved IP on success, or classified cause (`bad credentials`, `TLS`, `firewall`, `rate limit`, `permission`) + remediation (`U11-10`).
- **Step 4 — What data was found:** Summarizes discovered capabilities / sample entity/metric count from test probe (or dry-run sample for custom data).
- **Step 5 — Schedule & scope:** Poll interval (`30s` / `1m` / `5m` / `15m`), enabled toggle, and explicit **override checkbox** (`"Save without passing connection test — record override in audit log"`) if Step 3 failed.
- **Save gate:** `"Save connection"` button is disabled unless `testResult?.status === 'healthy'` OR `allowOverride === true`. When saved via override, pass `override_untested: true` (or audit metadata) to backend.

### 4. Backend Extensions (`connections.py` + Migration `00013_u11_integrations_ux.sql`)
All new DB columns/tables must use `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) and `AuditLogger`:
1. **Connector Sync Logs & Health (`U11-04`, `U11-08`):**
   - Migration `00013_u11_integrations_ux.sql`:
     - Add `poll_interval_sec INTEGER NOT NULL DEFAULT 300`, `items_synced INTEGER NOT NULL DEFAULT 0`, `last_error TEXT NOT NULL DEFAULT ''` to `connector_configs`.
     - Create `connector_sync_logs` (`id`, `tenant_id`, `connector_id`, `status`, `items_synced`, `error_cause`, `detail`, `created_at`) with `FORCE ROW LEVEL SECURITY`.
   - `GET /api/v1/connections/connectors/{connector_id}/logs` (`require_role("viewer", "operator", "admin", "auditor")`): Returns recent sync/test log entries for the `"View logs"` drawer.
   - Update `POST /api/v1/connections/connectors/{connector_id}/sync` to record a `connector_sync_logs` row and return `items_synced` and `last_sync_at`.
2. **Secret Reference Rotation (`U11-06` `[HUMAN REVIEW]`):**
   - `POST /api/v1/connections/secrets/rotate` (`require_role("operator", "admin")`): Accepts `{ resource_type: "source" | "connector" | "poll_target" | "ai_engine" | "channel", resource_id: UUID, new_secret_ref: str }` (validated by `validate_secret_ref`), updates only the pointer column in Postgres under tenant RLS, and writes `"connection.secret.rotate"` to `AuditLogger` (logging `old_ref_set`/`new_ref_set` booleans, never secret values).
   - `GET /api/v1/connections/secrets/refs` (`require_role("viewer", "operator", "admin", "auditor")`): Returns distinct non-empty `secret_ref` pointer strings already configured in the tenant so `SecretRefField` can offer a `"Pick existing reference"` dropdown.
3. **Tenant Storage & Retention Policy (`U11-01` Tab 8):**
   - Table `tenant_retention_policies` (`tenant_id PK`, `metrics_raw_days`, `metrics_rollup_days`, `logs_days`, `traces_days`, `audit_days`, `updated_by`, `updated_at`) with `FORCE ROW LEVEL SECURITY`.
   - `GET /api/v1/connections/retention` (`require_role("viewer", "operator", "admin", "auditor")`) and `PUT /api/v1/connections/retention` (`require_role("admin")`, logged to `AuditLogger` as `"retention.policy.update"`).

### 5. Point-and-Click Field Mapping & Collapsed Advanced CEL (`U11-05`)
- In `UniversalTelemetryTab.tsx`:
  - Rename tab label to `"Custom data (JSON/OTLP/Prometheus)"` and section heading to `"Custom data sources"`.
  - Add an interactive **Sample Field Picker** alongside the sample JSON viewer: parse the sample JSON into clickable leaf/array paths (e.g. `Members`, `Members[0].ReadIOPS`, `Id`, `Name`). Clicking a field assigns it to the active target slot (`Array Path`, `Value Field`, `Timestamp Field`, or `Add Label`) in the currently selected `MappingRule`.
  - Move the raw `value_expr` (CEL expression) input inside a collapsed `<TechnicalDetails summary="Advanced (CEL expression)" hideSummary="Hide Advanced">` block so non-expert users see only plain-language field mapping and live metric previews.

### 6. Connector Error Cause Classification (`U11-10`)
- Add `ui/packages/mfe-connections/src/errorClassifier.ts` with `classifyConnectorError(rawError: string | null, status?: number)`:
  - Maps patterns to 5 canonical causes:
    1. `bad credentials` (`401`, `unauthorized`, `invalid token`, `auth failed`, `noauth`) -> *"Verify the Vault/env secret_ref points to valid credentials and rotate if expired."*
    2. `TLS` (`tls`, `ssl`, `x509`, `certificate`, `handshake`) -> *"Check the server's TLS certificate chain or switch TLS mode if using an internal CA."*
    3. `firewall` (`econnrefused`, `etimedout`, `timed out`, `unreachable`, `connection refused`, `network`) -> *"Confirm the target host/port is reachable from the Hummingbird collector and firewall rules allow egress."*
    4. `rate limit` (`429`, `rate limit`, `too many requests`, `throttl`) -> *"Increase the poll interval in Step 5 or request a higher API quota on the target."*
    5. `permission` (`403`, `forbidden`, `rbac`, `access denied`, `ssrf`) -> *"Grant read-only API permissions to the service account or check private-network allowlist."*
- Ensure missing/unconfigured optional endpoints never render raw `404 Not Found` text in the UI (`ConnectionsHubView.tsx` treats 404 on optional sub-resources like `/retention` as default values or `"Not configured yet"`).

---

## Open Questions (RESOLVED)

1. **Which MFE owns `/integrations`?**
   - **Resolved:** `@hummingbird/mfe-connections` (`ui/packages/mfe-connections/src/ConnectionsHubView.tsx`), routed at `/integrations` in `AppRouter.tsx:195-203`. `mfe-admin` is for `/admin/*` (Users, Audit, SSO, Entity Resolution) and must not be refactored in Phase 32.
2. **Where do Notifications live in the backend?**
   - **Resolved:** `api/app/routers/alerts.py:1414-1530` already provides `GET/POST/DELETE /api/v1/alerts/channels` and `POST /api/v1/alerts/channels/{channel_id}/test` with `secret_ref` validation and SSRF protection. Tab 6 (`Notifications`) will consume these existing endpoints directly.
3. **Does agent update rollout already have a backend endpoint?**
   - **Resolved:** Yes — `POST /api/v1/connections/agents/{host_id}/update` (`connections.py:1798-1825`, `require_role("admin")`, `AuditLogger`). `AgentOnboardingTab.tsx` simply needs UI controls wired to it.
4. **How should E2E tests in `e2e/onboarding.spec.ts` be handled when upgrading `RemoteMonitorWizard` from 3 steps to 5 steps?**
   - **Resolved:** Update `e2e/onboarding.spec.ts:346-367` and `ui/packages/mfe-connections/src/Wizards.test.tsx` in the same phase so the 5-step wizard flow (`Choose -> Details -> Test -> Discovered Data -> Schedule & Save`) is tested end-to-end.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|---|---|---|---|---|
| Node.js / npm (`ui/`) | UI lint, vitest, vite build | ✓ | Used by `ui/` workspace | — |
| Python venv (`api\.venv\Scripts\python.exe`) | FastAPI pytest & ruff | ✓ | Python 3.11.9 | — |
| Playwright (`e2e/`) | Browser E2E tests | ✓ | Repo-root `e2e/` | — |

---

## Validation Architecture

### Test Framework
| Property | Value |
|---|---|
| Backend Framework | `pytest` via `api\.venv\Scripts\python.exe -m pytest` |
| Frontend Unit Framework | `vitest` via `npm --prefix ui test --` |
| E2E Framework | Playwright via `npx playwright test` (with `$env:NODE_PATH=(Resolve-Path ui\node_modules).Path`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| U11-01..U11-10 (API) | Sync logs, secret rotation, retention RLS & audit | pytest | `api\.venv\Scripts\python.exe -m pytest api\tests\test_connections.py api\tests\test_telemetry_profiles.py -q` | ✅ (extend `test_connections.py`) |
| U11-01..U11-10 (UI) | 8 F-29 tabs, catalog cards, 5-step wizard, click-to-map, secrets UX, agent rollout, error classifier | vitest | `npm --prefix ui test -- --run packages/mfe-connections packages/shell/src/__tests__/SummaryAndTruth.test.tsx` | ✅ (extend `ConnectionsHub.test.tsx`, `Wizards.test.tsx`) |
| U11-01..U11-03 (E2E) | Navigation, 5-step wizard, a11y, zero console errors | Playwright | `$env:NODE_PATH=(Resolve-Path ui\node_modules).Path; npx playwright test e2e/navigation.spec.ts e2e/onboarding.spec.ts e2e/a11y.spec.ts` | ✅ (update `e2e/onboarding.spec.ts`) |

### Sampling Rate
- **Per task commit:** Relevant `pytest` or `vitest` file(s) + `ruff check` / `npm --prefix ui run lint`
- **Phase gate:** Full `pytest` on `test_connections.py` + `test_telemetry_profiles.py`, `npm --prefix ui run lint`, `npm --prefix ui test -- --run packages/mfe-connections packages/shell`, `npm --prefix ui run build`, and Playwright E2E green.

---

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---|---|---|
| V2 Authentication | yes | `require_role` / `require_permission` on all endpoints; admin-only for agent rollout & retention |
| V4 Access Control | yes | Postgres `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) on `connector_sync_logs`, `tenant_retention_policies`, `connector_configs` |
| V5 Input Validation | yes | `validate_secret_ref` (pointer-only, never inline secrets), `validate_webhook_url` / `_validate_url_or_422` SSRF pinning (`api/app/ssrf.py`), `cel-go` / `LabelBudget` bounds |
| V7 Error Handling & Logging | yes | `scrub_url_userinfo`, `AuditLogger` on secret rotation, untested override, retention update, agent update |

### Known Threat Patterns for Integrations UI & Control Plane
| Pattern | STRIDE | Standard Mitigation |
|---|---|---|
| SSRF to cloud metadata (`169.254.169.254`, `fd00:ec2::254`) or internal services | Tampering / Info Disclosure | Client-side `validateEndpointUrl` + server-side `resolve_and_pin_url` (`api/app/ssrf.py`) with `allow_private` default `false` |
| Inline secret leakage in DB, API responses, or audit logs | Info Disclosure | `validate_secret_ref` rejects `Bearer `, `-----BEGIN`, JWTs, `password=`; rotation API returns `has_secret: true` and logs booleans only |
| Unauthorized agent update or retention truncation | Elevation of Privilege | `require_role("admin")` on `POST /agents/{host_id}/update` and `PUT /retention` |

---

## Sources

### Primary (HIGH confidence — directly read in this session)
- `ui/packages/shell/src/router/AppRouter.tsx:58-60,195-203,306`
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx:1-328`
- `ui/packages/mfe-connections/src/connectionsSlice.ts:1-203`
- `ui/packages/mfe-connections/src/connectionsApi.ts:1-658`
- `ui/packages/mfe-connections/src/validation.ts:1-226`
- `ui/packages/mfe-connections/src/components/SecretRefField.tsx:1-102`
- `ui/packages/mfe-connections/src/components/AddServerWizard.tsx:1-416`
- `ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx:1-485`
- `ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx:1-1499`
- `ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx:1-601`
- `api/app/routers/connections.py:1-1864`
- `api/app/routers/telemetry_profiles.py:1-510`
- `api/app/routers/alerts.py:1414-1645`
- `api/app/ssrf.py:1-193`
- `api/app/rbac.py:1-105`
- `api/app/audit.py:1-147`
- `storage/postgres/migrations/00007_saas_connections.sql:1-152`
- `e2e/navigation.spec.ts`, `e2e/onboarding.spec.ts`, `e2e/a11y.spec.ts`, `e2e/console.spec.ts`, `e2e/truth.spec.ts`

## Metadata

**Confidence breakdown:**
- Standard stack & existing MFE ownership: HIGH - verified directly in `AppRouter.tsx` and `mfe-connections/`
- Backend API & Postgres RLS schema: HIGH - verified directly in `connections.py`, `telemetry_profiles.py`, `alerts.py`, and `00007_saas_connections.sql`
- E2E & unit test impact: HIGH - verified directly in `e2e/*.spec.ts` and `ConnectionsHub.test.tsx` / `SummaryAndTruth.test.tsx`

**Research date:** 2026-12-07
**Valid until:** 2027-01-06
