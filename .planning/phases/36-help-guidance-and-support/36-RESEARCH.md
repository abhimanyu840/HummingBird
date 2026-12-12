# Phase 36: Help, Guidance and Support (U15) — Research

**Researched:** 2026-12-13  
**Baseline Commit:** `88d1db4` (`docs(35): verify Phase 35 (U14: Service Health, SLOs and Capacity) complete`)  
**Domain:** Offline Help Center, Contextual Help, Command Palette, Keyboard Shortcuts, Changelog, Feedback & Support, Workspace Status, Tooltips/ARIA Microcopy (`U15-01..U15-08`)  
**Confidence:** HIGH (all UI shell, design-system, MFE, and FastAPI backend files inspected directly on disk)

---

## Summary

Phase 36 (`U15: Help, Guidance and Support`) completes the in-app documentation, discoverability, keyboard navigation, supportability, and accessibility microcopy layer across the Hummingbird console (`ui/`) and control plane (`api/`). Crucially, **significant scaffolding already exists on disk** from earlier phases (`U1`, `U2`, `U12`, `U13`) — our job is to **extend and unify** existing primitives rather than build parallel ones:

1. **`HelpPage.tsx` (`ui/packages/shell/src/layout/HelpPage.tsx:17-376`)** already implements `/help`, `/help/glossary`, `/help/scope`, and `/help/guides` with `PageHeader`, searchable Glossary (`dictionary.glossary.terms`), Scope (3 promises, 4 non-goals), and Quick-start Guides + Onboarding actions. It lacks the full 10-topic offline Help Center (`U15-01`), What's New / Changelog (`U15-05`), Feedback & Support (`U15-06`), and Workspace Status (`U15-07`).
2. **`InContextHelpDrawer.tsx` (`ui/packages/shell/src/components/InContextHelpDrawer.tsx:1-215`)** and `PageHeader` (`ui/packages/design-system/src/primitives/PageHeader.tsx:6-16`) already wire `?` contextual help on 8 views (`home`, `hosts`, `problems`, `alerts`, `logs`, `topology`, `connections`, `admin`), but **4 views are missing `onInContextHelpClick`** (`MetricsView`, `DashboardsView`, `ReportsView`, `ServiceHealthSlosView`) and the drawer's "Open full guide" link (`InContextHelpDrawer.tsx:201-211`) points generically to `/help/guides` instead of deep-linking to the topic's guide section (`U15-02`).
3. **`CommandPalette.tsx` (`ui/packages/design-system/src/primitives/CommandPalette.tsx:1-322`)** is already wired in `AppShell.tsx:440-453, 578-656, 1125-1133` with `Ctrl/Cmd+K`, but currently only indexes static nav routes and 4 shell actions (theme, auth modal, login page, wallboard) — it lacks live/cached hosts, problems, alert rules, "Create alert rule" / "Add server" actions, recent items, and keyboard hints (`U15-03`).
4. **Backend (`api/app/routers/admin.py:1672-1816`)** already has `_probe_system_health`, `GET /api/v1/admin/system-health`, `POST /api/v1/admin/diagnostics/bundle` (`SUP-01` redacted diagnostics bundle), and `GET /api/v1/admin/system-info`, all gated behind `require_role("admin")`. For `U15-07` ("Public-to-the-workspace system status with real component checks"), we should expose a sanitized workspace-scoped endpoint (e.g. `GET /api/v1/workspace-status` using `require_permission("overview:read")` or any authenticated tenant role) that reuses `_probe_system_health` without leaking admin-only internal hostnames/paths (`ch_host`, `ai_base_url`, `offline_bundle_path`).

**Primary recommendation:** Extend `@hummingbird/shell` (`HelpPage.tsx` + `AppShell.tsx` + `InContextHelpDrawer.tsx` + `en.json`) and `@hummingbird/design-system` (`SafeTextRenderer` promoted from `mfe-dashboards` or shared, plus a lightweight `Tooltip` primitive if needed) with zero new npm or pip packages, and add a single sanitized `GET /api/v1/workspace-status` FastAPI endpoint reusing `_probe_system_health`.

---

## Phase Requirements

