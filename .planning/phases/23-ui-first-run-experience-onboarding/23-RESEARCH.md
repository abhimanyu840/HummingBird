# Phase 23 (U2): First-Run Experience and Onboarding — Research

**Researched:** 2026-12-06
**Domain:** React 19.3 + TypeScript + Vite + StyleX + Redux Toolkit MFE Console & FastAPI Control Plane
**Confidence:** HIGH (all findings grounded directly in repo files read this session)

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **U2-01: Setup checklist on Home for new workspaces**
  - Steps with live completion:
    1. Add your first server (`fleet.activeHosts > 0`)
    2. Create your first alert rule (`alertRulesCount > 0` or from `/api/v1/alerts/rules`)
    3. Add a notification channel (`webhooks/channelsCount > 0`)
    4. Invite a teammate (or configure user/access)
    5. Connect an existing tool (optional — ServiceNow/Dynatrace/ManageEngine/connectors > 0)
    6. Turn on AI explanations (optional — AI engine configured)
  - Progress bar, each step deep-links to the right page/wizard, dismissible (persisted per workspace/user), and reappears from Help.
- **U2-02: "Add a server" wizard**
  - Choose OS (Linux / Windows / other), generate/copy one install command with embedded single-use enrollment token (15-min expiry, via `/api/v1/connections/agents/enrollment-tokens`), live `"Waiting for first data..."` polling `/api/v1/hosts` with success state when the host appears, and a troubleshooting panel for common failures (firewall, DNS, TLS certs).
- **U2-03: "Monitor without installing anything" wizard**
  - Pick type (`SNMP device`, `Windows via WinRM`, `Linux via SSH`, `REST / Redfish`, `Cloud account`), guided form with secret reference (`SecretRefField`, never inline plaintext secrets), `"Test connection"` step with clear plain-language errors, and save via `/api/v1/connections/sources` or `/api/v1/telemetry/targets`.
- **U2-04: Welcome screen after first login**
  - Short value statement (the 3 promises from Section 2), what you can do now, `"Take a 60-second tour"` and `"Load sample data"` buttons (dismissible, re-openable from Help).
- **U2-05: Guided product tour**
  - 6–8 step overlay tour (Home, Servers & Devices, Problems, Alert Rules, Add Data / Integrations, Help); skippable, re-runnable from Help, keyboard accessible (Escape / Next / Back / Focus management).
- **U2-06: Sample data mode for evaluation**
  - `"Explore with sample data"` activates a clearly labeled sandbox/demo workspace (`DEMO DATA` / `SAMPLE WORKSPACE` ribbon, never mixed with Live mode, easy exit back to Live).
- **U2-07: Contextual empty states (`F-24`)**
  - Every empty view (`Servers & Devices`, `Problems`, `Alert Rules`, `Logs`, `Service Map`, `Add Data / Integrations`, `Admin`) has: icon, plain-language explanation of what will appear here, primary action button, secondary `"Learn more"` (opening Help / in-context help), and where sensible a template or sample.
- **U2-08: In-context help**
  - `"?"` icon beside every section/page title (`PageHeader` or `HelpDrawer`) opens a side panel (`Drawer`) with a 2–3 sentence explanation, offline SVG/visual walkthrough preview (shipped offline, zero external URLs), and a link to the full `Help` guide (`#/help/guides`).
- **U2-09: Role-specific starting point**
  - `admin` sees setup checklist + fleet summary; `operator` sees Needs Attention / active issues focus; `viewer` (and `auditor`) sees health summary.

### Constraints & Hard Rules
- **Offline / Air-gapped:** No external CDNs, fonts, scripts, or images. All illustrations/walkthroughs must be inline SVG or local assets.
- **Preserve U0 & U1 guarantees:** Keep `summarySlice`, `ErrorPanel`, `FreshnessBadge`, `DEMO DATA` banner, `PageHeader`, `en.json` i18n, role-based nav, and all existing Vitest + Playwright tests passing.
- **Secrets safety:** Enrollment tokens and secret references must never leak inline plaintext secrets or persist auth tokens to `localStorage`.
- **Do NOT include U3-01 (LDAP removal from LoginPage) or U4+ full Home redesign tasks** — keep strictly within `U2-01..U2-09`.

