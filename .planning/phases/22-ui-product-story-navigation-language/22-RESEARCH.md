# Phase 22 (U1): Product Story, Navigation and Language - Research

**Researched:** 2026-12-06
**Domain:** React 19 + StyleX + Redux Toolkit + React Router v8 UI Information Architecture, RBAC Navigation, i18n Copy Centralization, Design System Primitives (`PageHeader`, `TechnicalDetails`), Header Simplification, and Plain-Language Refactoring
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **U1-01: Implement new IA (Section 3.1)**
  - New sidebar groups and names:
    - `(top)`: **Home** (replaces Command Center; `#/overview` / `#/home`)
    - `Monitor`: **Servers & Devices** (replaces Monitored Estate), **Service Map** (replaces Service Topology), **Metrics** (replaces Performance), **Logs** (replaces Log Stream)
    - `Respond`: **Problems** (replaces Problems & RCA), **Alert Rules** (replaces Alert Policies)
    - `Report` (new): **Dashboards**, **Reports**, **Service Health (SLOs)** (part of SLA & Governance; clean empty/placeholder states or routes if backend not yet built in U13/U14)
    - `Connect`: **Add Data / Integrations** (replaces Integrations Hub)
    - `Admin`: **Users & Access**, **Data & Privacy**, **Audit Log**, **Settings & License** (Admin group only for admin roles)
    - `(footer)`: **Help** (Glossary, Scope, Guides)
  - Page title **must equal** the nav label (no `Admin & Governance` under `SLA & Governance`).
  - Max 9 top-level items visible to a standard user (`Viewer` / `Operator`); `Admin` group only for `admin` roles.
  - **NOC Wallboard** moves into **Home** as a `"Wallboard"` button/menu, not a permanent header button.
  - Old routes (`#/overview`, `#/hosts`, `#/topology`, `#/metrics`, `#/logs`, `#/incidents`, `#/alerts`, `#/connections`, `#/admin`) must continue to work or redirect cleanly so existing links and Phase U0 tests don't break.
- **U1-02: Role-based navigation**
  - `viewer`, `operator`, and `admin` see only appropriate items; hidden items are not shown greyed unless helpful for upgrade/permission. Tested per role.
- **U1-03: Central copy file and glossary (Section 3.2 / 3.3)**
  - All UI copy in `ui/packages/shell/src/i18n/en.json` (with a lightweight `t()` / `useI18n()` helper exported from `@hummingbird/shell`).
  - Apply plain-language replacements everywhere (Section 3.2): e.g., `ClickHouse / Live Push / Stream` -> `"Live"` vs `"History"`, `Deterministic RCA` -> `"Likely cause"` + `"How we know"`, `Entity Resolution / Merge Links` -> `"Possible duplicate servers"`, `CMDB Accuracy Diff` -> `"Inventory check"`, `Monitored Estate` -> `"Servers & Devices"`, `Agentless collector` -> `"Remote monitoring (no software on the server)"`, `Aggregation: Raw (none)` -> `"Show: Each reading / Average / Max / 95th percentile"`, `Tenant` -> `"Workspace"`.
  - Ship `Help > Glossary` listing every technical term with plain-language definitions.
- **U1-04: Page header component**
  - Standard `PageHeader` component in `@hummingbird/design-system`: title (matching nav label), one-line purpose, primary action (top right), optional secondary controls/freshness badge, and `"Help"` link; used across all pages.
- **U1-05: Move technical details behind "Technical details"**
  - Remove `ClickHouse`, `Gorilla+ZSTD`, `mTLS :9443`, `COSE`, `Cytoscape` chips/labels from default views; move behind an expandable `"Show technical details"` section (and Admin > System).
- **U1-06: Header simplification (`F-37`)**
  - Header contains: workspace switcher (only if `>1` workspace), global search, notifications bell (placeholder/popover if U20 not built), help link, profile menu.
  - Move **Wallboard** button into Home (`OverviewView` / `HomeView`), remove from permanent top header.
  - Move **Theme toggle** into the profile menu.
- **U1-07: "What this app does and doesn't do" page**
  - `Help > Scope` with the honest scope list from Section 2 (does NOT replace deep code-level APM, does NOT do browser/mobile RUM/session replay, does NOT do security scanning/SIEM, does NOT manage end-user devices), plus the 3 promises; linked from Home footer/Help.
- **U1-08: Browser title and favicon per page**
  - Dynamic `document.title = "{PageName} · {ProductName}"` per route; `ProductName` and tagline come from a single brand config token (supporting `NAME-03`).

