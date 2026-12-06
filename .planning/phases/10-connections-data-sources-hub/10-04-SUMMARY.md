---
phase: 10-connections-data-sources-hub
plan: "10-04"
subsystem: ui
tags: [react, stylex, redux-toolkit, vitest, universal-telemetry, agent-onboarding, agt-19, xss]

requires:
  - phase: 10-connections-data-sources-hub
    plan: "10-03"
    provides: "ConnectionsHubView shell, connections.stylex.ts, SecretRefField, AllowPrivateField, ToastRegion notify plumbing, Wave 2 tabs"
provides:
  - "UniversalTelemetryTab split-pane Mapping Studio (Rule Builder + Raw JSON Rules, 5-preset seed + GET /profiles refresh, Dry-Run sandbox, <=16/<=128B budget meter, Poll Targets Drawer with allow_private=false, /api/v1/ingest/json/{slug} endpoints)"
  - "AgentOnboardingTab (AGT-19) with 3 KpiSparkCard footprint tiles, ephemeral live & demo one-time enrollment token reveal, OS script tabs, clipboard Toast confirmation, and searchable fleet/token table with active-only Revoke"
  - "Complete 5-tab ConnectionsHubView mounting DatabasesTab, ConnectorsTab, UniversalTelemetryTab, AgentOnboardingTab, and AiEngineTab"
  - "Expanded ConnectionsHub.test.tsx covering Wave 2 & Wave 3 flows, demo/live token generation, localStorage isolation, requestEpoch concurrency, and XSS safety"
affects: [10-05]

actuals:
  tokens: 28619
  tasks: 2
  commits: 3
plan_head_before: 2c257067eef251f61d9249267a3e382f5975fea3
plan_head_after: b5965ae30baa290fc220a48bc4ff56011cccf48e

tech-stack:
  added: []
  patterns:
    - "Ephemeral one-time enrollment token held strictly in component-local useState with unmount and dataMode/tenant cleanup"
    - "Two-step seed-presets -> GET /api/v1/telemetry/profiles refresh so full mapping_rules and label_budget are hydrated"
    - "Conditional active-tab rendering in ConnectionsHubView guaranteeing unmount cleanup when leaving AgentOnboardingTab"

key-files:
  created:
    - ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx
    - ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx
  modified:
    - ui/packages/mfe-connections/src/ConnectionsHubView.tsx
    - ui/packages/mfe-connections/src/ConnectionsHub.test.tsx

key-decisions:
  - "Synthesize hb_enroll_demo_* tokens and OS install commands locally in AgentOnboardingTab when uiShell.dataMode === 'demo' with zero network calls"
  - "Omit non-existent size prop on @hummingbird/design-system Button and use ToastItem.description for clipboard/action toast details"

patterns-established:
  - "Conditional tab panel unmounting in ConnectionsHubView guarantees ephemeral secret wipe on tab switch"

requirements-completed: [SAAS-04a, AGT-19]

coverage:
  - id: D-06
    description: "UniversalTelemetryTab split-pane Mapping Studio with Rule Builder / Raw JSON Rules toggle, Dry-Run Test, and <= 16 / <= 128B label budget meter"
    requirement: SAAS-04a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#UniversalTelemetryTab seeds 5 presets then re-fetches full profiles, toggles Raw JSON Rules, runs Dry-Run, opens Poll Target Drawer (allow_private=false), and copies /api/v1/ingest/json/{slug}"
        status: pass
    human_judgment: false
  - id: D-07
    description: "Poll Targets Drawer (allow_private: false) and JSON Push Endpoints with copyable /api/v1/ingest/json/{slug} path"
    requirement: SAAS-04a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#UniversalTelemetryTab seeds 5 presets then re-fetches full profiles, toggles Raw JSON Rules, runs Dry-Run, opens Poll Target Drawer (allow_private=false), and copies /api/v1/ingest/json/{slug}"
        status: pass
    human_judgment: false
  - id: D-08
    description: "Seed 5 Built-In Presets calls POST /seed-presets then immediately GET /profiles and auto-selects preset 1 with sample JSON"
    requirement: SAAS-04a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#UniversalTelemetryTab seeds 5 presets then re-fetches full profiles, toggles Raw JSON Rules, runs Dry-Run, opens Poll Target Drawer (allow_private=false), and copies /api/v1/ingest/json/{slug}"
        status: pass
    human_judgment: false
  - id: D-09
    description: "One-time enrollment token reveal card with 'Shown once — copy now', TTL presets (15m, 1h, 24h), OS tabs, and Copy Script in live and demo modes"
    requirement: AGT-19
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#AgentOnboardingTab (live & demo) renders KpiSparkCard strip, one-time reveal, OS tabs, clipboard Toast, active-only Revoke, and wipes token on Dismiss/tab-switch without localStorage persistence"
        status: pass
    human_judgment: false
  - id: D-10
    description: "KpiSparkCard footprint strip and searchable fleet/token table with inline Revoke exclusively on active unused tokens"
    requirement: AGT-19
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#AgentOnboardingTab (live & demo) renders KpiSparkCard strip, one-time reveal, OS tabs, clipboard Toast, active-only Revoke, and wipes token on Dismiss/tab-switch without localStorage persistence"
        status: pass
    human_judgment: false
  - id: D-11
    description: "Clipboard ToastRegion confirmation and ephemeral token wipe on Dismiss, unmount, tab switch, or dataMode change with zero localStorage persistence"
    requirement: AGT-19
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#AgentOnboardingTab (live & demo) renders KpiSparkCard strip, one-time reveal, OS tabs, clipboard Toast, active-only Revoke, and wipes token on Dismiss/tab-switch without localStorage persistence"
        status: pass
    human_judgment: false

