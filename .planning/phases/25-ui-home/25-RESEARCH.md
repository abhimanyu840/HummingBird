# Phase 25 (U4): Home (replaces Command Center) — Research

**Researched:** 2026-12-06
**Domain:** React 19 + TypeScript + StyleX + Redux Toolkit Home MFE (`@hummingbird/mfe-overview`), Shell state (`@hummingbird/shell`), Design System (`@hummingbird/design-system`), and FastAPI Control Plane (`api/app/routers/`)
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **U4-01: Health summary strip**
  - Four real numbers from `summarySlice` / `/api/v1/overview`:
    1. **Servers & devices** (`healthy / total` — e.g., `onlineHosts / activeHosts`)
    2. **Open problems** (count, with severity breakdown when available)
    3. **Alerts firing** (`firingCount`)
    4. **Data flowing** (`Yes` / `Delayed` / `Stopped` derived from real ingest/freshness)
  - Each card is clickable to the filtered page (`#/servers`, `#/problems`, `#/alert-rules`, `#/integrations`).
  - No sparklines unless real history exists.
- **U4-02: "Needs attention" list**
  - Top 5–10 ranked actionable items: open problems, hosts not reporting (`stale`/`offline`), failing integrations/connectors, expiring tokens/licenses (when available).
  - Each row shows: what, since when (relative time + exact on hover), impact, and one-click action (`View`, `Acknowledge` for open problems).
- **U4-03: "What changed recently"**
  - Timeline of recent deploys/config changes/new hosts/alert rule edits (when change events exist; otherwise audit-derived activity from `/api/v1/audit-logs` for permitted roles, or honest empty state when none/unpermitted).
- **U4-04: Setup checklist card (new workspaces)**
  - Reuse `SetupChecklistCard` from Phase 23 (`U2-01`) and collapse to a small `"Setup X/6"` chip when mostly done (e.g., `>= 4/6` or user-collapsed) while keeping full expandability.
- **U4-05: Service health snapshot**
  - List of key services with status and SLO state ONLY once `DIFF-03` exists; **until then, hide** (do not render fake service/SLO rows!).
- **U4-06: Replace giant 3D canvas (`F-21`)**
  - Remove `"Fleet Cluster Twin: Interactive 3D rack health across 0 fleet clusters"` (`FleetClusterTwin` / Babylon 3D canvas) from Home!
  - A compact 2D fleet map / summary by group/site/tag is allowed **only when host/cluster data exists** (never render an empty 3D canvas taking up screen space). Optional 3D view belongs under Service Map > `"3D view"` (Phase U10).
- **U4-07: Data freshness indicator**
  - `"Data flowing"` with last ingest time and per-source breakdown on click/expand (servers/agents, connectors, custom sources).
- **U4-08: Wallboard mode**
  - `"Open Wallboard"` button on Home (already moved from header in U1); read-only, auto-rotating, large fonts (readable from 3m on a TV), exit with `Escape`, configurable views/interval.
- **U4-09: Personalization**
  - Users can pin/unpin (or show/hide) Home sections (`Needs attention`, `What changed recently`, `Fleet summary`, `Data freshness`, `Setup checklist`), saved per user/workspace in `localStorage`.
- **U4-10: Empty-workspace Home**
  - When a workspace has no data yet (`activeHosts === 0 && openCount === 0 && firingCount === 0` in live mode): show hero explaining the value, the setup checklist, and `"Explore with sample data"` (without fake KPIs or empty 3D canvas).