### Deferred Ideas (OUT OF SCOPE)
- `U3-01`: Removing LDAP configuration from `LoginPage` (Phase U3).
- `U4-01..U4-10`: Full Home redesign beyond Setup Checklist + Role-Specific Starting Point (Phase U4).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U2-01 | Setup checklist on Home for new workspaces | `OverviewView.tsx` + `summarySlice.ts` provide `activeHosts`, `connectors`, `ai_engine`; checklist fetches `/api/v1/alerts/rules` & `/api/v1/alerts/webhooks` lazily after overview resolves (or in `SetupChecklistCard`) without breaking `OverviewView.test.tsx`. |
| U2-02 | "Add a server" wizard | `POST /api/v1/connections/agents/enrollment-tokens` (`connections.py:1465-1505`) already generates single-use `hb_enroll_*` tokens (default `ttl_seconds: 900`, `os_target: "linux_amd64" \| "linux_arm64" \| "windows_amd64"`) with `install_commands`. `AgentOnboardingTab.tsx:108` holds ephemeral token in local `useState` only. Poll `/api/v1/hosts` for newly enrolled host. |
| U2-03 | "Monitor without installing anything" wizard | `ConnectorKind` (`connections.py:39-49`) supports `snmp`, `winrm`, `ssh`, `cloud`, `k8s`, `otlp`; `VendorFamily` (`connectionsApi.ts:24-29`) supports `redfish` / `custom_json` via `/api/v1/telemetry/targets`. `SecretRefField.tsx` validates `vault://` and `env:HUMMINGBIRD_*` pointers. Note: `POST /api/v1/connections/connectors/{id}/sync` does not perform a live network probe (`connections.py:1431-1434`), so a test-connection step must either add a lightweight SSRF-pinned probe endpoint or clearly surface dry-run/validation + probe status. |
| U2-04 | Welcome screen after first login | Must NOT block `e2e/navigation.spec.ts` or `e2e/truth.spec.ts` when navigating directly to `/#/home`. Render as a dismissible welcome card/banner or non-blocking first-login prompt on Home (`localStorage` key `hummingbird.welcomeDismissed.<tenantId>`), re-openable from `HelpPage` (`#/help/guides`). |
| U2-05 | Guided product tour | 6–8 step keyboard-accessible (`Escape`, `Next`, `Back`, focus management) tour state in `uiShellSlice.ts`, highlighting Home, Servers & Devices, Problems, Alert Rules, Add Data / Integrations, and Help; skippable and re-runnable from `HelpPage`. |
| U2-06 | Sample data mode for evaluation | `uiShellSlice.ts:282-288` already has `setDataMode('live' \| 'demo')` + `AppShell.tsx:875-893` renders `[data-testid="demo-data-banner"]` with `"Switch to Live mode"`. Wire `"Explore with sample data"` / `"Load sample data"` directly to `dispatch(setDataMode('demo'))` and optionally surface a `"SAMPLE WORKSPACE"` / `"DEMO DATA"` indicator. |
| U2-07 | Contextual empty states (`F-24`) | Upgrade `EmptyState` in `Controls.tsx:217-219` (backwards-compatible with `{ message }`) to support `icon`, `title`, `description`, `primaryAction`, `secondaryAction`, and apply across all 7 MFE views. |
| U2-08 | In-context help | Extend `PageHeader.tsx:6-14` (`onHelpClick` or `helpTopic`) + add a global `InContextHelpDrawer` using `Drawer` (`Dialog.tsx:16-25`) with inline offline SVG walkthroughs and `"Open full guide"` link to `#/help/guides`. |
| U2-09 | Role-specific starting point | `authSlice.ts:21` exposes `role` (`admin` \| `operator` \| `viewer` \| `auditor`). `OverviewView.tsx` branches Home's top focus section by `role` while preserving `activeHosts` / `openIncidents` KPIs for `truth.spec.ts`. |
</phase_requirements>

## Summary

Hummingbird's UI console (`ui/packages/*`) and FastAPI control plane (`api/app/routers/*`) already implement the foundational primitives required for Phase 23 (U2): single-source-of-truth summary selectors (`summarySlice.ts`), `Demo` vs `Live` data mode separation (`uiShellSlice.ts` + `[data-testid="demo-data-banner"]`), `PageHeader` with `helpTo`/`onHelpClick`, native `<dialog>` `Modal` and `Drawer` primitives (`Dialog.tsx`), `SecretRefField` for pointer-only credentials, and `/api/v1/connections/agents/enrollment-tokens` for single-use agent onboarding.

The primary gaps to close in Phase 23 are:
1. **Home Onboarding & Role Focus (`U2-01`, `U2-04`, `U2-09`):** `OverviewView.tsx` currently renders the same 4 KPI cards and a 3D `BabylonFleetTwin` canvas regardless of whether `activeHosts === 0` or which role (`admin`, `operator`, `viewer`) is signed in. Adding a dismissible `WelcomeCard`/`WelcomeBanner` (non-blocking so `e2e/navigation.spec.ts` is unaffected), a live 6-step `SetupChecklistCard` (for `admin`), and role-specific focus sections (`operator`: Needs Attention; `viewer`/`auditor`: Health Summary) will answer "what do I do?" immediately.
2. **Guided Wizards (`U2-02`, `U2-03`):** The building blocks exist inside `mfe-connections` (`AgentOnboardingTab.tsx`, `ConnectorsTab.tsx`, `UniversalTelemetryTab.tsx`, `SecretRefField.tsx`), but they are buried in tabs rather than presented as step-by-step wizards launchable from Home, empty states, and Add Data / Integrations. Additionally, `api/app/routers/connections.py` has `/sources/{id}/test` (`connections.py:1273`) for storage sources, whereas `/connectors/{id}/sync` (`connections.py:1415`) only records `"healthy"` without probing, and `/telemetry/targets` (`telemetry_profiles.py:433`) has no probe endpoint — so `U2-03`'s `"Test connection"` step needs either a lightweight SSRF-pinned backend probe endpoint or explicit preflight validation + probe feedback.
3. **Contextual Empty States, Guided Tour & In-Context Help (`U2-05`, `U2-07`, `U2-08`):** `EmptyState` in `Controls.tsx:217-219` currently renders a plain text `<div>`. Upgrading it to a rich contextual component (icon, title, explanation, primary CTA, secondary `"Learn more"` / template) and wiring an offline SVG `HelpDrawer` + 6-step keyboard-accessible `GuidedTourOverlay` in `shell` will unify guidance across all 7 MFE views.