| ID | Description | Research Support |
|---|---|---|
| `U15-01` | Help center (offline): Bundled docs (Getting started, Add servers, Alerts, Problems, Integrations, Admin, Security and data, Glossary, FAQ, Scope); searchable; versioned with app | Extend `HelpPage.tsx` (`ui/packages/shell/src/layout/HelpPage.tsx:17`) with bundled offline doc sections in `ui/packages/shell/src/data/helpDocs.ts` (or `en.json`), full-text search across all 10 topics, version badge from `ui/package.json` (`0.2.0`), rendered safely without `dangerouslySetInnerHTML` |
| `U15-02` | Contextual help panels: Every page links to its guide section (`U2-08`) | Extend `HelpTopicId` (`uiShellSlice.ts:55-63`) with `'metrics' | 'dashboards' | 'reports' | 'slos'`, wire `onInContextHelpClick` in `MetricsView`, `DashboardsView`, `ReportsView`, `ServiceHealthSlosView`, and map each topic to `/help/guides?topic=<section>` in `InContextHelpDrawer.tsx:201-211` |
| `U15-03` | Command palette (`Ctrl/Cmd+K`): Jump to pages, hosts, problems, rules; run actions ("Create alert rule", "Add server"); recent items; keyboard hints | Extend `AppShell.tsx:578-656` + `CommandPalette.tsx:6-21` to fetch/cache hosts (`GET /api/v1/hosts`), problems (`GET /api/v1/incidents`), alert rules (`GET /api/v1/alerts/rules`) on open, add quick actions ("Create alert rule", "Add server", "Open keyboard shortcuts"), persist recent items in `localStorage`, and render keyboard hints |
| `U15-04` | Keyboard shortcuts: Documented overlay (`?`); `g-h` Home, `g-s` Servers, etc. | Add global `keydown` listener in `AppShell.tsx:440-453` (ignoring inputs/textareas/selects/contentEditable) for `?` (open `KeyboardShortcutsModal` using `Modal` from `@hummingbird/design-system`) and two-key `g` chord (`g h` Home, `g s` Servers, `g p` Problems, `g a` Alert Rules, `g m` Metrics, `g l` Logs, `g d` Dashboards, `g ?` Help) |
| `U15-05` | What's new / changelog: In-app release notes by version | Add `changelog` tab/route (`/help/changelog`) to `HelpPage.tsx` with bundled offline release notes (`v0.2.0` / `v2.3` Pilot-Ready, `v2.2` Universal Telemetry, `v2.1` Agent Power, `v1.0` MVP) |
| `U15-06` | Feedback and support: "Send feedback" (stored locally or exported), "Contact support" with support bundle, version info | Add `support` tab/route (`/help/support`) to `HelpPage.tsx` with local feedback form (persisted in `localStorage` per tenant + JSON export download — zero external calls, no new DB migration needed), version info, and role-aware Support Bundle action (admin: calls `POST /api/v1/admin/diagnostics/bundle` & downloads redacted JSON; non-admin: clear guidance to ask workspace admin) |
| `U15-07` | Status/health page: Public-to-the-workspace system status with real component checks | Add `/help/status` (and `/status` alias) accessible to all authenticated roles (`viewer`, `operator`, `auditor`, `admin`); backed by `GET /api/v1/workspace-status` reusing `_probe_system_health` (`admin.py:1672`) with redacted/safe component statuses and honest `"unavailable"`/`"n/a"` fallback on probe failure; never shown unauthenticated (`F-10`) |
| `U15-08` | Tooltips and microcopy review: Every control has a clear label; every icon-only button has a tooltip and ARIA label | Audit icon-only buttons across `AppShell.tsx`, `PageHeader.tsx`, and MFE views; ensure `aria-label` + `title` (or `Tooltip` primitive) on every icon-only button; add Vitest/Playwright check for icon-only button accessibility |

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|---|---|---|---|
| Offline Help Center (`U15-01`), Changelog (`U15-05`), Contextual Help (`U15-02`) | Browser / Client (`@hummingbird/shell`) | — | Air-gap requirement: all docs, diagrams, and release notes must be bundled statically in the UI with zero network/CDN calls. |
| Command Palette (`U15-03`) & Keyboard Shortcuts (`U15-04`) | Browser / Client (`@hummingbird/shell` + `@hummingbird/design-system`) | API / Backend (`hosts`, `incidents`, `alerts/rules`) | Shell owns global keybindings, recent items (`localStorage`), and palette modal; backend provides tenant-scoped entity lists via existing RBAC-protected GET endpoints. |
| Feedback & Support (`U15-06`) | Browser / Client (`@hummingbird/shell`) | API / Backend (`POST /api/v1/admin/diagnostics/bundle`) | Local-first feedback storage (`localStorage` + JSON export) avoids unnecessary DB schema churn while guaranteeing zero external telemetry; admin support bundle reuses existing `SUP-01` redacted endpoint. |
| Workspace Status (`U15-07`) | API / Backend (`api/app/routers/overview.py` or `status.py`) | Browser / Client (`@hummingbird/shell`) | Component health probes (PostgreSQL, ClickHouse, Valkey, Kafka/Gateway) must execute server-side in FastAPI and return sanitized statuses only to authenticated workspace members. |
| Tooltips & Microcopy (`U15-08`) | Browser / Client (`@hummingbird/design-system` + MFEs) | — | Enforced in UI primitives (`PageHeader`, `IconButton`/buttons) and verified via `NavigationAndI18n.test.tsx` / `e2e/a11y.spec.ts`. |

