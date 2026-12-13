# Phase 41: U20: SaaS-Grade Completeness - Research

**Researched:** 2026-12-13
**Domain:** Enterprise SaaS UX Completeness, Multi-Tenant Control Plane & Air-Gapped Workspace Administration
**Confidence:** HIGH (grounded directly in codebase inspection of `api/`, `storage/postgres/migrations/`, and `ui/packages/`)
**Baseline Commit:** `4feff0b docs(40): verify Phase 40 (U19: Pitch Kit and Demo Mode) complete`

---

## Summary

Phase 41 (`U20: SaaS-Grade Completeness`, `ai-workspace/prompts/specs/03-improvement-ui.md:533-546`) closes the remaining SaaS-grade product completeness gaps across ten capabilities (`U20-01` through `U20-10`). A thorough codebase audit reveals that **significant foundations already exist** across Phases 33–36 (`U12`–`U15`):

- **Already largely implemented:**
  - `U20-09` (Onboarding emails/links, air-gapped aware): `POST /api/v1/auth/invites` (`api/app/routers/enterprise.py:1244-1262`) returns a one-time `#/invite?token=...` URL (`enterprise.py:1061`), `UsersAccessSection.tsx:1145-1157` renders a copyable one-time air-gapped invite link, and `InvitePage.tsx` handles acceptance via `POST /api/v1/auth/invites/accept`.
  - `U20-06` (Multi-workspace switcher): `AppShell.tsx:1446-1460` renders a TopBar workspace switcher and `AppShell.tsx:1382-1388` displays the active workspace card, **but** `uiShellSlice.ts:90-94` only seeds hardcoded `DEFAULT_TENANTS` and `apiFetch` (`ui/packages/shell/src/api/client.ts:100-119`) does not propagate `X-Tenant-ID` or sync `/api/v1/tenants` for multi-workspace users.
  - `U20-02` (User preferences): `AppShell.tsx:870-935` already exposes theme, density, language (`en`/`es`), timezone, high contrast, reduced motion, color-blind mode, and direction in the user menu (`localStorage`-backed in `uiShellSlice.ts:96-116`), **but** lacks a unified Preferences drawer/page, per-user backend persistence, user-level notification rules, and active enforcement of `defaultLandingPage` on login.
  - `U20-05` (Saved searches and shared views): `dashboards.py:3134-3210` + `00015_u13_dashboards_reports.sql:71-88` + `savedViewsSlice.ts` implement saved views with `visibility: 'private' | 'workspace'`, **but** lack `team` visibility and per-team/role sharing permissions.

- **Missing or partial (primary build scope):**
  - `U20-01` (Notification center bell): `AppShell.tsx:1474-1486` renders a bell `PopoverMenu` hardcoded to `notificationsEmpty`; no `/api/v1/notifications` backend or notification slice exists.
  - `U20-03` (Activity feed): `HostDetailView.tsx:630-646` shows `recent_changes` on hosts and `ProblemDetailView.tsx:1170-1180` shows incident timelines, **but** there is no unified per-object activity feed endpoint (`/api/v1/activity`) or activity feed drawer/tab on alert rules (`mfe-alerts`) and hosts/problems.
  - `U20-04` (Tags and ownership): Hosts have `tags` + `owner` (`hosts.py:79-93, 740, 800`, `HostDetailView.tsx:786-835`) and alert rules have `owner` + `target_type: 'tag'` (`alerts.py:94-97`), **but** alert rules lack `tags` metadata, incidents/services/dashboards lack uniform tags/team ownership, and tag-based filter scopes are inconsistent across MFEs.
  - `U20-07` (Public/status-style pages, optional): `service_health.py:1681` has `/api/v1/services/executive-summary` and `ServiceHealthSlosView.tsx:33` has an Executive Summary tab, **but** there is no dedicated read-only `/status` route (similar to `/kiosk/dashboards/:id`) for internal stakeholders.
  - `U20-08` (Data import/export): `AuditLogSection.tsx:115-135` exports audit logs, `DataPrivacySection.tsx:253-275` exports a tenant JSON snapshot, and `mfe-dashboards/src/exportUtils.ts` exports CSV/JSON/PNG, **but** there is no bulk configuration export/import bundle endpoint or UI for promoting alert rules, dashboards, notification channels, and telemetry profiles between environments.
  - `U20-10` (Usage and quota UI): `admin.py:129-147` defines `TenantQuotas` (`max_hosts`, `max_users`, `max_tokens`) and `TenantUsage`, and `SettingsLicenseSection.tsx:372-377` shows host count vs `max_hosts`, **but** lacks data volume (ingest GB/day), retention days vs policy, and AI usage (RCA/LLM calls) vs license limits.