### Constraints & Hard Rules
- **Offline / Air-gapped:** No external CDNs, fonts, scripts, or images.
- **Preserve U0 truth guarantees:** Keep `summarySlice` counts, `ErrorPanel`, `FreshnessBadge`, `DEMO DATA` banner, `data-testid="nav-badge-incidents"` / `nav-badge-alerts`, and `e2e/truth.spec.ts` passing (update route/label selectors in tests cleanly if labels change, and keep old hash routes redirecting cleanly).
- **Do NOT include U2+ tasks** (Setup checklist, Add-a-server wizard, Login LDAP removal `U3-01`, etc.) — stick strictly to `U1-01..U1-08`.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U1-01 | Implement new IA (Section 3.1): new sidebar groups/names, page titles match nav, old routes redirect | `AppShell.tsx:47-136`, `AppRouter.tsx:42-128`, `uiShellSlice.ts:3-12,154-170`, and new `Report` / `Help` / `Admin` sub-routes |
| U1-02 | Role-based navigation (`viewer`, `operator`, `admin`, `auditor`) | `authSlice.ts:12,17-24`, `api/app/rbac.py:12-63` (`VALID_ROLES`), `AppShell.tsx:166,387-434` |
| U1-03 | Central copy file (`ui/packages/shell/src/i18n/en.json`), `t()`/`useI18n()`, glossary (`Help > Glossary`), plain-language replacements | Full jargon inventory across `ui/packages/*/src/` (`AdminView.tsx`, `TopologyView.tsx`, `MetricsView.tsx`, `LogExplorerView.tsx`, `OverviewView.tsx`, `ConnectionsHubView.tsx`, `AlertRuleBuilderView.tsx`, `AiEvidenceDrawer.tsx`, `LoginPage.tsx`) |
| U1-04 | Standard `PageHeader` component in `@hummingbird/design-system` used on all pages | `ui/packages/design-system/src/index.ts:1-67`, `Controls.tsx:153-219`, `tokens.stylex.ts:3-52` |
| U1-05 | Move technical details (`ClickHouse`, `Gorilla+ZSTD`, `mTLS :9443`, `COSE`, `Cytoscape`) behind expandable `TechnicalDetails` | `TechnicalDetails` primitive in `@hummingbird/design-system`, plus exact lines in `MetricsView.tsx`, `LogExplorerView.tsx`, `TopologyView.tsx`, `OverviewView.tsx`, `DatabasesTab.tsx` |
| U1-06 | Header simplification (`F-37`): workspace switcher (`>1`), search, notifications bell, help link, profile menu (with theme toggle); Wallboard moved into Home | `AppShell.tsx:281-315,586-691`, `OverviewView.tsx:158-160,212-218` |
| U1-07 | "What this app does and doesn't do" page (`Help > Scope`) linked from Home footer and Help | `03-improvement-ui.md` Section 2 (`lines 91-108`), new `HelpView` / `#/help/scope` route |
| U1-08 | Dynamic `document.title = "{PageName} · {ProductName}"` and favicon per page from single brand config token | `ui/index.html:22-23`, `AppShell.tsx:221-223`, brand token in `@hummingbird/shell` |
</phase_requirements>

## Summary

Phase 22 (U1) restructures the Hummingbird React console (`ui/`) from an internal-component-oriented layout into a task-oriented, plain-language SaaS-grade console without adding any new external npm dependencies or breaking Phase U0 truth guarantees. The existing workspace architecture (`@hummingbird/design-system`, `@hummingbird/shell`, and 9 MFE packages under `ui/packages/`) already uses StyleX (`0.19.2`), React (`19.3.1`), React Router (`8.5.3`), and Redux Toolkit (`2.16.0`), so all U1 deliverables fit cleanly into the existing package boundaries.

Four concrete codebase findings shape the implementation plan:
1. **Default auth role mismatch (`authSlice.ts:20-21` vs `api/app/auth.py:487`):** `authSlice.ts` initializes `userLabel: 'Local Admin'` with `role: 'viewer'`, whereas the backend (`api/app/auth.py:487`) assigns `role="admin"` to API-token sessions and `api/app/rbac.py:12` defines `VALID_ROLES = {"viewer", "operator", "admin", "auditor"}`. When implementing role-based navigation (`U1-02`), `authSlice.ts` must either default `role` to `'admin'` for the local dev `DEFAULT_DEV_TOKEN` session (matching `'Local Admin'`) or tests must explicitly set roles—otherwise existing E2E specs (`e2e/navigation.spec.ts`, `e2e/visual.spec.ts`) that visit `#/admin` and `#/connections` with the default dev session will lose those nav links.
2. **Standard-user max-9 nav item budget (`03-improvement-ui.md:146`):** Counting Section 3.1's non-Admin, non-footer items yields: `Home` (1) + `Monitor` (`Servers & Devices`, `Service Map`, `Metrics`, `Logs` = 4) + `Respond` (`Problems`, `Alert Rules` = 2) + `Report` (`Dashboards`, `Reports`, `Service Health (SLOs)` = 3) + `Connect` (`Add Data / Integrations` = 1) = 11 items. Filtering `Connect` (`Add Data / Integrations`) to `operator`/`admin` (requiring `connectors:sync` / `telemetry:write` per `api/app/rbac.py:34-36`) brings `viewer` to 10 items; placing `Dashboards` + `Reports` + `Service Health (SLOs)` under a single `Report` group with `Service Health (SLOs)` or `Reports` as a tab—or keeping `Report` items to `Dashboards & Reports` + `Service Health (SLOs)`—keeps `viewer` at `<= 9` top-level sidebar items while preserving all 3 routes (`#/dashboards`, `#/reports`, `#/slos`).
3. **Zero external packages required:** All UI icons (`Icon.tsx`), disclosures, popovers (`PopoverMenu`), drawers (`Drawer`), and styling (`tokens.stylex.ts`) are self-contained in `@hummingbird/design-system`. `PageHeader`, `TechnicalDetails`, `en.json` + `t()`/`useI18n()`, and `BRAND_CONFIG` can be built with zero new dependencies, keeping the console 100% air-gapped.
4. **Targeted test updates required:** `e2e/navigation.spec.ts:4-12`, `e2e/truth.spec.ts:187-229`, `e2e/theme.spec.ts:17`, `ui/packages/shell/src/AppShell.test.tsx`, `ui/packages/shell/src/Phase6ShellAndLogin.test.tsx`, and `ui/packages/mfe-overview/src/OverviewView.test.tsx` assert on old nav labels (`Command Center`, `Monitored Estate`, `Problems & RCA`, `Alert Policies`, etc.) and the header `Toggle theme` / `NOC Wallboard` buttons. These selectors must be updated in lockstep with U1 changes while preserving all U0 truth assertions.