---

## Standard Stack

### Core (Existing — Zero New Packages Required)
| Library | Version | Purpose | Why Standard |
|---|---|---|---|
| `react` / `react-dom` | `^19.3.1` (`ui/package.json:27-28`) | UI rendering | Existing workspace standard |
| `react-router` | `^8.5.3` (`ui/package.json:30`) | Routing (`/help/*`, `/status`) | Existing `AppRouter.tsx` router |
| `@reduxjs/toolkit` / `react-redux` | `^2.16.0` / `^9.3.1` (`ui/package.json:20,29`) | Shell state (`uiShellSlice`) | Existing state management |
| `@stylexjs/stylex` | `^0.19.2` (`ui/package.json:21`) | Styling with `tokens` | Existing design system styling |
| `FastAPI` + `Pydantic v2` | Python `>=3.11` (`api/pyproject.toml:5`) | `GET /api/v1/workspace-status` | Existing backend framework |

**Installation:** None required. Zero new `npm` or `pip` dependencies are needed for Phase 36.

## Package Legitimacy Audit

No external packages are proposed for installation in Phase 36. All capabilities reuse existing workspace dependencies (`ui/package.json:15-46`, `api/pyproject.toml:1-16`).

---

## Architecture Patterns & Codebase Findings

### 1. Existing Help & Shell Infrastructure (Reuse Before Creating)

- **Navigation Link Budget (`NavigationAndI18n.test.tsx:112-117`):**
  > `expect(links.length).toBeLessThanOrEqual(9);`
  The `viewer` primary navigation rail (`<nav aria-label="Primary sections">`) is hard-capped at `<= 9` links. `/help` is rendered in the sidebar footer (`AppShell.tsx:883-901`) and topbar `?` icon (`AppShell.tsx:1010-1016`), NOT inside `NAV_ITEMS` (`AppShell.tsx:100-200`). Keeping `/status` as a tab under `/help/status` (with `/status` route alias) and linking it from the Help page + footer/header preserves the `<= 9` primary nav budget!
- **HelpPage (`ui/packages/shell/src/layout/HelpPage.tsx:17-376`):**
  Currently defines:
  ```ts
  export type HelpSection = 'glossary' | 'scope' | 'guides';
  ```
  (`HelpPage.tsx:17`). `AppRouter.tsx:266-298` mounts `/help`, `/help/glossary`, `/help/scope`, `/help/guides`. Extending `HelpSection` to `'guides' | 'glossary' | 'scope' | 'changelog' | 'support' | 'status'` (and adding `/help/changelog`, `/help/support`, `/help/status`, plus `/status` alias) keeps all existing tests in `HelpPage.test.tsx:1-95` and `NavigationAndI18n.test.tsx:219-245` green while unifying Help, Changelog, Support, and Status under one clean tabbed experience.