### Constraints & Hard Rules
- **Truthful data only:** Zero hardcoded numbers, fake sparklines, or fake service/SLO rows (`U4-05`).
- **Offline / Air-gapped:** Zero external CDNs, fonts, scripts, or images.
- **Preserve U0–U3 guarantees:** Keep `summarySlice` parity (`e2e/truth.spec.ts`), `OverviewView.test.tsx` initial `GET /api/v1/overview` single-call or explicit assertions, `ErrorPanel`, `FreshnessBadge`, `WelcomeCard`, `SetupChecklistCard`, `PageHeader`, and `e2e/navigation.spec.ts` / `e2e/onboarding.spec.ts` passing!
- **Do NOT include U5+ tasks** (full Servers table, Metrics explorer, etc.) — keep strictly within `U4-01..U4-10`.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|---|---|---|
| U4-01 | Health summary strip (4 real numbers, clickable, no fake sparklines) | `summarySlice.ts` + `OverviewResponse` provide `online_hosts`/`active_hosts`, `open_incidents`, `firing_rules`, `metrics_per_sec`; `KpiSparkCard.tsx:161` already hides sparklines when omitted |
| U4-02 | "Needs attention" ranked list with one-click `View` / `Acknowledge` | `GET /api/v1/incidents?status_filter=open`, `POST /api/v1/incidents/{id}/acknowledge`, `GET /api/v1/hosts?window=1h`, `OverviewResponse.data_sources` & `connectors`, `GET /api/v1/auth/tokens` |
| U4-03 | "What changed recently" timeline | `GET /api/v1/audit-logs?limit=15&offset=0` (`auditor`/`admin` only; `403` handled gracefully for `viewer`/`operator`) |
| U4-04 | Setup checklist card collapse (`"Setup X/6"` chip) | `SetupChecklistCard.tsx` extended with `collapsed` toggle + auto-collapse at `completedCount >= 4` (with expand button) |
| U4-05 | Service health snapshot (hide until `DIFF-03`) | No `DIFF-03` SLO/service endpoint exists in `api/app/routers/` — omit completely |
| U4-06 | Remove giant 3D canvas (`BabylonFleetTwin`) from Home | Remove `BabylonFleetTwin.tsx` + `deriveFleetClusters` from `mfe-overview`; `@babylonjs/core` is unused outside `mfe-overview`; keep in root `ui/package.json` for Phase U10 |
| U4-07 | Data freshness indicator with per-source breakdown on click | Combine `FreshnessBadge` + expandable/clickable breakdown of `metrics_per_sec`, `data_sources`, `connectors`, and host `last_seen` |
| U4-08 | Wallboard mode (TV-readable, Escape exit, configurable views/interval) | `AppShell.tsx:406-482,692-748` + `uiShellSlice.ts:411-428` already implement HUD/rotation/Escape; add TV-scale typography & view selection |
| U4-09 | Personalization (pin/unpin Home sections in `localStorage`) | Follow `uiShellSlice.ts` per-tenant `localStorage` pattern (`hummingbird.homeSections.<tenantId>`) |
| U4-10 | Empty-workspace Home | Gate on `dataMode === 'live' && activeHosts === 0 && openIncidents === 0 && firingRules === 0` |
</phase_requirements>

---

## Project Constraints (from AGENTS.md)

- **Multi-tenancy everywhere:** Every table, query, and API endpoint enforces `tenant_id` (`FORCE ROW LEVEL SECURITY` in Postgres).
- **Offline / Air-gapped:** Zero external CDNs, fonts, scripts, or images (`e2e/onboarding.spec.ts` asserts zero external HTTP requests).
- **Truthful data & honest reporting:** Never hardcode numbers, badges, sparklines, or statuses; never claim scale or test results not run end to end.
- **UI tech stack:** React `19.3.1` + TypeScript + Vite + StyleX (`@stylexjs/stylex`) + Redux Toolkit (`@hummingbird/shell`) + `@hummingbird/design-system`.
- **i18n:** All user-visible copy must live in `ui/packages/shell/src/i18n/en.json` (`03-improvement-ui.md` Section 3.3 & Section 9).

---

## Summary

Phase 25 (U4) transforms `OverviewView.tsx` (`ui/packages/mfe-overview/src/OverviewView.tsx`, 550 lines) from the legacy "Command Center" (4 generic KPI cards + `BabylonFleetTwin` 3D rack canvas + raw subsystem tables) into a task-oriented **Home** screen where any persona can tell within 10 seconds if the workspace is healthy and what to do next.

The codebase already has strong foundations from Phases U0–U3:
- `summarySlice.ts` (`useFleetSummary`, `useProblemSummary`, `useAlertSummary`) and `api/app/routers/overview.py` already compute real `online_hosts`, `stale_hosts`, `offline_hosts`, `active_hosts`, `open_incidents`, `firing_rules`, `metrics_per_sec`, `data_sources`, and `connectors`.
- Live backend endpoints already exist for `"Needs attention"` (`GET /api/v1/incidents`, `POST /api/v1/incidents/{id}/acknowledge`, `GET /api/v1/hosts`, `GET /api/v1/auth/tokens`) and `"What changed recently"` (`GET /api/v1/audit-logs`), with **no new backend endpoints required** for U4.
- `AppShell.tsx` and `uiShellSlice.ts` already implement Wallboard mode (`Escape` exit, auto-rotation across `WALLBOARD_ROUTES`, Pause/Resume, `15s`/`30s`/`60s` intervals).

