# Phase 33 (`U12: Admin`) — Research

**Researched:** 2026-12-07
**Domain:** Enterprise Admin Console (`mfe-admin`), FastAPI Control Plane (`enterprise`, `resolution`, `connections`, `admin`), Postgres RLS Schema, Air-Gapped White-Labeling & Governance
**Confidence:** HIGH (all claims verified directly against files on disk)

---

## Summary

Phase 33 (`U12: Admin`, requirements `U12-01`..`U12-13`) upgrades `ui/packages/mfe-admin` and its FastAPI/Postgres backend from a 3-tab prototype (`resolution`, `audit`, `sso`) into a complete, RBAC-gated, audited, air-gapped enterprise administration console mapped to the 4 existing shell routes (`/admin/users`, `/admin/privacy`, `/admin/audit`, `/admin/settings`).

A critical finding of this research is that several backend primitives for `U12` **already exist** in `api/app/routers/connections.py` and `storage/postgres/migrations/`—specifically `tenant_retention_policies` (`GET/PUT /api/v1/connections/retention`), `ai_engine_configs` (`GET/PUT /api/v1/connections/ai-engine`), `api_tokens` (`POST/GET/DELETE /api/v1/auth/tokens`), `user_invites`, `sso_providers`, and `audit_logs`—while three live contract mismatches between `adminApi.ts` and `resolution.py` / `enterprise.py` currently break live mode for entity resolution and audit logs. Reusing existing endpoints and fixing these contracts avoids duplicate tables and routes.

**Primary recommendation:** Align `AdminView` to the 4 shell routes (`/admin/users`, `/admin/privacy`, `/admin/audit`, `/admin/settings`), fix the `resolution.py` and `enterprise.py` response/request mismatches, reuse `/api/v1/connections/retention` and `/api/v1/connections/ai-engine` for Data & Privacy, and add one focused migration (`00014_u12_admin_governance.sql`) plus a dedicated `api/app/routers/admin.py` router for users/teams/CSV import, role matrix, workspaces/quotas (`ADM-01`), privacy/egress check, white-label settings, offline license (`LIC-01`), system health, diagnostics bundle (`SUP-01`), and backup/upgrade info.

---

## Current State Inventory

### 1. Frontend: `ui/packages/mfe-admin/src/`

| File | Lines | Current Responsibility | Notes / Citations |
|---|---|---|---|
| `AdminView.tsx` | 1,036 | Renders 3 tabs (`resolution`, `audit`, `sso`), SSO provider form, invite creation form, LDAP UI-only form, and `TechnicalDetails` | `AdminView.tsx:61-65` defines `TABS = ['resolution', 'audit', 'sso']`. `AdminView.tsx:491-515` reads `location.pathname` for `PageHeader` title/description only, but `activeTab` (`AdminView.tsx:180`) never syncs with `location.pathname`! |
| `adminSlice.ts` | 98 | Redux slice injected into `rootReducer` (`admin` key) | `adminSlice.ts:10` `AdminTab = 'resolution' \| 'audit' \| 'sso'`. Holds `candidates`, `mergeLinks`, `auditLogs`, `ssoProviders`, `loading`, `error`, `lastFetchedAt`. |
| `adminApi.ts` | 191 | `apiFetch` wrappers for resolution, audit logs, SSO providers, and invites | `adminApi.ts:106` expects `payload.merge_links`; `adminApi.ts:110-118` sends `{ source_entity_id, target_entity_id, candidate_id }`; `adminApi.ts:132-140` expects `payload.audit_logs` or array. |
| `admin.stylex.ts` | 134 | StyleX layout styles (`stack`, `kpiStrip`, `toolbar`, `tabRow`, `cardRow`, `formGrid`, `monoCell`, etc.) | Uses `@hummingbird/design-system/tokens.stylex` exclusively. |
| `AdminView.test.tsx` | 289 | 4 Vitest unit tests (resolution merge/split, audit XSS text rendering, SSO create + `[HUMAN REVIEW]` LDAP banner, invite create + clipboard copy) | `AdminView.test.tsx:32-288`. |
| `index.ts` | 27 | Barrel exports for `AdminView`, `adminSlice`, and `adminApi` | `index.ts:1-27`. |

