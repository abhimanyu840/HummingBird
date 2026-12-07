---
phase: 32-ui-integrations
verified: 2026-12-07T14:58:00Z
status: passed
score: 10/10 must-haves verified
covered_files:
  - .planning/phases/32-ui-integrations/32-01-PLAN.md
  - .planning/phases/32-ui-integrations/32-01-SUMMARY.md
  - .planning/phases/32-ui-integrations/32-02-PLAN.md
  - .planning/phases/32-ui-integrations/32-02-SUMMARY.md
  - .planning/phases/32-ui-integrations/32-03-PLAN.md
  - .planning/phases/32-ui-integrations/32-03-SUMMARY.md
  - .planning/phases/32-ui-integrations/32-04-PLAN.md
  - .planning/phases/32-ui-integrations/32-04-SUMMARY.md
  - .planning/phases/32-ui-integrations/32-05-PLAN.md
  - .planning/phases/32-ui-integrations/32-05-SUMMARY.md
  - .planning/phases/32-ui-integrations/32-06-PLAN.md
  - .planning/phases/32-ui-integrations/32-06-SUMMARY.md
  - .planning/phases/32-ui-integrations/32-07-PLAN.md
  - .planning/phases/32-ui-integrations/32-07-SUMMARY.md
  - api/app/routers/connections.py
  - api/tests/test_connections.py
  - e2e/onboarding.spec.ts
  - storage/postgres/migrations/00013_u11_integrations_ux.sql
  - ui/packages/mfe-connections/src/ConnectionsHub.test.tsx
  - ui/packages/mfe-connections/src/ConnectionsHubView.tsx
  - ui/packages/mfe-connections/src/Wizards.test.tsx
  - ui/packages/mfe-connections/src/catalog/integrationCatalog.ts
  - ui/packages/mfe-connections/src/components/DataFlowSummary.tsx
  - ui/packages/mfe-connections/src/components/IntegrationCatalogCard.tsx
  - ui/packages/mfe-connections/src/components/IntegrationIcon.tsx
  - ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx
  - ui/packages/mfe-connections/src/components/SecretRefField.tsx
  - ui/packages/mfe-connections/src/components/SecurityAccessPanel.tsx
  - ui/packages/mfe-connections/src/connectionsApi.ts
  - ui/packages/mfe-connections/src/connectionsSlice.ts
  - ui/packages/mfe-connections/src/errorClassifier.ts
  - ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx
  - ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx
  - ui/packages/mfe-connections/src/tabs/NotificationsTab.tsx
  - ui/packages/mfe-connections/src/tabs/StorageRetentionTab.tsx
  - ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx
  - ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx
covered_digest: "v4:sha256:801e36211ac6246fc4b9f2444ada383d65cab85fe12f297e5d893553a456b016"
behavior_unverified: 0
overrides_applied: 0
---

# Phase 32 (U11): Add Data / Integrations Verification Report

**Phase Goal:** Replace the old "Integrations Hub" with an intuitive, secret-safe, test-first **Add Data / Integrations** experience (`ui/packages/mfe-connections`) backed by real connections, telemetry-profile, collector, agent fleet, retention, and secrets APIs covering `U11-01`..`U11-10`.
**Verified:** 2026-12-07T14:58:00Z
**Status:** `passed`
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (`U11-01`..`U11-10`)

| # | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 1 | **U11-01 (Reorder tabs by user need — F-29):** Exact 8-tab order (`Servers (agents)` → `Network & devices` → `Cloud` → `Existing tools` → `Custom data (JSON/OTLP/Prometheus)` → `Notifications` → `AI engine` → `Storage & retention (admin)`) | ✓ VERIFIED | `ui/packages/mfe-connections/src/connectionsSlice.ts:17-25` (`ConnectionsTab` union); `ui/packages/mfe-connections/src/ConnectionsHubView.tsx:57-66` (`TABS` array) & `320-337` (`role="tablist"`). |
| 2 | **U11-02 (Catalog cards):** Offline SVG logo/icon, what it gives you, setup time, status (`Not connected`/`Connected`/`Error`), `"Connect"` button | ✓ VERIFIED | `ui/packages/mfe-connections/src/catalog/integrationCatalog.ts`; `ui/packages/mfe-connections/src/components/IntegrationIcon.tsx:8-166` (inline `<svg>`, zero external CDNs); `ui/packages/mfe-connections/src/components/IntegrationCatalogCard.tsx`; `ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx:422`. |
| 3 | **U11-03 (Connection setup wizard):** 5-step wizard (Choose → Details `secret_ref` only → Test connection → Discovered data → Schedule/scope + test-or-override save gate) | ✓ VERIFIED | `ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx:211` (`STEP_LABELS`), `305` (`validateEndpointUrl`), `350` (`testConnectorConnection`), `392` & `453` (`override_untested` gate); `api/app/routers/connections.py:1865-1875` (`connection.connector.override_untested` audit log). |
| 4 | **U11-04 (Connection health):** Status, last sync, items synced, errors with remediation, `"Sync Now"`, `"View logs"` | ✓ VERIFIED | `ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx:382` (`fetchConnectorLogs`), `533` (`classifyConnectorError`), `567` (`DataFlowSummary`), `587` (`Sync Now`), `594` (`View logs` drawer); `storage/postgres/migrations/00013_u11_integrations_ux.sql:4-23`; `api/app/routers/connections.py:762,789`. |
| 5 | **U11-05 (Custom data sources):** Presets, sample-response viewer, click-to-map field picker, live dry-run preview, plain-language validation, CEL hidden under `"Advanced"` | ✓ VERIFIED | `ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx:1084-1095` (`TechnicalDetails summary="Advanced (CEL expression)"`), `1221-1242` (`Sample Field Picker` click-to-map); `ConnectionsHub.test.tsx` (`U11-05` test passed). |
| 6 | **U11-06 (Secrets UX):** Pick from existing `secret_ref` store, never display secrets, clear storage explanation, rotate button | ✓ VERIFIED | `ui/packages/mfe-connections/src/components/SecretRefField.tsx:99-160` (`Pick existing secret reference`, `validateSecretRef`, `rotateSecretRef`); `api/app/routers/connections.py:2198-2240` (`GET /secrets/refs`, `POST /secrets/rotate`). |
| 7 | **U11-07 (Agent fleet tab):** Enrollment tokens (create/expire/revoke), agent versions, admin-gated update rollout controls, health | ✓ VERIFIED | `ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx:112` (`isAdmin`), `302-407` (`requestAgentUpdate`), `605-729` (Fleet Update Rollout controls); `api/app/routers/connections.py:2007-2158`. |
| 8 | **U11-08 (Data flow diagram per source):** `"Data from X arrives here every N min, last success 2 min ago, N items"` | ✓ VERIFIED | `ui/packages/mfe-connections/src/components/DataFlowSummary.tsx:47-63`; rendered per connector in `ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx:567`. |
| 9 | **U11-09 (Copy and docs):** `"How it works / what we access (read-only)"` panel for security reviewers | ✓ VERIFIED | `ui/packages/mfe-connections/src/components/SecurityAccessPanel.tsx:10-29`; embedded in `IntegrationCatalogCard.tsx` and `RemoteMonitorWizard.tsx:596`. |
| 10 | **U11-10 (Error handling):** No raw 404s; connector errors map to causes (`bad credentials`, `TLS`, `firewall`, `rate limit`, `permission`) with actionable remediation | ✓ VERIFIED | `ui/packages/mfe-connections/src/ConnectionsHubView.tsx:98-107` (`fetchOptionalOn404` on `/alerts/channels`, `/secrets/refs`, `/retention`); `ui/packages/mfe-connections/src/errorClassifier.ts:1-120`; `ConnectorsTab.tsx:451,533,732,745`; `RemoteMonitorWizard.tsx:480`. |

**Score:** 10/10 truths verified (0 behavior-unverified).

### Behavioral Spot-Checks & Command Outputs