**Primary recommendation:** Refactor `OverviewView.tsx` into modular Home sections (`HealthSummaryStrip`, `NeedsAttentionCard`, `RecentChangesCard`, `DataFreshnessDrawer/Panel`, compact `FleetSummaryCard` when `activeHosts > 0`, collapsible `SetupChecklistCard`, and `EmptyWorkspaceHero` when live counts are zero), remove `BabylonFleetTwin.tsx` and synthetic `deriveFleetClusters` from `mfe-overview`, and run all secondary fetches **only after** `overview` resolves so `OverviewView.test.tsx`'s initial single-fetch assertion remains intact.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|---|---|---|---|
| Health summary strip (`U4-01`) | Browser / Client (`mfe-overview` + `summarySlice`) | API / Backend (`/api/v1/overview`) | Backend aggregates ClickHouse + Postgres counts; UI renders clickable cards from `summarySlice` |
| "Needs attention" ranking & Acknowledge (`U4-02`) | Browser / Client (`mfe-overview`) | API / Backend (`/api/v1/incidents`, `/api/v1/hosts`, `/api/v1/auth/tokens`) | Client merges and ranks open incidents, stale/offline hosts, degraded connectors/sources, and expiring tokens; mutations call `POST /api/v1/incidents/{id}/acknowledge` |
| "What changed recently" (`U4-03`) | Browser / Client (`mfe-overview`) | API / Backend (`/api/v1/audit-logs`) | Backend enforces `auditor`/`admin` RBAC; UI renders timeline or honest empty/unpermitted state |
| Setup checklist collapse (`U4-04`) | Browser / Client (`SetupChecklistCard`) | API / Backend (`/api/v1/alerts/*`, `/api/v1/auth/tokens`) | Collapse state is a client UX concern; completion counts come from live APIs |
| Wallboard TV mode & Personalization (`U4-08`, `U4-09`) | Browser / Client (`AppShell`, `uiShellSlice`, `OverviewView`) | — | Presentation/layout state persisted in `localStorage` per workspace |

---

## Standard Stack

### Core (Already Installed in `ui/package.json` & `ui/packages/mfe-overview/package.json`)
| Library | Version | Purpose | Why Standard |
|---|---|---|---|
| `react` | `^19.3.1` (`ui/package.json:27`) | UI rendering | Workspace standard [VERIFIED: `ui/package.json:27`] |
| `@reduxjs/toolkit` / `react-redux` | `^2.16.0` / `^9.3.1` (`ui/package.json:20,29`) | `summarySlice`, `uiShellSlice`, `authSlice` | Workspace standard [VERIFIED: `ui/package.json:20,29`] |
| `@stylexjs/stylex` | `^0.19.2` (`ui/package.json:21`) | Zero-runtime CSS styling | Workspace standard [VERIFIED: `ui/package.json:21`] |
| `@hummingbird/design-system` | `*` (`ui/packages/mfe-overview/package.json:10`) | `PageHeader`, `Card`, `KpiSparkCard`, `StatusPill`, `FreshnessBadge`, `ErrorPanel`, `EmptyState`, `Drawer`, `Badge`, `Button`, `Icon` | Workspace design system [VERIFIED: `ui/packages/mfe-overview/package.json:10`] |
| `@hummingbird/shell` | `*` (`ui/packages/mfe-overview/package.json:11`) | `apiFetch`, `useFleetSummary`, `useProblemSummary`, `useAlertSummary`, `useI18n`, `uiShellSlice` | Workspace shell [VERIFIED: `ui/packages/mfe-overview/package.json:11`] |

### Removed from `mfe-overview` (`U4-06`)
| Library | Current Location | Action |
|---|---|---|
| `@babylonjs/core` (`9.38.1`) | `ui/packages/mfe-overview/package.json:9` & `ui/package.json:16` | Remove from `ui/packages/mfe-overview/package.json` and delete `BabylonFleetTwin.tsx` from `mfe-overview`. Verified via workspace grep that `@babylonjs/core` is NOT imported in `mfe-topology` or any other package. Keep in root `ui/package.json` for Phase U10 (`Service Map > 3D view`). [VERIFIED: `ui/packages/mfe-overview/package.json:9`] |