### 2. Backend: `api/app/` & `connectors/`

| Module | Relevant Endpoints / Symbols | Citations |
|---|---|---|
| `api/app/main.py` | Registers all routers; exposes `/healthz`, `/readyz` (PG + CH + Valkey), `/metrics` | `main.py:49-61`, `main.py:94-145` |
| `api/app/rbac.py` | `VALID_ROLES = {"viewer", "operator", "admin", "auditor"}`, `ROLE_PERMISSIONS`, `require_role()`, `require_permission()` | `rbac.py:12-107` |
| `api/app/audit.py` | `PostgresAuditLogger.log()` writes immutable `audit_logs` rows with `app.tenant_id` RLS | `audit.py:29-147` |
| `api/app/auth.py` | `PostgresTokenVerifier` (`resolve_api_token`), `OidcTokenVerifier`, `StaticSamlVerifier` | `auth.py:100-143`, `auth.py:34-60` |
| `api/app/config.py` | `Settings`: `ai_provider`, `ai_base_url`, `ai_model`, `saml_enabled`, `allow_private_sso_urls`, `sandbox_mode` | `config.py:14-82` |
| `api/app/routers/enterprise.py` | `GET /api/v1/audit-logs`, `GET/POST /api/v1/sso/providers`, `POST /api/v1/sso/saml/exchange`, `POST /api/v1/auth/sso/discover`, `POST/GET/DELETE /api/v1/auth/tokens`, `POST/GET /api/v1/auth/invites`, `POST /api/v1/auth/invites/accept` | `enterprise.py:342-426`, `632-682`, `928-1027` |
| `api/app/routers/resolution.py` | `GET /api/v1/resolution/candidates`, `POST /api/v1/resolution/merge`, `POST /api/v1/resolution/{link_id}/split` | `resolution.py:215-288` |
| `connectors/resolution/service.py` | `EntityResolutionService.manual_merge()`, `manual_split()`, `list_candidates()` | `service.py:269-457` |
| `api/app/routers/connections.py` | `GET/PUT /api/v1/connections/ai-engine`, `GET/PUT /api/v1/connections/retention`, `GET /api/v1/secrets/refs`, `POST /api/v1/secrets/rotate` | `connections.py:2160-2274` |
| `api/app/routers/overview.py` | `GET /api/v1/overview` (ClickHouse + Postgres live host/agent/data_source/connector/AI health summary) | `overview.py:85-102` |
| `ai/llm/pii.py` | `mask_pii()` redacting `private_key`, `bearer_token`, `api_token`, `secret_kv`, `email`, `ipv4`, `ipv6` | `pii.py:38-76` |

### 3. Postgres Schema: `storage/postgres/migrations/`

| Migration | Relevant Tables / Functions / Policies | Citations |
|---|---|---|
| `00001_init_core.sql` | `tenants`, `users`, `roles`, `api_tokens`, `audit_logs`, `entities` — all with `FORCE ROW LEVEL SECURITY` and `GRANT ... TO hummingbird_app` | `00001_init_core.sql:20-81`, `145-235` |
| `00005_rca_resolution_enterprise.sql` | `entity_source_records`, `entity_merge_links`, `entity_resolution_candidates`, `sso_providers`, `REVOKE UPDATE, DELETE ON audit_logs`, `trg_audit_logs_immutable` trigger | `00005_rca_resolution_enterprise.sql:18-147` |
| `00007_saas_connections.sql` | `data_source_connections`, `connector_configs`, `agent_enrollment_tokens`, `ai_engine_configs` | `00007_saas_connections.sql:2-75` |
| `00008_api_token_lifecycle.sql` | `api_tokens` adds `revoked_at`, `last_used_at`, `created_by`; `resolve_api_token(p_token_hash)` | `00008_api_token_lifecycle.sql:2-25` |
| `00009_user_invites.sql` | `sso_providers.email_domains`, `user_invites`, `discover_sso_by_domain()`, `resolve_user_invite()` | `00009_user_invites.sql:2-79` |
| `00013_u11_integrations_ux.sql` | `tenant_retention_policies` (`metrics_raw_days`, `metrics_rollup_days`, `logs_days`, `traces_days`, `audit_days`) with `FORCE ROW LEVEL SECURITY` | `00013_u11_integrations_ux.sql:25-56` |