**Primary recommendation:** Implement Phase 41 in 4 focused plans across 2–3 waves: (1) Backend SaaS completeness APIs + Postgres RLS migration `00017_u20_saas_completeness.sql` (notifications, user preferences, per-object activity feed, team-shared views, bulk config export/import, usage/quota breakdown, read-only status summary); (2) Shell TopBar & Preferences UX (live notification center bell, unified User Preferences modal/drawer, live workspace switcher wired to `/api/v1/workspaces`); (3) Cross-MFE Governance UX (per-object Activity Feed on hosts/rules/problems, uniform Tags & Team Ownership + tag-scoped views, team-level shared views with permissions); (4) Admin & Stakeholder Completeness (bulk config export/import UI, enhanced Usage & Quota dashboard, optional read-only `/status` page, and air-gapped invite link polish).

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|---|---|---|---|
| Notification center (`U20-01`) | API / Backend (`/api/v1/notifications`) | Browser / Client (`AppShell` bell + `notificationsSlice`) | Notifications originate from backend events (incidents, assignments, `@mentions`, system alerts) and must be tenant/user-isolated in Postgres with RLS. |
| User preferences (`U20-02`) | Browser / Client (`uiShellSlice` + Preferences drawer) | API / Backend (`/api/v1/users/me/preferences`) | Theme/density/language apply immediately in DOM/StyleX; backend persists preferences per user across devices/sessions. |
| Activity feed (`U20-03`) | API / Backend (`/api/v1/activity`) | Browser / Client (reusable `ActivityFeedPanel` in MFEs) | Audit log (`audit_logs`) is append-only in Postgres (`audit.py:48`); querying by `(resource_type, resource_id)` belongs in the API tier. |
| Tags & ownership (`U20-04`) | API / Backend (resource routers + Postgres) | Browser / Client (tag chips, owner/team pickers, scope filters) | Tags and owners must be validated, indexed, and enforced for alert scoping on the backend. |
| Saved searches & shared views (`U20-05`) | API / Backend (`dashboards.py` `/api/v1/saved-views`) | Browser / Client (`savedViewsSlice` + MFE view bars) | Sharing visibility (`private`, `team`, `workspace`) and edit/view permissions must be enforced server-side. |
| Multi-workspace switcher (`U20-06`) | Browser / Client (`AppShell` + `uiShellSlice`) | API / Backend (`/api/v1/workspaces` + tenant context) | Users with membership in multiple tenants select active workspace in shell; API validates tenant access on every request. |
| Read-only status page (`U20-07`) | Frontend (`AppRouter` `/status` route) | API / Backend (`/api/v1/status-page` read-only summary) | Presents sanitized service health & active incident summary without exposing internal host/log/PII details. |
| Bulk config import/export (`U20-08`) | API / Backend (`/api/v1/config/export`, `/api/v1/config/import`) | Browser / Client (`mfe-admin` Settings/Data section) | Schema validation, secret redaction (`secret_ref` stripping), dry-run diffing, and atomic upsert belong on the server. |
| Air-gapped invite links (`U20-09`) | API / Backend (`enterprise.py` `/api/v1/auth/invites`) | Browser / Client (`UsersAccessSection` + `InvitePage`) | Token generation/hashing (`sha256`) and one-time acceptance are server-enforced; UI provides copyable link + SMTP status. |
| Usage & quota UI (`U20-10`) | API / Backend (`admin.py` `/api/v1/admin/usage`) | Browser / Client (`SettingsLicenseSection`) | Aggregates host counts, ClickHouse/storage volume, retention settings, AI call counts, and license caps server-side. |

---

## Existing Assets & Already-Implemented Inventory