---

## Codebase Findings & Integration Map

### 1. Current Home (`OverviewView.tsx`) & 3D Canvas (`U4-06`)
- `ui/packages/mfe-overview/src/OverviewView.tsx:46-48,377-398` lazy-loads `BabylonFleetTwin.tsx` (`"Fleet Cluster Twin"` / `"Interactive 3D rack health across {clusters.length} fleet clusters"`).
- `ui/packages/mfe-overview/src/overviewFixtures.ts:190-233` defines `deriveFleetClusters(overview)`, which **fabricates 6 synthetic cluster nodes** (`core-compute-01`, `edge-ingress-02`, etc. with hardcoded CPU/memory percentages) even in **live mode** whenever `overview` is loaded. Removing `BabylonFleetTwin.tsx` and `deriveFleetClusters` fixes both `F-21` and live-mode synthetic cluster fabrication.
- `ui/packages/mfe-overview/src/index.ts:2` exports `export { type FleetClusterNode } from './overviewFixtures';` — verify if anything outside `mfe-overview` imports `FleetClusterNode` before removing.
- **Role-specific cards (`OverviewView.tsx:248-347`):**
  - `admin` sees `SetupChecklistCard` (`!checklistDismissed`).
  - `operator` sees `data-testid="role-focus-operator"` (`Needs Attention` summary card).
  - `viewer`/`auditor` sees `data-testid="role-focus-viewer"` (`Workspace Health Summary` card).
  - Keep `role-focus-operator` / `role-focus-viewer` or integrate cleanly so `OverviewView.test.tsx:268-313` and `e2e/onboarding.spec.ts:181-184` continue to pass.

### 2. Health Summary Strip & Data Freshness (`U4-01`, `U4-07`)
- `ui/packages/shell/src/api/overviewApi.ts:37-54` and `api/app/routers/overview.py:85-101` return:
  - `active_hosts`, `online_hosts`, `stale_hosts`, `offline_hosts`, `agent_hosts`, `agentless_hosts`, `metrics_per_sec`
  - `open_incidents`, `firing_rules`, `alerts_total`, `noise_reduction_ratio`
  - `data_sources: DataSourceHealthItem[]` (`id`, `kind`, `name`, `status`, `latency_ms`, `last_checked_at`)
  - `connectors: ConnectorHealthItem[]` (`id`, `kind`, `name`, `enabled`, `status`, `last_sync_at`)
- **Backend gap check (`U4-01`, `U4-07`):** `OverviewResponse` does **not** include a top-level `last_ingest_at` timestamp or `incidents_by_severity` map.
  - **Servers & devices:** `onlineHosts / activeHosts` (subtitle: `{staleHosts} stale · {offlineHosts} offline` when > 0, or `{agentHosts} agent · {agentlessHosts} remote`). Clickable → `#/servers`.
  - **Open problems:** `openIncidents` (with severity breakdown computed from fetched `incidents` list once loaded, e.g., `2 critical · 1 warning`). Clickable → `#/problems`.
  - **Alerts firing:** `firingRules` (subtitle: `{alertsTotal} alert events` when > 0). Clickable → `#/alert-rules`.
  - **Data flowing:** Derived truthfully:
    - `Yes` (`ok`) when `metricsPerSec > 0` (or `onlineHosts > 0 && metricsPerSec > 0`)
    - `Delayed` (`warn`) when `metricsPerSec === 0 && (onlineHosts > 0 || staleHosts > 0)`
    - `Stopped` (`crit`) when `activeHosts > 0 && onlineHosts === 0 && staleHosts === 0 && metricsPerSec === 0`
    - `No data` (`neutral`) when `activeHosts === 0`
    - Clicking opens/expands the **Data Freshness** breakdown showing `lastFetchedAt`, `metricsPerSec`, `data_sources[].last_checked_at`, `connectors[].last_sync_at`, and latest host `last_seen` (from `/api/v1/hosts`), plus a link to `#/integrations`.
- `KpiSparkCard.tsx:161` already omits `<Sparkline>` when `sparkline` is `undefined`. Extend `KpiSparkCard` (or wrap in an accessible `<a>`/`<button>` with `href`/`onClick`) so each of the 4 cards is keyboard-clickable.

