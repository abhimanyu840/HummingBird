---
phase: 10-connections-data-sources-hub
plan: "10-03"
subsystem: ui
tags: [react, stylex, redux-toolkit, vitest, connections, ssrf, secret-ref]

requires:
  - phase: 10-connections-data-sources-hub
    plan: "10-02"
    provides: "@hummingbird/mfe-connections workspace, connectionsApi, connectionsSlice, validation, demoFixtures"
provides:
  - "Longhand-only StyleX sheet connections.stylex.ts"
  - "SecretRefField guided Vault KV v2 vs env:HUMMINGBIRD_* pointer control"
  - "AllowPrivateField unchecked-by-default SSRF notice checkbox"
  - "DatabasesTab and ConnectorsTab CRUD tables with native <dialog closedby=\"any\"> Drawer forms"
  - "AiEngineTab configuration card with allow_private=false default and PII/RAG toggles"
  - "ConnectionsHubView live/demo lifecycle with resetConnectionsState and requestEpoch guards"
  - "Wave 2 Vitest component suite ConnectionsHub.test.tsx"
affects: [10-04, 10-05]

actuals:
  tokens: 16947
  tasks: 2
  commits: 3
plan_head_before: 0223a14b912e381b18318fa7d2803ddadb68a1e0
plan_head_after: 0cc4c02b3cdce9a4b73bca89512f5ec5ea091ba8

tech-stack:
  added: []
  patterns:
    - "Longhand-only StyleX rules in connections.stylex.ts using design-system tokens"
    - "Conditional native <dialog closedby=\"any\"> Drawer mounting for Add/Edit forms"
    - "Memoized empty fallback arrays for optional lazy-injected Redux selectors"

key-files:
  created:
    - ui/packages/mfe-connections/src/connections.stylex.ts
    - ui/packages/mfe-connections/src/components/SecretRefField.tsx
    - ui/packages/mfe-connections/src/components/AllowPrivateField.tsx
    - ui/packages/mfe-connections/src/tabs/DatabasesTab.tsx
    - ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx
    - ui/packages/mfe-connections/src/tabs/AiEngineTab.tsx
    - ui/packages/mfe-connections/src/ConnectionsHub.test.tsx
  modified:
    - ui/packages/mfe-connections/src/ConnectionsHubView.tsx

key-decisions:
  - "Extracted module-level EMPTY_SOURCES and EMPTY_CONNECTORS constants to avoid react-redux new-reference selector warnings before slice injection"
  - "Allowed database-specific URL schemes (postgresql, postgres, redis, rediss, clickhouse, tcp) alongside http/https in DatabasesTab while preserving user:pass@ and metadata IP blocks"

patterns-established:
  - "SecretRefField tracks local pointer mode while syncing external non-empty values so switching to vault/env keeps the input visible before typing"
  - "ConnectionsHubView uses prevDataModeRef + epochRef + AbortController to discard stale live responses on demo/live or tenant switches"

requirements-completed: [SAAS-04a]

coverage:
  - id: D-01
    description: "Pitch Demo Mode banner and simulated local state without backend fetches"
    requirement: SAAS-04a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#ConnectionsHubView renders Pitch Demo Mode with zero fetches and resets/re-fetches on demo -> live transition"
        status: pass
    human_judgment: false
  - id: D-02
    description: "Demo-to-live transition immediately calls resetConnectionsState() and fetches live endpoints"
    requirement: SAAS-04a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#ConnectionsHubView renders Pitch Demo Mode with zero fetches and resets/re-fetches on demo -> live transition"
        status: pass
    human_judgment: false
  - id: D-03
    description: "Create/Edit forms open inside native <dialog closedby=\"any\"> Drawer"
    requirement: SAAS-04a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#DatabasesTab & ConnectorsTab mount native Drawer, block invalid URL/secret client-side, run Test/Sync, and render 403/422 errors"
        status: pass
    human_judgment: false
  - id: D-04
    description: "SecretRefField guided Vault KV v2 vs env:HUMMINGBIRD_* selector with inline validation"
    requirement: SAAS-04a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#SecretRefField switches pointer modes and validates inline, while AllowPrivateField defaults unchecked with metadata notice"
        status: pass
    human_judgment: false
  - id: D-05
    description: "AllowPrivateField defaults unchecked with 169.254.0.0/16, fd00:ec2::254, 0.0.0.0/8 notice and has_secret StatusPill"
    requirement: SAAS-04a
    verification:
      - kind: unit
        ref: "ui/packages/mfe-connections/src/ConnectionsHub.test.tsx#AiEngineTab defaults allow_private to false and submits PUT /api/v1/connections/ai-engine"
        status: pass
    human_judgment: false

duration: 4min
completed: 2026-12-06
status: complete
---

# Phase 10 Plan 03: StyleX Sheet, SecretRef/AllowPrivate Controls, Databases, Connectors & AI Engine Tabs Summary

**Delivered `connections.stylex.ts`, `SecretRefField`, `AllowPrivateField`, `DatabasesTab`, `ConnectorsTab`, `AiEngineTab`, `ConnectionsHubView` live/demo lifecycle, and Wave 2 Vitest component tests (`35/35` UI tests passing, `781`-module Vite build green).**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-06T01:09:20Z
- **Completed:** 2026-12-06T01:12:40Z
- **Tasks:** 2
- **Files modified:** 8