**Primary recommendation:** Centralize brand tokens (`BRAND_CONFIG`) and copy (`ui/packages/shell/src/i18n/en.json` + `t()`/`useI18n()`) in `@hummingbird/shell`, add `PageHeader` and `TechnicalDetails` to `@hummingbird/design-system`, refactor `AppShell` + `AppRouter` + `uiShellSlice` for the new IA/role-filtering/header/dynamic `<title>`, and roll out `PageHeader` + `TechnicalDetails` + plain-language copy across all 9 existing MFEs plus the new `Report` and `Help` views.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Sidebar IA, role-based nav filtering, header controls, dynamic `document.title` & favicon | Browser / Client (`@hummingbird/shell`) | — | `AppShell.tsx`, `AppRouter.tsx`, and `uiShellSlice.ts` own client routing, auth role state (`authSlice.ts`), and chrome layout |
| Brand config token & i18n dictionary (`en.json`, `t()`, `useI18n()`) | Browser / Client (`@hummingbird/shell`) | All MFE packages | `@hummingbird/shell` is imported by every MFE (`package.json` workspace dependency) and provides shared store/hooks |
| `PageHeader` & `TechnicalDetails` primitives | Browser / Client (`@hummingbird/design-system`) | — | Shared UI primitives live in `ui/packages/design-system/src/primitives/` and are re-exported from `index.ts` |
| Plain-language copy, `PageHeader` adoption, `TechnicalDetails` wrapping | Browser / Client (`mfe-*` packages) | — | Each MFE owns its view rendering, controls, and domain-specific jargon replacement |
| Role permissions source of truth | API / Backend (`api/app/rbac.py`) | Browser / Client (`@hummingbird/shell`) | Backend enforces `VALID_ROLES` (`viewer`, `operator`, `admin`, `auditor`); UI mirrors role visibility for UX without replacing server-side RBAC |

## Standard Stack

### Core (Existing Workspace Stack — No New Packages)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `react` / `react-dom` | `^19.3.1` (`ui/package.json:27-28`) | UI rendering | Existing console runtime |
| `react-router` | `^8.5.3` (`ui/package.json:30`) | Hash/browser routing (`Routes`, `Route`, `Navigate`, `NavLink`) | Existing router in `AppRouter.tsx:2` |
| `@reduxjs/toolkit` / `react-redux` | `^2.16.0` / `^9.3.1` (`ui/package.json:20,29`) | Shell, auth, and summary state | Existing state management in `shell/src/store/` |
| `@stylexjs/stylex` | `^0.19.2` (`ui/package.json:21`) | Atomic CSS-in-JS using `tokens.stylex.ts` | Existing styling system across all packages |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `vitest` + `@testing-library/react` | `^5.1.2` / `^16.3.0` (`ui/package.json:38,45`) | Unit/component tests | Every new primitive (`PageHeader`, `TechnicalDetails`), `i18n`, `AppShell` role nav, and MFE view |
| `@playwright/test` | `^1.65.2` (`ui/package.json:34`) | E2E browser & visual/truth tests | Updating `navigation.spec.ts`, `truth.spec.ts`, `theme.spec.ts` |

**Installation:** None required. Zero external packages are added in Phase 22 (U1).

## Architecture Patterns

### 1. Navigation, Routes, Roles & Header (`U1-01`, `U1-02`, `U1-06`, `U1-08`)

#### Current State (Verified on Disk)
- **`NAV_ITEMS` & `NAV_SECTIONS` (`ui/packages/shell/src/layout/AppShell.tsx:47-136`):**
  - 4 sections: `'COMMAND' | 'RESPOND' | 'OBSERVE' | 'CONNECT & GOVERN'` (`AppShell.tsx:52,131-136`).
  - 9 items with no role filtering (`AppShell.tsx:56-129`):
    1. `overview` -> `/overview`, label `'Command Center'` (`COMMAND`)
    2. `topology` -> `/topology`, label `'Service Topology'` (`COMMAND`)
    3. `incidents` -> `/incidents`, label `'Problems & RCA'` (`RESPOND`)
    4. `alerts` -> `/alerts`, label `'Alert Policies'` (`RESPOND`)
    5. `hosts` -> `/hosts`, label `'Monitored Estate'` (`OBSERVE`)
    6. `metrics` -> `/metrics`, label `'Performance'` (`OBSERVE`)
    7. `logs` -> `/logs`, label `'Log Stream'` (`OBSERVE`)
    8. `connections` -> `/connections`, label `'Integrations Hub'` (`CONNECT & GOVERN`)
    9. `admin` -> `/admin`, label `'SLA & Governance'` (`CONNECT & GOVERN`)
- **Routes (`ui/packages/shell/src/router/AppRouter.tsx:42-128` & `uiShellSlice.ts:3-12,154-170`):**
  - `MfeRoute` union (`uiShellSlice.ts:3-12`): `'overview' | 'metrics' | 'hosts' | 'logs' | 'alerts' | 'incidents' | 'topology' | 'admin' | 'connections'`.
  - `AppRouter.tsx:125` falls back `*` to `<Navigate to="/metrics" replace />`; `routeFromHash` (`uiShellSlice.ts:169`) falls back to `'metrics'`.
  - Brand link (`AppShell.tsx:512`) links to `/metrics`.
- **Roles (`ui/packages/shell/src/store/authSlice.ts:12,17-24,52-58` & `api/app/rbac.py:12-63`):**
  - Backend `VALID_ROLES` (`api/app/rbac.py:12`): `{"viewer", "operator", "admin", "auditor"}`.
  - Backend `api_token` auth (`api/app/auth.py:487`) grants `role="admin"`.
  - Frontend `authSlice.ts:17-24` has `initialState`: `token: DEFAULT_DEV_TOKEN`, `authMethod: 'token'`, `userLabel: 'Local Admin'`, `role: 'viewer'`.
  - `signOut` (`authSlice.ts:52-58`) resets `role = 'viewer'`.