### 3. "Needs attention" & "What changed recently" (`U4-02`, `U4-03`)
- **Available Live APIs:**
  1. `GET /api/v1/incidents?status_filter=open` (`api/app/routers/alerts.py:520-527`, `incidents:read`) → `{ incidents: Incident[] }` (`id`, `title`, `status`, `severity`, `host_id`, `summary`, `created_at`).
  2. `POST /api/v1/incidents/{incident_id}/acknowledge` (`api/app/routers/alerts.py:543-552`, `incidents:write`) → updates status to `'acknowledged'`.
  3. `GET /api/v1/hosts?window=1h` (`api/app/routers/hosts.py:30-46`, `hosts:read`) → `{ hosts: HostSummary[] }` (`host_id`, `last_seen`, `series_count`, `status: 'online'|'stale'|'offline'`, `metrics_per_sec`, `source`). Filter `status !== 'online'` for not-reporting hosts.
  4. `OverviewResponse.data_sources` & `OverviewResponse.connectors` (`status === 'degraded' || status === 'error'`) → zero extra requests needed.
  5. `GET /api/v1/auth/tokens` (`api/app/routers/enterprise.py:653-659`, `tokens:read`) → `{ tokens: [...] }` for expiring API tokens (if `expires_at` is within 14 days).
  6. `GET /api/v1/audit-logs?limit=15&offset=0` (`api/app/routers/enterprise.py:342-349`, `require_role("auditor", "admin")`) → `{ items: [{ id, actor_id, action, resource_type, resource_id, metadata, created_at }] }`.
- **CRITICAL test constraint (`OverviewView.test.tsx:96`):**
  - `OverviewView.test.tsx:75-101` asserts `expect(fetchMock).toHaveBeenCalledTimes(1)` and `expect(url).toBe('/api/v1/overview')` **before** `resolveFetch(jsonResponse(sampleLiveOverview))`.
  - Therefore, all secondary fetches (`incidents`, `hosts`, `auth/tokens`, `audit-logs`) **MUST** only trigger in a `useEffect` gated on `overview !== null && !loading && dataMode === 'live' && Boolean(token)` (matching `SetupChecklistCard` at `OverviewView.tsx:248`), and use `Promise.allSettled` so `403` (e.g. `viewer`/`operator` on `/api/v1/audit-logs`) or `404` in partial mocks never throws an error banner over Home.

### 4. Setup Checklist Collapse, Wallboard, Personalization & Empty Home (`U4-04`, `U4-05`, `U4-08`, `U4-09`, `U4-10`)
- **Setup Checklist Collapse (`U4-04`):** `SetupChecklistCard.tsx:311-367` currently renders all 6 steps expanded. Add local/persisted `collapsed` state that defaults to collapsed (`"Setup X/6"` chip + `"Expand"` button) when `completedCount >= 4` (or user-toggled), while keeping a button to expand/collapse all 6 steps.
  - *Note for tests:* In `OverviewView.test.tsx:236-266` (demo mode, `completedCount === 6`), if auto-collapsed at `>= 4`, either expand in the test or check if `defaultExpanded` / chip text is asserted.
- **Service Health Snapshot (`U4-05`):** `DIFF-03` does not exist in `api/app/routers/`. Hide completely — do not render placeholder or fake service/SLO rows.
- **Wallboard Mode (`U4-08`):** `AppShell.tsx:206-213, 406-482, 692-748` and `uiShellSlice.ts:411-428` already provide full-screen wallboard mode, `Escape` key exit, Pause/Resume, `15s`/`30s`/`60s` interval buttons, `Next` button, and route rotation (`['/home', '/service-map', '/problems', '/metrics']`).
  - *Enhancement needed in U4:* Add TV-distance typography scaling (`fontSize` boost on KPIs/headings when `wallboardActive === true`) and configurable route toggles in the wallboard HUD so operators can choose which views rotate.