### 4. Navigation, White-Label, i18n & E2E

- **Shell Routes (`ui/packages/shell/src/router/AppRouter.tsx:206-245,307`):**
  - `/admin` -> redirects to `/admin/users` (`AppRouter.tsx:307`)
  - `/admin/users` -> `RoleGuard(['admin'])` -> `<AdminView />`
  - `/admin/privacy` -> `RoleGuard(['admin'])` -> `<AdminView />`
  - `/admin/audit` -> `RoleGuard(['admin', 'auditor'])` -> `<AdminView />`
  - `/admin/settings` -> `RoleGuard(['admin'])` -> `<AdminView />`
- **Sidebar Nav (`ui/packages/shell/src/layout/AppShell.tsx:162-193`):** Defines 4 links (`Users & Access`, `Data & Privacy`, `Audit Log`, `Settings & License`). Profile menu (`AppShell.tsx:984-988`) navigates to `/admin/users` (`personal-api-tokens`) and `/admin/settings` (`settings`).
- **White-Label & Preferences (`ui/packages/shell/src/config/brand.ts:7-13`, `uiShellSlice.ts:442-501`):** `BRAND_CONFIG` is currently a static `readonly` object (`name: 'Hummingbird'`, `tagline`, `faviconDataUri`). `uiShellSlice` already persists `language`, `timezone`, `tenants`, and `ldapServers` in `localStorage`.
- **i18n (`ui/packages/shell/src/i18n/en.json:96-113`):** `pages.admin.{usersAccess,dataPrivacy,auditLog,settingsLicense}` titles and descriptions are already defined.
- **E2E (`e2e/`):** `navigation.spec.ts:14-17,27` clicks all 4 `/admin/*` sidebar links and checks `/#/admin` redirect; `a11y.spec.ts:15`, `console.spec.ts:13`, `responsive.spec.ts:13`, `visual.spec.ts:8` visit `/#/admin`.
- **Existing Backend Tests (`api/tests/`):** `test_enterprise.py` (332 lines) and `test_enterprise_security.py` (621 lines) test SSO discovery, invites, OIDC/SAML verification, RBAC, and audit logging.

---

## Live Contract Mismatches (Existing Bugs to Fix First)

1. **`GET /api/v1/resolution/candidates` response key (`resolution.py:122` vs `adminApi.ts:106`):**
   - Backend returns `{"tenant_id": ..., "candidates": [...], "active_links": [...]}`.
   - Frontend reads `payload.merge_links` (`adminApi.ts:106`), so `mergeLinks` is always `[]` in live mode.
   - **Resolution:** Return both `"merge_links": active_links` and `"active_links": active_links` in `resolution.py` (backwards-compatible with `test_enterprise_security.py`).
2. **`POST /api/v1/resolution/merge` request body (`resolution.py:23-27` vs `adminApi.ts:110-118`):**
   - Backend `ManualMergeRequest` requires `{ canonical_entity_id: UUID, merged_entity_id: UUID }`.
   - Frontend sends `{ source_entity_id, target_entity_id, candidate_id }` (`adminApi.ts:111`), causing `422 Unprocessable Entity` in live mode.
   - **Resolution:** Update `ManualMergeRequest` in `resolution.py` to accept either `(canonical_entity_id, merged_entity_id)` or `(source_entity_id, target_entity_id, candidate_id)` via a Pydantic `@model_validator`, and align `adminApi.ts`.
3. **`GET /api/v1/audit-logs` response key (`enterprise.py:206-211` vs `adminApi.ts:132-140`):**
   - Backend returns `{"tenant_id": ..., "limit": ..., "offset": ..., "items": [...]}`.
   - Frontend reads `payload.audit_logs` (`adminApi.ts:140`), so `auditLogs` is always `[]` in live mode.
   - **Resolution:** Update `adminApi.ts:132-140` to read `payload.items ?? payload.audit_logs ?? []` and add `"audit_logs": items` or keep `"items"` cleanly.