duration: 5min
completed: 2026-12-06
status: complete
---

# Phase 10 Plan 04: Universal Telemetry Studio, Agent Onboarding (AGT-19) & Full 5-Tab Wiring Summary

**Delivered `UniversalTelemetryTab`, `AgentOnboardingTab` (`AGT-19` live & demo one-time token reveal), full 5-tab `ConnectionsHubView` wiring, and expanded `ConnectionsHub.test.tsx` (`38/38` UI Vitest tests passing, `tsc --noEmit` clean, `783`-module Vite build green).**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-06T01:13:39Z
- **Completed:** 2026-12-06T01:18:18Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- Created `UniversalTelemetryTab.tsx` with Profile selector, `Seed 5 Built-In Presets` (`POST /api/v1/telemetry/profiles/seed-presets` immediately followed by `GET /api/v1/telemetry/profiles`), split-pane `Rule Builder` / `Raw JSON Rules` studio, `Run Dry-Run Test` (`POST /api/v1/telemetry/profiles/test` in `'live'`, `previewMappingRulesLocally` in `'demo'`), `<= 16 labels / <= 128B` budget meter, Poll Targets `<Drawer>` (`allow_private: false` default), and copyable `/api/v1/ingest/json/{slug}` JSON Push Endpoints.
- Created `AgentOnboardingTab.tsx` (`AGT-19`) with 3 `KpiSparkCard` footprint tiles (`Release Binary Budget`, `Idle RSS Budget`, `Enrolled Agents`), TTL presets (`15m`, `1h`, `24h`), OS target selector, `"Shown once — copy now"` one-time reveal card in both `'live'` and `'demo'` (`hb_enroll_demo_*`) modes, OS install script tabs, `ToastRegion` clipboard confirmations, searchable fleet/token table with `Revoke` exclusively on active unused tokens, and `useEffect` cleanup wiping ephemeral tokens on `Dismiss`, unmount, tab switch, or `dataMode`/`activeTenantId` change.
- Wired all 5 tabs (`DatabasesTab`, `ConnectorsTab`, `UniversalTelemetryTab`, `AgentOnboardingTab`, `AiEngineTab`) into `ConnectionsHubView.tsx` with conditional active-tab mounting.
- Expanded `ConnectionsHub.test.tsx` from 4 to 7 tests covering Universal Telemetry Studio, `AGT-19` live & demo token flows, `localStorage` isolation, `requestEpoch` concurrency, and XSS-safe plain-text rendering.

## Task Commits

Each task was committed atomically:

1. **Task 1: Implement UniversalTelemetryTab and AgentOnboardingTab** - `d8940ae` (feat)
2. **Task 2 (RED): Add failing Wave 3, AGT-19, and XSS tests** - `9db1f71` (test)
3. **Task 2 (GREEN): Mount all 5 tabs in ConnectionsHubView and verify Wave 3 tests** - `b5965ae` (feat)

## Files Created/Modified
- `ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx` - Split-pane Universal Telemetry Studio, preset seeder, dry-run sandbox, budget meter, Poll Target Drawer, and JSON Push Endpoints
- `ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx` - `AGT-19` footprint `KpiSparkCard` strip, ephemeral live/demo token reveal, OS script tabs, and searchable fleet/token table
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` - Complete 5-tab hub mounting all tabs conditionally
- `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx` - 7 Vitest tests covering Wave 2 & Wave 3 flows, `AGT-19`, concurrency, and XSS safety

## Decisions Made
- Synthesized `hb_enroll_demo_*` tokens and OS install scripts locally in `AgentOnboardingTab` when `uiShell.dataMode === 'demo'` with zero network calls.
- Used `ToastItem.description` (instead of `message`) and standard `Button` variants without a `size` prop to match `@hummingbird/design-system` TypeScript contracts.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- All 5 tabs of `@hummingbird/mfe-connections` are implemented, wired, and verified in Vitest (`7/7` in `ConnectionsHub.test.tsx`, `38/38` across `ui/`), `tsc --noEmit` (`0`), and `vite build` (`783` modules). Ready for Plan `10-05` (`@hummingbird/shell` routing/integration & Playwright E2E verification).

## Self-Check: PASSED

- All 4 created/modified files verified present on disk.
- `10-01-PLAN.md` and `ROADMAP.md` verified untouched.
- All 3 commits (`d8940ae`, `9db1f71`, `b5965ae`) verified in `git log`.
- `npm --prefix ui run lint` (`0`), `npm --prefix ui test -- packages/mfe-connections/src/ConnectionsHub.test.tsx` (`7/7`), `npm --prefix ui test` (`38/38`), and `npm --prefix ui run build` (`783` modules) all passed after final edits.

---
*Phase: 10-connections-data-sources-hub*
*Completed: 2026-12-06*