**Primary recommendation:** Build shared onboarding primitives (`InContextHelpDrawer`, `GuidedTourOverlay`, `WelcomeCard`, `AddServerWizardModal`, `RemoteMonitoringWizardModal`) in `@hummingbird/shell` / `@hummingbird/design-system` / `@hummingbird/mfe-connections`, keep `PageHeader` and `EmptyState` 100% backwards-compatible, and trigger the Welcome experience non-blockingly so all 104 Vitest tests and existing Playwright specs (`navigation.spec.ts`, `truth.spec.ts`, `theme.spec.ts`) remain green.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|---|---|---|---|
| Welcome screen, Guided tour, In-context `?` Help Drawer | **Browser / Client (`ui/packages/shell`, `design-system`)** | — | Pure UI state (`uiShellSlice.ts` + `localStorage` dismissal flags) and offline inline SVG walkthroughs; zero external network calls. |
| Role-specific Home & Setup Checklist | **Browser / Client (`ui/packages/mfe-overview`)** | **API / Backend (`api/app/routers/overview.py`, `alerts.py`)** | `OverviewView` reads `auth.role` and `summarySlice`, plus lightweight counts from `/api/v1/alerts/rules` and `/api/v1/alerts/webhooks`. |
| "Add a server" wizard (`U2-02`) | **Browser / Client (`ui/packages/mfe-connections`)** | **API / Backend (`api/app/routers/connections.py`, `hosts.py`)** | Wizard generates single-use `hb_enroll_*` token via `POST /api/v1/connections/agents/enrollment-tokens` (ephemeral in `useState` only) and polls `GET /api/v1/hosts` for arrival. |
| "Monitor without installing anything" wizard (`U2-03`) | **Browser / Client (`ui/packages/mfe-connections`)** | **API / Backend (`api/app/routers/connections.py`, `telemetry_profiles.py`)** | Guided form uses `SecretRefField` (pointer-only `vault://` or `env:HUMMINGBIRD_*`), SSRF-pinned test-connection probe, and saves to `/api/v1/connections/connectors` or `/api/v1/telemetry/targets`. |
| Sample data mode (`U2-06`) | **Browser / Client (`ui/packages/shell`)** | — | Reuses `uiShellSlice.setDataMode('demo' \| 'live')` and `[data-testid="demo-data-banner"]`, strictly isolated from Live API state. |
| Contextual Empty States (`U2-07`) | **Browser / Client (`ui/packages/design-system`, all 7 MFEs)** | — | Upgraded `EmptyState` primitive in `Controls.tsx` rendered by each MFE when live/filtered datasets are empty. |

## Standard Stack

No new external packages are required for Phase 23. Everything uses the existing workspace stack:

### Core (Verified in `ui/package.json`)
| Library | Version | Purpose | Why Standard |
|---|---|---|---|
| `react` / `react-dom` | `^19.3.1` (`ui/package.json:27-28`) | UI rendering | Existing workspace runtime |
| `@reduxjs/toolkit` / `react-redux` | `^2.16.0` / `^9.3.1` (`ui/package.json:20,29`) | Shell & MFE state (`uiShellSlice`, `summarySlice`, `authSlice`) | Existing state management (`combineSlices`) |
| `@stylexjs/stylex` | `^0.19.2` (`ui/package.json:21`) | Zero-runtime atomic CSS | Existing design-system styling |
| `react-router` | `^8.5.3` (`ui/package.json:30`) | Hash-based routing (`#/home`, `#/help/guides`) | Existing router (`AppRouter.tsx`) |
| `vitest` / `@testing-library/react` | `^5.1.2` / `^16.3.0` (`ui/package.json:38,45`) | Unit & component testing | Existing test runner (19 files, 104 tests passing) |
| `@playwright/test` | `^1.65.2` (`ui/package.json:34`) | E2E, truth, theme, a11y, visual tests | Existing E2E suite in `e2e/` |

## Package Legitimacy Audit

No external packages are being added in Phase 23. All UI primitives (`Modal`, `Drawer`, `EmptyState`, `PageHeader`, `Button`, `Badge`, `Icon`), state (`@reduxjs/toolkit`), and backend validation (`pydantic`, `fastapi`) are already installed and verified in the repository.

---

## Detailed Codebase Findings (Path:Line Grounded)

### 1. Enrollment Tokens & Remote Monitoring APIs (`U2-02`, `U2-03`)

#### Backend: `api/app/routers/connections.py`
- **Connector kinds** (`api/app/routers/connections.py:39-49`):
  ```python
  ConnectorKind = Literal[
      "servicenow",
      "dynatrace",
      "manageengine",
      "snmp",
      "winrm",
      "ssh",
      "k8s",
      "cloud",
      "otlp",
  ]
  ```
- **OS targets** (`api/app/routers/connections.py:50`):
  ```python
  OsTarget = Literal["linux_amd64", "linux_arm64", "windows_amd64"]
  ```
- **Secret reference validation** (`api/app/routers/connections.py:58-103`): `validate_secret_ref` rejects inline secrets (`-----begin`, `bearer `, `sk-`, `ghp_`, `akia`, `password=`, `secret=`, `api_key=`, JWTs) and accepts only `env:HUMMINGBIRD_[A-Z0-9_]+` or `vault://<path>` / `<mount>/<key>`.
- **Data source endpoints** (`api/app/routers/connections.py:1170-1316`):
  - `GET /api/v1/connections/sources` (`:1170`)
  - `POST /api/v1/connections/sources` (`:1178`)
  - `PUT /api/v1/connections/sources/{source_id}` (`:1208`)
  - `DELETE /api/v1/connections/sources/{source_id}` (`:1252`)
  - `POST /api/v1/connections/sources/{source_id}/test` (`:1273`) — calls `probe_data_source(...)` (only supports `DataSourceKind`: `clickhouse`, `postgres`, `valkey`, `seaweedfs`).