## Accomplishments
- Created longhand-only StyleX rules in `ui/packages/mfe-connections/src/connections.stylex.ts` using `@hummingbird/design-system/tokens.stylex` (`bannerDemo`, `kpiStrip`, `splitStudio`, `budgetBar`, `revealCard`, `warningNote`, `checkboxRow`, `codeBlock`, `textarea`, `tabActive`).
- Built `SecretRefField.tsx` (Vault KV v2 vs `env:HUMMINGBIRD_*` pointer selector with live `validateSecretRef` inline error feedback) and `AllowPrivateField.tsx` (default `false` with `169.254.0.0/16`, `fd00:ec2::254`, and `0.0.0.0/8` SSRF warning).
- Built `DatabasesTab.tsx` and `ConnectorsTab.tsx` with `TableRegion`, `StatusPill` (`has_secret` + health status), `Test` / `Sync Now` probes, `403`/`422` error display, and conditional native `<dialog closedby="any">` `Drawer` forms.
- Built `AiEngineTab.tsx` (`vllm`/`ollama`/`template`, `SecretRefField`, explicit `allow_private: false` default, PII masking, `pgvector` RAG) and wired `ConnectionsHubView.tsx` with `demo`/`live` transitions (`resetConnectionsState()`, `AbortController`, `epochRef`, `ToastRegion`).
- Verified `npm --prefix ui run lint` (`tsc --noEmit`), `npm --prefix ui test` (`7/7` test files, `35/35` tests including `4/4` in `ConnectionsHub.test.tsx`), and `npm --prefix ui run build` (`781` modules transformed).

## Task Commits

Each task was committed atomically:

1. **Task 1: StyleX sheet, SecretRefField, AllowPrivateField, DatabasesTab, and ConnectorsTab** - `42d8973` (feat)
2. **Task 2 (RED): Failing Wave 2 component and lifecycle tests** - `19cf814` (test)
3. **Task 2 (GREEN): AiEngineTab and live/demo lifecycle in ConnectionsHubView** - `0cc4c02` (feat)

## Files Created/Modified
- `ui/packages/mfe-connections/src/connections.stylex.ts` - Longhand-only StyleX stylesheet for hub layout, demo banner, split studio, KPI strip, and forms
- `ui/packages/mfe-connections/src/components/SecretRefField.tsx` - Guided Vault KV v2 / `env:HUMMINGBIRD_*` pointer selector with live validation
- `ui/packages/mfe-connections/src/components/AllowPrivateField.tsx` - Unchecked-by-default `allow_private` checkbox with cloud metadata/link-local notice
- `ui/packages/mfe-connections/src/tabs/DatabasesTab.tsx` - Databases & Storage CRUD table, connection probe, and Drawer form
- `ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx` - Enterprise Connectors & Collectors CRUD table, Sync Now, and Drawer form
- `ui/packages/mfe-connections/src/tabs/AiEngineTab.tsx` - AI & LLM Engine configuration card with `allow_private: false` default
- `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` - Styled hub shell with `demo`/`live` lifecycle, `ToastRegion`, and Wave 2 tabs mounted
- `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx` - 4 Vitest component and lifecycle tests covering all Wave 2 behaviors

## Decisions Made
- Extracted module-level `EMPTY_SOURCES` and `EMPTY_CONNECTORS` fallback arrays in `DatabasesTab.tsx` and `ConnectorsTab.tsx` so `useAppSelector` never returns a fresh `[]` reference when `s.connections` is not yet mounted.
- Allowed database schemes (`postgresql`, `postgres`, `redis`, `rediss`, `clickhouse`, `tcp`) alongside `http`/`https` in `DatabasesTab.tsx` while keeping `user:pass@` and cloud metadata/link-local SSRF blocks active.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Eliminated react-redux non-memoized empty array selector warning**
- **Found during:** Task 2 (`npm --prefix ui test` run across `AppShell.test.tsx`)
- **Issue:** `useAppSelector((s) => s.connections?.sources ?? [])` returned a new array literal when `s.connections` was undefined, triggering a `react-redux` selector warning.
- **Fix:** Replaced inline `[]` fallbacks with module-level `EMPTY_SOURCES` and `EMPTY_CONNECTORS` constants in `DatabasesTab.tsx` and `ConnectorsTab.tsx`.
- **Files modified:** `ui/packages/mfe-connections/src/tabs/DatabasesTab.tsx`, `ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx`
- **Commit:** `0cc4c02`

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- `ConnectionsHubView`, `connections.stylex.ts`, `SecretRefField`, `AllowPrivateField`, and `ToastRegion` notification plumbing are ready for Wave 3 (`10-04-PLAN.md`: `UniversalTelemetryTab` and `AgentOnboardingTab`).

## Self-Check: PASSED

- All 8 created/modified files verified present on disk.
- `10-01-PLAN.md` verified untouched.
- All 3 commits (`42d8973`, `19cf814`, `0cc4c02`) verified in `git log`.
- `npm --prefix ui run lint` (`0`), `npm --prefix ui test` (`35/35` passed), and `npm --prefix ui run build` (`781` modules) all passed after final edits.

---
*Phase: 10-connections-data-sources-hub*
*Completed: 2026-12-06*