| Req ID | Existing Backend Assets | Existing Frontend Assets | Status |
|---|---|---|---|
| **U20-01** | None for in-app user notifications (`alerts.py` only has outbound `channels` and `webhooks`). | `AppShell.tsx:1474-1486` renders `<Icon name="bell" size={16} />` `PopoverMenu` hardcoded to `[{ id: 'empty', label: t('header.notificationsEmpty'), disabled: true }]`. | **Stubbed UI only** — needs backend + live UI |
| **U20-02** | `admin.py:188-197` (`TenantSettingsPayload` has `timezone`, `language`, `default_landing_page`, `notification_defaults`); `00014_u12_admin_governance.sql:39-54` (`tenant_settings`). No per-user preferences endpoint. | `uiShellSlice.ts:96-116` stores `themeMode`, `uiDensity`, `language`, `timezone`, `highContrast`, `reducedMotion`, `colorBlindMode`, `directionOverride` in `localStorage`; `AppShell.tsx:870-915` exposes toggles in the avatar menu. | **Partial** — needs unified Preferences UI, per-user backend persistence, notification rules, and landing-page redirect |
| **U20-03** | `audit.py:48-65` writes to `audit_logs (tenant_id, actor_id, action, resource_type, resource_id, metadata)`; `enterprise.py:407` exposes `GET /api/v1/audit-logs`. `incidents.py:128, 720` builds incident `timeline`. | `HostDetailView.tsx:522, 630-646` shows `detail.recent_changes` on Overview; `ProblemDetailView.tsx:1170-1180` shows incident `timeline`. `mfe-alerts` has no rule change history. | **Partial** — needs per-object `/api/v1/activity` query + unified `ActivityFeed` UI on hosts, rules, and problems |
| **U20-04** | `hosts.py:79-93, 740, 800` (`HostMetadataUpdate`, `BulkTagsRequest` with `tags: dict[str, str]` and `owner`); `alerts.py:94-97` (`target_type: 'all' \| 'group' \| 'tag' \| 'host'`, `owner: str`); `incidents.py:44, 1301` (`owner` assignment). | `HostDetailView.tsx:786-835` (Properties & Tags editor); `AlertRuleBuilderView.tsx:450, 897, 1003, 1022` (owner & scope filter); `ProblemDetailView.tsx:954-979` (owner badge & Assign modal). | **Partial** — alert rules lack `tags` metadata; incidents/services/dashboards lack uniform tags & team ownership |
| **U20-05** | `dashboards.py:3134-3210` (`/api/v1/saved-views` CRUD); `00015_u13_dashboards_reports.sql:71-88` (`saved_views` table with `FORCE ROW LEVEL SECURITY`); `rbac.py:28-29` (`saved_views:read/write`). | `savedViewsApi.ts:3-17` (`SavedViewScope`, `visibility: 'private' \| 'workspace'`); `savedViewsSlice.ts:56-160`; `LogExplorerView.tsx:532-585` (`mergedSavedSearches`). | **Partial** — supports `private` and `workspace` only; lacks `team` sharing & view/edit permissions |
| **U20-06** | `admin.py:1426-1480` (`GET/POST/PATCH /api/v1/admin/tenants` for admins). No user-facing `/api/v1/workspaces` list of workspaces the current user belongs to. | `AppShell.tsx:1446-1460` (TopBar switcher) + `AppShell.tsx:1382-1388` (rail workspace card) + `uiShellSlice.ts:90-94` (`DEFAULT_TENANTS`). `client.ts:100-119` does not send `X-Tenant-ID`. | **Partial** — UI shell exists but uses static `DEFAULT_TENANTS` and does not propagate workspace context to API |
| **U20-07** | `service_health.py:1681` (`GET /api/v1/services/executive-summary`). | `ServiceHealthSlosView.tsx:13-34` (`executive` tab); `AppRouter.tsx:27-29` (`KioskDashboardView` pattern for clean read-only views). | **Partial** — no dedicated `/status` read-only stakeholder status page |
| **U20-08** | `admin.py:1561` (`POST /api/v1/admin/privacy/export` for full tenant snapshot); `enterprise.py:440` (`/audit-logs/export`). No selective config export/import bundle for rules/dashboards/channels. | `DataPrivacySection.tsx:253-275, 632-648` (tenant JSON export); `mfe-dashboards/src/exportUtils.ts` (CSV/JSON/PNG widget export). | **Missing** — needs config bundle export/import (rules, dashboards, channels, profiles) with dry-run preview |
| **U20-09** | `enterprise.py:1023-1062, 1244-1314` (`POST/GET /api/v1/auth/invites`, `POST /api/v1/auth/invites/accept`, returns `invite_url: "#/invite?token=..."`). | `UsersAccessSection.tsx:326-328, 525-585, 1145-1157` (renders one-time air-gapped invite link + Copy button); `InvitePage.tsx` (accepts invite). | **Mostly Complete** — add SMTP/air-gap status badge + full-URL copy helper |
| **U20-10** | `admin.py:129-147` (`TenantQuotas`, `TenantUsage`), `admin.py:1636-1680` (`GET /api/v1/admin/license`, `GET /api/v1/admin/system-health`). | `SettingsLicenseSection.tsx:55-94, 372-377` (displays `current_hosts / max_hosts`, `days_remaining`, `storage_used_bytes / storage_total_bytes`). | **Partial** — missing data volume/day, retention days vs cap, and AI usage vs license limits |

---

## Gap Analysis (U20-01 through U20-10)

### U20-01: Notification Center (Bell)
- **What exists:** `AppShell.tsx:1474-1486` has the bell icon `PopoverMenu` with a static disabled `'empty'` item. `incidents.py:66-73, 771` already extracts `@mentions` from incident comments (`_MENTION_RE`), and `incidents.py:1301` assigns owners.
- **What is missing:**
  1. Postgres table `user_notifications` (with `tenant_id`, `user_id`, `category` in `['problem', 'assignment', 'mention', 'system']`, `title`, `body`, `resource_type`, `resource_id`, `link_path`, `is_read`, `created_at`) protected by `FORCE ROW LEVEL SECURITY`.
  2. Endpoints: `GET /api/v1/notifications` (with `unread_only`, `category`, `limit`), `POST /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all`, and `GET/PUT /api/v1/users/me/preferences` (for per-category notification rules).
  3. Event hooks: emit notifications when an incident is assigned (`incidents.py:1301`), a comment `@mentions` a user (`incidents.py:1331`), a critical alert rule fires, or a system/license warning occurs.
  4. Frontend: `notificationsSlice.ts` (with demo-mode fixtures + polling or SSE refresh), unread count badge on the TopBar bell in `AppShell.tsx`, rich notification popover/drawer with category filter, click-to-navigate, mark read / mark all read, and link to notification preferences.