- **Connector endpoints** (`api/app/routers/connections.py:1319-1454`):
  - `GET /api/v1/connections/connectors` (`:1319`)
  - `POST /api/v1/connections/connectors` (`:1327`) — validates `base_url` with `_validate_url_or_422(body.base_url, allow_private=body.allow_private)`.
  - `PUT /api/v1/connections/connectors/{connector_id}` (`:1353`)
  - `DELETE /api/v1/connections/connectors/{connector_id}` (`:1394`)
  - `POST /api/v1/connections/connectors/{connector_id}/sync` (`:1415`) — **Important finding:** lines `1431-1434` call `store.record_connector_sync(auth.tenant_id, connector_id, "healthy", synced_at)` without making any live network probe. There is currently **no** `POST /api/v1/connections/connectors/test` or `/connectors/{id}/test` endpoint.
- **Enrollment token & agent endpoints** (`api/app/routers/connections.py:1457-1575`):
  - `GET /api/v1/connections/agents/enrollment-tokens` (`:1457`) — returns `{"tokens": [...]}` (metadata only, no plaintext token).
  - `POST /api/v1/connections/agents/enrollment-tokens` (`:1465-1505`) — accepts `EnrollmentTokenCreateRequest` (`os_target`, `ttl_seconds` default `900`, `ge=300, le=86400`). Generates `hb_enroll_<urlsafe>`, stores SHA-256 hash (`hash_bearer_token`), audits `agent.enrollment_token.create`, and returns `{ id, token_id, token, os_target, ttl_seconds, created_at, expires_at, install_commands }` where `gateway_mtls_url = settings.gateway_live_url.replace(":4318", ":9443")`.
  - `DELETE /api/v1/connections/agents/enrollment-tokens/{token_id}` (`:1508`) — revokes token.
  - `POST /api/v1/connections/agents/enroll` (`:1532`) — consumes token once (`consume_enrollment_token`).
  - `GET /api/v1/connections/agents` (`:1570`) — lists enrolled agents.
- **Universal Telemetry endpoints** (`api/app/routers/telemetry_profiles.py:355-505`):
  - `GET /api/v1/telemetry/profiles` (`:355`), `POST /api/v1/telemetry/profiles` (`:363`), `POST /api/v1/telemetry/profiles/seed-presets` (`:382`), `POST /api/v1/telemetry/profiles/test` (`:403`), `DELETE /api/v1/telemetry/profiles/{profile_id}` (`:412`)
  - `GET /api/v1/telemetry/targets` (`:433`), `POST /api/v1/telemetry/targets` (`:441`), `DELETE /api/v1/telemetry/targets/{target_id}` (`:465`)
  - `GET /api/v1/telemetry/json-endpoints` (`:486`), `POST /api/v1/telemetry/json-endpoints` (`:494`)
  - Note: `/api/v1/telemetry/targets` has no `/test` endpoint either.

#### Frontend: `ui/packages/mfe-connections/src/`
- **`connectionsApi.ts`** (`:264-610`): Already exports typed wrappers for all of the above: `fetchEnrollmentTokens`, `createEnrollmentToken`, `revokeEnrollmentToken`, `fetchEnrolledAgents`, `fetchConnectors`, `createConnector`, `updateConnector`, `syncConnector`, `fetchSources`, `testSource`, `fetchProfiles`, `fetchPollTargets`, `upsertPollTarget`, `fetchAiEngine`, `upsertAiEngine`.
- **`tabs/AgentOnboardingTab.tsx`** (`:38-250`):
  - `TTL_PRESETS` (`:38-42`): `15m` (`900`), `1h` (`3600`), `24h` (`86400`).
  - `OS_TABS` (`:44-48`): `linux_amd64` (`Linux x86_64`), `linux_arm64` (`Linux ARM64`), `windows_amd64` (`Windows PowerShell`).
  - **Security pattern** (`:107-126`): `const [revealedToken, setRevealedToken] = useState<EnrollmentTokenCreated | null>(null)` — explicitly cleared on unmount (`:122`) and on `dataMode`/`activeTenantId` change (`:124-126`), never stored in `localStorage` or Redux.
  - **Demo mode support** (`:155-185`): Generates `hb_enroll_demo_<hex>` and `buildDemoInstallCommands(plaintext)` without network calls.
- **`tabs/ConnectorsTab.tsx`** (`:32-42, 106-250`):
  - Already lists all 9 `CONNECTOR_KINDS` (`servicenow`, `dynatrace`, `manageengine`, `snmp`, `winrm`, `ssh`, `k8s`, `cloud`, `otlp`).
  - Uses `validateEndpointUrl` (`:115`) and `validateSecretRef` (`:120`) from `../validation`, plus `AllowPrivateField` and `SecretRefField` (`:27-28`).
- **`components/SecretRefField.tsx`** (`:1-102`):
  - Reusable controlled component with `SecretRefMode = 'none' | 'vault' | 'env'`, inline validation via `validateSecretRef`, and a `TechnicalDetails` disclosure explaining `vault://` and `env:HUMMINGBIRD_*`.

### 2. Setup Checklist & Role-Specific Home (`U2-01`, `U2-09`)

- **`summarySlice.ts`** (`ui/packages/shell/src/store/summarySlice.ts:8-34, 165-200`):
  - Exposes `useFleetSummary()` (`activeHosts`, `onlineHosts`, `staleHosts`, `offlineHosts`, `agentHosts`, `agentlessHosts`, `metricsPerSec`, `loading`, `error`, `lastFetchedAt`), `useProblemSummary()` (`openCount`), and `useAlertSummary()` (`firingCount`, `totalEvents`).
  - Fetches `GET /api/v1/overview` when `dataMode === 'live'`. In `demo` mode (`:131-136`), returns `activeHosts: 18`, `openCount: 3`, `firingCount: 2`, `totalEvents: 14`.
