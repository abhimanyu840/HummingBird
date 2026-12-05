---
phase: 05-self-hosted-ai-dynatrace-manageengine-connectors-enterprise
plan: 04
subsystem: ui
tags: [react, stylex, redux-toolkit, vitest, rca, entity-resolution, audit-logs, sso]

# Dependency graph
requires:
  - phase: 04-unified-topology-alert-correlation-servicenow-cmdb
    provides: "@hummingbird/design-system, @hummingbird/shell combineSlices store, and @hummingbird/mfe-incidents"
provides:
  - "AiEvidenceDrawer and rcaApi in @hummingbird/mfe-incidents"
  - "@hummingbird/mfe-admin package with Entity Resolution merge/split, Audit Logs, and SSO Providers"
  - "Lazy #/admin route and navigation entry in @hummingbird/shell"
affects: [phase-05-verify, phase-06-packaging]

# Actuals
actuals:
  tokens: 15727
  tasks: 3
  commits: 5
plan_head_before: ce3b6c4eee23fbd17752080cff2f6e99869fe1ba
plan_head_after: e60429b392ef713756171e544d3e0a5626e05187

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "XSS-safe plain-text JSX rendering for LLM summaries, evidence items, and audit metadata"
    - "Lazy MFE route with Redux Toolkit combineSlices slice injection (@hummingbird/mfe-admin)"

key-files:
  created:
    - ui/packages/mfe-incidents/src/rcaApi.ts
    - ui/packages/mfe-incidents/src/AiEvidenceDrawer.tsx
    - ui/packages/mfe-admin/package.json
    - ui/packages/mfe-admin/src/index.ts
    - ui/packages/mfe-admin/src/adminApi.ts
    - ui/packages/mfe-admin/src/adminSlice.ts
    - ui/packages/mfe-admin/src/admin.stylex.ts
    - ui/packages/mfe-admin/src/AdminView.tsx
    - ui/packages/mfe-admin/src/AdminView.test.tsx
  modified:
    - ui/packages/mfe-incidents/src/IncidentListView.tsx
    - ui/packages/mfe-incidents/src/incidents.stylex.ts
    - ui/packages/mfe-incidents/src/index.ts
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/AppShell.test.tsx
    - ui/vite.config.ts
    - ui/tsconfig.base.json
    - ui/package-lock.json

key-decisions:
  - "Returned null on HTTP 404 in fetchIncidentRca so AiEvidenceDrawer renders an EmptyState with a Run RCA trigger instead of an error banner."
  - "Reused existing @hummingbird/design-system primitives and StyleX tokens with zero new npm dependencies."

patterns-established:
  - "Drawer dialog pattern using role='dialog' aria-modal='true' and StyleX fixed backdrop in mfe-incidents"

requirements-completed: [SEC-01, CONN-03, AI-02]

coverage:
  - id: D1
    description: "AiEvidenceDrawer in @hummingbird/mfe-incidents renders ranked RCA candidates, topology paths, z-score/EWMA metrics, clickable [ev:...] badges, and XSS-safe PII-masked LLM summary."
    requirement: AI-02
    verification:
      - kind: unit
        ref: "ui/packages/shell/src/AppShell.test.tsx#navigates lazily to Host Inventory, Log Explorer (XSS-safe), Alert Rules, and Incidents"
        status: pass
    human_judgment: false
  - id: D2
    description: "@hummingbird/mfe-admin provides Entity Resolution merge/split (0.60-0.84 review queue + active merge links), Immutable Audit Log table, and OIDC/SAML SSO Provider configuration."
    requirement: CONN-03
    verification:
      - kind: unit
        ref: "ui/packages/mfe-admin/src/AdminView.test.tsx"
        status: pass
    human_judgment: false
  - id: D3
    description: "@hummingbird/shell lazily loads @hummingbird/mfe-admin at #/admin and passes tsc --noEmit, vitest run, and vite build with zero new npm dependencies."
    requirement: SEC-01
    verification:
      - kind: unit
        ref: "cd ui; npm run lint; npm test; npm run build"
        status: pass
    human_judgment: false

duration: 5min
completed: 2026-12-05
status: complete
---

# Phase 05 Plan 04: AI Evidence Drawer & Admin Governance MFE Summary

**Implemented `AiEvidenceDrawer` in `@hummingbird/mfe-incidents`, created `@hummingbird/mfe-admin` for Entity Resolution merge/split, Audit Logs, and OIDC/SAML SSO Providers, and wired the lazy `#/admin` route into `@hummingbird/shell` with zero new npm packages.**

## Performance

- **Duration:** 5 min
- **Started:** 2026-12-05T15:40:08Z
- **Completed:** 2026-12-05T15:45:00Z
- **Tasks:** 3
- **Files modified:** 19

## Accomplishments
- Added `rcaApi.ts` (`fetchIncidentRca`, `runIncidentRca`) and `AiEvidenceDrawer.tsx` (`role="dialog"`, `aria-label="AI Root Cause Evidence"`) to `@hummingbird/mfe-incidents`, displaying ranked RCA candidates, topology paths, z-score/EWMA metrics, clickable `[ev:...]` evidence badges, and XSS-safe plain-text LLM summaries.
- Created `@hummingbird/mfe-admin` (`adminApi.ts`, `adminSlice.ts` injected into `rootReducer`, `admin.stylex.ts`, `AdminView.tsx`, `AdminView.test.tsx`) with three accessible tabs: Entity Resolution (0.60-0.84 review queue merge + active link split), Immutable Audit Logs, and OIDC/SAML SSO Providers.
- Wired `@hummingbird/mfe-admin` into `ui/vite.config.ts`, `ui/tsconfig.base.json`, `ui/package-lock.json`, `uiShellSlice.ts` (`routeFromHash('#/admin') === 'admin'`), `AppRouter.tsx`, `AppShell.tsx`, and `AppShell.test.tsx`.
- Verified `npm run lint` (`tsc --noEmit`), `npm test` (`vitest run`: 3 files, 9 tests passed), and `npm run build` (`tsc -b && vite build`: 675 modules, built in 1.33s).

## Task Commits

Each task was committed atomically:

1. **Task 1: Add AI Evidence Drawer and RCA API integration to @hummingbird/mfe-incidents** - `79ff8be` (feat)
2. **Task 2: Create @hummingbird/mfe-admin package for Entity Resolution, Audit Logs, and SSO Config** - `904606d` (feat)
3. **Task 3: Wire #/admin lazy route into @hummingbird/shell and verify full UI lint, test, and build** - `e60429b` (feat)

*(Note: `ce3b6c4..HEAD` includes 2 concurrent Wave 1 commits from `05-03` on `main`, giving `commits: 5` in the measured ledger range.)*

## Deviations from Plan

None - plan executed exactly as written.

## Known Stubs

None.

## Self-Check: PASSED

- All 19 created/modified files exist on disk and all 3 task commits (`79ff8be`, `904606d`, `e60429b`) are ancestors of `HEAD`.
- `npm run lint`, `npm test` (9/9 passed), and `npm run build` all exited 0 after final edits.