- **Safe Markdown / Offline Doc Rendering (`SafeTextRenderer`):**
  `ui/packages/mfe-dashboards/src/SafeTextRenderer.tsx:1-279` already implements an XSS-safe markdown-to-React renderer (escaping HTML tags, blocking `javascript:` URLs via `isAllowedLinkHref`). Rather than duplicating a markdown renderer or introducing `marked`/`DOMPurify`, we can either promote `SafeTextRenderer` to `@hummingbird/design-system` (re-exporting from `mfe-dashboards` for backwards compatibility) OR render structured offline doc sections directly as typed React/i18n data structures (headings, paragraphs, code blocks, checklists, internal `#/...` links). Using structured typed doc objects (or `SafeTextRenderer`) guarantees zero `dangerouslySetInnerHTML` and zero external URLs.

### 2. Contextual Help Panels (`U15-02`)

`uiShellSlice.ts:55-63` currently defines:
```ts
export type HelpTopicId =
  | 'home'
  | 'hosts'
  | 'problems'
  | 'alerts'
  | 'logs'
  | 'topology'
  | 'connections'
  | 'admin';
```
Audit of `<PageHeader>` across all MFEs:
- **Wired (8 topics):** `OverviewView.tsx:284,377` (`'home'`), `HostInventoryView.tsx:1188` & `HostDetailView.tsx:456` (`'hosts'`), `IncidentListView.tsx:636` & `ProblemDetailView.tsx:938` (`'problems'`), `AlertRuleBuilderView.tsx:740` (`'alerts'`), `LogExplorerView.tsx:755` (`'logs'`), `TopologyView.tsx:527` (`'topology'`), `ConnectionsHubView.tsx:296` (`'connections'`), `AdminView.tsx:222` (`'admin'`).
- **Missing `onInContextHelpClick` (4 views):**
  1. `ui/packages/mfe-metrics/src/MetricsView.tsx:1153`
  2. `ui/packages/mfe-dashboards/src/DashboardsView.tsx:767, 1044`
  3. `ui/packages/mfe-dashboards/src/ReportsView.tsx:597`
  4. `ui/packages/mfe-service-health/src/ServiceHealthSlosView.tsx:114`
- **Deep-link gap:** `InContextHelpDrawer.tsx:201-211` currently navigates to `/help/guides` for every topic. Mapping `HelpTopicId` to a specific guide slug (`/help/guides?section=<slug>`) and scrolling/selecting that guide in `HelpPage.tsx` satisfies `U15-02` ("Every page links to its guide section").

### 3. Command Palette (`U15-03`) & Keyboard Shortcuts (`U15-04`)

- **CommandPalette (`ui/packages/design-system/src/primitives/CommandPalette.tsx:6-21`):**
  Uses native `<dialog>` (`showModal()`), handles `ArrowDown`, `ArrowUp`, `Enter`, `Escape`. Currently `AppShell.tsx:578-627` only populates `visibleNavItems`, `/help`, and 4 shell actions.
  To satisfy `U15-03`:
  - **Entities:** When `commandPaletteOpen` becomes `true` (and `token` is present, or `dataMode === 'demo'`), lazily fetch (with short stale/cache or `Promise.allSettled`) from existing RBAC-protected endpoints:
    - Hosts: `GET /api/v1/hosts` (`api/app/routers/hosts.py:659`) → navigate to `/servers/${host.host_id}`
    - Problems: `GET /api/v1/incidents` (`api/app/routers/alerts.py:1654`) → navigate to `/problems/${incident.id}`
    - Alert rules: `GET /api/v1/alerts/rules` (`api/app/routers/alerts.py:1253`) → navigate to `/alert-rules`
  - **Actions:** Add `"Create alert rule"` (navigates to `/alert-rules?action=create` or `/alert-rules`, role-gated to `operator`/`admin`), `"Add server"` (navigates to `/integrations`, role-gated to `operator`/`admin`), `"Keyboard shortcuts"` (opens `?` modal), `"System status"` (navigates to `/help/status`).
  - **Recent items:** Store last 5 selected `CommandItem` IDs/labels/routes in `localStorage` (`hummingbird.recentCommands.<tenantId>`) and show them at the top when `query` is empty.
  - **Keyboard hints:** `CommandItem` already has `shortcut?: string` (`CommandPalette.tsx:10`) and renders it (`CommandPalette.tsx:137-141`). Populate `shortcut` on nav items (e.g., `g h`, `g s`, `g p`, `g a`, `g m`, `g l`, `g d`) and add a footer hint bar (`↑↓ Navigate · ↵ Open · Esc Close`) in `CommandPalette.tsx`.