- **`overviewApi.ts`** (`ui/packages/shell/src/api/overviewApi.ts:37-54`):
  - `OverviewResponse` includes `active_hosts`, `agent_hosts`, `agentless_hosts`, `open_incidents`, `firing_rules`, `alerts_total`, `data_sources`, `connectors`, `ai_engine`, `agent_footprint`.
  - **Gap for U2-01:** `OverviewResponse` does **not** return total `alert_rules` count, `webhooks` (notification channels) count, or `users` count. Those live in `GET /api/v1/alerts/rules` (`api/app/routers/alerts.py:431`), `GET /api/v1/alerts/webhooks` (`api/app/routers/alerts.py:474`), and `GET /api/v1/auth/tokens` (`api/app/routers/enterprise.py:566`) / SSO providers (`enterprise.py:269`).
- **`OverviewView.tsx`** (`ui/packages/mfe-overview/src/OverviewView.tsx:53-420`):
  - Currently reads `fleetSummary`, `problemSummary`, `alertSummary`, and fetches `fetchOverview(token, signal)` (`:95`).
  - **Important test constraint (`OverviewView.test.tsx:89-93`):** The unit test asserts `expect(fetchMock).toHaveBeenCalledTimes(1)` and `expect(url).toBe('/api/v1/overview')` while `fetchOverview` is still pending (before `resolveFetch`). Therefore, any secondary fetches for the Setup Checklist (`alert_rules`, `webhooks`, etc.) MUST either run only *after* `overview` has resolved (inside `SetupChecklistCard` mounted after `loading === false`), or be mocked/guarded so `OverviewView` still issues exactly 1 request (`/api/v1/overview`) on initial mount.
  - **Role (`authSlice.ts:21`):** `s.auth.role` is `'admin' | 'operator' | 'viewer' | 'auditor'` (defaults to `'admin'` with `DEFAULT_DEV_TOKEN`). `OverviewView.tsx` does not currently read `s.auth.role`.
  - **U2-09 Role-Specific Starting Point:**
    - `admin`: Setup Checklist card (when not dismissed / incomplete) + Fleet & Subsystem Summary.
    - `operator`: "Needs Attention" focus card (open problems, firing rules, stale/offline hosts) + quick actions to Problems / Alert Rules / Servers.
    - `viewer` / `auditor`: Read-only Workspace Health Summary (online vs offline hosts, open problems, data freshness).
    - **Truth parity (`e2e/truth.spec.ts`):** All roles must still render the exact `Active Hosts`, `Open Incidents`, and `Ingestion Rate` counts from `summarySlice` / `OverviewResponse` so `truth.spec.ts` passes unchanged.

### 3. Welcome Screen, Guided Tour, Sandbox Mode & In-Context Help (`U2-04`, `U2-05`, `U2-06`, `U2-08`)

- **`AppShell.tsx`** (`ui/packages/shell/src/layout/AppShell.tsx`):
  - Header (`:753-873`) has workspace switcher (when `tenants.length > 1`), Command Palette trigger (`Ctrl+K`), Notifications bell, Help icon link (`#/help`), and User/Auth menu.
  - Demo banner (`:875-893`): Renders `[data-testid="demo-data-banner"]` when `dataMode === 'demo'` with `"DEMO DATA — Simulated environment, not your live workspace"` and `"Switch to Live mode"` button.
  - Main content (`:895-897`): Renders `<AppRouter />`.
  - Modals/Drawers (`:902-927`): Mobile nav `Drawer`, `CommandPalette`, `SignInModal`.
- **`e2e/navigation.spec.ts` constraint (`:30-61`):**
  - Navigates directly to `/#/home`, asserts `visibleLogos === 1` (`getByTestId('hummingbird-logo')`), and clicks every link in `NAV_LINKS` in the sidebar (`nav.getByRole('link', { name: item.label }).click()`).
  - **Critical pitfall:** If a blocking `<Modal>` (`showModal()` top-layer) auto-opens on `/#/home`, it will intercept pointer events on sidebar `NAV_LINKS` and break `e2e/navigation.spec.ts`!
  - **Solution:** Render the Welcome experience (`U2-04`) as a **non-blocking dismissible `WelcomeCard` / hero banner** at the top of Home (`OverviewView`), OR only auto-open a modal when explicitly triggered (e.g. from `"Open Welcome"` in Help or post-login redirect flag), while keeping the non-blocking Welcome card visible on first visit when `activeHosts === 0 && !welcomeDismissed` and zero extra `HummingbirdLogo` instances (`data-testid="hummingbird-logo"` must remain count `1`).
- **`PageHeader.tsx`** (`ui/packages/design-system/src/primitives/PageHeader.tsx:6-14, 112-125`):
  - Already supports `helpTo?: string` AND `onHelpClick?: () => void`!
  - Currently all pages pass `helpTo="/help/..."`. Adding a `"?"` in-context help button via `onHelpClick` (or a dedicated `inContextHelpTopic` prop that renders an `"?"` `IconButton`/button alongside or opening the `InContextHelpDrawer` with a link to `#/help/guides`) works without breaking any existing `PageHeader` callers.
- **`Dialog.tsx`** (`ui/packages/design-system/src/primitives/Dialog.tsx:6-25, 150-323`):
  - Provides native `<dialog>` `Modal` (`sm | md | lg`) and `Drawer` (`side="right" | "left"`), with `Escape` key handling, backdrop click close, focus management, and `aria-labelledby` / `aria-describedby`.