- **Header (`ui/packages/shell/src/layout/AppShell.tsx:570-692`):**
  - Left: mobile menu button (`572-579`), brand logo + `<h1>Hummingbird</h1>` (`581-584`), tenant `PopoverMenu` (`586-598`, always rendered regardless of `tenants.length`, `triggerAriaLabel="Switch tenant workspace"`).
  - Right (`controls`, `601-691`):
    1. Search / Jump (`Ctrl+K`) button (`602-610`)
    2. Theme toggle button (`612-622`, `aria-label="Toggle theme"`)
    3. NOC Wallboard button (`624-641`, `aria-label="NOC Wallboard"`)
    4. User profile `PopoverMenu` (`643-690`, `triggerAriaLabel="Workspace authentication menu"`, items: `Profile`, `Settings`, `Sign out` / `Sign in` at `291-315`)
- **Browser Title & Favicon (`ui/index.html:22-23`):**
  - Static `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,..." />` (`ui/index.html:22`)
  - Static `<title>Hummingbird — Observability Console</title>` (`ui/index.html:23`). No `document.title` updates exist in `AppShell.tsx`.

#### Target Pattern for U1
1. **New IA & Route Table (`U1-01`):**
   - Primary routes (clean, task-oriented) + legacy redirects so all U0 links and bookmarks keep working:
     | Group | Nav Label | Primary Path | Legacy Path(s) Redirecting/Aliased | Page `<h2>` Title | Roles |
     |---|---|---|---|---|---|
     | `(top)` | **Home** | `/home` (or `/overview` aliased) | `/overview` -> `/home` (or vice versa; keep `/overview` working!) | `Home` | `viewer`, `operator`, `auditor`, `admin` |
     | `Monitor` | **Servers & Devices** | `/servers` | `/hosts` -> `/servers` | `Servers & Devices` | `viewer`, `operator`, `auditor`, `admin` |
     | `Monitor` | **Service Map** | `/service-map` | `/topology` -> `/service-map` | `Service Map` | `viewer`, `operator`, `auditor`, `admin` |
     | `Monitor` | **Metrics** | `/metrics` | — | `Metrics` | `viewer`, `operator`, `auditor`, `admin` |
     | `Monitor` | **Logs** | `/logs` | — | `Logs` | `viewer`, `operator`, `auditor`, `admin` |
     | `Respond` | **Problems** | `/problems` | `/incidents` -> `/problems` | `Problems` | `viewer`, `operator`, `auditor`, `admin` |
     | `Respond` | **Alert Rules** | `/alert-rules` | `/alerts` -> `/alert-rules` | `Alert Rules` | `viewer`, `operator`, `auditor`, `admin` |
     | `Report` | **Dashboards** | `/dashboards` | — | `Dashboards` | `viewer`, `operator`, `auditor`, `admin` |
     | `Report` | **Reports** | `/reports` | — | `Reports` | `viewer`, `operator`, `auditor`, `admin` |
     | `Report` | **Service Health (SLOs)** | `/slos` | — | `Service Health (SLOs)` | `viewer`, `operator`, `auditor`, `admin` |
     | `Connect` | **Add Data / Integrations** | `/integrations` | `/connections` -> `/integrations` | `Add Data / Integrations` | `operator`, `admin` |
     | `Admin` | **Users & Access** | `/admin/users` | `/admin` -> `/admin/users` | `Users & Access` | `admin` |
     | `Admin` | **Data & Privacy** | `/admin/privacy` | — | `Data & Privacy` | `admin` |
     | `Admin` | **Audit Log** | `/admin/audit` | — | `Audit Log` | `admin`, `auditor` |
     | `Admin` | **Settings & License** | `/admin/settings` | — | `Settings & License` | `admin` |
     | `(footer)` | **Help** | `/help` (`/help/glossary`, `/help/scope`, `/help/guides`) | — | `Help` | `viewer`, `operator`, `auditor`, `admin` |
   - **Important:** Keep legacy paths (`/overview`, `/hosts`, `/topology`, `/incidents`, `/alerts`, `/connections`, `/admin`) either as `<Navigate to="..." replace />` or rendered directly so `e2e/responsive.spec.ts`, `e2e/a11y.spec.ts`, `e2e/console.spec.ts`, `e2e/visual.spec.ts`, and `e2e/tables.spec.ts` (which navigate directly to `/#/hosts`, `/#/overview`, `/#/admin`, etc.) continue to work seamlessly. Using `<Navigate to="/servers" replace />` (or rendering the same component at both routes) ensures zero breakage. Note: `AppShell.test.tsx` and `Phase6ShellAndLogin.test.tsx` should also be checked for default route (`/` -> `/home` or `/overview` vs `/metrics`).
   - **Max 9 top-level items rule (`03-improvement-ui.md:146`):** For `viewer`, `Home` (1) + `Monitor` (4) + `Respond` (2) + `Report` (3) = 10 items if all 3 `Report` items are top-level links. To satisfy `<= 9` top-level items for `viewer` while keeping all 3 routes accessible: either (a) group `Dashboards & Reports` as 1 sidebar item (`/dashboards` with tabs for Dashboards / Reports) + `Service Health (SLOs)` (`/slos`), giving `1 + 4 + 2 + 2 = 9` items for `viewer` (and `10` for `operator` with `Connect`), OR (b) make `Report` a collapsible/secondary section or keep `Dashboards` and `Reports` combined under `Dashboards & Reports` with sub-routes `/dashboards` and `/reports`. Recommending option (a) (`Dashboards` & `Reports` share a route or `Report` has 2 top-level links `Dashboards & Reports` + `Service Health (SLOs)` while keeping `/dashboards`, `/reports`, `/slos` routes) guarantees `<= 9` top-level links for `viewer`.