- **Keyboard Shortcuts (`U15-04`):**
  - In `AppShell.tsx:440-453`, add a `keydown` handler (skipping when `event.target` is `INPUT`, `TEXTAREA`, `SELECT`, or `isContentEditable`, and skipping when `Ctrl`/`Meta`/`Alt` is held):
    - `?` (`event.key === '?'`) → toggles `shortcutsModalOpen` (using `Modal` from `@hummingbird/design-system`).
    - `g` followed within `800ms` by:
      - `h` → `/home`
      - `s` → `/servers`
      - `p` → `/problems`
      - `a` → `/alert-rules`
      - `m` → `/metrics`
      - `l` → `/logs`
      - `d` → `/dashboards`
      - `o` → `/slos`
      - `?` → `/help`
    - Note: clear pending `g` chord timer on unmount or after `800ms` so it never interferes with normal typing.

### 4. Feedback & Support (`U15-06`) & Workspace Status (`U15-07`)

- **Support Bundle (`SUP-01`):**
  `api/app/routers/admin.py:1744-1785` (`POST /api/v1/admin/diagnostics/bundle`) is `require_role("admin")`, calls `_redact_value(raw_bundle)`, and writes an audit log entry (`admin.diagnostics.bundle`). `SettingsLicenseSection.tsx:21` already has `downloadDiagnosticsBundle` in `mfe-admin/src/adminApi.ts`.
  - In `HelpPage` Support tab:
    - **Feedback:** Local-first form (category: `Bug` / `UX` / `Feature` / `Docs`, message, optional current route) saved to `localStorage` (`hummingbird.feedback.<tenantId>`, capped at e.g. 50 entries) with "Export feedback (JSON)" download button. Zero external calls, zero Postgres migration required.
    - **Support & Version Info:** Shows `BRAND_CONFIG.name`, UI version (`0.2.0` from `ui/package.json:4`), active tenant, current route, and browser locale/timezone. If `role === 'admin'`, provides a direct "Download redacted support bundle" button calling `POST /api/v1/admin/diagnostics/bundle`; for non-admins, explains that workspace admins can generate the redacted bundle under Settings (`#/admin/settings`).
- **Workspace Status (`U15-07`):**
  - `api/app/routers/admin.py:1735` (`GET /api/v1/admin/system-health`) is `require_role("admin")`.
  - Add `GET /api/v1/workspace-status` (e.g., in `api/app/routers/overview.py` or a new `status.py` router) using `Depends(get_current_tenant)` (all authenticated workspace roles: `viewer`, `operator`, `auditor`, `admin`).
  - Reuse `_probe_system_health(auth.tenant_id, settings, store)` (or extract it to a shared helper `app/services/health_probe.py`) and return **sanitized** component statuses (`PostgreSQL`, `ClickHouse`, `Valkey`, `Ingestion Gateway`, `AI Engine`) with `status` (`healthy` | `degraded` | `unavailable`), `checked_at`, and `overall_status` — stripping internal hostnames/ports/paths.
  - **Honest truth rule:** Never hardcode `"healthy"` when a probe fails or is unreachable; return `"unavailable"` / `"n/a"` and render `ErrorPanel` if the API call itself fails. Never expose `/api/v1/workspace-status` without authentication (`F-10`).

### 5. Tooltips & Microcopy Review (`U15-08`)

