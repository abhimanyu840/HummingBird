# Phase 40: Pitch Kit and Demo Mode (`U19-01..U19-08`) - Research

**Researched:** 2026-12-13
**Domain:** React 19 + TypeScript + StyleX + Redux Toolkit (`ui/`), Playwright (`e2e/`), Docs (`docs/pitch.md`)
**Baseline Commit:** `297576a` (`docs(39): verify Phase 39 (U18: Quality, Testing and Measurement) complete`)
**Confidence:** HIGH (all key files and existing patterns verified directly on disk)

---

## Summary

Phase 40 (`U19-01..U19-08`) delivers an unmistakable, opt-in Demo Mode, a deterministic 10-minute scripted "Checkout is slow" scenario, automated Playwright pitch-deck screenshots, a Presenter Mode guided overlay, a resettable Evaluation Workspace ("Try with sample data"), a live-status "How it works" page, an optional ROI & Value panel, and `docs/pitch.md`.

Crucially, **significant foundational pieces already exist** in the codebase (474 `demoMode`/`dataMode`/`tone="demo"` references across `ui/packages`):
- `uiShellSlice.ts:52,97,426-439,795-801` already defines `DataMode = 'live' | 'demo'`, persists it to `localStorage` (`hummingbird.dataMode`), and defaults to `'live'`.
- `AppShell.tsx:1563-1580` already renders `<Banner tone="demo" ...>{t('onboarding.demoBanner.text')}</Banner>` with an `Exit Demo` button (`dispatch(setDataMode('live'))`).
- `mfe-incidents` (`IncidentListView.tsx:80-83`, `ProblemDetailView.tsx:266-426`, `AiEvidenceDrawer.tsx:43-55`) already contains the `"Checkout API is responding slowly"` / `checkout-api` -> `pg-primary-01` DB connection pool exhaustion story.
- `HelpPage.tsx:1072-1136` already implements `/help/status` (`/status`) fetching `GET /api/v1/workspace-status`.
- `AppShell.tsx:1631-1632` already mounts `<InContextHelpDrawer />` and `<GuidedTourOverlay />`.
- `e2e/visual.spec.ts:3-19` already defines `MAIN_ROUTES` (15 routes) and captures dark/light PNGs.

**Primary recommendation:** Build Phase 40 by unifying and extending these existing primitives—centralizing the "Checkout is slow" scenario into a deterministic timeline engine, adding a Presenter Mode overlay alongside `GuidedTourOverlay`, adding a "Try with sample data" evaluation workspace flow on `LoginPage.tsx` + `mfe-admin`, upgrading `/help/status` with an interactive "How it works" architecture diagram backed by `/api/v1/workspace-status`, adding a dedicated Playwright pitch-screenshot script, and writing `docs/pitch.md`. Zero new `npm`/`pip` packages are needed.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|---|---|---|---|
| `dataMode` (`live` \| `demo`), demo banner, Presenter Mode overlay | `ui/packages/shell` (`uiShellSlice.ts`, `AppShell.tsx`) | — | Global shell state & chrome owned by `shell` |
| Scripted "Checkout is slow" timeline & fixture state | `ui/packages/shell` or shared demo scenario store | `mfe-overview`, `mfe-incidents`, `mfe-alerts`, `mfe-topology` | Single deterministic timeline drives all MFEs coherently |
| "Try with sample data" Evaluation Workspace | `ui/packages/shell` (`LoginPage.tsx`) + `mfe-admin` | `api/` (optional tenant/workspace reset if live) | Isolated demo/sample tenant state, 1-click reset |
| "How it works" live-status diagram | `ui/packages/shell` (`HelpPage.tsx`) | `api/` (`GET /api/v1/workspace-status`) | Renders real component reachability from existing endpoint |
| ROI & Value panel | `ui/packages/mfe-overview` (`OverviewView.tsx`) | — | Home/Overview KPI surface; hidden until data exists or labeled Demo sample |
| Pitch deck screenshots | `e2e/` (Playwright) | `ai-workspace/screenshots/` | Automated browser capture in demo mode |
| Pitch script | `docs/pitch.md` | — | Documentation only |

---

## Requirement-by-Requirement Findings

### `U19-01`: Demo mode (opt-in, unmistakable)
- **What exists:**
  - `ui/packages/shell/src/store/uiShellSlice.ts:52` defines `export type DataMode = 'live' | 'demo';` and defaults to `'live'` (`loadStoredDataMode()` at `uiShellSlice.ts:426-439`).
  - `ui/packages/shell/src/layout/AppShell.tsx:1563-1580` renders `<div data-testid="demo-data-banner"><Banner tone="demo" actions={<button ... onClick={() => dispatch(setDataMode('live'))}>{t('onboarding.demoBanner.exitCta')}</button>}>{t('onboarding.demoBanner.text')}</Banner></div>`.
  - `ui/packages/shell/src/layout/HelpPage.tsx:786` has a toggle `store.dispatch(setDataMode(dataMode === 'demo' ? 'live' : 'demo'))`.