### U20-02: User Preferences
- **What exists:** `uiShellSlice.ts` persists `themeMode`, `uiDensity`, `language`, `timezone`, `highContrast`, `reducedMotion`, `colorBlindMode`, `directionOverride` in `localStorage`. `AppShell.tsx:870-915` puts these as individual menu items in the user avatar `PopoverMenu`.
- **What is missing:**
  1. Dedicated **User Preferences Modal / Drawer** accessible from the avatar menu (replacing the cluttered 10-item menu list with a clean Preferences trigger + quick toggles), including:
     - **Default landing page** (`/home`, `/servers`, `/problems`, `/metrics`, `/dashboards`, `/slos`) — and wiring `AppRouter.tsx` / login redirect to honor it!
     - **Theme** (`system` / `dark` / `light`), **Density** (`comfortable` / `compact`), **Time zone**, **Language** (`en` / `es`), **Accessibility** toggles.
     - **Notification rules** (per-category toggles: Problems, Assignments, `@Mentions`, System/License events, plus quiet hours / digest preference).
  2. Backend `user_preferences` table (or `users.preferences JSONB` column) + `GET /api/v1/users/me/preferences` & `PUT /api/v1/users/me/preferences` so preferences follow the user across browsers while keeping `localStorage` as fast-boot cache and demo fallback.

### U20-03: Activity Feed
- **What exists:** `audit_logs` table + `AuditLogger` (`api/app/audit.py`) already records mutations across `hosts`, `alerts`, `incidents`, `dashboards`, `admin`, and `enterprise`. `HostDetailView.tsx:630-646` renders `recent_changes` from host detail, and `ProblemDetailView.tsx:1170-1180` renders `timeline`.
- **What is missing:**
  1. `GET /api/v1/activity` endpoint (`api/app/routers/enterprise.py` or `admin.py`, accessible to `viewer`+ via `metrics:read`/`hosts:read`/`alerts:read`/`incidents:read` rather than `admin`-only `/audit-logs`) filtering `audit_logs` by `resource_type` (`host`, `alert_rule`, `incident`, `dashboard`, `service`) and `resource_id`, returning human-readable actor name/email, action summary, diff/metadata, and timestamp.
  2. Ensure `alerts.py` (`create_alert_rule`, `update_alert_rule`, `delete_alert_rule`) and `hosts.py` (`update_host_metadata`, `bulk_update_tags`) consistently log to `audit_logs` with `resource_type` and `resource_id`.
  3. Reusable `<ActivityFeed resourceType="..." resourceId="..." />` component in `@hummingbird/design-system` or `shell`, embedded in:
     - `HostDetailView.tsx` (Overview & History tab)
     - `AlertRuleBuilderView.tsx` (rule detail drawer)
     - `ProblemDetailView.tsx` (unified activity + status + comment history)

### U20-04: Tags and Ownership
- **What exists:**
  - Hosts: `tags: dict[str, str]`, `owner: str | None` (`hosts.py:79-93, 740, 800`, `HostDetailView.tsx:786-835`).
  - Alert Rules: `owner: str`, `target_type: 'all' | 'group' | 'tag' | 'host'`, `target_value: str` (`alerts.py:94-97`, `GuidedRuleBuilder.tsx:334-367`).
  - Incidents: `owner: str` (`incidents.py:44, 1301`).
- **What is missing:**
  1. `tags JSONB NOT NULL DEFAULT '{}'::jsonb` and `owner_team TEXT NOT NULL DEFAULT ''` on `alert_rules`, `incidents`, `service_definitions`, and `dashboards` (or `tags TEXT[]` / `JSONB` key=value consistent with `host_metadata`).
  2. Tag-based filtering and tag-based alert scoping UI: allow filtering by `tag:key=value` and `owner` across `HostInventoryView`, `AlertRuleBuilderView`, `IncidentListView`, `DashboardsView`, and `ServiceHealthSlosView`.
  3. Team/owner selector populated from `/api/v1/admin/teams` (with fallback to free-text/demo teams) so ownership is consistent with configured Teams (`00014_u12_admin_governance.sql:19-26`).