- **Personalization (`U4-09`):** Follow `uiShellSlice.ts:68-80, 468-483` (`localStorage` keyed by `activeTenantId`, e.g., `hummingbird.homeSections.<tenantId>`) to persist pinned/hidden Home sections (`needsAttention`, `recentChanges`, `fleetSummary`, `dataFreshness`, `setupChecklist`) with a `"Customize Home"` popover/bar.
- **Empty-Workspace Home (`U4-10`):** When `dataMode === 'live' && activeHosts === 0 && openIncidents === 0 && firingRules === 0`, render a focused empty-workspace hero (value summary, `SetupChecklistCard` for admin, `"Add your first server"` → `#/integrations?wizard=add-server`, and `"Explore with sample data"` → `dispatch(setDataMode('demo'))`), hiding empty 2D fleet summaries and empty tables.
  - *Note for `e2e/visual.spec.ts:19-21`:* `visual.spec.ts` stubs `**/api/v1/**` with `{}`. Ensure `OverviewView` handles `undefined` fields on `OverviewResponse` (`data.data_sources ?? []`, `data.connectors ?? []`, `data.active_hosts ?? 0`) without throwing, and regenerate `overview-dark-chromium-win32.png` / `overview-light-chromium-win32.png` snapshots after U4 UI changes.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Relative timestamps + hover ISO | Custom date math in `OverviewView` | `formatRelativeTime` from `@hummingbird/design-system` (`FreshnessBadge.tsx:21-39`) | Consistent relative formatting + `title={isoTitle}` |
| API error display | Custom alert banners | `ErrorPanel` + `serializeApiError` (`@hummingbird/design-system` / `@hummingbird/shell`) | Preserves U0-11 `causeClass`, `X-Request-ID`, retry |
| Empty states | Custom empty divs | `EmptyState` (`@hummingbird/design-system`) | Consistent icon, title, description, primary CTA |
| Wallboard rotation & Escape | New overlay in `mfe-overview` | `uiShellSlice` (`setWallboardActive`) + `AppShell.tsx` wallboard HUD | Already wired in `AppShell.tsx:692-748` |
| Onboarding checklist | New checklist component | `SetupChecklistCard` (`mfe-overview/src/components/SetupChecklistCard.tsx`) | Already queries `/api/v1/alerts/rules`, `/webhooks`, `/auth/tokens` |

---

## Common Pitfalls

### Pitfall 1: Breaking `OverviewView.test.tsx` Single-Fetch Assertion
- **What goes wrong:** Firing `/api/v1/incidents`, `/api/v1/hosts`, or `/api/v1/audit-logs` in the same `useEffect` as `fetchOverview` causes `fetchMock` to have >1 call before `fetchOverview` resolves, failing `OverviewView.test.tsx:96` (`expect(fetchMock).toHaveBeenCalledTimes(1)`).
- **How to avoid:** Trigger secondary fetches in a separate `useEffect` only when `overview !== null && !loading && dataMode === 'live' && Boolean(token)`.

### Pitfall 2: RBAC `403` on `/api/v1/audit-logs` Triggering ErrorPanel
- **What goes wrong:** `api/app/routers/enterprise.py:346` requires `auditor` or `admin` for `GET /api/v1/audit-logs`. `operator` and `viewer` users receive `403 Forbidden`.
- **How to avoid:** Treat `403` on `/api/v1/audit-logs` as "Audit activity visible to auditors and admins" (or hide/show honest note), never as a page-level `ErrorPanel`.

### Pitfall 3: `visual.spec.ts` Empty `{}` API Mock Crashing on Undefined Fields
- **What goes wrong:** `e2e/visual.spec.ts:20` fulfills all `/api/v1/**` routes with `'{}'`. Accessing `data.data_sources.map(...)` or `data.ai_engine.provider` without nullish coalescing throws `TypeError`.
- **How to avoid:** Always guard `data.data_sources ?? []`, `data.connectors ?? []`, `data.active_hosts ?? 0`, `data.ai_engine?.provider ?? 'template'`.

### Pitfall 4: Hardcoded/Synthetic Data in Live Mode
- **What goes wrong:** `deriveFleetClusters` in `overviewFixtures.ts` previously generated 6 fake clusters in live mode.
- **How to avoid:** Never call `overviewFixtures.ts` functions in `dataMode === 'live'`. Only use `DEMO_*` fixtures when `dataMode === 'demo'`.

---

## Validation Architecture

### Test Framework
| Property | Value |
|---|---|
| Unit / Component | `vitest` `^5.1.2` + `@testing-library/react` `^16.3.0` (`ui/package.json:13,38,45`) |
| E2E / Visual / A11y | `@playwright/test` `^1.65.2` + `@axe-core/playwright` `^4.14.1` (`ui/package.json:33-34`) |
| Quick run command | `npm --prefix ui test -- packages/mfe-overview/src/OverviewView.test.tsx` |
| Full UI test command | `npm --prefix ui test` |
| Typecheck command | `npm --prefix ui run lint` (`tsc --noEmit`) |