- **Gaps to close:**
  - Ensure `dataMode === 'demo'` is **opt-in only** (never auto-enabled in production builds) and clearly surfaced in **Profile / Admin** settings with a confirmation or explicit toggle.
  - Ensure the permanent banner text unambiguously reads `"DEMO DATA — not your production environment"` (via i18n `onboarding.demoBanner.text` in `en.json` / `es.json`).
  - Ensure consistent dataset coherence across Home (`mfe-overview`), Servers (`mfe-hosts`), Map (`mfe-topology`), Problems (`mfe-incidents`), Metrics (`mfe-metrics`), and Logs (`mfe-logs`).

### `U19-02`: Scripted demo scenario ("Checkout is slow")
- **What exists:**
  - `ui/packages/mfe-incidents/src/IncidentListView.tsx:80-83` has `DEMO_INCIDENTS` starting with `'Checkout API is responding slowly'`.
  - `ui/packages/mfe-incidents/src/ProblemDetailView.tsx:266-426` has the full root-cause story: `checkout-api-01` -> `pg-primary-01`, `'Deployment v2.14.8 rolled out to checkout-api'`, `'Checkout DB pool exhaustion after connection leak'`.
  - `ui/packages/mfe-incidents/src/AiEvidenceDrawer.tsx:43-55` has `topology_path: [host, 'checkout-api', 'pg-primary-01']`.
  - `ui/packages/mfe-overview/src/overviewFixtures.ts:13-164` has `DEMO_OVERVIEW`, `DEMO_HOSTS_SUMMARY`, `DEMO_ATTENTION_ITEMS`, `DEMO_RECENT_CHANGES`.
- **Gaps to close:**
  - Add a **deterministic "Play scenario" timeline controller** (e.g., `demoScenarioSlice` or `uiShellSlice` fields: `scenarioPlaying`, `scenarioStep` 0..5, `scenarioElapsedSec`) that advances through the 6 stages:
    1. Baseline healthy (`t=0m`)
    2. `"Checkout is slow"` latency spike (`t=2m`)
    3. Alerts storm (12+ raw alerts) (`t=4m`)
    4. Grouped into 1 Problem (`inc-demo-101`) (`t=6m`)
    5. Root cause identified (`pg-primary-01` DB connection pool exhausted after `v2.14.8`) + 1-click ServiceNow/Slack draft (`t=8m`)
    6. Resolved (`t=10m`)
  - Include Play / Pause / Step / Reset controls in the Demo Banner or Presenter bar so the demo runs identically every time.

### `U19-03`: Pitch deck screenshots (Playwright)
- **What exists:**
  - `e2e/visual.spec.ts:3-19` already defines `MAIN_ROUTES` (15 routes) and captures screenshots.
- **Gaps to close:**
  - Add `e2e/pitch-screenshots.spec.ts` (or a dedicated Playwright script) that boots in `demo` mode, steps the scripted scenario to the peak Problem/RCA state, and captures consistent, high-DPI (`1440x900`) screenshots of key pitch views (Overview, Topology/Service Map, Problems + RCA Evidence, Hosts, Metrics, Logs, How It Works) into `ai-workspace/screenshots/pitch/`.

### `U19-04`: Guided demo overlay (Presenter mode)
- **What exists:**
  - `ui/packages/shell/src/layout/AppShell.tsx:26-27,1631-1632` already mounts `<InContextHelpDrawer />` and `<GuidedTourOverlay />`.
- **Gaps to close:**
  - Add a **Presenter Mode** toggle (only visible when `dataMode === 'demo'`, e.g., button in the demo banner or `Ctrl+Shift+P` shortcut) that opens a floating, non-blocking Presenter Overlay (`PresenterOverlay.tsx`) with:
    - Current scenario step, talking points, and "Next step" / "Jump to view" hints.
    - Audience selector (NOC, SRE, Executive, Security) matching `docs/pitch.md`.

### `U19-05`: Evaluation workspace ("Try with sample data")
- **What exists:**
  - `ui/packages/shell/src/layout/LoginPage.tsx` handles sign-in.
  - `ui/packages/mfe-admin/src/sections/DataPrivacySection.tsx:582-645` handles workspace export/deletion.
- **Gaps to close:**
  - Add a **"Try with sample data"** CTA on `LoginPage.tsx` that enters an isolated evaluation workspace (`tenant_id: 'demo-eval'`, `dataMode: 'demo'`) without requiring live credentials.
  - Add a **1-click "Reset sample workspace"** button (in the Demo Banner / Admin) that restores all demo scenario state, dismissed alerts, and ticket drafts back to `step=0` cleanly.