| Check | Command | Result | Status |
| --- | --- | --- | --- |
| Backend unit & security tests | `api\.venv\Scripts\python.exe -m pytest api\tests\test_connections.py api\tests\test_telemetry_profiles.py -q` | `19 passed, 3 warnings in 13.32s` (exit `0`) | ✓ PASS |
| Backend lint (`ruff`) | `api\.venv\Scripts\ruff.exe check api\app\routers\connections.py api\tests\test_connections.py` | `All checks passed!` (exit `0`) | ✓ PASS |
| UI TypeScript lint | `npm --prefix ui run lint` | `tsc --noEmit` exited `0` (0 errors) | ✓ PASS |
| UI Vitest suite | `npm --prefix ui test -- --run packages/mfe-connections/ packages/shell/src/__tests__/SummaryAndTruth.test.tsx` | `Test Files 4 passed (4)`, `Tests 26 passed (26)` in `9.80s` (exit `0`) | ✓ PASS |
| UI production build | `npm --prefix ui run build` | `vite v8.4.1`: `1367 modules transformed`, built in `9.83s` (exit `0`) | ✓ PASS |
| Playwright E2E (`onboarding` + `truth`) | `Set-Location ui; $env:NODE_PATH=(Resolve-Path node_modules).Path; npx playwright test ../e2e/onboarding.spec.ts ../e2e/truth.spec.ts` | `6 passed (16.3s)` including air-gap `externalRequests === []` (exit `0`) | ✓ PASS |

### `[HUMAN REVIEW]` Security Gate Items

Per `AGENTS.md`, the following security-sensitive changes in Phase 32 require human review before merge:

1. **Postgres `FORCE ROW LEVEL SECURITY` (`storage/postgres/migrations/00013_u11_integrations_ux.sql:42-56`):** `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` (`app.tenant_id`) and least-privilege DML grants on `connector_sync_logs` and `tenant_retention_policies`. *(Note: unit tests use `_FakeConnectionsStore`; live Postgres migration execution should be validated against the dev stack before merge.)*
2. **Pointer-Only `secret_ref` Validation & Rotation (`api/app/routers/connections.py:59,2206-2240`, `ui/packages/mfe-connections/src/components/SecretRefField.tsx:98-141`):** Validates `secret_ref` pointers (rejects inline tokens/PEM/`password=`), updates only `secret_ref` across allow-listed tables, and logs boolean-only `old_ref_set`/`new_ref_set` audit metadata.
3. **`override_untested` Audit Logging (`api/app/routers/connections.py:166,186,1865-1875`, `RemoteMonitorWizard.tsx:392,453`):** Emits `connection.connector.override_untested` to `AuditLogger` when saving without a passing Step 3 connection test.
4. **SSRF Guards (`RemoteMonitorWizard.tsx:305`, `NotificationsTab.tsx:98-108`, `api/app/routers/alerts.py:1434,1519,1600`):** Client pre-validation via `validateEndpointUrl` + server-side `resolve_and_pin_url` / `validate_webhook_url` SSRF pinning.
5. **Admin-Only RBAC (`api/app/routers/connections.py:2133,2255`, `AgentOnboardingTab.tsx:112`, `StorageRetentionTab.tsx:32,58`):** `require_role("admin")` enforced on `POST /api/v1/connections/agents/{host_id}/update` and `PUT /api/v1/connections/retention` (`1..3650` day bounds).
6. **`cel-go` Sandbox Bounds (`UniversalTelemetryTab.tsx:1084-1095`):** `value_expr` is collapsed under `Advanced (CEL expression)` and remains bounded server-side (`cost <= 10,000`, `<= 16` labels, `<= 128` bytes/value).

### Scope & Air-Gap Checks

- **Zero `U12+` scope creep:** `git diff 7c4a71b..HEAD -- ui/packages/mfe-admin` returned empty (0 changes to `ui/packages/mfe-admin`).
- **Zero external CDNs:** Static scan of `ui/packages/mfe-connections/src/**/*` confirmed all `https?://` strings are form placeholders or install command templates; `IntegrationIcon.tsx` uses inline SVGs only, and `e2e/onboarding.spec.ts` verified `externalRequests === []`.
- **Working tree note:** `git status --short` shows an uncommitted 1-line fix in `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx:1146` (`target_url` -> `url`) and untracked `32-01`..`32-03` summaries; Vitest passed with this working tree state.

### Human Verification Required

None — all automated unit, lint, build, and Playwright E2E checks passed.

---

_Verified: 2026-12-07T14:58:00Z_
_Verifier: the agent (gsd-verifier)_