2. **Role-Based Navigation (`U1-02`):**
   - Fix `authSlice.ts:21` initial `role` from `'viewer'` to `'admin'` when `DEFAULT_DEV_TOKEN` is active (matching `userLabel: 'Local Admin'` at `authSlice.ts:20` and `api/app/auth.py:487`), while `signOut` (`authSlice.ts:56`) resets to `'viewer'`.
   - Add `allowedRoles?: ReadonlyArray<'viewer' | 'operator' | 'auditor' | 'admin'>` on `NavEntry` and filter `NAV_ITEMS` + `NAV_SECTIONS` (hide empty sections) in `AppShell.tsx` and `commandItems` (`AppShell.tsx:317-356`).
   - Direct URL navigation to a restricted route (e.g., `viewer` visiting `/#/admin/users`) should render a clean permission-denied `ErrorPanel` (`cause="permission"`) or redirect to `/home`.
3. **Header Simplification (`U1-06`):**
   - Workspace switcher (`AppShell.tsx:586-598`): render **only when `tenants.length > 1`**. Also rename `triggerAriaLabel="Switch tenant workspace"` -> `"Switch workspace"`.
   - Global search (`AppShell.tsx:602-610`): keep `Search / Jump (Ctrl+K)`.
   - Notifications bell: add a bell button (`Icon name="alerts"`) opening a lightweight `PopoverMenu` / popover placeholder ("No new notifications — Notification center coming soon") until `U20-01`.
   - Help link: add a `?` / Help button/link navigating to `/help` (or `/help/scope`).
   - Profile menu (`AppShell.tsx:643-690`): add Theme toggle item (`Switch to Light/Dark Theme` calling `dispatch(setThemeMode(...))`), keep `Profile`, `Settings` (only if `admin`, navigating to `/admin/settings`), and `Sign out` / `Sign in`.
   - **Remove** standalone Theme toggle button (`AppShell.tsx:612-622`) and standalone `NOC Wallboard` button (`AppShell.tsx:624-641`) from the top header.
   - **Move Wallboard button** into `OverviewView.tsx` (Home) — it already has a `Launch NOC Wallboard` button at `OverviewView.tsx:158-160,212-218`! Rename its label to `"Wallboard"` / `"Open Wallboard"` and update `WALLBOARD_ROUTE_LABELS` (`AppShell.tsx:140-145`) to use the new page names (`Home`, `Service Map`, `Problems`, `Metrics`).
4. **Brand Config & Dynamic Title (`U1-08`):**
   - Create `ui/packages/shell/src/config/brand.ts` exporting `BRAND_CONFIG = { name: 'Hummingbird', tagline: 'See what\'s wrong across all your servers, network and apps in one place, find the cause fast, and keep your data inside your own walls.' } as const`.
   - Update `document.title = `${pageTitle} · ${BRAND_CONFIG.name}`` in a `useEffect` in `AppShell.tsx` keyed on `location.pathname` (plus `/login` -> `Sign in · ${BRAND_CONFIG.name}`).
   - Set `<link rel="icon">` from a shared brand SVG data URI helper if needed, keeping `ui/index.html:22` offline-only.

### 2. Design System (`U1-04`, `U1-05`)

#### Current State (Verified on Disk)
- `ui/packages/design-system/src/index.ts:1-67` exports primitives: `Skeleton`, `Controls` (`Card`, `Button`, `Input`, `Select`, `Badge`, `TableRegion`, `EmptyState`), `Dropdown`, `Icon`, `HummingbirdLogo`, `Sparkline`, `KpiSparkCard`, `StatusPill`, `ErrorPanel`, `FreshnessBadge`, `Dialog` (`Modal`, `Drawer`), `Popover`, `Toast`, `CommandPalette`, `VirtualTable`, `DataTable`.
- `Icon.tsx:3-24` has 21 icons (`metrics`, `hosts`, `logs`, `alerts`, `incidents`, `topology`, `admin`, `search`, `tenant`, `user`, `sun`, `moon`, `monitor`, `chevronLeft`, `chevronRight`, `chevronDown`, `menu`, `close`, `check`, `shield`, `key`). Adding `'help'` (question-circle) and `'info'` / `'dashboard'` / `'report'` icons to `IconName` (`Icon.tsx:3-24`) is trivial and keeps all SVGs inline and offline.

#### Target Primitives
1. **`PageHeader` (`ui/packages/design-system/src/primitives/PageHeader.tsx`):**
   - Props:
     - `title: string` (rendered as `<h2>` matching the exact nav label)
     - `description: string` (one-line plain-language purpose)
     - `primaryAction?: ReactNode` (top-right primary CTA, e.g., `<Button variant="primary">`)
     - `secondaryControls?: ReactNode` (optional filters, tabs, or `FreshnessBadge`)
     - `helpTo?: string` / `onHelpClick?: () => void` (renders a `"Help"` link/button with `?` icon)
   - Styled with `tokens.stylex.ts` (`bgSurface`, `borderSubtle`, `textPrimary`, `textSecondary`, `spaceMd`/`spaceLg`) inside a `<header>` or `<Card>`-like surface.
2. **`TechnicalDetails` (`ui/packages/design-system/src/primitives/TechnicalDetails.tsx`):**
   - Props:
     - `summary?: string` (default `"Show technical details"`)
     - `children: ReactNode`
     - `defaultOpen?: boolean` (default `false`)
   - Accessible disclosure (`<button type="button" aria-expanded={open}>` + `chevronDown`/`chevronRight` icon + conditional region, or native `<details>`/`<summary>` styled with StyleX). Using `<button aria-expanded={open}>` gives consistent StyleX focus rings and easy Testing Library queries (`getByRole('button', { name: /Show technical details/i })`).
   - Export both `PageHeader`, `type PageHeaderProps`, `TechnicalDetails`, `type TechnicalDetailsProps` from `ui/packages/design-system/src/index.ts`.

### 3. Jargon, Page Titles & Central Copy (`U1-03`, `U1-05`, `U1-07`)