### `U19-06`: One-page "How it works" in-app
- **What exists:**
  - `ui/packages/shell/src/layout/HelpPage.tsx:322,1072-1136` already implements `/help/status` (`/status`) and fetches `GET /api/v1/workspace-status` (`WorkspaceStatusResponse` with `overall_status`, `components[]`, `checked_at`, `version`).
- **Gaps to close:**
  - Add a `/how-it-works` (or enhanced `/help/status` / `HowItWorks` tab) section in `HelpPage.tsx` featuring an interactive SVG/HTML architecture diagram showing:
    - **Rust Host Agent** + **Go Agentless Collectors** -> **Ingestion Gateway (`:9443` / `:4317` / `:4318`)** -> **Kafka + ClickHouse + Postgres** -> **Deterministic RCA + Air-Gapped AI (`vLLM`/`Ollama`)**
    - Each node binds its live status badge (`healthy` / `degraded` / `unavailable`) directly to `statusData.components` from `GET /api/v1/workspace-status` (or clearly labeled `Demo sample` when in `demo` mode).

### `U19-07`: ROI & value panel (optional)
- **What exists:**
  - `ui/packages/mfe-overview/src/OverviewView.tsx` renders Home KPI/summary cards.
- **Gaps to close:**
  - Add an `RoiValuePanel` component in `mfe-overview` displaying:
    - **Alerts grouped** (e.g., `14 -> 1 Problem (93% noise reduction)`)
    - **Time to find cause** (e.g., `< 2 min` deterministic RCA)
    - **Servers covered** (active/online hosts count)
  - **Truthfulness rule:** In `live` mode, compute from real overview/incident metrics and **hide completely** until `active_hosts > 0` or `alerts_total > 0`. In `demo` mode, render from the demo scenario and label `"Demo sample"`.

### `U19-08`: Pitch script (`docs/pitch.md`)
- **What exists:**
  - `docs/` currently has 5 files (`api-testing.md`, `onboarding.md`, `promql-support.md`, `trademark-check.md`, `usability-test-script.md`). No `pitch.md` yet.
- **Gaps to close:**
  - Create `docs/pitch.md` with 4 audience-specific demo flows (**NOC**, **SRE**, **Executive**, **Security**), each with exact clicks, expected screen states, and talking points aligned with the 10-minute "Checkout is slow" scenario.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Demo mode state & persistence | Custom context/cookie | `uiShellSlice.ts` (`setDataMode`, `DATA_MODE_STORAGE_KEY`) | Already wired across all MFEs |
| Demo banner | Custom top bar | `Banner tone="demo"` in `AppShell.tsx:1563-1580` | Already styled, tested, and accessible |
| Component status API | New backend endpoint | `GET /api/v1/workspace-status` (`HelpPage.tsx:449`) | Already implemented in Phase 36 |
| Screenshot automation | Custom Puppeteer script | Playwright (`e2e/pitch-screenshots.spec.ts`) | Already configured in `e2e/` |

---

## Common Pitfalls & Guardrails

1. **Zero new packages:** Do not add any `npm` or `pip` dependencies.
2. **Never auto-enable Demo Mode in production:** `loadStoredDataMode()` must always default to `'live'`; demo mode must only activate via explicit user opt-in.
3. **Truthfulness in ROI & How-It-Works:** Never show fabricated numbers in `live` mode. Hide `RoiValuePanel` in `live` mode when no telemetry exists; label `"Demo sample"` in `demo` mode.
4. **i18n parity:** Any new UI strings in `en.json` must have matching keys in `es.json` (verified by `ui/scripts/lint-i18n-content.mjs` from Phase 39).

---

## Suggested Wave / Plan Breakdown

1. **Plan 40-01 (`U19-01`, `U19-02`, `U19-05`):** Demo Mode & Scripted Scenario Engine + Evaluation Workspace
   - Centralize "Checkout is slow" 6-stage timeline (`demoScenarioSlice` / `uiShellSlice`), Play/Pause/Reset controls, `"Try with sample data"` on `LoginPage.tsx`, and 1-click workspace reset + Profile/Admin toggle.
2. **Plan 40-02 (`U19-04`, `U19-06`, `U19-07`):** Presenter Overlay, "How It Works" Live Diagram & ROI Panel
   - `PresenterOverlay.tsx` in `shell`, interactive `/how-it-works` diagram in `HelpPage.tsx` bound to `/api/v1/workspace-status`, and `RoiValuePanel` in `mfe-overview`.
3. **Plan 40-03 (`U19-03`, `U19-08`):** Pitch Deck Screenshots & `docs/pitch.md`
   - `e2e/pitch-screenshots.spec.ts` generating consistent demo screenshots + `docs/pitch.md` with NOC, SRE, Executive, and Security flows.