4. **`GET /api/v1/auth/tokens` omits `last_used_at` (`enterprise.py:591-592` vs `00008_api_token_lifecycle.sql:4`):**
   - `api_tokens.last_used_at` exists in Postgres (`00008_api_token_lifecycle.sql:4`), but `_list_tokens_sync` (`enterprise.py:591-592`) does not select or return it.

---

## Gap Analysis (`U12-01` .. `U12-13`)

| Req ID | Requirement | Current State | Gap (What Must Be Built) |
|---|---|---|---|
| **U12-01** | Users and teams: list, invite, deactivate, reset access, assign roles, teams/groups, last active, CSV bulk import; RBAC + audited | `user_invites` + `POST/GET /api/v1/auth/invites` exist (`enterprise.py:957-984`). `users` table exists (`00001_init_core.sql:29-38`) without `role`, `teams`, or `last_active_at`. No user list/update/import or team endpoints. | Add `role`, `teams`, `last_active_at`, `token_version` to `users` + `teams` table (`00014`). Add `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/{id}`, `POST /api/v1/admin/users/{id}/reset-access`, `POST /api/v1/admin/users/import-csv`, `GET/POST /api/v1/admin/teams`. Build Users & Teams UI in `/admin/users`. |
| **U12-02** | Roles and permissions UI: plain-language role matrix; custom roles later | `ROLE_PERMISSIONS` defined in `rbac.py:14-64`, not exposed via API or UI. | Add `GET /api/v1/admin/roles` returning roles + plain-language capability matrix. Render Role Matrix table in `/admin/users`. |
| **U12-03** | Sign-in methods: SSO (OIDC), SAML (if `saml_enabled`), LDAP (UI notice per `U3-02`), test sign-in, `require_sso` enforcement | `sso_providers` + `GET/POST /api/v1/sso/providers` exist (`enterprise.py:352-395`). LDAP UI-only form with `[HUMAN REVIEW]` banner exists (`AdminView.tsx:890-1022`). No test sign-in or `require_sso` toggle. | Add `POST /api/v1/sso/providers/{id}/test` (SSRF-validated OIDC JWKS/issuer check or SAML cert check) and `require_sso` policy in `tenant_settings`. Conditionally note SAML status from `saml_enabled`. |
| **U12-04** | API tokens: create with scope & expiry, last used, revoke, copy once; per-user and service tokens | `POST/GET/DELETE /api/v1/auth/tokens` exist (`enterprise.py:632-682`). Missing `scopes`, `token_kind` (`user`\|`service`), `last_used_at` in list, and any UI in `mfe-admin`. | Add `scopes`, `token_kind`, `owner_user_id` to `api_tokens` (`00014`). Return `last_used_at`, `scopes`, `token_kind` in `GET /api/v1/auth/tokens`. Add API Tokens UI with copy-once banner + revoke in `/admin/users`. |
| **U12-05** | Workspaces / tenants (`ADM-01`): create, suspend, quotas, usage, per-workspace admins | `tenants` table exists (`00001_init_core.sql:20-27`); `uiShellSlice` has hardcoded `DEFAULT_TENANTS` (`uiShellSlice.ts:77-81`). No tenant CRUD or quota API. | Add `quotas` JSONB to `tenants` (`00014`). Add platform-admin-gated `GET/POST /api/v1/admin/tenants` and `PATCH /api/v1/admin/tenants/{id}` (suspend/activate, quotas, live host/user/token usage). Build Workspaces panel in `/admin/users` (or `/admin/settings`). |
| **U12-06** | Data and Privacy page: storage locations, editable retention per data type, PII masking rules, AI settings + `"data never leaves"` egress check, export/delete | `GET/PUT /api/v1/connections/retention` (`connections.py:2243-2274`) & `GET/PUT /api/v1/connections/ai-engine` (`connections.py:2160-2195`) & `ai/llm/pii.py` exist. Zero UI in `mfe-admin`; no egress check, PII rule toggles, or export/delete endpoints. | Reuse `connections/retention` and `connections/ai-engine`. Add `GET/PUT /api/v1/admin/privacy` (PII rule toggles), `GET /api/v1/admin/privacy/egress-check`, `POST /api/v1/admin/privacy/export`, `POST /api/v1/admin/privacy/delete`. Build `/admin/privacy` view. |
| **U12-07** | Audit log: searchable, filterable (user/action/date/object), export, immutable indicator, links to changed object | `GET /api/v1/audit-logs` (`enterprise.py:342-349`) has only `limit`/`offset`, returns `"items"` (mismatch with `adminApi.ts`), no export, no filters, no object links. | Add filter query params (`actor_id`, `action`, `resource_type`, `since`, `until`, `q`) and `GET /api/v1/audit-logs/export` (CSV/JSON) to `enterprise.py`. Fix `adminApi.ts` response parsing. Add filter bar, export button, `"Immutable (append-only)"` badge, and deep-links to `/servers/:id`, `/problems/:id`, `/alert-rules`, `/integrations` in `/admin/audit`. |
| **U12-08** | Settings: workspace name, logo/brand colors (white-label), time zone, language, default landing page, notification defaults | `BRAND_CONFIG` is static (`brand.ts:7-13`); `language` & `timezone` are `localStorage`-only (`uiShellSlice.ts:495-496`). No `tenant_settings` table or API. | Add `tenant_settings` table (`00014`) + `GET/PUT /api/v1/admin/settings`. Validate `logo_data_uri` (data URI or local path only; reject external `http(s)://` URLs). Sync saved settings into `uiShellSlice` (`brandName`, `brandAccent`, `defaultLandingPage`, `timezone`, `language`). |
| **U12-09** | License and usage (`LIC-01`): status, expiry, host/feature limits, usage vs limit bars, offline license upload, expiry warnings | Nothing exists in DB, API, or UI. | Add `licenses` table (`00014`) + `GET /api/v1/admin/license` & `POST /api/v1/admin/license/upload` with offline signed payload verification, host usage count, and expiry warning thresholds (`<= 30d` / `<= 7d` / expired). Build License card in `/admin/settings`. |
| **U12-10** | System health (admin): ingest, queue lag, storage, collectors, with technical details (ClickHouse/Kafka/mTLS allowed) | `/readyz` (`main.py:98-141`) checks PG/CH/Valkey; `/api/v1/overview` (`overview.py`) checks data sources & connectors. No dedicated admin system health endpoint or UI. | Add `GET /api/v1/admin/system-health` aggregating PG, CH, Valkey, Kafka/gateway/collectors status, ingest rate, queue lag, and storage usage. Render in `/admin/settings` with technical details. |
| **U12-11** | Support bundle (`SUP-01`): `"Download diagnostics"` button with redaction notice | Nothing exists in API or UI. | Add `POST /api/v1/admin/diagnostics/bundle` returning a `mask_pii()`-redacted JSON diagnostics bundle (system health, versions, sanitized config, recent error counts—zero secrets/tokens). Render button + redaction notice in `/admin/settings`. |
| **U12-12** | Entity duplicates review: `"Possible duplicate servers"` with side-by-side comparison, `Confirm` / `Not the same`, undo, audit | `resolution.py` has `candidates`, `merge`, `split`, but lacks `reject`, lacks entity names/attributes for side-by-side comparison, and has 2 contract bugs (`active_links` vs `merge_links`, `ManualMergeRequest` fields). | Fix `resolution.py` contract bugs, enrich candidates with `source_name`/`target_name`/`source_attributes`/`target_attributes`, add `POST /api/v1/resolution/candidates/{id}/reject` and `undo` (re-open rejected / split merged). Render side-by-side comparison in `mfe-admin`. |
| **U12-13** | Backup and upgrade info: version, available updates (offline-friendly), last backup status if configured | Nothing exists in API or UI. | Add `GET /api/v1/admin/system-info` returning control-plane version, offline update bundle status/path, and last backup status/timestamp from `tenant_settings` or env. Render card in `/admin/settings`. |