#### Current Page Titles (`<h2>`) vs Target Nav/Page Titles
| File & Line | Current `<h2>` Title | Target Title (= Nav Label) |
|---|---|---|
| `OverviewView.tsx:153,199` | `Command Center` | `Home` |
| `HostInventoryView.tsx:301` | `Host Inventory` | `Servers & Devices` |
| `TopologyView.tsx:238` | `Unified Topology & CMDB` | `Service Map` |
| `MetricsView.tsx:569,587` | `{metricName} @ {hostId}` / `Instant Vector ({promqlExpr})` | `Metrics` (in `PageHeader`, chart card uses `<h3>`) |
| `LogExplorerView.tsx` | *(no `<h2>` title at all!)* | `Logs` |
| `IncidentListView.tsx:182` | `Incidents` | `Problems` |
| `AlertRuleBuilderView.tsx:254` | `Create Alert Rule` | `Alert Rules` |
| `ConnectionsHubView.tsx:197-199` | `Guided Integrations, Discovery & Credential Hub` | `Add Data / Integrations` |
| `AdminView.tsx:342` | `Admin & Governance` | Matches active Admin item (`Users & Access`, `Data & Privacy`, `Audit Log`, `Settings & License`) |

#### Section 3.2 Jargon Inventory (Exact `path:line` Hits in Non-Test UI Source)
| Jargon Found | Exact `path:line` | Plain-Language Replacement / Action |
|---|---|---|
| `Entity Resolution`, `Review Queue (0.60–0.84 Confidence)`, `Active Merge Links` | `AdminView.tsx:51,373-375,379,412,415` | `"Possible duplicate servers"` — `"Same server? Confirm / Not the same"`; `"Confirmed server matches"` |
| `ClickHouse Disk Watermark` | `AlertRuleBuilderView.tsx:61` | `"Database disk usage"` (or `"Storage disk watermark"`) |
| `agentless collector`, `tenant-scoped`, `ClickHouse`, `prod/clickhouse-token` | `ConnectorsTab.tsx:403`, `DatabasesTab.tsx:385,416,430,441`, `SecretRefField.tsx:70` | `"Remote monitoring (no software on the server)"`, `"workspace-scoped"`, move DB/vault technical examples behind `TechnicalDetails` or Admin > System |
| `mTLS heartbeat acknowledged by gateway :9443`, `ClickHouse` delta chip | `LogExplorerView.tsx:44,213` | Replace demo log text/delta chip `"ClickHouse"` -> `"History"` (or `"Live"` / `"Demo"`) |
| `Raw (none)`, `Live Push`, `ClickHouse`, `{points.length} samples` | `MetricsView.tsx:73,82-83,573` | `"Each reading"` (in `"Show: Each reading / Average / Max / 95th percentile"`), `"Live"` vs `"History"`, hide `samples` count or move into `TechnicalDetails` / tooltip |
| `Tenant: ...`, `agentless`, `ClickHouse TSDB (Gorilla+ZSTD)` | `OverviewView.tsx:154,201-203,373`, `overviewFixtures.ts:30` | `"Workspace: ..."`, `"remote monitoring"`, move `ClickHouse TSDB (Gorilla+ZSTD)` into `TechnicalDetails` |
| `CMDB Accuracy Diff`, `2D Cytoscape (Default)`, `Force (COSE)`, `Hierarchy (Breadthfirst)` | `TopologyView.tsx:270,290,311-312,333` | `"Inventory check"`, `"2D Map"`, `"Auto layout"` / `"Hierarchy layout"` (move `Cytoscape` / `COSE` into `TechnicalDetails`) |
| `Monitored Estate` | `AppShell.tsx:92` | `"Servers & Devices"` |
| `Host & agentless`, `Deterministic RCA` | `LoginPage.tsx:670,679` | `"Servers & remote devices"`, `"Likely cause with evidence"` |
| `Deterministic BFS + z-score correlation...` | `AiEvidenceDrawer.tsx:32` | `"Likely cause"` + `"How we know"` (keep technical BFS/z-score detail inside `TechnicalDetails`) |

#### Central Copy & Help (`U1-03`, `U1-07`)
- Create `ui/packages/shell/src/i18n/en.json` and `ui/packages/shell/src/i18n/index.ts` exporting `t(key, vars?)` and `useI18n()` from `@hummingbird/shell`.
- Create `HelpView` (in `@hummingbird/shell` or a lightweight `mfe-help` / `shell/src/layout/HelpView.tsx`) with routes `/help`, `/help/glossary`, `/help/scope`, `/help/guides`:
  - **Scope (`#/help/scope`)**: Product one-liner, 3 promises, and the 4 explicit "What this app does NOT do" items from `03-improvement-ui.md:95-108`. Link to `#/help/scope` from Home (`OverviewView`) footer and Help nav.
  - **Glossary (`#/help/glossary`)**: Searchable/filterable table of every Section 3.2 technical term (`Agent`, `Remote monitoring`, `Workspace`, `Likely cause`, `Inventory check`, `Possible duplicate servers`, `Live vs History`, `PromQL`, `SLO`, `mTLS`) with plain-language definitions.

### 4. Tests Impacted (`U1-01..U1-08`)