- `Icon.tsx` (`ui/packages/design-system/src/primitives/Icon.tsx`) and `PageHeader.tsx:148-157` already use `aria-label` + `title` on icon-only buttons, and `AppShell.tsx:884-885, 938, 953, 1011-1012` sets `aria-label` on sidebar/header icon buttons.
- However, `AppShell.tsx:938` only sets `aria-label` when `railCollapsed` is true (fine because text is visible when expanded), while `AppShell.tsx:953` (`Open navigation menu`) lacks `title`, and `PageHeader.tsx:164-174` uses `<a href>` / `<button>` with visible text.
- We should audit all icon-only buttons across `ui/packages/*/src/**/*.tsx` (e.g., `dashboards`, `service-health`, `hosts`, `incidents`, `alerts`) to ensure every icon-only `<button>` has both `aria-label` and `title` (or a lightweight CSS-only/StyleX `Tooltip` wrapper in `@hummingbird/design-system`), and add a unit/E2E assertion verifying no icon-only button lacks an accessible name.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Modal & Drawer overlays | Custom portal/backdrop/Escape handlers | `Modal` & `Drawer` in `@hummingbird/design-system` (`Dialog.tsx`) | Native `<dialog>` top-layer, focus trapping, Escape handling already tested |
| Command Palette UI | New search modal | `CommandPalette` in `@hummingbird/design-system` (`CommandPalette.tsx`) | Already wired in `AppShell.tsx` with `Ctrl/Cmd+K` and keyboard navigation |
| Markdown/Doc XSS sanitization | `dangerouslySetInnerHTML` or external `marked`/`dompurify` | Structured typed React doc blocks or `SafeTextRenderer` (`mfe-dashboards/src/SafeTextRenderer.tsx`) | Zero external packages, zero XSS surface, air-gap safe |
| Diagnostics Bundle redaction | New backend bundle endpoint | `POST /api/v1/admin/diagnostics/bundle` (`admin.py:1744`) | Already implements recursive `_redact_value` + audit logging (`SUP-01`) |
| DB health probing | Duplicate psycopg/clickhouse/valkey checks | Shared `_probe_system_health` helper (`admin.py:1672`) | Single source of truth for real component checks |

---

## Common Pitfalls

### Pitfall 1: Breaking `NavigationAndI18n.test.tsx` (`<= 9` Viewer Nav Links)
- **What goes wrong:** Adding `/help`, `/status`, or `/changelog` to `NAV_ITEMS` in `AppShell.tsx:100-200` pushes viewer primary nav links over 9 and breaks `NavigationAndI18n.test.tsx:117`.
- **How to avoid:** Keep Help/Status/Support/Changelog in `HelpPage.tsx` tabs (`/help/*`) and footer/header `?` triggers, never in `NAV_ITEMS`.

### Pitfall 2: RBAC Matrix Test Failure (`test_rbac_matrix_api.py`)
- **What goes wrong:** `tests/api/pytest/test_rbac_matrix_api.py:29` (`test_no_endpoint_missing_auth_dependency`) fails if any new FastAPI route lacks an auth dependency (`get_current_tenant` / `require_permission` / `require_role`).
- **How to avoid:** Every new endpoint (e.g. `GET /api/v1/workspace-status`) MUST use `Depends(get_current_tenant)` or `Depends(require_permission(...))` and have explicit coverage in `test_rbac_matrix_api.py`.

### Pitfall 3: Air-Gap Violation (`U18-09`)
- **What goes wrong:** Including any `https://...` documentation link, feedback webhook, or external image in bundled docs or support links fails the air-gap UI test.
- **How to avoid:** All Help Center docs, SVGs, and changelog entries must be 100% local/offline; external `http(s)://` URLs must not be rendered or fetched.

### Pitfall 4: Keyboard Shortcuts Hijacking Input Fields
- **What goes wrong:** Pressing `g`, `h`, or `?` while typing in a PromQL query, log search, or feedback textarea triggers navigation or opens the `?` overlay.
- **How to avoid:** Always guard global `keydown` handlers by checking `target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)`.

---

## Environment Availability & Validation Architecture