### Impacted Existing Tests to Update / Verify
- `ui/packages/mfe-overview/src/OverviewView.test.tsx` (update assertions for new KPI strip labels, removal of `fleet-twin-2d-fallback` / 3D canvas, `"Needs attention"`, `"What changed recently"`, checklist collapse chip, personalization, and empty-workspace hero)
- `ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx` (verify `summarySlice` parity, `Data flowing` / `FreshnessBadge`, empty state)
- `e2e/truth.spec.ts` (update Home KPI label selectors to match U4-01 while preserving exact seeded count assertions)
- `e2e/onboarding.spec.ts` (verify `SetupChecklistCard` expand/collapse + `WelcomeCard` + `role-focus-viewer`)
- `e2e/visual.spec.ts` (update `overview-dark-chromium-win32.png` and `overview-light-chromium-win32.png` snapshots)

---

## Open Questions (RESOLVED)

1. **Is `@babylonjs/core` used anywhere outside `mfe-overview`?**
   - **Resolved:** No. `Select-String` across `ui/packages/*/package.json` and `ui/packages/*/src/**/*.ts*` found `@babylonjs/core` only in `ui/packages/mfe-overview/package.json:9` (and root `ui/package.json:16`). Remove from `mfe-overview/package.json`, keep in root `ui/package.json` for Phase U10 (`Service Map > 3D view`).
2. **Are new backend endpoints needed for `"Needs attention"` (`U4-02`) or `"What changed recently"` (`U4-03`)?**
   - **Resolved:** No. `GET /api/v1/incidents?status_filter=open`, `POST /api/v1/incidents/{id}/acknowledge`, `GET /api/v1/hosts?window=1h`, `GET /api/v1/auth/tokens`, `GET /api/v1/audit-logs`, and `OverviewResponse` (`data_sources`, `connectors`) already exist and cover all required live data. `U4-05` (Service health/SLO) is explicitly hidden until `DIFF-03` exists.
3. **Does Wallboard mode (`U4-08`) already exist in `AppShell.tsx`?**
   - **Resolved:** Yes (`AppShell.tsx:406-482, 692-748`, `uiShellSlice.ts:411-428`). Phase U4 only needs to add TV-distance font scaling on Home/shell when `wallboardActive` is true and configurable view selection in the wallboard HUD.

---

## Sources

### Primary (HIGH confidence — Read directly from repository this session)
- `.planning/phases/25-ui-home/25-CONTEXT.md` (lines 1–42)
- `ai-workspace/prompts/specs/03-improvement-ui.md` (lines 1–681)
- `ui/packages/mfe-overview/src/OverviewView.tsx` (lines 1–550)
- `ui/packages/mfe-overview/src/BabylonFleetTwin.tsx` (lines 1–300)
- `ui/packages/mfe-overview/src/overviewFixtures.ts` (lines 1–233)
- `ui/packages/mfe-overview/src/components/SetupChecklistCard.tsx` (lines 1–368)
- `ui/packages/mfe-overview/src/OverviewView.test.tsx` (lines 1–314)
- `ui/packages/shell/src/api/overviewApi.ts` (lines 1–64)
- `ui/packages/shell/src/store/summarySlice.ts` (lines 1–200)
- `ui/packages/shell/src/store/uiShellSlice.ts` (lines 1–552)
- `ui/packages/shell/src/layout/AppShell.tsx` (lines 200–230, 400–485, 690–765)
- `ui/packages/design-system/src/primitives/KpiSparkCard.tsx` (lines 1–165)
- `ui/packages/design-system/src/primitives/FreshnessBadge.tsx` (lines 1–76)
- `api/app/routers/overview.py` (lines 1–396)
- `api/app/routers/alerts.py` (lines 93–108, 355–415, 515–564)
- `api/app/routers/hosts.py` (lines 1–46)
- `api/app/routers/enterprise.py` (lines 1–200, 335–370, 557–665)
- `e2e/truth.spec.ts` (lines 1–265), `e2e/onboarding.spec.ts` (lines 1–240), `e2e/visual.spec.ts` (lines 1–38)

## Metadata
- **Confidence breakdown:** Standard stack: HIGH · Architecture: HIGH · Pitfalls: HIGH
- **Research date:** 2026-12-06
- **Valid until:** 2027-01-05