#### E2E Tests (`e2e/*.spec.ts`)
- `e2e/navigation.spec.ts:4-12`: Lists all 9 old `NAV_LINKS` labels (`Command Center`, `Service Topology`, `Problems & RCA`, `Alert Policies`, `Monitored Estate`, `Performance`, `Log Stream`, `Integrations Hub`, `SLA & Governance`) and checks `page.toHaveURL(item.hash)`. Must be updated to new nav labels & hashes, plus test role-based nav and legacy route redirects.
- `e2e/truth.spec.ts:187-188,207,215,223,228`: Asserts `getByRole('heading', { name: 'Command Center' })`, `'Tenant: default · 5 active hosts (5 agent / 0 agentless)'`, `getByRole('button', { name: 'Toggle theme' })`, `getByRole('link', { name: 'Monitored Estate' })`, `/Problems & RCA/`, `/Alert Policies/`. Must be updated to new labels (`Home`, `Workspace: ...`, profile menu theme toggle, `Servers & Devices`, `Problems`, `Alert Rules`) while keeping all seeded count assertions (`5`, `125`, `2`, `3`) intact.
- `e2e/theme.spec.ts:17`: Clicks `getByRole('button', { name: 'Toggle theme' })`. Must open the profile menu (`Workspace authentication menu`) and click the theme toggle item inside it.
- `e2e/auth.spec.ts:24` & `e2e/dropdowns.spec.ts:46`: Reference `Workspace authentication menu` — keep this `aria-label` (or update both test and shell consistently).

#### Vitest Tests (`ui/packages/**/*.test.{ts,tsx}`)
- `ui/packages/shell/src/AppShell.test.tsx:261,337,346,351,362-368,442-443,485-571`: Asserts on `Toggle theme` header button, `Monitored Estate`, `Alert Policies`, `Problems & RCA`, `Service Topology`, `Unified Topology & CMDB`, `SLA & Governance`, `Command Center`, and `NOC Wallboard` header button.
- `ui/packages/shell/src/Phase6ShellAndLogin.test.tsx:55,82,107`: Asserts on `Toggle theme` header button, `Performance` active link, and profile menu items (`Profile`, `Settings`, `Sign out`).
- `ui/packages/mfe-overview/src/OverviewView.test.tsx:88,100,130,180,183,193`: Asserts on `Command Center` heading and `Launch NOC Wallboard` button.
- `ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx:214,333,405`: Asserts on skeleton loading labels (`Loading command center`, `Loading integrations hub`).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Heavy i18n framework (`i18next`, `react-intl`) | Don't install external i18n libraries | Lightweight `en.json` + typed `t(key, vars?)` / `useI18n()` in `@hummingbird/shell` | Spec `U1-03` explicitly calls for `ui/packages/shell/src/i18n/en.json` with a lightweight helper; zero bundle bloat |
| Custom dropdown/popover for Notifications or Profile | Don't build custom portal/focus logic | Existing `PopoverMenu` (`ui/packages/design-system/src/primitives/Popover.tsx`) | Already handles keyboard nav, outside-click, and ARIA `role="menu"` |
| Custom icons | Don't add `lucide-react` or external icon fonts | Extend `IconName` in `ui/packages/design-system/src/primitives/Icon.tsx` | Air-gapped rule forbids external fonts; inline SVG `Icon` is already tree-shaken |

## Common Pitfalls

### Pitfall 1: Breaking `e2e/truth.spec.ts` or U0 Selectors During Renaming
**What goes wrong:** Changing `data-testid="nav-badge-incidents"` / `nav-badge-alerts` or breaking `/#/overview` / `/#/hosts` routes causes Phase U0 truth tests and existing E2E specs (`visual.spec.ts`, `tables.spec.ts`, `a11y.spec.ts`) to fail.
**How to avoid:** Keep `item.id` (`incidents`, `alerts`) on `NavEntry` so `data-testid="nav-badge-incidents"` and `data-testid="nav-badge-alerts"` never change. Keep all legacy routes redirecting or rendering cleanly in `AppRouter.tsx` and `routeFromHash` (`uiShellSlice.ts`).

### Pitfall 2: Default `role: 'viewer'` Hiding Admin/Connect in Dev & E2E
**What goes wrong:** `authSlice.ts:21` currently sets `role: 'viewer'` in `initialState` even though `userLabel` is `'Local Admin'` and `DEFAULT_DEV_TOKEN` is an API token (which backend `api/app/auth.py:487` treats as `role="admin"`). Adding role-based nav filtering without fixing `initialState.role` will hide `Connect` and `Admin` in every un-mocked E2E test.
**How to avoid:** Set `authSlice.ts` `initialState.role = 'admin'` (matching `'Local Admin'` and `api/app/auth.py:487`), and `signOut` resets `role = 'viewer'`. Write dedicated unit tests in `AppShell.test.tsx` for `viewer`, `operator`, `auditor`, and `admin`.

### Pitfall 3: Theme Toggle Removal Breaking `e2e/theme.spec.ts` & `truth.spec.ts`
**What goes wrong:** Moving the theme toggle into the profile `PopoverMenu` (`U1-06`) removes the top-level `button[aria-label="Toggle theme"]`, breaking `theme.spec.ts:17` and `truth.spec.ts:207`.
**How to avoid:** Include a clear menu item in `authMenuItems` (e.g., `Switch to light theme` / `Switch to dark theme`) and update `e2e/theme.spec.ts`, `e2e/truth.spec.ts`, `AppShell.test.tsx`, and `Phase6ShellAndLogin.test.tsx` to open the profile menu and click that menuitem.

### Pitfall 4: Exceeding 9 Top-Level Items for Standard Users
**What goes wrong:** Rendering all 3 `Report` items + `Connect` + `Home` + `Monitor (4)` + `Respond (2)` gives 11 items for `viewer`/`operator`, violating the max-9 rule (`03-improvement-ui.md:146`).
**How to avoid:** Gate `Connect` (`Add Data / Integrations`) to `operator`/`admin`, gate `Admin` to `admin` (with `Audit Log` also visible to `auditor`), and combine `Dashboards` + `Reports` into a single `Dashboards & Reports` sidebar link (keeping `/dashboards`, `/reports`, and `/slos` routes all active) so `viewer` sees exactly 9 top-level items (`Home`, 4 `Monitor`, 2 `Respond`, 2 `Report`).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|---|---|---|---|---|
| Node.js | UI build, Vitest, Playwright | ✓ | `v24.22.1` | — |
| npm | Workspace scripts (`ui/`) | ✓ | `11.19.1` | — |
| TypeScript (`tsc --noEmit`) | `npm run lint` in `ui/` | ✓ | `^5.8.0` (`ui/package.json:43`) | — |
| Vitest | `npm test` in `ui/` | ✓ | `^5.1.2` (`ui/package.json:45`) | — |
| Playwright | `e2e/*.spec.ts` | ✓ | `^1.65.2` (`ui/package.json:34`) | — |

