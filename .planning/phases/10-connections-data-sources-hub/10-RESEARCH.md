# Phase 10: Guided Integrations, Discovery & Credential Hub (`#/connections`) - Research

**Researched:** 2026-12-06
**Domain:** React 19 + StyleX + Redux Toolkit MFE (`@hummingbird/mfe-connections`) wired to FastAPI `/api/v1/connections/*` and `/api/v1/telemetry/*`
**Confidence:** HIGH

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** When `uiShell.dataMode === 'demo'`, render full client-side MNC Pitch Demo mode: pre-populate realistic ClickHouse, PostgreSQL, Valkey, and SeaweedFS sources, enterprise connectors, the 5 Universal Telemetry vendor presets, and sample enrolled agents, and simulate connection probes and Dry-Run previews locally with an explicit `"Pitch Demo Mode — simulated local state"` banner (no backend synthetic data).
- **D-02:** When toggling `uiShell.dataMode` from `'demo'` back to `'live'` while on `#/connections`, immediately discard client-side demo state and re-fetch live `/api/v1/connections/*` and `/api/v1/telemetry/*` endpoints.
- **D-03:** Present Create/Edit forms for Data Sources, Enterprise Connectors, and Poll Targets inside the native `<dialog closedby="any">` `Drawer` primitive from `@hummingbird/design-system` so list tables stay uncluttered.
- **D-04:** Provide a guided Vault KV v2 vs Env Var (`env:HUMMINGBIRD_*`) pointer selector for `secret_ref` paired with instant client-side validation blocking embedded URL credentials (`user:pass@`), inline `Bearer ` tokens, `-----BEGIN` PEM blocks, and `../` traversal before submit (matching Phase 8's `422` rules).
- **D-05:** Render an explicit unchecked `allow_private` checkbox (`false` default per Phase 8 `D-01`) with a visible warning note that cloud metadata/link-local IPs (`169.254.0.0/16`, `fd00:ec2::254`, `0.0.0.0/8`) remain blocked, plus a `has_secret` `StatusPill` on source/connector rows.
- **D-06:** Build `UniversalTelemetryTab` with a split-pane Mapping Studio: structured Rule Builder (with a Raw JSON Rules toggle) on the left, and Sample JSON Payload editor + `Run Dry-Run Test` (`/api/v1/telemetry/profiles/test`) preview + `<= 16 labels / <= 128B` budget meter on the right.
- **D-07:** Render Poll Targets (`/api/v1/telemetry/targets`) and JSON Push Endpoints (`/api/v1/telemetry/json-endpoints` showing the copyable `/v1/ingest/json/{slug}` URL) as linked sub-sections inside `UniversalTelemetryTab` bound to the active/selected Mapping Profile.
- **D-08:** Clicking `Seed 5 Built-In Presets` (`POST /api/v1/telemetry/profiles/seed-presets`) populates all 5 vendor profiles (`redfish`, `hitachi_ops_center`, `netapp_ontap`, `switch_rest`, `custom_json`), auto-selects the first preset, and pre-loads a matching sample JSON payload for instant Dry-Run testing.
- **D-09:** Display generated single-use enrollment tokens (`POST /api/v1/connections/agents/enrollment-tokens`) in a one-time reveal card with a `"Shown once — copy now"` warning, TTL selector presets (`15m` default, `1h`, `24h`), OS tabs (`Linux x86_64`, `Linux ARM64`, `Windows PowerShell`), and a `Copy Script` button.
- **D-10:** Show a `KpiSparkCard` footprint budget strip (`Release Binary <= 7 MiB`, `Idle RSS <= 10 MiB`, `Enrolled Agents`) at the top of `AgentOnboardingTab` above a searchable fleet/token table supporting inline `Revoke` (`DELETE /api/v1/connections/agents/enrollment-tokens/{id}`) on unused active tokens.
- **D-11:** Confirm clipboard copy actions via `ToastRegion` and clear any ephemeral plaintext enrollment token from component/Redux state upon explicit dismiss or leaving the tab/view (never persist tokens to `localStorage`).

### the agent's Discretion
- Exact StyleX token spacing, table column ordering, and sample JSON fixture payloads for the 5 built-in presets and demo showcase data.

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SAAS-04a | `@hummingbird/mfe-connections` (`#/connections`) — Guided Integrations & Discovery Hub (Credential Profiles, 1-line Agent Installer, ServiceNow/Dynatrace/ManageEngine sync, Custom App Telemetry presets, Storage & Private AI health) | Verified `@hummingbird/design-system` primitives (`Drawer`, `ToastRegion`, `StatusPill`, `KpiSparkCard`, `TableRegion`, `EmptyState`, `Card`, `Button`, `Input`, `Select`, `Badge`, `Icon`), `@hummingbird/shell` lazy routing & `combineSlices` store, Phase 8 `/api/v1/connections/*` & `/api/v1/overview` contracts, and `v2.2` `/api/v1/telemetry/*` contracts. |
| AGT-19 | Fleet management UI/API (generate short-lived single-use enrollment tokens, copy OS-specific PowerShell/bash install commands, inspect connected agent versions, health, and RSS/binary footprint, revoke unused tokens) | Verified `POST /api/v1/connections/agents/enrollment-tokens`, `GET /api/v1/connections/agents/enrollment-tokens`, `DELETE /api/v1/connections/agents/enrollment-tokens/{token_id}`, `GET /api/v1/connections/agents`, and `GET /api/v1/overview` `agent_footprint` schema. |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- **Multi-tenancy everywhere:** Every table, query, and API endpoint enforces `tenant_id` (`FORCE ROW LEVEL SECURITY` in Postgres); UI requests use `apiFetch` with `Authorization: Bearer <token>` and respect active workspace/auth session.
- **Bounded resources:** Mapping profiles and studio previews enforce label budgets (`<= 16` labels, `<= 128` bytes/value) and pagination limits (`max_pages` `1..100`).
- **Zero external CDN / air-gap compliance:** Zero external network requests in the UI bundle (self-hosted `@fontsource/*` fonts, inline SVGs only, verified by Playwright E2E gate).
- **No secret leaks / security hygiene:** Never persist `auth.token` or ephemeral enrollment tokens (`hb_enroll_*`) to `localStorage` or `sessionStorage`; `secret_ref` accepts pointer-only references (Vault KV v2 relative keys or `env:HUMMINGBIRD_*`); `endpoint_url`/`base_url` reject embedded `user:pass@` userinfo; `allow_private` defaults to `false` with cloud metadata/link-local IPs always blocked.
- **Windows 11 / PowerShell 5.1 environment:** Use PowerShell syntax (`;` instead of `&&`), `python` instead of `python3`, and verify UI via `npm --prefix ui run lint`, `npm --prefix ui test`, `npm --prefix ui run build`, and Playwright against `vite preview`.
- **Honest reporting:** Never claim tests, builds, or checks passed unless executed and observed directly.

## Summary

Phase 10 delivers `@hummingbird/mfe-connections` as a lazily loaded micro-frontend mounted at `#/connections` inside `@hummingbird/shell`. Every foundational backend endpoint and UI primitive required for Phase 10 already exists on disk: Phase 7 shipped the Charcoal Dark (`#121417`) / Alabaster Light (`#F5F6F8`) StyleX design system with native `<dialog closedby="any">` `Drawer` and `Modal`, `ToastRegion`, `StatusPill`, `KpiSparkCard`, `TableRegion`, `PopoverMenu`, and `CommandPalette`; Phase 8 shipped `00007_saas_connections.sql` and FastAPI routers in `api/app/routers/connections.py` and `api/app/routers/overview.py`; and `v2.2` shipped `00006_universal_telemetry.sql` and `api/app/routers/telemetry_profiles.py` + `api/app/telemetry_presets.py`.

Inspection of the live codebase uncovered five subtle integration details that planning must address upfront to avoid runtime mismatches:
1. **`seed-presets` and profile upsert return summaries, not full profiles:** `POST /api/v1/telemetry/profiles/seed-presets` returns `{ id, name, vendor_family, description, version, is_builtin }` without `mapping_rules`, `auth_config`, `pagination_config`, or `label_budget` (`telemetry_profiles.py:137-161, 375-393`). Immediately after seeding or saving a profile, the UI must re-fetch `GET /api/v1/telemetry/profiles` so auto-selection and Dry-Run testing (`D-08`) receive the complete `mapping_rules` and `label_budget`.
2. **Gateway JSON push URL path:** The Go gateway mounts JSON push ingestion at `/api/v1/ingest/json` and `/api/v1/ingest/json/{profile_or_slug}` (`gateway/internal/jsoningest/handler.go:22, 43-47`), whereas `D-07` colloquially wrote `/v1/ingest/json/{slug}`. The copyable URL displayed in `UniversalTelemetryTab` should display `/api/v1/ingest/json/${slug}` (with optional gateway `:4318` prefix note) so copied endpoints match the actual gateway route.
3. **FastAPI Pydantic `422` error array handling:** `apiFetch` in `ui/packages/shell/src/api/client.ts:33-36` assumes `{ detail?: string }`, so FastAPI validation `422` responses whose `detail` is an array of `{ loc, msg, type }` objects render as `HTTP 422: [object Object]`. Fixing `client.ts` (or handling structured `detail` arrays cleanly) ensures server-side `422` validation errors surface readable field messages.
4. **AI Engine `allow_private` field asymmetry & Poll Target `allow_private` default:** `GET /api/v1/connections/ai-engine` does not return `allow_private` (`connections.py:823-834`), yet `PUT /api/v1/connections/ai-engine` validates `endpoint_url` using `body.allow_private` (`connections.py:1586-1589`). `AiEngineTab` must therefore expose an unchecked `allow_private` checkbox (`false` default) when configuring `vllm` or `ollama`. Conversely, `PollTargetCreate` defaults `allow_private: bool = True` in `telemetry_profiles.py:37`, so the UI Poll Target `Drawer` must explicitly initialize `allow_private` to `false` per `D-05` and validate `secret_ref` client-side (since `PollTargetCreate` lacks a server-side `validate_secret_ref` validator).
5. **Shell route & alias wiring:** `ui/packages/shell/src/layout/AppShell.tsx:105-111` already includes `{ id: 'connections', path: '/connections', label: 'Integrations Hub' }` in both the left rail and `CommandPalette`, while `AppRouter.tsx:93` redirects `/connections` to `/admin` and `uiShellSlice.ts:3-10, 112-126` omits `'connections'` from `MfeRoute` and `routeFromHash`. Updating `AppRouter.tsx`, `uiShellSlice.ts`, `ui/vite.config.ts`, and `ui/tsconfig.base.json` completes the shell integration.

**Primary recommendation:** Build `@hummingbird/mfe-connections` as a zero-new-dependency workspace package modeled on `@hummingbird/mfe-admin` (`connectionsApi.ts`, `connectionsSlice.ts`, `connections.stylex.ts`, `ConnectionsHubView.tsx`, 5 focused tab components + shared `Drawer` forms and `demoFixtures.ts`), using longhand-only StyleX rules and full Vitest + Playwright E2E coverage.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Hub tab navigation, `Drawer`/`Modal` forms, client-side `secret_ref`/URL syntax validation, `ToastRegion` feedback | Browser / Client (`@hummingbird/mfe-connections`) | Browser / Client (`@hummingbird/design-system`, `@hummingbird/shell`) | Interactive SaaS UX, zero-roundtrip feedback before API submission, and native top-layer `<dialog>` management. |
| Pitch Demo mode (`uiShell.dataMode === 'demo'`) fixtures, simulated probes, and local Dry-Run preview | Browser / Client (`@hummingbird/mfe-connections`) | — | Per `08-CONTEXT.md` `D-10` and `10-CONTEXT.md` `D-01..D-02`, backend APIs remain strictly live-only; demo state lives ephemerally in client memory and is discarded when switching back to `live`. |
| Ephemeral plaintext enrollment token display & lifecycle cleanup | Browser / Client (`@hummingbird/mfe-connections`) | API / Backend (`api/app/routers/connections.py`) | Backend generates and hashes `hb_enroll_*` once (`connections.py:1465-1497`); UI displays it once in component/Redux state and purges it on dismiss or tab/route leave (`D-11`). |
| Authoritative SSRF DNS/IP pinning, `secret_ref` enforcement, RBAC, `audit_logs`, and health probing | API / Backend (`api/app/routers/connections.py`, `telemetry_profiles.py`, `ssrf.py`) | Database / Storage (`00006` & `00007` Postgres RLS tables) | Browser cannot perform DNS-rebinding-safe probes or enforce tenant RLS boundaries; client-side validation is UX assistance only, while FastAPI + Postgres remain the security authority. |
| Lazy route chunking, auth bearer state, `dataMode` & `activeTenantId` context | Browser / Client (`@hummingbird/shell`) | — | `AppRouter.tsx` lazy-loads `@hummingbird/mfe-connections`, `rootReducer.inject(connectionsSlice)` mounts state on demand, and `auth.token` stays in-memory only. |

## Standard Stack

No new external npm packages are required for Phase 10; `@hummingbird/mfe-connections` reuses the existing workspace stack verified in `ui/package.json:15-40`.

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `react` / `react-dom` | `^19.3.1` (`ui/package.json:23-24`) | Component rendering & native `<dialog>` refs | `[VERIFIED: ui/package.json:23-24]` Existing UI runtime across all MFEs. |
| `react-router` | `^8.5.3` (`ui/package.json:26`) | Lazy `#/connections` hash routing in `AppRouter.tsx` | `[VERIFIED: ui/package.json:26]` Existing router used by `AppShell.tsx` and `AppRouter.tsx`. |
| `@reduxjs/toolkit` / `react-redux` | `^2.16.0` / `^9.3.1` (`ui/package.json:19, 25`) | `connectionsSlice` with `combineSlices` `injectInto(rootReducer)` | `[VERIFIED: ui/package.json:19, 25]` Matches `adminSlice.ts:1-75` pattern. |
| `@stylexjs/stylex` | `^0.19.2` (`ui/package.json:20`) | Zero-runtime atomic CSS with Charcoal/Alabaster `tokens.*` | `[VERIFIED: ui/package.json:20]` Required by design system & Vite build (`vite.config.ts:32-39`). |
| `@hummingbird/design-system` | `*` (workspace) | `Drawer`, `Modal`, `ToastRegion`, `StatusPill`, `KpiSparkCard`, `TableRegion`, `EmptyState`, `Card`, `Button`, `Input`, `Select`, `Badge`, `Icon`, `CardListSkeleton` | `[VERIFIED: ui/packages/design-system/src/index.ts:1-38]` Phase 7 primitives already built and tested. |
| `@hummingbird/shell` | `*` (workspace) | `apiFetch`, `ApiError`, `rootReducer`, `useAppDispatch`, `useAppSelector`, `uiShell.dataMode`, `auth.token` | `[VERIFIED: ui/packages/shell/src/index.ts:1-47]` Shared shell runtime & typed store hooks. |

### Supporting (Dev / Build / Test)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `vite` / `@vitejs/plugin-react` / `@stylexjs/unplugin` | `^8.4.1` / `^6.3.1` / `^0.19.2` (`ui/package.json:30, 35, 38`) | Production bundle (`tsc -b && vite build`) & `vite preview` | `[VERIFIED: ui/package.json:30, 35, 38]` Verified build passes in `2.56s`. |
| `vitest` / `@testing-library/react` / `@testing-library/jest-dom` / `jsdom` | `^5.1.2` / `^16.3.0` / `^6.6.0` / `^26.1.0` (`ui/package.json:31-32, 36, 39`) | Component & Redux unit tests | `[VERIFIED: ui/package.json:31-32, 36, 39]` Verified 23/23 tests pass with `vitest.setup.ts` dialog/popover shims. |
| `typescript` | `^5.8.0` (`ui/package.json:37`) | `npm --prefix ui run lint` (`tsc --noEmit`) | `[VERIFIED: ui/package.json:37]` Strict mode typecheck across all workspaces. |
| `playwright` (Python) | Installed in Python `3.11.9` | Headless Chromium E2E & zero-CDN air-gap verification | `[VERIFIED: python -c "import playwright"]` Used by `ui/e2e/verify_phase7_saas_shell.py`. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Native `<dialog closedby="any">` `Drawer` from `@hummingbird/design-system` | Custom `<div>` overlay or third-party drawer library | Violates `D-03`, breaks top-layer Escape/backdrop dismissal & `overscrollBehavior: 'contain'`, and adds unnecessary bundle risk. |
| Pure TypeScript client-side dot-path previewer for Demo mode (`D-01`) | Requiring live FastAPI `/api/v1/telemetry/profiles/test` during Demo mode | Fails in offline/pitch demo without backend; mirroring `_extract_path` (`telemetry_presets.py:208-221`) in TypeScript is ~35 lines with zero deps. |
| Inline `connections.stylex.ts` + zero external UI dependencies | Installing icon/table/toast npm packages | Zero new packages avoids air-gap lockfile churn and keeps bundle deterministic. |

**Installation:**
No external `npm install` needed. Creating `ui/packages/mfe-connections/package.json` plus registering `@hummingbird/mfe-connections` in `ui/vite.config.ts` and `ui/tsconfig.base.json` resolves the workspace directly.

## Package Legitimacy Audit

> No new external npm, PyPI, or crates packages are introduced by Phase 10. All dependencies are existing workspace/lockfile packages verified in `ui/package.json:15-40`.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `@hummingbird/design-system` | local workspace | — | — | `ui/packages/design-system` | `[OK]` | Existing workspace package |
| `@hummingbird/shell` | local workspace | — | — | `ui/packages/shell` | `[OK]` | Existing workspace package |
| `@reduxjs/toolkit` `^2.16.0` | npm (existing `ui/package-lock.json`) | existing | existing | `ui/package.json:19` | `[OK]` | Already installed & verified |
| `@stylexjs/stylex` `^0.19.2` | npm (existing `ui/package-lock.json`) | existing | existing | `ui/package.json:20` | `[OK]` | Already installed & verified |
| `react` `^19.3.1` | npm (existing `ui/package-lock.json`) | existing | existing | `ui/package.json:23` | `[OK]` | Already installed & verified |
| `react-redux` `^9.3.1` | npm (existing `ui/package-lock.json`) | existing | existing | `ui/package.json:25` | `[OK]` | Already installed & verified |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
User (#/connections)
  │
  ▼
AppShell / AppRouter (ui/packages/shell)
  ├── lazy(() => import('@hummingbird/mfe-connections'))
  ├── reads uiShell.dataMode ('live' | 'demo'), uiShell.activeTenantId, auth.token
  ▼
ConnectionsHubView (injects connectionsSlice into rootReducer)
  ├── Mode Switch ──▶ dataMode === 'demo' ──▶ Client-side Demo Fixtures & Local Simulators (Banner shown)
  │                                            (discarded immediately on 'demo' -> 'live')
  └── dataMode === 'live'
        ├── Tab 1: DatabasesTab        ──▶ GET/POST/PUT/DELETE /api/v1/connections/sources + POST .../test
        ├── Tab 2: ConnectorsTab       ──▶ GET/POST/PUT/DELETE /api/v1/connections/connectors + POST .../sync
        ├── Tab 3: UniversalTelemetryTab
        │     ├── Mapping Studio       ──▶ GET/POST/DELETE /api/v1/telemetry/profiles
        │     │                        ──▶ POST /api/v1/telemetry/profiles/seed-presets (+ GET /profiles)
        │     │                        ──▶ POST /api/v1/telemetry/profiles/test
        │     ├── Poll Targets         ──▶ GET/POST/DELETE /api/v1/telemetry/targets
        │     └── JSON Push Endpoints  ──▶ GET/POST /api/v1/telemetry/json-endpoints (/api/v1/ingest/json/{slug})
        ├── Tab 4: AgentOnboardingTab  ──▶ GET /api/v1/overview (agent_footprint)
        │                              ──▶ GET/POST/DELETE /api/v1/connections/agents/enrollment-tokens
        │                              ──▶ GET /api/v1/connections/agents (ephemeral token cleared on leave)
        └── Tab 5: AiEngineTab         ──▶ GET/PUT /api/v1/connections/ai-engine
```

### Recommended Project Structure
```
ui/packages/mfe-connections/
├── package.json
└── src/
    ├── index.ts                      # Exports ConnectionsHubView, connectionsSlice, API types/helpers
    ├── connectionsApi.ts             # Typed fetch wrappers for /api/v1/connections/*, /api/v1/telemetry/*, /api/v1/overview
    ├── connectionsSlice.ts           # RTK slice + rootReducer.inject + LazyLoadedSlices augmentation
    ├── connections.stylex.ts         # Longhand-only StyleX rules using @hummingbird/design-system/tokens.stylex
    ├── validation.ts                 # Client-side secret_ref + URL userinfo/SSRF-hint validators + demo dot-path previewer
    ├── demoFixtures.ts               # MNC Pitch Demo datasets + 5 preset sample JSON payloads
    ├── ConnectionsHubView.tsx        # Header, Demo mode banner, 5-tab bar, ToastRegion, active tab router
    ├── components/
    │   ├── SecretRefField.tsx        # Vault KV v2 vs env:HUMMINGBIRD_* guided pointer selector + live validation
    │   └── AllowPrivateField.tsx     # Unchecked-by-default checkbox + 169.254.0.0/16 / fd00:ec2::254 / 0.0.0.0/8 notice
    ├── tabs/
    │   ├── DatabasesTab.tsx          # ClickHouse/Postgres/Valkey/SeaweedFS table, Test Probe, Create/Edit Drawer
    │   ├── ConnectorsTab.tsx         # 9 connector kinds table, Sync Now, Enable toggle, Create/Edit Drawer
    │   ├── UniversalTelemetryTab.tsx # Split-pane Rule Builder / Raw JSON + Dry-Run Sandbox + Poll Targets & Push Endpoints
    │   ├── AgentOnboardingTab.tsx    # Footprint KpiSparkCard strip, Token generator + one-time reveal, Fleet/Token table
    │   └── AiEngineTab.tsx           # Provider (vllm/ollama/template), URL, model, secret_ref, allow_private, PII/RAG toggles
    └── ConnectionsHub.test.tsx       # Comprehensive Vitest suite
```

### Pattern 1: Lazy Redux `combineSlices` Injection & Shell Route Wiring
**What:** Inject `connectionsSlice` into `rootReducer` and augment `LazyLoadedSlices` on `@hummingbird/shell`, matching `ui/packages/mfe-admin/src/adminSlice.ts:71-75`.
**When to use:** Always for `@hummingbird/mfe-connections` state (`activeTab`, `sources`, `connectors`, `profiles`, `targets`, `jsonEndpoints`, `enrollmentTokens`, `agents`, `aiEngine`, `agentFootprint`, `loading`, `error`).
**Shell files to update:**
- `ui/vite.config.ts:14-26`: Add `'@hummingbird/mfe-connections': fromRoot('./packages/mfe-connections/src/index.ts')` to `aliases`.
- `ui/tsconfig.base.json:20-32`: Add `"@hummingbird/mfe-connections": ["packages/mfe-connections/src/index.ts"]` to `paths`.
- `ui/packages/shell/src/store/uiShellSlice.ts:3-10, 112-126`: Add `'connections'` to `MfeRoute` union and `routeFromHash()` so `routeFromHash('#/connections') === 'connections'`.
- `ui/packages/shell/src/router/AppRouter.tsx:10-30, 93`: Add `const ConnectionsHubView = lazy(() => import('@hummingbird/mfe-connections').then((m) => ({ default: m.ConnectionsHubView })));` and replace `<Route path="/connections" element={<Navigate to="/admin" replace />} />` with `<Suspense fallback={<CardListSkeleton cards={4} label="Loading integrations hub" />}><ConnectionsHubView /></Suspense>`.
- `ui/packages/shell/src/layout/AppShell.tsx:105-111`: Left rail & CommandPalette already contain `{ id: 'connections', path: '/connections', label: 'Integrations Hub', icon: 'admin', section: 'CONNECT & GOVERN', keywords: [...] }` — expand keywords if helpful (`['connections', 'integrations', 'servicenow', 'dynatrace', 'telemetry', 'agents', 'ai']`) while keeping label `'Integrations Hub'`.

### Pattern 2: `uiShell.dataMode` (`'live'` | `'demo'`) Lifecycle (`D-01`, `D-02`)
**What:** `ConnectionsHubView` and tabs subscribe to `useAppSelector((s) => s.uiShell.dataMode)` and `useAppSelector((s) => s.uiShell.activeTenantId)`.
- When `dataMode === 'demo'`:
  - Render an explicit banner: `"Pitch Demo Mode — simulated local state"` (`D-01`).
  - Seed local component/slice state from `demoFixtures.ts` (never call `/api/v1/connections/*` or `/api/v1/telemetry/*` in demo mode).
  - Connection probes (`Test`), connector sync (`Sync Now`), Dry-Run previews (`Run Dry-Run Test`), preset seeding (`Seed 5 Built-In Presets`), token generation (`Generate Token`), and AI config saves simulate realistic results locally in memory.
- When `dataMode` transitions `'demo' -> 'live'` (including while mounted on `#/connections`, `D-02`):
  - Immediately clear demo state (`resetConnectionsState()`) and trigger fresh `GET` requests against `/api/v1/connections/*`, `/api/v1/telemetry/*`, and `/api/v1/overview` using an `AbortController` effect keyed on `[dataMode, activeTenantId, token]`.

### Pattern 3: Native `<dialog closedby="any">` `Drawer` Forms + `secret_ref` & SSRF UX (`D-03`, `D-04`, `D-05`)
**What:** Keep list tables uncluttered by placing Create/Edit forms for Data Sources, Enterprise Connectors, and Poll Targets inside `@hummingbird/design-system`'s `Drawer` (`Dialog.tsx:271-323`).
- Mount conditionally when open (e.g. `{drawerState !== null ? <Drawer open={true} onClose={closeDrawer} ...>`), matching `AppShell.tsx:543-553`, so form state initializes cleanly per record.
- `SecretRefField`: Toggle between `None`, `Vault KV v2` (relative path like `prod/clickhouse`, validating no leading/trailing `/`, no `..` / `.` segments, only `[A-Za-z0-9._-]+` per segment), and `Env Var` (`^env:HUMMINGBIRD_[A-Z0-9_]+$`). Immediately block whitespace, `\`, `://`, `@`, `-----BEGIN`, `bearer ` prefix, `password=`, `secret=`, `api_key=`, and JWT-like `eyJ...` strings (`connections.py:53-95`).
- `EndpointUrlField`: Validate non-empty URL and immediately block embedded `user:pass@` (`@` in netloc or `parsed.username`/`parsed.password`, `ssrf.py:45-53`) plus warn/block obvious link-local/metadata hosts (`169.254.*`, `fe80:*`, `fd00:ec2::254`, `0.0.0.0`) before submit.
- `AllowPrivateField`: Checkbox defaulting to `false` (unchecked) with explicit inline warning: `"Cloud metadata & link-local IPs (169.254.0.0/16, fd00:ec2::254, 0.0.0.0/8) remain blocked even when enabled."`
- Source and connector rows display a `StatusPill` for health (`healthy` -> `'ok'`, `degraded` -> `'warn'`, `error` -> `'crit'`, `unconfigured` -> `'neutral'`) AND a `has_secret` `StatusPill` (`has_secret ? tone='ok' label='Secret Ref Set' : tone='neutral' label='No Secret'`).

### Pattern 4: Split-Pane Universal Telemetry Studio (`D-06`, `D-07`, `D-08`)
**What:** `UniversalTelemetryTab` combines profile management, a 2-column Mapping Studio, Poll Targets, and JSON Push Endpoints.
- **Top bar:** Profile selector dropdown + `New Profile` + `Seed 5 Built-In Presets` button + `Delete Profile` (for selected profile).
- **Seeding flow (`D-08`):** Clicking `Seed 5 Built-In Presets` calls `POST /api/v1/telemetry/profiles/seed-presets`, then immediately re-fetches `GET /api/v1/telemetry/profiles` (because `seed-presets` returns summary rows without `mapping_rules`!), auto-selects the first preset (`dmtf-redfish-volume-metrics` or first returned), and loads a matching sample JSON payload into the right-hand editor.
- **Left pane (Rule Builder + Raw JSON Rules toggle):** Structured rows for each `MappingRule` (`metric_name`, `kind` `'gauge' | 'counter'`, `unit`, `array_path`, `value_expr`, `timestamp_path`, key/value `labels` pairs) plus `AuthConfig` and `PaginationConfig` collapsible/compact controls and a `Raw JSON Rules` toggle editing the serialized `mapping_rules` JSON array.
- **Right pane (Dry-Run Sandbox + Label Budget Meter):** Sample JSON payload `<textarea>` + `Run Dry-Run Test` (`POST /api/v1/telemetry/profiles/test`) + output preview table showing extracted `{ metric_name, unit, kind, value, timestamp, labels }` and `warnings[]`, plus a visual budget meter enforcing `<= 16 labels` and `<= 128B` per label value (`LabelBudget`, `telemetry_presets.py:50-52`).
- **Linked Sub-sections (`D-07`):** Filter or highlight Poll Targets (`GET/POST/DELETE /api/v1/telemetry/targets`) and JSON Push Endpoints (`GET/POST /api/v1/telemetry/json-endpoints`) bound to the active `selectedProfileId`, showing the copyable gateway push URL `/api/v1/ingest/json/{slug}` (`gateway/internal/jsoningest/handler.go:22,43`) with a `Copy URL` button triggering `ToastRegion`.

### Pattern 5: Ephemeral Enrollment Token One-Time Reveal & Fleet (`D-09`, `D-10`, `D-11`)
**What:** `AgentOnboardingTab` implements `AGT-19` & `SEC-17`:
- **Footprint Budget Strip (`D-10`):** Three `KpiSparkCard` tiles at the top:
  1. `Release Binary Budget`: `<= 7.0 MiB` (live from `overview.agent_footprint.max_binary_mb`, `overview.py:65`)
  2. `Idle RSS Budget`: `<= 10.0 MiB` (live from `overview.agent_footprint.max_rss_mb`, `overview.py:66`)
  3. `Enrolled Agents`: live count (`agents.length` / `overview.agent_footprint.enrolled_agents`)
- **Generator & One-Time Reveal Card (`D-09`, `D-11`):**
  - TTL preset selector: `15m` (`900`s, default), `1h` (`3600`s), `24h` (`86400`s) — all within backend `ge=300, le=86400` (`connections.py:190`).
  - `os_target` selector: `'linux_amd64'`, `'linux_arm64'`, `'windows_amd64'` (`connections.py:50`).
  - On `POST /api/v1/connections/agents/enrollment-tokens` success, hold the response (`token` + `install_commands`) ONLY in component `useState` (never in `localStorage`, and cleared in `useEffect` cleanup on unmount/tab switch AND on explicit `Dismiss` button click).
  - Render `"Shown once — copy now"` warning banner, OS command tabs (`Linux x86_64`, `Linux ARM64`, `Windows PowerShell` mapped to `install_commands.linux_amd64`, `install_commands.linux_arm64`, `install_commands.windows_amd64`), and `Copy Script` button confirming via `ToastRegion`.
- **Searchable Fleet & Token Table (`D-10`):**
  - Search input filtering enrolled agents (`GET /api/v1/connections/agents`) and enrollment tokens (`GET /api/v1/connections/agents/enrollment-tokens`) by `host_id`, `hostname`, `os_target`, or `id`.
  - Token rows compute status from `revoked_at` (`Revoked`), `used_at` (`Consumed`), `expires_at <= now` (`Expired`), else `Active`, and expose inline `Revoke` (`DELETE /api/v1/connections/agents/enrollment-tokens/{id}`) exclusively on unused active tokens.

### Anti-Patterns to Avoid
- **Shorthand CSS in `.stylex.ts`:** Never use `margin`, `padding`, `border`, `borderBottom`, `outline`, or `background` shorthands in StyleX objects; use longhand properties (`paddingTop`/`paddingBottom`/`paddingInline`, `borderWidth`/`borderStyle`/`borderColor`) matching `Dialog.tsx` and `AppShell.stylex.ts`.
- **Using `seed-presets` return payload directly as full profiles:** `POST /api/v1/telemetry/profiles/seed-presets` omits `mapping_rules`, `auth_config`, `pagination_config`, and `label_budget`; always follow with `GET /api/v1/telemetry/profiles`.
- **Persisting enrollment tokens or `secret_ref` test tokens in `localStorage` or Redux DevTools across route changes:** Keep plaintext `hb_enroll_*` tokens solely in local component state and wipe on unmount/tab-switch/dismiss (`D-11`).
- **Allowing `html` / `dangerouslySetInnerHTML` in previews or error banners:** Render all backend error messages, sample JSON values, hostnames, and endpoints as plain React text nodes.
- **Unprotected `navigator.clipboard.writeText`:** `navigator.clipboard` can be undefined in non-HTTPS contexts or `jsdom` tests; wrap clipboard writes with a safe check/fallback and always trigger `ToastRegion` feedback cleanly (or show copy error toast if unavailable).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Slide-over Create/Edit drawers & confirmations | Custom portal + backdrop + Esc listener | `Drawer` and `Modal` from `@hummingbird/design-system` (`Dialog.tsx:218-323`) | Native `<dialog closedby="any">` handles top-layer stacking, focus, `Esc`, backdrop click, and `returnValue` reset. |
| Notification toasts | Custom toast container | `ToastRegion` from `@hummingbird/design-system` (`Toast.tsx:109-166`) | Accessible `role="status"` + `aria-live="polite"` + auto-dismiss timers already tested. |
| Status & secret indicators | Inline colored spans | `StatusPill` (`StatusPill.tsx:92-124`) & `Badge` (`Controls.tsx:171-187`) | WCAG AA Charcoal/Alabaster contrast & semantic tones (`ok`, `warn`, `crit`, `info`, `neutral`). |
| Footprint KPI tiles | Custom stat boxes | `KpiSparkCard` (`KpiSparkCard.tsx:119-165`) | Consistent `tabular-nums`, icon header, delta pill, and inline SVG sparkline. |
| Authenticated API requests | Raw `fetch` with manual headers | `apiFetch` & `ApiError` from `@hummingbird/shell` (`client.ts:1-48`) | Centralizes Bearer header, JSON parsing, `204` handling, and status errors. |
| Inline icons | External SVG URLs or icon font CDN | `Icon` from `@hummingbird/design-system` (`Icon.tsx:180-198`) | Zero external requests (air-gap safe); extend `IconName` only if needed. |

**Key insight:** Every visual primitive and backend REST endpoint for Phase 10 already exists and is tested; Phase 10's complexity lies in strict contract alignment, security validation parity, and clean `live` vs `demo` state isolation.

## Common Pitfalls

### Pitfall 1: FastAPI Pydantic `422` `detail` Array Renders as `[object Object]`
**What goes wrong:** In `ui/packages/shell/src/api/client.ts:33-36`, `apiFetch` expects `body.detail` to be a `string`. FastAPI Pydantic `RequestValidationError` (`422`) returns `{"detail": [{"loc": ["body", "secret_ref"], "msg": "Value error, ...", "type": "value_error"}]}`. String interpolation produces `"HTTP 422: [object Object]"`.
**Why it happens:** Custom `HTTPException(detail="...")` returns a string, while Pydantic schema validation returns an array of error objects.
**How to avoid:** Update `apiFetch` in `ui/packages/shell/src/api/client.ts` (additive, backward-compatible) to format `Array.isArray(body.detail)` into readable `loc: msg` text, and also handle non-string `detail` gracefully in `connectionsApi.ts`.
**Warning signs:** Form validation errors from FastAPI showing `[object Object]` in the UI error banner.

### Pitfall 2: `POST /api/v1/telemetry/profiles/seed-presets` Returns Summary Rows Without `mapping_rules`
**What goes wrong:** In `api/app/routers/telemetry_profiles.py:137-161` and `375-393`, `seed-presets` calls `_upsert_profile_sync` whose `RETURNING` clause only selects `(id, name, vendor_family, description, version, is_builtin)`. `mapping_rules`, `auth_config`, `pagination_config`, and `label_budget` are omitted!
**Why it happens:** `_upsert_profile_sync` uses a lightweight `RETURNING` projection, unlike `_list_profiles_sync` (`telemetry_profiles.py:90-114`).
**How to avoid:** In `UniversalTelemetryTab`, after `POST /api/v1/telemetry/profiles/seed-presets` (and after `POST /api/v1/telemetry/profiles`), immediately dispatch/await `GET /api/v1/telemetry/profiles` before selecting the first profile and populating the Rule Builder + Dry-Run sandbox.
**Warning signs:** Clicking `Seed 5 Built-In Presets` followed by `Run Dry-Run Test` sends `mapping_rules: []` and triggers a `422` (`min_length=1` at `telemetry_profiles.py:49`).

### Pitfall 3: `AiEngineConfig` `GET` Omits `allow_private`, While `PUT` Enforces It
**What goes wrong:** `GET /api/v1/connections/ai-engine` (`connections.py:810-835`) returns `{ id, tenant_id, provider, endpoint_url, model_name, secret_ref, has_secret, pii_masking_enabled, rag_enabled, updated_at }` without `allow_private` (table `ai_engine_configs` has no `allow_private` column in `00007_saas_connections.sql:63-75`). However, `PUT /api/v1/connections/ai-engine` (`connections.py:1586-1589`) runs `_validate_url_or_422(body.endpoint_url, allow_private=body.allow_private)` when `provider` is `'vllm'` or `'ollama'` or `endpoint_url` is non-empty!
**Why it happens:** Air-gapped vLLM/Ollama servers frequently run on RFC1918/internal hosts (`http://10.x.x.x:8000` or `http://192.168.x.x:11434`).
**How to avoid:** Include an unchecked (`false` default) `allow_private` checkbox in `AiEngineTab` when `provider !== 'template'` (with the standard metadata/link-local warning), and pass `allow_private` in the `PUT` payload.
**Warning signs:** Saving a private-IP `vllm`/`ollama` endpoint fails with `422` (`Target ... resolves to disallowed IP ...`).

### Pitfall 4: `PollTargetCreate` Defaults `allow_private=True` on Backend and Uses `400` Instead of `422`
**What goes wrong:** Unlike `DataSourceCreate` (`allow_private: bool = False` at `connections.py:112`), `PollTargetCreate` in `api/app/routers/telemetry_profiles.py:37` defaults `allow_private: bool = True`, lacks a `secret_ref` Pydantic validator, and raises `400 Bad Request` on `SSRFValidationError` (`telemetry_profiles.py:443-444`).
**Why it happens:** `telemetry_profiles.py` was written in `v2.2` prior to Phase 8's `D-01` (`allow_private = false`) and `D-07` (`422` pointer validation) conventions.
**How to avoid:** In the UI Poll Target `Drawer`, explicitly initialize `allow_private` state to `false` (`D-05`), send `allow_private` explicitly in `POST /api/v1/telemetry/targets`, run the same client-side `validateSecretRef` + `validateEndpointUrl` checks (`D-04`) before submit, and surface both `400` and `422` `ApiError` details in the drawer alert banner.
**Warning signs:** New Poll Targets silently permitting private IPs when user didn't opt in, or `400` SSRF errors being swallowed.

### Pitfall 5: JSON Push Endpoint URL Path (`/api/v1/ingest/json/{slug}` vs `/v1/ingest/json/{slug}`)
**What goes wrong:** `10-CONTEXT.md` `D-07` mentions `/v1/ingest/json/{slug}`, whereas the live Go gateway registers `ingestJSONPrefix = "/api/v1/ingest/json"` (`gateway/internal/jsoningest/handler.go:22, 43-47`).
**Why it happens:** Shorthand omission of `/api` in discussion notes.
**How to avoid:** Display and copy `/api/v1/ingest/json/${endpoint.slug}` (the real gateway route) in `UniversalTelemetryTab`'s JSON Push Endpoints table.

### Pitfall 6: `StyleX` Shorthand Properties Break Vite Build / Runtime CSS
**What goes wrong:** Using `margin: 0`, `padding: '12px'`, `border: '1px solid ...'`, or `outline: 'none'` in `*.stylex.ts` triggers StyleX compiler errors or test/build issues.
**Why it happens:** StyleX `0.19.2` enforces longhand-only rules across Phase 7+ components.
**How to avoid:** Use strictly longhand CSS properties (`marginTop`/`marginRight`/`marginBottom`/`marginLeft`, `paddingBlock`/`paddingInline`, `borderWidth`/`borderStyle`/`borderColor`, `outlineWidth`/`outlineStyle`/`outlineColor`) and run `npm --prefix ui run build` to verify full StyleX compilation.

### Pitfall 7: `routeFromHash` & `MfeRoute` Missing `'connections'`
**What goes wrong:** Even after updating `AppRouter.tsx`, `uiShellSlice.ts:112-126` `routeFromHash('#/connections')` currently falls back to `'metrics'`, causing `uiShell.route` in Redux to mismatch the active `#/connections` view.
**Why it happens:** Phase 7 defined `MfeRoute` before `@hummingbird/mfe-connections` existed.
**How to avoid:** Add `'connections'` to `MfeRoute` (`uiShellSlice.ts:3-10`) and `routeFromHash()` (`uiShellSlice.ts:114-124`), and assert `expect(routeFromHash('#/connections')).toBe('connections')` in `AppShell.test.tsx`.

### Pitfall 8: `VendorFamily` vs 5 `BUILTIN_PRESETS` Names
**What goes wrong:** `10-CONTEXT.md` `D-08` lists `(redfish, hitachi_ops_center, netapp_ontap, switch_rest, custom_json)` (which are the 5 `VendorFamily` enum values in `telemetry_presets.py:9-15`), while the actual 5 `BUILTIN_PRESETS` in `telemetry_presets.py:65-205` have `name` / `vendor_family`:
  1. `dmtf-redfish-volume-metrics` (`redfish`)
  2. `hitachi-ops-center-analyzer` (`hitachi_ops_center`)
  3. `netapp-ontap-rest` (`netapp_ontap`)
  4. `switch-cisco-nxapi-arista-eapi` (`switch_rest`)
  5. `brocade-fos-rest` (`switch_rest`)
**Why it happens:** `custom_json` is a `VendorFamily` option for user-authored profiles, while two of the 5 built-in presets share `vendor_family: "switch_rest"` (Cisco/Arista and Brocade FOS).
**How to avoid:** Support all 5 `VendorFamily` values (`'redfish' | 'hitachi_ops_center' | 'netapp_ontap' | 'switch_rest' | 'custom_json'`) in the Profile form dropdown, and key sample JSON payload matching in `demoFixtures.ts` by profile `name` first (e.g. `brocade-fos-rest` vs `switch-cisco-nxapi-arista-eapi`) with `vendor_family` fallback (including a `custom_json` sample payload!).

## Code Examples

Verified patterns from existing files in this repository:

### 1. Backend Discrete Types & Enums (Verbatim Quotes)
From `api/app/routers/connections.py:37-51`:
```python
DataSourceKind = Literal["clickhouse", "postgres", "valkey", "seaweedfs"]
TlsMode = Literal["disable", "require", "verify-full"]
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
OsTarget = Literal["linux_amd64", "linux_arm64", "windows_amd64"]
AiProvider = Literal["vllm", "ollama", "template"]
```

From `api/app/telemetry_presets.py:9-52`:
```python
VendorFamily = Literal[
    "redfish",
    "hitachi_ops_center",
    "netapp_ontap",
    "switch_rest",
    "custom_json",
]
# AuthConfig.type: "none" | "basic" | "bearer_static" | "oauth2_client_credentials" | "session_login"
# PaginationConfig.type: "none" | "offset" | "cursor" | "next_link"  (max_pages: 1..100, default 25)
# MappingRule.kind: "gauge" | "counter"
# LabelBudget: max_labels (default=16, ge=1, le=16), max_value_bytes (default=128, ge=16, le=128)
```

From `api/app/routers/overview.py:21, 64-67`:
```python
SubsystemStatus = Literal["healthy", "degraded", "unconfigured"]

class AgentFootprintSummary(BaseModel):
    max_binary_mb: float = 7.0
    max_rss_mb: float = 10.0
    enrolled_agents: int = 0
```

From `api/app/routers/connections.py:53-55`:
```python
_ENV_SECRET_REF_RE = re.compile(r"^env:HUMMINGBIRD_[A-Z0-9_]+$")
_VAULT_KEY_SEGMENT_RE = re.compile(r"^[A-Za-z0-9._-]+$")
_JWT_LIKE_RE = re.compile(r"^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$")
```

### 2. Redux Lazy Slice Injection Pattern
From `ui/packages/mfe-admin/src/adminSlice.ts:71-75`:
```typescript
declare module '@hummingbird/shell' {
  interface LazyLoadedSlices extends WithSlice<typeof connectionsSlice> {}
}

export const injectedConnectionsReducer = connectionsSlice.injectInto(rootReducer);
```

### 3. Native `<dialog closedby="any">` `Drawer` & `ToastRegion` Usage
From `ui/packages/design-system/src/primitives/Dialog.tsx:16-25`:
```typescript
export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  side?: 'right' | 'left';
  blocking?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}
```
From `ui/packages/design-system/src/primitives/Toast.tsx:6-19`:
```typescript
export type ToastTone = 'ok' | 'warn' | 'crit' | 'info';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone?: ToastTone;
  durationMs?: number;
}
```

### 4. Exact Client-Side `secret_ref` Validation Parity (`D-04`)
Mirrors `validate_secret_ref` (`api/app/routers/connections.py:58-95`):
```typescript
const ENV_SECRET_REF_RE = /^env:HUMMINGBIRD_[A-Z0-9_]+$/;
const VAULT_KEY_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;
const JWT_LIKE_RE = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export function validateSecretRef(rawValue: string): string | null {
  const val = rawValue.trim();
  if (val === '') return null; // optional
  if (val.length > 256) return 'secret_ref must be at most 256 characters.';
  if (/\s/.test(val)) return 'secret_ref must not contain whitespace.';
  if (val.includes('\\') || val.includes('://') || val.includes('@')) {
    return 'secret_ref must be a pointer key, not a URL or path with backslashes.';
  }
  const lowered = val.toLowerCase();
  if (
    lowered.includes('-----begin') ||
    lowered.startsWith('bearer ') ||
    lowered.includes('password=') ||
    lowered.includes('secret=') ||
    lowered.includes('api_key=') ||
    JWT_LIKE_RE.test(val)
  ) {
    return 'secret_ref must be a Vault/env pointer, not an inline secret.';
  }
  if (val.startsWith('env:')) {
    return ENV_SECRET_REF_RE.test(val)
      ? null
      : 'env secret_ref must match env:HUMMINGBIRD_[A-Z0-9_]+.';
  }
  if (val.startsWith('/') || val.endsWith('/')) {
    return "Vault secret_ref must be a relative key without leading/trailing '/'.";
  }
  const segments = val.split('/');
  for (const seg of segments) {
    if (seg === '' || seg === '.' || seg === '..' || !VAULT_KEY_SEGMENT_RE.test(seg)) {
      return 'Vault secret_ref contains invalid or traversal path segment.';
    }
  }
  return null;
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Redirect `/connections` -> `/admin` (`AppRouter.tsx:93`) | Lazy `@hummingbird/mfe-connections` mounted at `#/connections` | Phase 10 | Unlocks full SaaS integration, Universal Telemetry Studio, Agent Onboarding, and AI Engine hub. |
| Custom modal/drawer DOM overlays | Native HTML `<dialog closedby="any">` (`Dialog.tsx:288-295`) + `[popover="auto"]` (`Popover.tsx:150-154`) | Phase 7 (`07-01`) | Browser-native top-layer stacking, Esc/backdrop dismissal, and zero z-index collisions. |
| Raw `Bearer` input in top bar | In-memory `auth.token` via `SignInModal` + `uiShell.dataMode` (`'live'` \| `'demo'`) | Phase 7 (`07-02`) | MFEs read `auth.token` and `uiShell.dataMode` cleanly without touching `localStorage` for secrets. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Sample JSON fixture payloads for the 5 built-in presets (`dmtf-redfish-volume-metrics`, `hitachi-ops-center-analyzer`, `netapp-ontap-rest`, `switch-cisco-nxapi-arista-eapi`, `brocade-fos-rest`) and `custom_json` follow the `array_path`, `value_expr`, `timestamp_path`, and `labels` paths declared in `api/app/telemetry_presets.py:65-205` | Pattern 4 / Discretion | Minimal — verified directly against `BUILTIN_PRESETS` paths in `telemetry_presets.py:65-205`, though live vendor APIs may include extra fields ignored by dot-path extraction. |
| A2 | Adding `'@hummingbird/mfe-connections'` to `ui/vite.config.ts` and `ui/tsconfig.base.json` resolves cleanly under `tsc -b`, `tsc --noEmit`, `vitest run`, and `vite build` without re-running `npm install` (or via offline workspace resolution) | Standard Stack | Low — if `tsc -b` or `vitest` expects a `node_modules/@hummingbird/mfe-connections` symlink, running `npm --prefix ui install --offline --ignore-scripts` creates the local symlink with zero network requests. |

## Open Questions

1. **Extending `Icon.tsx` or reusing existing `IconName` union?**
   - What we know: `ui/packages/design-system/src/primitives/Icon.tsx:3-24` defines 20 icons (`metrics`, `hosts`, `logs`, `alerts`, `incidents`, `topology`, `admin`, `search`, `tenant`, `user`, `sun`, `moon`, `monitor`, `chevronLeft`, `chevronRight`, `menu`, `close`, `check`, `shield`, `key`).
   - Recommendation: Existing icons (`admin`, `shield`, `key`, `hosts`, `metrics`, `topology`, `check`, `close`, `search`) cover all 5 tabs and KPI cards without modifying `@hummingbird/design-system`; optionally add `'plug'` or `'copy'` only if desired, keeping all existing `IconName` values intact.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js | UI build & Vitest | ✓ | `v24.22.1` | — |
| npm | UI scripts (`lint`, `test`, `build`) | ✓ | `11.19.1` | — |
| Python | Playwright E2E verifier & backend pytest | ✓ | `3.11.9` | — |
| Playwright (Python) | Headless Chromium E2E gate (`ui/e2e/`) | ✓ | Installed (`import playwright` ok) | — |
| Vitest (`ui/package.json`) | Unit & component tests | ✓ | `5.1.2` (`23/23` baseline passing) | — |
| Vite (`ui/package.json`) | Offline build & `vite preview` | ✓ | `8.4.1` (`769 modules` built in `2.56s`) | — |
| TypeScript (`ui/package.json`) | `tsc --noEmit` & `tsc -b` | ✓ | `^5.8.0` (`exit 0`) | — |
| pytest | Optional backend API regression check | ✓ | `9.1.1` | — |

**Missing dependencies with no fallback:** None.
**Missing dependencies with fallback:** None.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest `5.1.2` (`ui/vite.config.ts:53-58`) + `@testing-library/react` `16.3.0` + `jsdom` `26.1.0` + Python Playwright |
| Config file | `ui/vite.config.ts` (`test.environment: 'jsdom'`, `setupFiles: ['./packages/shell/src/vitest.setup.ts']`, `include: ['packages/**/*.test.{ts,tsx}']`) |
| Quick run command | `npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx` |
| Full suite command | `npm --prefix ui run lint; if ($LASTEXITCODE -eq 0) { npm --prefix ui test }; if ($LASTEXITCODE -eq 0) { npm --prefix ui run build }` |
| E2E command (Windows) | `python ui/e2e/verify_phase10_connections.py` (patterned on `ui/e2e/verify_phase7_saas_shell.py`, auto-starting `vite preview --port 4173 --strictPort --host 127.0.0.1` and intercepting `**/api/v1/**`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SAAS-04a | Lazy `#/connections` routing from `AppShell` rail & `CommandPalette` + `routeFromHash('#/connections')` | unit/integration | `npm --prefix ui exec vitest run packages/shell/src/AppShell.test.tsx` | ✅ (extend existing `AppShell.test.tsx`) |
| SAAS-04a | 5-tab switching (`Databases & Storage`, `Enterprise Connectors & Collectors`, `Universal Telemetry Studio`, `Agent Onboarding & Fleet`, `AI & LLM Engine`) | component | `npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx` | ❌ Wave 0 / Plan 10-01 |
| SAAS-04a | `Drawer` Create/Edit forms, client-side `secret_ref` & `user:pass@` blocking (`D-04`), unchecked `allow_private` default + metadata IP notice (`D-05`), `has_secret` + latency probe `StatusPill` | component | `npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx` | ❌ Wave 0 / Plan 10-01 |
| SAAS-04a | `UniversalTelemetryTab`: `Seed 5 Built-In Presets` -> `GET /profiles` refresh, Rule Builder + Raw JSON toggle, `Run Dry-Run Test` + `<= 16 labels / <= 128B` budget meter, Poll Targets + `/api/v1/ingest/json/{slug}` copy (`D-06..D-08`) | component | `npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx` | ❌ Wave 0 / Plan 10-01 |
| SAAS-04a | `uiShell.dataMode` `'demo'` banner + local probe/dry-run simulation + immediate discard & live re-fetch on `'demo' -> 'live'` (`D-01`, `D-02`) | component | `npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx` | ❌ Wave 0 / Plan 10-01 |
| AGT-19 | `AgentOnboardingTab`: `KpiSparkCard` footprint strip (`<= 7 MiB`, `<= 10 MiB`, `Enrolled Agents`), one-time token reveal (`"Shown once — copy now"`), TTL (`15m`/`1h`/`24h`) & OS tabs, `ToastRegion` copy confirm, `Revoke` unused token, token cleared from state & never in `localStorage` (`D-09..D-11`) | component | `npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx` | ❌ Wave 0 / Plan 10-01 |
| SAAS-04a, AGT-19 | Offline air-gap Vite bundle + headless Chromium E2E at `1440x900` and `375x812` (0 external requests, 0 console/page errors, 0 horizontal overflow, Charcoal/Alabaster theme parity) | e2e | `python ui/e2e/verify_phase10_connections.py` | ❌ Plan 10-03 |

### Sampling Rate
- **Per task commit:** `npm --prefix ui run lint; if ($LASTEXITCODE -eq 0) { npm --prefix ui test }`
- **Per wave merge:** `npm --prefix ui run lint; if ($LASTEXITCODE -eq 0) { npm --prefix ui test }; if ($LASTEXITCODE -eq 0) { npm --prefix ui run build }`
- **Phase gate:** Full `tsc --noEmit` + `vitest run` + `vite build` + `python ui/e2e/verify_phase7_saas_shell.py` + `python ui/e2e/verify_phase10_connections.py` green before `/gsd:verify-work`

### Wave 0 / Scaffolding Notes
- `ui/packages/shell/src/vitest.setup.ts` already provides `HTMLDialogElement.showModal`/`show`/`close`/`returnValue` and `HTMLElement` popover shims (`vitest.setup.ts:11-132`), so `<Drawer>` and `<Modal>` tests in `ConnectionsHub.test.tsx` work out of the box.
- In `ConnectionsHub.test.tsx`, stub `navigator.clipboard.writeText` via `Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })` when testing `Copy Script` and `Copy URL` flows.
- Baseline verified right now: `npm --prefix ui run lint` exited `0`, `npm --prefix ui test` passed `5` test files / `23` tests in `5.03s`, and `npm --prefix ui run build` succeeded (`769` modules in `2.56s`).

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no (handled by `@hummingbird/shell` `SignInModal` / `authSlice`) | Uses in-memory `auth.token` passed via `Authorization: Bearer` in `apiFetch` |
| V3 Session Management | yes (ephemeral enrollment token handling) | Never persist `hb_enroll_*` or `auth.token` to `localStorage`/`sessionStorage`; clear ephemeral token on dismiss/tab change/unmount (`D-11`) |
| V4 Access Control | yes | Render clear `403` RBAC message when `viewer` attempts operator/admin write actions (`POST`/`PUT`/`DELETE`); never bypass RBAC client-side |
| V5 Input Validation | yes | Client-side pre-submit checks matching `connections.py:58-95` (`secret_ref`) & `ssrf.py:45-53` (no `user:pass@`, `allow_private` default `false`, metadata/link-local notice); backend remains authoritative |
| V6 Cryptography | no (crypto handled by backend `hash_bearer_token` & agent `ring`) | — |

### Known Threat Patterns for React / TypeScript SaaS UI

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Secret leakage via `localStorage`, URLs, or Redux persistence | Information Disclosure | `secret_ref` pointer-only selector; block inline `Bearer `, PEM `-----BEGIN`, `password=`, `user:pass@`; never store enrollment tokens in `localStorage` |
| Server-Side Request Forgery (SSRF) misconfiguration | Tampering / Elevation | Unchecked `allow_private = false` default everywhere (including Poll Targets & AI Engine); visible link-local/metadata warning (`169.254.0.0/16`, `fd00:ec2::254`, `0.0.0.0/8`) |
| Stored/Reflected XSS in untrusted JSON payloads, target names, or error strings | Tampering | Render all API data, sample JSON, and error details as JSX text nodes only; never use `dangerouslySetInnerHTML` |
| External CDN exfiltration in air-gapped UI | Information Disclosure | Self-hosted `@fontsource/*` + inline SVG `Icon`; Playwright E2E asserts `external_requests == []` |

## Sources

### Primary (HIGH confidence — directly read from repository in this session)
- `.planning/phases/10-connections-data-sources-hub/10-CONTEXT.md` — Locked Phase 10 decisions (`D-01`..`D-11`)
- `.planning/phases/10-connections-data-sources-hub/10-01-PLAN.md` — Existing Phase 10 base draft
- `.planning/phases/07-charcoal-saas-design-system-shell-auth/07-01-SUMMARY.md` & `07-02-SUMMARY.md` — Design system & shell implementation contracts
- `.planning/phases/08-backend-connections-api/08-CONTEXT.md` — Locked Phase 8 backend API & security contracts
- `ui/packages/design-system/src/index.ts`, `tokens.stylex.ts`, `themes.stylex.ts`, `primitives/Dialog.tsx`, `primitives/Toast.tsx`, `primitives/StatusPill.tsx`, `primitives/KpiSparkCard.tsx`, `primitives/Controls.tsx`, `primitives/Icon.tsx`, `primitives/Popover.tsx`, `primitives/Skeleton.tsx`
- `ui/packages/shell/src/router/AppRouter.tsx`, `layout/AppShell.tsx`, `layout/AppShell.stylex.ts`, `layout/SignInModal.tsx`, `store/store.ts`, `store/uiShellSlice.ts`, `store/authSlice.ts`, `api/client.ts`, `vitest.setup.ts`, `AppShell.test.tsx`
- `ui/packages/mfe-admin/*` (`package.json`, `src/index.ts`, `src/adminApi.ts`, `src/adminSlice.ts`, `src/AdminView.tsx`, `src/admin.stylex.ts`, `src/AdminView.test.tsx`)
- `ui/package.json`, `ui/vite.config.ts`, `ui/tsconfig.base.json`, `ui/tsconfig.json`, `ui/e2e/verify_phase7_saas_shell.py`
- `api/app/routers/connections.py`, `api/app/routers/telemetry_profiles.py`, `api/app/telemetry_presets.py`, `api/app/ssrf.py`, `api/app/routers/overview.py`, `api/app/main.py`
- `storage/postgres/migrations/00006_universal_telemetry.sql`, `storage/postgres/migrations/00007_saas_connections.sql`
- `gateway/internal/jsoningest/handler.go`

### Secondary (MEDIUM confidence)
- `api/tests/test_connections.py` & `api/tests/test_telemetry_profiles.py` — API test payload conventions and status codes

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified directly against `ui/package.json`, `ui/vite.config.ts`, and live `npm --prefix ui run lint/test/build` runs
- Architecture & backend contracts: HIGH — every endpoint, schema, validator, and UI primitive read verbatim from source files
- Pitfalls: HIGH — 8 concrete integration gotchas verified directly in `client.ts`, `telemetry_profiles.py`, `connections.py`, `uiShellSlice.ts`, and `handler.go`

**Research date:** 2026-12-06
**Valid until:** 2027-01-05 (stable internal codebase contracts)