### Test Framework
| Property | Value |
|---|---|
| UI Unit/Component | `vitest` (`^5.1.2`, `ui/package.json:45`), `jsdom`, `@testing-library/react` |
| UI Run Command | `npm test` (in `ui/`) or `npx vitest run packages/shell/src/__tests__/HelpPage.test.tsx` |
| Backend Unit/API | `pytest` (`api/pyproject.toml:7-9`) |
| E2E | `@playwright/test` (`^1.65.2`, `e2e/`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command |
|---|---|---|---|
| `U15-01`, `U15-05`, `U15-06`, `U15-07` | Offline Help Center (10 topics + search), Changelog, Feedback/Support, Workspace Status | Vitest | `npx vitest run packages/shell/src/__tests__/HelpPage.test.tsx` |
| `U15-02` | Contextual `?` drawer on all 12 MFE views + deep-link to guide section | Vitest | `npx vitest run packages/shell/src/__tests__/OnboardingAndTour.test.tsx` |
| `U15-03`, `U15-04`, `U15-08` | Command Palette entities/actions/recents, `?` overlay & `g-*` chords, icon-only ARIA/tooltips | Vitest | `npx vitest run packages/shell/src/__tests__/NavigationAndI18n.test.tsx` |
| `U15-07` (API) | `GET /api/v1/workspace-status` auth + sanitized component checks + RBAC matrix | Pytest | `pytest tests/api/pytest/test_rbac_matrix_api.py` |
| `U15-01..08` (E2E) | Full browser journey: `?` shortcuts, `Ctrl+K`, `/help/*`, `/help/status`, zero external URLs | Playwright | `npx playwright test e2e/help-u15.spec.ts` |

---

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---|---|---|
| V2 Authentication | No (uses existing session/token) | `get_current_tenant` |
| V4 Access Control | Yes | `GET /api/v1/workspace-status` requires authenticated tenant (`get_current_tenant`); `POST /api/v1/admin/diagnostics/bundle` remains `require_role("admin")` |
| V5 Input Validation | Yes | Feedback form & Help search sanitized; zero `dangerouslySetInnerHTML`; `SafeTextRenderer` / typed React nodes only |
| V6 Cryptography | No | — |

---

## Suggested Plan Breakdown (Waves & Files)

- **Plan 36-01 (Backend Workspace Status + Shared Health Probe):**
  - Extract `_probe_system_health` from `api/app/routers/admin.py:1672` into `api/app/services/health_probe.py`.
  - Add `GET /api/v1/workspace-status` (all authenticated workspace roles via `get_current_tenant`) returning sanitized component statuses + version info (`0.1.0`), plus `pytest` + `test_rbac_matrix_api.py` coverage.
- **Plan 36-02 (Offline Help Center, Changelog, Support & Workspace Status UI):**
  - Create `ui/packages/shell/src/data/helpDocs.ts` (10 searchable offline doc topics + versioned changelog).
  - Expand `ui/packages/shell/src/layout/HelpPage.tsx`, `AppRouter.tsx`, `en.json` with `guides` (full 10-topic offline docs + search), `changelog`, `support` (local feedback + JSON export + role-aware `SUP-01` bundle), and `status` (`/help/status` & `/status` calling `GET /api/v1/workspace-status`).
- **Plan 36-03 (Contextual Help Deep-Links, Command Palette Entities/Recents & Keyboard Shortcuts):**
  - Expand `HelpTopicId` (`uiShellSlice.ts`) with `'metrics' | 'dashboards' | 'reports' | 'slos'`, wire `onInContextHelpClick` in `MetricsView`, `DashboardsView`, `ReportsView`, `ServiceHealthSlosView`, and deep-link `InContextHelpDrawer.tsx` to `/help/guides?section=<slug>`.
  - Enhance `CommandPalette.tsx` + `AppShell.tsx` with live/cached hosts, problems, alert rules, quick actions, recent items (`localStorage`), keyboard hints, `?` Shortcuts Modal, and `g-*` navigation chords.
- **Plan 36-04 (Tooltips/Microcopy Audit + Unit & Playwright E2E Verification):**
  - Audit and fix any icon-only buttons missing `aria-label` or `title` across `design-system`, `shell`, and MFEs.
  - Add/update Vitest tests (`HelpPage.test.tsx`, `OnboardingAndTour.test.tsx`, `NavigationAndI18n.test.tsx`) and `e2e/help-u15.spec.ts` (including air-gap zero-external-URL assertion).

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified `ui/package.json` and `api/pyproject.toml`; zero new packages needed.
- Architecture: HIGH — all existing primitives (`HelpPage`, `InContextHelpDrawer`, `CommandPalette`, `PageHeader`, `_probe_system_health`) read directly on disk.
- Pitfalls: HIGH — verified `<= 9` nav link test, RBAC matrix test, and air-gap constraints.

**Research date:** 2026-12-13  
**Valid until:** 2027-01-12