## Validation Architecture

### Test Framework
| Property | Value |
|---|---|
| Framework | Vitest `^5.1.2` (`ui/package.json:45`) + Playwright `^1.65.2` (`ui/package.json:34`) |
| Config file | `ui/vite.config.ts` (`test` block at `lines 71-76`) & `ui/playwright.config.ts` |
| Quick run command | `cd ui; npx vitest run packages/shell/src/AppShell.test.tsx` |
| Full suite command | `cd ui; npm run lint; npm test` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| U1-01 | New IA sidebar groups/labels, page titles match nav, old routes redirect | unit + e2e | `cd ui; npx vitest run packages/shell/src/AppShell.test.tsx` | ✅ (needs label/route updates) |
| U1-02 | Role-based nav visibility (`viewer`, `operator`, `auditor`, `admin`) | unit | `cd ui; npx vitest run packages/shell/src/AppShell.test.tsx` | ✅ (add role test cases) |
| U1-03 | `en.json` + `t()`/`useI18n()` + `Help > Glossary` + zero banned jargon | unit | `cd ui; npx vitest run packages/shell/src/__tests__/i18n.test.ts` | ❌ Wave 0 |
| U1-04 | `PageHeader` renders title, description, primaryAction, help link | unit | `cd ui; npx vitest run packages/design-system/src/__tests__/Primitives.test.tsx` | ✅ (add `PageHeader` tests) |
| U1-05 | `TechnicalDetails` collapsed by default, expands on click; jargon hidden from default views | unit | `cd ui; npx vitest run packages/design-system/src/__tests__/Primitives.test.tsx` | ✅ (add `TechnicalDetails` tests) |
| U1-06 | Header omits Wallboard/theme button; workspace switcher hidden when `<=1`; theme in profile menu; Wallboard in Home | unit + e2e | `cd ui; npx vitest run packages/shell/src/Phase6ShellAndLogin.test.tsx packages/mfe-overview/src/OverviewView.test.tsx` | ✅ (update selectors) |
| U1-07 | `Help > Scope` renders 3 promises & 4 "does NOT do" items, linked from Home | unit | `cd ui; npx vitest run packages/shell/src/AppShell.test.tsx` | ✅ (add Scope route test) |
| U1-08 | `document.title` updates to `{PageName} · {ProductName}` per route | unit | `cd ui; npx vitest run packages/shell/src/AppShell.test.tsx` | ✅ (add title assertion) |

### Sampling Rate
- **Per task commit:** `cd ui; npx vitest run <modified-package-test>`
- **Per wave merge:** `cd ui; npm run lint; npm test; npm run build`
- **Phase gate:** Full `vitest` + `tsc --noEmit` + `vite build` + Playwright (`navigation.spec.ts`, `truth.spec.ts`, `theme.spec.ts`) green.

### Wave 0 Gaps
- [ ] `ui/packages/shell/src/__tests__/i18n.test.ts` — validates `en.json` key completeness, `t()` interpolation, and glossary coverage (covers `U1-03`).

## Security Domain

| ASVS Category | Applies | Standard Control |
|---|---|---|
| V2 Authentication | no | No auth logic changed (only client-side nav visibility mirroring backend RBAC) |
| V3 Session Management | no | Existing `authSlice` token handling unchanged |
| V4 Access Control | yes | UI hides/filters nav items by `role`, while backend (`api/app/rbac.py`) remains authoritative enforcement |
| V5 Input Validation | no | Static `en.json` copy & `t()` interpolation without `dangerouslySetInnerHTML` |
| V6 Cryptography | no | Not applicable |

## Sources

### Primary (HIGH confidence — Verified on Disk)
- `ui/packages/shell/src/layout/AppShell.tsx` (lines 47-145, 158-356, 387-750)
- `ui/packages/shell/src/router/AppRouter.tsx` (lines 1-128)
- `ui/packages/shell/src/store/uiShellSlice.ts` (lines 1-319)
- `ui/packages/shell/src/store/authSlice.ts` (lines 1-62)
- `ui/index.html` (lines 1-29)
- `ui/packages/design-system/src/index.ts` (lines 1-67)
- `ui/packages/design-system/src/primitives/Icon.tsx` (lines 1-201)
- `ui/packages/design-system/src/primitives/Controls.tsx` (lines 1-219)
- `ui/packages/design-system/src/tokens.stylex.ts` (lines 1-52)
- `api/app/rbac.py` (lines 1-65) and `api/app/auth.py` (line 487)
- `e2e/navigation.spec.ts`, `e2e/truth.spec.ts`, `e2e/theme.spec.ts`, `e2e/auth.spec.ts`, `e2e/dropdowns.spec.ts`
- `ai-workspace/prompts/specs/03-improvement-ui.md` (Sections 2, 3, 4, 5 Phase U1, 9)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified `ui/package.json` and `ui/vite.config.ts` on disk
- Architecture & IA: HIGH — verified `AppShell.tsx`, `AppRouter.tsx`, `uiShellSlice.ts`, `authSlice.ts`, and `api/app/rbac.py`
- Jargon & Test Impact: HIGH — verified via direct file reads and `Select-String` across `ui/packages/` and `e2e/`

**Research date:** 2026-12-06
**Valid until:** 30 days (stable internal UI architecture)