- **`HelpPage.tsx`** (`ui/packages/shell/src/layout/HelpPage.tsx:9, 134-304`):
  - Supports 3 tabs: `glossary`, `scope`, `guides` (`#/help/glossary`, `#/help/scope`, `#/help/guides`).
  - `guides` tab (`:287-301`) renders `dictionary.help.guides.items`. This is the ideal place to add `"Re-open Welcome Screen"`, `"Restart 60-second Guided Tour"`, and `"Show Setup Checklist"` actions!
- **`en.json`** (`ui/packages/shell/src/i18n/en.json:1-278`):
  - Central i18n dictionary tested by `ui/packages/shell/src/__tests__/i18n.test.ts`. All new Phase 23 copy (welcome, checklist, wizards, tour steps, empty states, in-context help) should live in `en.json` under dedicated keys (`onboarding.*`, `wizards.*`, `tour.*`, `emptyStates.*`, `inContextHelp.*`).

### 4. Contextual Empty States (`U2-07`)

- **`Controls.tsx`** (`ui/packages/design-system/src/primitives/Controls.tsx:217-219`):
  - Currently: `export function EmptyState({ message }: { message: string }) { return <div {...stylex.props(styles.emptyState)}>{message}</div>; }`
  - Upgrade to support `{ message?: string; icon?: IconName; title?: string; description?: string; primaryAction?: ReactNode; secondaryAction?: ReactNode; sampleAction?: ReactNode }` while preserving backwards compatibility when only `message` is passed.
- **All empty-state branches audited across the 7 target views:**
  1. **Servers & Devices** (`ui/packages/mfe-hosts/src/HostInventoryView.tsx:339-357`): Currently renders `DataTable` with `emptyMessage="No hosts matched the current filter."` (`:355`) even when `hosts.length === 0`. Add a contextual `EmptyState` branch when `!loading && !error && hosts.length === 0` with primary CTA `"Add your first server"` (launches Add Server wizard) + secondary `"Learn more"`.
  2. **Problems** (`ui/packages/mfe-incidents/src/IncidentListView.tsx:227-230`): Currently `<EmptyState message="No incidents in this state." />`. Upgrade with icon (`incidents`), plain-language explanation (`"No problems right now. When alerts fire and correlate, grouped problems with likely cause and evidence appear here."`), primary action (`"View Alert Rules"` or `"Explore sample data"`), and `"Learn more"`.
  3. **Alert Rules** (`ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx:355-358`): Currently `<EmptyState message="No alert rules configured yet." />`. Upgrade with icon (`alerts`), explanation, primary action (`"Create rule from template"` / focus rule builder with High CPU preset), and `"Learn more"`.
  4. **Logs** (`ui/packages/mfe-logs/src/LogExplorerView.tsx:302-319`): Currently `DataTable` with `emptyMessage="No log records matched the current query."` (`:317`). When `!loading && !error && entries.length === 0 && !search && !hostId`, render contextual `EmptyState` explaining how logs arrive from the agent/OTLP + `"Add a server"` / `"Learn more"`.
  5. **Service Map** (`ui/packages/mfe-topology/src/TopologyView.tsx:339-342`): Currently `<EmptyState message="No topology entities discovered yet." />`. Upgrade with icon (`topology`), explanation of automatic service discovery & CMDB sync, primary action (`"Connect your CMDB"` -> `#/integrations`), and `"Learn more"`.
  6. **Add Data / Integrations** (`ui/packages/mfe-connections/src/tabs/`):
     - `AgentOnboardingTab.tsx:490, 569` (`emptyMessage`)
     - `ConnectorsTab.tsx:395` (`emptyMessage="No enterprise connectors or collectors configured yet."`)
     - `DatabasesTab.tsx:378` (`emptyMessage="No databases or storage sources configured yet."`)
     - `UniversalTelemetryTab.tsx:1151, 1155, 1260, 1357`
     - Add contextual empty-state cards/actions for Agents, Connectors, and Custom Data tabs.
  7. **Admin** (`ui/packages/mfe-admin/src/AdminView.tsx:411-413, 447-449, 522, 585-587, 689-691`):
     - Entity duplicates (`:413`), confirmed matches (`:449`), audit logs (`:522`), SSO providers (`:587`), LDAP servers (`:691`). Upgrade each with contextual guidance and primary action where applicable (e.g. `"Add SSO Provider"`, `"Add LDAP Server"`).

## Architecture Patterns

### Pattern 1: Ephemeral Enrollment Token Handling (`U2-02`)
- Store `EnrollmentTokenCreated` (containing plaintext `token` and `install_commands`) **only** in component-local `useState`.
- Clear on modal/wizard close, unmount, `dataMode` change, and `activeTenantId` change (matching `AgentOnboardingTab.tsx:108-126`).
- Poll `GET /api/v1/hosts` every `3000ms` (with `AbortController` cleanup and a 15-minute timeout matching `ttl_seconds: 900`) while on the `"Waiting for first data..."` step. Stop polling immediately when a new host appears or the user closes/cancels.