### U20-05: Saved Searches and Shared Views
- **What exists:** `saved_views` table (`00015_u13_dashboards_reports.sql:71-88`), `/api/v1/saved-views` (`dashboards.py:3134-3210`), `savedViewsSlice.ts`, `LogExplorerView.tsx:532-585`.
- **What is missing:**
  1. Extend `saved_views` with `visibility IN ('private', 'team', 'workspace')`, `shared_team_ids JSONB DEFAULT '[]'`, and `permission_level IN ('view', 'edit')` (or `can_edit_roles`).
  2. Update `dashboards.py:3134-3210` (`_can_manage_saved_view` and `list_saved_views`) so team members see views shared with their team, and editors with `edit` permission can update them.
  3. Add a unified "Share View" popover/modal in `LogExplorerView`, `HostInventoryView`, `IncidentListView`, and `MetricsView` allowing users to choose `Private`, `Team` (select teams + View/Edit permission), or `Workspace`.

### U20-06: Multi-Workspace Switcher
- **What exists:** `AppShell.tsx:1446-1460` renders the TopBar switcher using `uiShellSlice.ts:90-94` (`DEFAULT_TENANTS`), and `admin.py:1426` has `GET /api/v1/admin/tenants` (admin-only).
- **What is missing:**
  1. User-facing `GET /api/v1/workspaces` endpoint (accessible to any authenticated user) returning the workspaces the current user has access to (`id`, `name`, `slug`, `tier`, `role`), plus `POST /api/v1/workspaces/switch` (or `X-Tenant-ID` header validation against user's allowed workspaces) if multi-workspace membership is enabled.
  2. Wire `AppShell.tsx` to fetch `/api/v1/workspaces` on sign-in (falling back to `DEFAULT_TENANTS` in demo mode), and pass `X-Tenant-ID` (or re-fetch tenant-scoped stores) when `activeTenantId` changes, with a clear active workspace pill/badge in the TopBar and rail.

### U20-07: Public / Status-Style Pages (Optional)
- **What exists:** `service_health.py:1681` (`GET /api/v1/services/executive-summary`) and `ServiceHealthSlosView.tsx` (`ExecutiveTab`).
- **What is missing:**
  1. A clean, read-only `/status` route (`StatusPageView.tsx` in `mfe-service-health` or `shell`) following the `KioskDashboardView` pattern (no edit controls, no sensitive host IPs/logs/PII), showing overall platform/service health, component statuses, active incident summaries (sanitized), and 30/90-day uptime bars.
  2. Optional read-only `GET /api/v1/status-page` endpoint (authenticated or scoped status token, respecting air-gapped security).

### U20-08: Data Import / Export (Environment Promotion)
- **What exists:** `DataPrivacySection.tsx:632-648` exports full tenant data (`POST /api/v1/admin/privacy/export`), and `mfe-dashboards/src/exportUtils.ts` exports dashboard widget CSV/JSON.
- **What is missing:**
  1. `POST /api/v1/config/export` (role: `admin` or `operator`): exports a portable, versioned JSON bundle (`schema_version: "1.0"`, `exported_at`, `source_workspace`) containing selected categories: `alert_rules`, `dashboards`, `notification_channels` (with `secret_ref` / webhook secrets redacted and flagged as `requires_secret_binding: true`), and `telemetry_profiles`.
  2. `POST /api/v1/config/import` (role: `admin`): supports `dry_run: true` (returns diff: `create`, `update`, `skip`, `warnings` for missing secrets/channels) and `dry_run: false` (applies idempotent upsert by name/slug within `auth.tenant_id`, bounded to `<= 2 MiB` JSON payload).
  3. UI panel in `mfe-admin` (`SettingsLicenseSection.tsx` or `DataPrivacySection.tsx`) with checkboxes for categories, "Export Config Bundle" download, file upload + "Preview Import (Dry Run)" diff table + "Apply Import" button.

### U20-09: Onboarding Emails / Links (Air-Gapped Aware)
- **What exists:** `enterprise.py:1023-1062, 1244-1314` + `UsersAccessSection.tsx:1145-1157` + `InvitePage.tsx` already generate and display one-time copyable `#/invite?token=...` links!
- **What is missing (minor polish):**
  1. Return `email_delivery_status: "not_configured_airgapped" | "sent"` from `POST /api/v1/auth/invites` so the UI explicitly explains why email wasn't sent in air-gapped mode.
  2. In `UsersAccessSection.tsx`, build a full copyable URL (`${window.location.origin}/${invite_url}`) alongside the relative hash link so admins can paste a clickable link directly into internal chat/tickets.

### U20-10: Usage and Quota UI
- **What exists:** `admin.py:129-147` (`TenantQuotas`, `TenantUsage`), `admin.py:1636-1680` (`/license`, `/system-health`), and `SettingsLicenseSection.tsx:372-377` (hosts vs `max_hosts`, storage bytes).
- **What is missing:**
  1. `GET /api/v1/admin/usage` endpoint (or extended `/api/v1/admin/license` response) returning structured quota vs usage meters for:
     - **Hosts:** `current_hosts / max_hosts`
     - **Data Volume (24h / 30d ingest):** `ingest_gb_per_day / max_ingest_gb_per_day` (queried from ClickHouse or estimated from `system-health` ingest rate)
     - **Retention:** `configured_retention_days / max_retention_days`
     - **AI Usage:** `ai_queries_30d / max_ai_queries_per_month` (from `rca` / `audit_logs` counts)
     - **Users & API Tokens:** `current_users / max_users`, `current_tokens / max_tokens`
  2. Enhanced Usage & Quotas card in `SettingsLicenseSection.tsx` with progress bars, warning thresholds (`>= 80%` amber, `>= 95%` critical), and clear air-gapped license limit indicators.

---

## Standard Stack (Existing — Zero New Dependencies)

| Layer | Technology | Version / Location | Notes |
|---|---|---|---|
| Backend API | Python + FastAPI + Pydantic v2 | `3.11.9` (`api/app/`) | Use `require_permission(...)` / `require_role(...)` from `api/app/rbac.py` |
| Database | PostgreSQL 19 + `psycopg` | `storage/postgres/migrations/` | `FORCE ROW LEVEL SECURITY` + `tenant_id` on all new tables (`00017_u20_saas_completeness.sql`) |
| Frontend Shell & MFEs | React `19.3.1` + TypeScript + StyleX + Redux Toolkit | `ui/packages/*` | `'react-router'` only (never `'react-router-dom'`); all strings in `en.json` & `es.json` |
| Testing | `pytest` + `vitest` + `lint-i18n-content.mjs` | `api/tests/`, `ui/packages/*/*.test.*` | No new `pip` or `npm` packages needed |

---

## Architecture & Integration Recommendations

### 1. Postgres Schema Migration (`00017_u20_saas_completeness.sql`)
- **`user_notifications`:** `(id UUID PK, tenant_id UUID, user_id UUID, category TEXT, title TEXT, body TEXT, resource_type TEXT, resource_id TEXT, link_path TEXT, is_read BOOLEAN DEFAULT false, created_at TIMESTAMPTZ DEFAULT now())` with `FORCE ROW LEVEL SECURITY` and index on `(tenant_id, user_id, is_read, created_at DESC)`.
- **`user_preferences`:** `(tenant_id UUID, user_id UUID, default_landing_page TEXT DEFAULT '/home', theme TEXT DEFAULT 'system', density TEXT DEFAULT 'comfortable', timezone TEXT DEFAULT 'UTC', language TEXT DEFAULT 'en', notification_rules JSONB DEFAULT '{}'::jsonb, updated_at TIMESTAMPTZ DEFAULT now(), PRIMARY KEY (tenant_id, user_id))` with `FORCE ROW LEVEL SECURITY`.
- **`saved_views` extensions:** `ALTER TABLE saved_views ADD COLUMN IF NOT EXISTS shared_team_ids JSONB NOT NULL DEFAULT '[]'::jsonb, ADD COLUMN IF NOT EXISTS permission_level TEXT NOT NULL DEFAULT 'view' CHECK (permission_level IN ('view', 'edit'));` and update `visibility` check constraint to `('private', 'team', 'workspace')`.
- **Tags & ownership extensions:** `ALTER TABLE alert_rules ADD COLUMN IF NOT EXISTS tags JSONB NOT NULL DEFAULT '{}'::jsonb;` (and similarly on `incidents`, `service_definitions`, `dashboards` where absent).

### 2. Backend Router Organization
- Add `api/app/routers/saas_completeness.py` (or split cleanly into `notifications.py` + extensions to `admin.py`, `dashboards.py`, `enterprise.py`) and register in `api/app/main.py`:
  - `GET /api/v1/notifications`, `POST /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all`
  - `GET /api/v1/users/me/preferences`, `PUT /api/v1/users/me/preferences`
  - `GET /api/v1/activity` (per-object `resource_type` + `resource_id` feed from `audit_logs`)
  - `GET /api/v1/workspaces` (user's accessible workspaces)
  - `GET /api/v1/status-page` (read-only sanitized service status summary)
  - `POST /api/v1/config/export`, `POST /api/v1/config/import` (bulk config promotion with `dry_run` + secret redaction)
  - `GET /api/v1/admin/usage` (hosts, ingest volume, retention, AI usage, users, tokens vs license/tenant quotas)
- Follow the dual-mode store pattern used in `dashboards.py`, `service_health.py`, and `admin.py`: Postgres store when `pg_app_dsn` is configured, with clean in-memory fallback for unit tests/stateless runs.

### 3. Frontend Integration
- **Shell (`ui/packages/shell/`):**
  - Add `notificationsSlice.ts` + wire TopBar bell `PopoverMenu`/Drawer in `AppShell.tsx:1474-1486` with unread badge, category filter, mark-read, and click-to-navigate.
  - Add `UserPreferencesModal.tsx` (or Drawer) triggered from the avatar menu (`AppShell.tsx:870`), syncing `uiShellSlice` + `/api/v1/users/me/preferences`, including `defaultLandingPage` redirect on login/root (`AppRouter.tsx`).
  - Wire workspace switcher (`AppShell.tsx:1446-1460`) to `GET /api/v1/workspaces` and clear/reload tenant-scoped slices on switch.
- **Design System / Shared (`ui/packages/design-system/` or `shell`):**
  - Reusable `ActivityFeed` component for `HostDetailView`, `AlertRuleBuilderView`, and `ProblemDetailView`.
  - Reusable `TagEditor` / `TagFilterBar` helper for uniform `key=value` tags and team ownership across hosts, alert rules, incidents, and dashboards.
- **i18n:** Add all new UI strings to both `ui/packages/shell/src/i18n/en.json` and `es.json`, and verify with `node ui/scripts/lint-i18n-content.mjs`.

---

## Don't Hand-Roll & Common Pitfalls

| Problem | Don't Build | Use Instead |
|---|---|---|
| Audit/activity storage | Separate activity table duplicating `audit_logs` | Query existing `audit_logs` (`api/app/audit.py`) via `/api/v1/activity?resource_type=...&resource_id=...` |
| Saved views persistence | Separate saved-search backend | Extend existing `/api/v1/saved-views` (`dashboards.py:3134`) + `savedViewsSlice.ts` |
| Invite link flow | New invite token system | Reuse `enterprise.py:1244-1314` + `InvitePage.tsx` + `UsersAccessSection.tsx:1145-1157` |
| CSV/JSON export sanitization | Raw `JSON.stringify` / unescaped CSV | Reuse `exportUtils.ts` (`FORMULA_PREFIX_RE`, `sanitizeFilename`) for any tabular exports |

**Common Pitfalls:**
1. **Cross-tenant leakage on workspace switch:** Switching `activeTenantId` in Redux without resetting cached React Query / Redux slices (`summarySlice`, `savedViewsSlice`, `notificationsSlice`) can briefly display stale tenant data. Always reset tenant-scoped state on `setActiveTenantId` (as `savedViewsSlice.ts` already does).
2. **Secret leakage in config export (`U20-08`):** `notification_channels` and `telemetry_profiles` may reference `secret_ref` or webhook URLs/headers. Export MUST strip raw secrets/credentials and mark them `requires_secret_binding: true`; import MUST validate URLs against `app/ssrf.py` (`validate_webhook_url`).
3. **Missing `FORCE ROW LEVEL SECURITY`:** Every new Postgres table (`user_notifications`, `user_preferences`) MUST enable and force RLS with `tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid` and grant DML to `hummingbird_app`.
4. **React Router imports:** Always import from `'react-router'`, never `'react-router-dom'`.

---

## Security Domain (ASVS & AGENTS.md Gates)

| ASVS Category | Applies | Standard Control |
|---|---|---|
| V2 Authentication | Yes | Reuse `get_current_tenant` JWT/token auth; one-time invite tokens remain SHA-256 hashed (`enterprise.py:1030`) |
| V4 Access Control | Yes | `require_permission(...)` / `require_role(...)` on every new endpoint; `FORCE ROW LEVEL SECURITY` on all new Postgres tables; team-shared views enforce team membership & `view`/`edit` permission; `/api/v1/workspaces` only lists workspaces the user belongs to |
| V5 Input Validation | Yes | Pydantic v2 models with strict length/regex bounds; config import capped at `<= 2 MiB` and validated against SSRF (`app/ssrf.py`) |
| V6 Cryptography / Secrets | Yes | Config export redacts all webhook/channel secrets and `secret_ref` values; never log tokens or PII |

> **Human-Review Gate (`AGENTS.md`):** RBAC/RLS tenancy rules in `00017_u20_saas_completeness.sql`, `/api/v1/workspaces` tenant switching, and config import SSRF/secret handling must be marked `[HUMAN REVIEW]` in code comments.

---

## Validation Architecture

- **Backend (`pytest`):** `api/.venv/Scripts/python.exe -m pytest api/tests -q` (17 existing test files in `api/tests/`; add `api/tests/test_saas_completeness_u20.py` covering notifications, preferences, activity feed, team-shared views, workspaces, status page, config export/import dry-run + secret redaction, and usage/quota).
- **Frontend (`vitest`):** `npm --prefix ui test` (existing Vitest suite across `shell` and MFEs; add unit/component tests for Notification Bell, User Preferences modal, Activity Feed, Team-shared views, Config Import/Export, and Usage/Quota meters).
- **Typecheck & i18n Lint:** `npm --prefix ui run lint` (`tsc --noEmit && node scripts/lint-i18n-content.mjs`).

---

## Suggested Plan Breakdown

| Wave | Plan | Scope | Key File Targets |
|---|---|---|---|
| **Wave 1** | `41-01` | **Backend SaaS Completeness APIs & RLS Schema:** Migration `00017_u20_saas_completeness.sql`, `notifications` + `user_preferences` + `activity` + `workspaces` + `status-page` + `config/export` & `config/import` + `admin/usage` endpoints, team-shared `saved-views` & `tags` on alert rules/incidents/services, and `test_saas_completeness_u20.py`. | `storage/postgres/migrations/00017_u20_saas_completeness.sql`, `api/app/routers/saas_completeness.py`, `api/app/routers/dashboards.py`, `api/app/routers/alerts.py`, `api/app/routers/admin.py`, `api/app/main.py`, `api/tests/test_saas_completeness_u20.py` |
| **Wave 2** | `41-02` | **Shell UX — Notification Center, User Preferences & Workspace Switcher:** `notificationsSlice.ts`, live TopBar bell popover/drawer (`U20-01`), `UserPreferencesModal.tsx` with landing page + theme/density/tz/lang/notification rules (`U20-02`), live `/api/v1/workspaces` switcher (`U20-06`), `en.json`/`es.json` keys, and shell tests. | `ui/packages/shell/src/store/notificationsSlice.ts`, `ui/packages/shell/src/store/uiShellSlice.ts`, `ui/packages/shell/src/layout/AppShell.tsx`, `ui/packages/shell/src/layout/UserPreferencesModal.tsx`, `ui/packages/shell/src/router/AppRouter.tsx`, `ui/packages/shell/src/i18n/{en,es}.json` |
| **Wave 2** | `41-03` | **Cross-MFE Governance — Activity Feed, Tags/Ownership & Team-Shared Views:** Reusable `ActivityFeedPanel`, wire per-object activity feed on `HostDetailView`, `AlertRuleBuilderView`, and `ProblemDetailView` (`U20-03`), uniform tags & team ownership + tag-scoped views (`U20-04`), and team-level saved view sharing with permissions (`U20-05`). | `ui/packages/design-system/src/components/ActivityFeedPanel.tsx`, `ui/packages/mfe-hosts/src/HostDetailView.tsx`, `ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx`, `ui/packages/mfe-incidents/src/ProblemDetailView.tsx`, `ui/packages/mfe-logs/src/LogExplorerView.tsx`, `ui/packages/shell/src/api/savedViewsApi.ts` |
| **Wave 3** | `41-04` | **Admin & Stakeholder Completeness — Bulk Config Import/Export, Usage/Quota UI, Read-Only Status Page & Invite Polish:** Bulk config export/import UI with dry-run diff (`U20-08`), enhanced Usage & Quota meters (`U20-10`), read-only `/status` page (`U20-07`), air-gapped invite link & SMTP status polish (`U20-09`), and full `pytest` + `vitest` + `lint` verification. | `ui/packages/mfe-admin/src/sections/SettingsLicenseSection.tsx`, `ui/packages/mfe-admin/src/sections/UsersAccessSection.tsx`, `ui/packages/mfe-service-health/src/StatusPageView.tsx`, `ui/packages/shell/src/router/AppRouter.tsx` |

---

## Sources

### Primary (Verified in Repo)
- `ai-workspace/prompts/specs/03-improvement-ui.md:533-546` — Phase U20 requirements (`U20-01`..`U20-10`)
- `AGENTS.md` — Stack, multi-tenancy RLS, air-gap, and security human-review gates
- `api/app/main.py`, `api/app/rbac.py`, `api/app/audit.py` — Router registration, RBAC permissions, audit log schema
- `api/app/routers/{admin,alerts,dashboards,enterprise,hosts,incidents,service_health}.py` — Existing endpoints and gaps
- `storage/postgres/migrations/{00014,00015,00016}_*.sql` — RLS and schema conventions
- `ui/packages/shell/src/{layout/AppShell.tsx,layout/InvitePage.tsx,router/AppRouter.tsx,store/uiShellSlice.ts,store/savedViewsSlice.ts,api/client.ts,api/savedViewsApi.ts}`
- `ui/packages/mfe-admin/src/sections/{UsersAccessSection.tsx,SettingsLicenseSection.tsx,AuditLogSection.tsx,DataPrivacySection.tsx}`
- `ui/packages/mfe-{hosts,alerts,incidents,service-health,dashboards,logs}/src/*`

## Metadata

**Confidence breakdown:**
- Existing Inventory & Gap Analysis: HIGH — directly verified in source files with `path:line` citations.
- Architecture & Plan Breakdown: HIGH — aligns with established Phases 33–36 dual-store, RLS, StyleX, and i18n patterns.

**Research date:** 2026-12-13
**Valid until:** 2027-01-12 (30 days)