---

## Architecture & Contract Decisions `[HUMAN REVIEW]`

### 1. Route-to-Section Architecture in `mfe-admin`

- `AppRouter.tsx:206-245` already routes `/admin/users`, `/admin/privacy`, `/admin/audit`, `/admin/settings` to `<AdminView />`, and `AppShell.tsx:162-193` renders those 4 sidebar links.
- **Decision:** Keep `<AdminView />` as the single lazy-loaded MFE entrypoint, and map `location.pathname` directly to 4 primary sections (`users` for `/admin/users`, `privacy` for `/admin/privacy`, `audit` for `/admin/audit`, `settings` for `/admin/settings`), with **Entity Duplicates (`resolution`)** accessible as a sub-tab under `/admin/users` (or `/admin/settings` / dedicated tab) so all existing tests/E2E expectations on `/#/admin` -> `/#/admin/users` continue to pass while every sidebar link lands on its exact domain content.
- **Role Guarding:** `AppRouter.tsx:229` allows `['admin', 'auditor']` on `/admin/audit` and `['admin']` on the other 3 routes. `AdminView` must respect `auth.role === 'auditor'` on `/admin/audit` (hide admin-only tabs/actions while allowing audit log viewing & export).

### 2. Postgres Migration `00014_u12_admin_governance.sql` `[HUMAN REVIEW]`