### Pattern 2: Non-Blocking Onboarding Shell State (`U2-04`, `U2-05`, `U2-08`)
- Persist dismissal/completion flags in `localStorage` scoped by `activeTenantId` (e.g., `hummingbird.welcomeDismissed.<tenantId>`, `hummingbird.checklistDismissed.<tenantId>`, `hummingbird.tourCompleted`).
- Wrap all `localStorage` reads/writes in `try/catch` and `typeof window !== 'undefined'` checks (matching `uiShellSlice.ts:63-162`).
- Keep `InContextHelpDrawer` and `GuidedTourOverlay` in `AppShell.tsx` (or a lazy-loaded `OnboardingLayer` inside `AppShell`) controlled by `uiShellSlice` actions (`openHelpDrawer(topic)`, `closeHelpDrawer()`, `startTour()`, `stopTour()`).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Modal / Side Panel focus trap & Escape | Custom `div` overlays with `z-index` hacks | `Modal` and `Drawer` from `@hummingbird/design-system` (`Dialog.tsx`) | Native `<dialog>` top-layer, built-in `Escape`, backdrop click, ARIA labelling |
| Secret pointer input & validation | Custom password/secret text input | `SecretRefField` (`mfe-connections/src/components/SecretRefField.tsx`) + `validateSecretRef` | Enforces `vault://` / `env:HUMMINGBIRD_*` and blocks inline plaintext secrets |
| Relative timestamps | Custom `Date` math | `FreshnessBadge` / `formatRelativeTime` (`FreshnessBadge.tsx`) | Consistent relative formatting across all views |
| Error display | Raw HTTP status strings | `ErrorPanel` (`ErrorPanel.tsx`) + `serializeApiError` | Plain-language cause classification and retry button |

## Common Pitfalls

### Pitfall 1: Breaking `e2e/navigation.spec.ts` with a blocking Welcome Modal
- **What goes wrong:** Opening a blocking `<Modal>` automatically on `/#/home` intercepts clicks on sidebar `NAV_LINKS` in `e2e/navigation.spec.ts:50-55`.
- **How to avoid:** Render `WelcomeCard` as a non-blocking dismissible card on Home (`OverviewView`), and only open the modal/tour when the user clicks `"Take a 60-second tour"` or `"Welcome"` in Help.
- **Also check:** Do NOT render a second `<HummingbirdLogo />` (`data-testid="hummingbird-logo"`) in the Welcome screen or Tour, because `e2e/navigation.spec.ts:42-48` asserts `visibleLogos === 1`.

### Pitfall 2: Breaking `OverviewView.test.tsx` `fetchMock` assertion
- **What goes wrong:** `OverviewView.test.tsx:89` asserts `expect(fetchMock).toHaveBeenCalledTimes(1)` immediately after rendering `OverviewView` in live mode.
- **How to avoid:** Only mount `SetupChecklistCard` (which fetches `/api/v1/alerts/rules` and `/api/v1/alerts/webhooks`) *after* `overview` has finished loading (`overview !== null && !loading`), and handle `Promise.allSettled` gracefully if secondary endpoints return 404/network errors in unit tests.

### Pitfall 3: Mixing Demo and Live data (`U0-07`)
- **What goes wrong:** Switching from `"Explore with sample data"` (`demo` mode) back to `live` mode leaves demo checklist counts or demo hosts visible.
- **How to avoid:** Always key onboarding state and clear transient wizard state on `dataMode` or `activeTenantId` change (`useEffect` cleanup).

### Pitfall 4: No external URLs (Air-Gap Violation)
- **What goes wrong:** Using external image/GIF URLs for `U2-08` in-context help previews violates the air-gap rule and `U18-09`.
- **How to avoid:** Ship all walkthrough previews in `InContextHelpDrawer` as inline `<svg>` diagrams styled with `tokens` CSS variables.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|---|---|---|---|---|
| Node.js / npm | UI build & Vitest | ✓ | Verified (`ui/` Vitest ran `15.04s`, 19 files, 104 tests passed) | — |
| Vitest | Unit & component tests | ✓ | `^5.1.2` (`ui/package.json:45`) | — |
| Playwright | E2E & visual tests | ✓ | `^1.65.2` (`ui/package.json:34`, specs in `e2e/`) | — |

## Validation Architecture

### Test Framework
| Property | Value |
|---|---|
| Framework | Vitest `5.1.2` + `@testing-library/react` `16.3.0` + Playwright `1.65.2` |
| Config file | `ui/package.json` (`"test": "vitest run"`), `e2e/*.spec.ts` |
| Quick run command | `Push-Location ui; npm test; Pop-Location` |
| Typecheck command | `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| U2-01, U2-09 | Setup checklist live completion, dismissal, role-specific Home (`admin`/`operator`/`viewer`) | unit/component | `Push-Location ui; npx vitest run packages/mfe-overview/src/OverviewView.test.tsx; Pop-Location` | ✅ (extend) |
| U2-02, U2-03 | Add-server wizard (ephemeral token, OS tabs, host polling) & Remote monitoring wizard (`SecretRefField`, test connection) | unit/component | `Push-Location ui; npx vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx; Pop-Location` | ✅ (extend) |
| U2-04, U2-05, U2-06, U2-08 | Welcome card, Guided tour keyboard nav (`Escape`/`Next`/`Back`), Sample data mode toggle, In-context `?` Help Drawer | unit/component | `Push-Location ui; npx vitest run packages/shell/src/AppShell.test.tsx packages/shell/src/__tests__/HelpPage.test.tsx; Pop-Location` | ✅ (extend) |
| U2-07 | Contextual `EmptyState` across all 7 MFE views | unit/component | `Push-Location ui; npx vitest run packages/design-system/src/__tests__/Primitives.test.tsx; Pop-Location` | ✅ (extend) |
| Regression | Existing navigation, truth parity, and theme E2E | e2e | `npx playwright test e2e/navigation.spec.ts e2e/truth.spec.ts e2e/theme.spec.ts` | ✅ |

### Wave 0 Gaps
None — existing Vitest (19 files, 104 tests) and Playwright (`e2e/`) infrastructure covers all phase requirements.

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---|---|---|
| V2 Authentication | yes | Single-use enrollment tokens (`hb_enroll_*`) stored hashed in DB (`connections.py:1474`), ephemeral in React `useState` only |
| V4 Access Control | yes | Role-based UI (`admin` / `operator` / `viewer` / `auditor`) + backend `require_role("operator", "admin")` on token/connector creation |
| V5 Input Validation | yes | `validateSecretRef` (`connections.py:58`, `validation.ts`) blocks inline secrets; `validateEndpointUrl` + SSRF `allow_private` |
| V6 Cryptography | no | Server-side SHA-256 token hashing (`hash_bearer_token`) already implemented |

### Known Threat Patterns for Onboarding
| Pattern | STRIDE | Standard Mitigation |
|---|---|---|
| Plaintext enrollment token or API token persisted to `localStorage` or Redux | Information Disclosure | Keep `EnrollmentTokenCreated` strictly in component `useState`; clear on unmount/mode/tenant switch (`AgentOnboardingTab.tsx:107-126`) |
| Inline secrets pasted into remote monitoring wizard | Information Disclosure | Use `SecretRefField` + `validateSecretRef` rejecting `bearer `, `sk-`, `password=`, PEM headers, JWTs |
| SSRF via "Test connection" in remote monitoring wizard | Tampering / Elevation | Route any backend probe through `resolve_and_pin_url` (`app/ssrf.py`) respecting `allow_private` |

## Open Questions (RESOLVED)

1. **How should `U2-03` "Test connection" work given `/api/v1/connections/connectors/{id}/sync` does not currently probe the network?**
   - **Resolution:** Add a lightweight, SSRF-pinned `POST /api/v1/connections/connectors/test` (or `/connectors/{id}/test`) endpoint in `api/app/routers/connections.py` (or reuse `resolve_and_pin_url` + TCP/HTTP head check with plain-language error mapping for DNS, TLS, timeout, and auth) AND support client-side preflight validation (`validateEndpointUrl`, `validateSecretRef`) + demo-mode simulation in `RemoteMonitoringWizard`. That way `"Test connection"` works end-to-end in both Live and Demo modes with clear plain-language errors.
2. **Will `U2-04` Welcome screen break `e2e/navigation.spec.ts` or `e2e/truth.spec.ts`?**
   - **Resolution:** No, provided it is implemented as a non-blocking, dismissible `WelcomeCard` on Home (`OverviewView`) rather than a blocking `<dialog>` modal on initial load, and does not render an extra `HummingbirdLogo` (`data-testid="hummingbird-logo"`). It can still be re-opened on demand from `Help > Guides`.
3. **Where do `U2-01` checklist counts for Alert Rules and Notification Channels come from?**
   - **Resolution:** `activeHosts`, `connectors`, and `ai_engine` come from `summarySlice` / `OverviewResponse`. Alert rules count and notification channels count come from `GET /api/v1/alerts/rules` (`alerts.py:431`) and `GET /api/v1/alerts/webhooks` (`alerts.py:474`), fetched inside `SetupChecklistCard` *after* `OverviewView`'s initial `/api/v1/overview` call resolves (so `OverviewView.test.tsx:89` stays green).

## Sources

### Primary (HIGH confidence — read directly in this session)
- `.planning/phases/23-ui-first-run-experience-onboarding/23-CONTEXT.md` (lines 1–39)
- `ai-workspace/prompts/specs/03-improvement-ui.md` (lines 1–681)
- `api/app/routers/connections.py` (lines 1–250, 1170–1580)
- `api/app/routers/telemetry_profiles.py` (route decorators, lines 355–494)
- `api/app/routers/overview.py` (lines 1–160)
- `api/app/routers/alerts.py` (route decorators, lines 431–555)
- `api/app/routers/enterprise.py` (route decorators, lines 259–575)
- `ui/packages/mfe-connections/src/connectionsApi.ts` (lines 1–610)
- `ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx` (lines 1–250)
- `ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx` (lines 1–250)
- `ui/packages/mfe-connections/src/components/SecretRefField.tsx` (lines 1–102)
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` (lines 1–274)
- `ui/packages/mfe-overview/src/OverviewView.tsx` (lines 1–420)
- `ui/packages/mfe-overview/src/OverviewView.test.tsx` (lines 1–120)
- `ui/packages/shell/src/store/summarySlice.ts` (lines 1–200)
- `ui/packages/shell/src/store/uiShellSlice.ts` (lines 1–353)
- `ui/packages/shell/src/store/authSlice.ts` (lines 1–62)
- `ui/packages/shell/src/api/overviewApi.ts` (lines 1–64)
- `ui/packages/shell/src/layout/AppShell.tsx` (lines 1–250, 650–931)
- `ui/packages/shell/src/layout/HelpPage.tsx` (lines 1–304)
- `ui/packages/shell/src/router/AppRouter.tsx` (lines 1–200)
- `ui/packages/shell/src/i18n/en.json` (lines 1–278)
- `ui/packages/design-system/src/primitives/PageHeader.tsx` (lines 1–120)
- `ui/packages/design-system/src/primitives/Dialog.tsx` (lines 1–150)
- `ui/packages/design-system/src/primitives/Controls.tsx` (lines 140–219)
- `e2e/navigation.spec.ts`, `e2e/truth.spec.ts`, `e2e/theme.spec.ts`

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified in `ui/package.json` and executed `npm test` (19 files, 104 tests passed)
- Architecture & APIs: HIGH — all endpoints, slices, and components read directly from disk
- Pitfalls & E2E compatibility: HIGH — verified `OverviewView.test.tsx`, `e2e/navigation.spec.ts`, `e2e/truth.spec.ts`, `e2e/theme.spec.ts`

**Research date:** 2026-12-06
**Valid until:** 2027-01-05 (stable internal codebase)