Every new table MUST have `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, `tenant_isolation` policy (`tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid`), and `GRANT SELECT, INSERT, UPDATE, DELETE ... TO hummingbird_app`:
- **`tenants`:** `ADD COLUMN IF NOT EXISTS quotas JSONB NOT NULL DEFAULT '{"max_hosts": 1000, "max_users": 100, "max_tokens": 50}'::jsonb`, `ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`.
- **`users`:** `ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('viewer', 'operator', 'auditor', 'admin'))`, `ADD COLUMN IF NOT EXISTS teams TEXT[] NOT NULL DEFAULT '{}'`, `ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMPTZ`, `ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0`.
- **`teams`:** `(id UUID PK, tenant_id UUID FK, name TEXT, description TEXT, created_at TIMESTAMPTZ, UNIQUE (tenant_id, name))`.
- **`api_tokens`:** `ADD COLUMN IF NOT EXISTS scopes JSONB NOT NULL DEFAULT '[]'::jsonb`, `ADD COLUMN IF NOT EXISTS token_kind TEXT NOT NULL DEFAULT 'service' CHECK (token_kind IN ('user', 'service'))`, `ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES users(id) ON DELETE SET NULL`.
- **`tenant_settings`:** `(tenant_id UUID PK FK, workspace_name TEXT, logo_data_uri TEXT, primary_color TEXT, accent_color TEXT, timezone TEXT, language TEXT, default_landing_page TEXT, notification_defaults JSONB, require_sso BOOLEAN, pii_masking_rules JSONB, backup_status JSONB, updated_by UUID, updated_at TIMESTAMPTZ)`.
- **`licenses`:** `(id UUID PK, tenant_id UUID FK, license_key_id TEXT, customer_name TEXT, tier TEXT, max_hosts INTEGER, features JSONB, issued_at TIMESTAMPTZ, expires_at TIMESTAMPTZ, signature_valid BOOLEAN, uploaded_by UUID, uploaded_at TIMESTAMPTZ)`.

### 3. Security & Air-Gap Rules `[HUMAN REVIEW]`

- **RBAC:** All `/api/v1/admin/*` endpoints use `require_role("admin")` (except `/api/v1/audit-logs*` which allows `require_role("auditor", "admin")` per `enterprise.py:346`).
- **Platform Admin (`ADM-01`):** Tenant creation/suspension/quota endpoints (`GET/POST /api/v1/admin/tenants`, `PATCH /api/v1/admin/tenants/{id}`) require `require_role("admin")` AND restrict cross-tenant management to platform admins (verified via `auth.tenant_id == DEFAULT_PLATFORM_TENANT_ID` or explicit `platform_admin` claim/flag, never arbitrary header spoofing).
- **Copy-Once Tokens (`U12-04`):** `POST /api/v1/auth/tokens` returns the raw `hb_<prefix>_<secret>` once; `GET /api/v1/auth/tokens` only returns `prefix`, `scopes`, `token_kind`, `last_used_at`, `expires_at`, `revoked_at`.
- **CSV Import (`U12-01`):** Parse with Python `csv.DictReader` in-memory, cap at 500 rows and 256 KiB payload, validate email/role per row, return per-row errors without failing silently, and write an `admin.users.csv_import` audit event.
- **White-Label Logo (`U12-08`):** `logo_data_uri` must be empty, a local `/assets/...` path, or a `data:image/png;base64,...` / `data:image/webp;base64,...` URI (<= 128 KiB). Reject `http://`, `https://`, and unsanitized `svg` scripts to preserve air-gap & XSS safety.
- **Offline License (`U12-09` / `LIC-01`):** Support signed JSON license payloads verified offline (HMAC-SHA256 / Ed25519 via `cryptography`, with a documented dev/air-gap public key setting in `config.py`), auditing every upload (`license.upload`).
- **Diagnostics Bundle (`U12-11` / `SUP-01`):** Run `ai/llm/pii.py:mask_pii()` over all diagnostic strings and explicitly strip `pg_app_dsn` passwords, `secret_ref` values, and token hashes before returning the downloadable JSON bundle.
- **Egress Check (`U12-06`):** `GET /api/v1/admin/privacy/egress-check` inspects `ai_engine_configs.endpoint_url` and `Settings.ai_base_url`: returns `data_never_leaves: true` when provider is `template`/`disabled` or endpoint resolves to loopback/RFC1918/airgap local host, and `false` with warning if an external URL is configured.

---

## Open Questions (RESOLVED)

1. **Should `U12-06` (Data & Privacy) create new retention/AI endpoints or reuse `connections.py`?**
   - **Resolved:** Reuse `GET/PUT /api/v1/connections/retention` (`connections.py:2243-2274`) and `GET/PUT /api/v1/connections/ai-engine` (`connections.py:2160-2195`). Only add `GET/PUT /api/v1/admin/privacy` (PII rule toggles), `GET /api/v1/admin/privacy/egress-check`, and `POST /api/v1/admin/privacy/{export,delete}`.
2. **How should `AdminView` handle the 4 `/admin/*` sidebar routes vs tabs?**
   - **Resolved:** Sync `activeSection` from `location.pathname` (`/admin/users` -> `users`, `/admin/privacy` -> `privacy`, `/admin/audit` -> `audit`, `/admin/settings` -> `settings`, with `resolution` as a sub-tab under `users` or `duplicates` tab), and navigate on tab click (`useNavigate`) so URL, sidebar `aria-current`, and rendered content are always in sync.
3. **How should `resolution.py` contract mismatches be fixed without breaking `test_enterprise_security.py`?**
   - **Resolved:** Keep `"active_links"` AND add `"merge_links"` in `GET /api/v1/resolution/candidates`; accept both `(canonical_entity_id, merged_entity_id)` and `(source_entity_id, target_entity_id, candidate_id)` in `ManualMergeRequest`.
4. **How is `SAML` / `LDAP` handled in `U12-03`?**
   - **Resolved:** `enterprise.py:369-373` already gates SAML behind `settings.saml_enabled` (`SEC-10a`), and `AdminView.tsx:890-1022` already gates LDAP behind a `[HUMAN REVIEW]` notice (`U3-02`, no backend `ldap3`). Expose `saml_enabled` in a `GET /api/v1/admin/auth-capabilities` (or `auth-policy`) response so the UI disables SAML creation with a clear message when `saml_enabled=false`.

---

## Validation Architecture

- **Frontend unit tests:** `npm --prefix ui test -- packages/mfe-admin/src/AdminView.test.tsx` (Vitest + Testing Library + jsdom, `ui/package.json:13`).
- **Frontend typecheck & build:** `npm --prefix ui run lint` (`tsc --noEmit`) and `npm --prefix ui run build` (`tsc -b && vite build`, `ui/package.json:11-12`).
- **Backend unit/integration tests:** `api\.venv\Scripts\python.exe -m pytest api/tests/test_enterprise.py api/tests/test_enterprise_security.py api/tests/test_admin_u12.py -v` and `api\.venv\Scripts\ruff.exe check api/`.
- **Playwright E2E:** `$env:NODE_PATH=(Resolve-Path ui\node_modules).Path; npx --prefix ui playwright test e2e/navigation.spec.ts e2e/admin-u12.spec.ts` (mocked API routes + air-gap network check + Axe a11y).
