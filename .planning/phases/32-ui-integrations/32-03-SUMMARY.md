---
phase: 32
plan: 03
subsystem: ui/mfe-connections
tags: [integrations, catalog-card, data-flow, security-access, secret-ref, stylex]
dependency_graph:
  requires:
    - 32-01
    - 32-02
  provides:
    - IntegrationCatalogCard
    - DataFlowSummary
    - SecurityAccessPanel
    - SecretRefField-u11
    - connectionsStyles-phase32
  affects:
    - ui/packages/mfe-connections
tech-stack:
  added: []
  patterns:
    - "Read-only TechnicalDetails security panel per catalog card"
    - "Safe ReactReduxContext lookup in SecretRefField so standalone unit tests without <Provider> continue working"
    - "Client-side validateSecretRef gate before pointer-only rotateSecretRef API call"
key-files:
  created:
    - ui/packages/mfe-connections/src/components/DataFlowSummary.tsx
    - ui/packages/mfe-connections/src/components/SecurityAccessPanel.tsx
    - ui/packages/mfe-connections/src/components/IntegrationCatalogCard.tsx
    - .planning/phases/32-ui-integrations/32-03-SUMMARY.md
  modified:
    - ui/packages/mfe-connections/src/components/SecretRefField.tsx
    - ui/packages/mfe-connections/src/connections.stylex.ts
decisions:
  - "Used ReactReduxContext via useContext in SecretRefField instead of useSelector so standalone test harnesses without a Redux Provider (ConnectionsHub.test.tsx:31-34) still render while store-backed views automatically read connections.secretRefs and auth.token."
metrics:
  duration: ~3m
  completed_date: "2026-12-07"
  status: complete
  commits: 3
  plan_head_before: aa04dfe347ab308ee4ed065e2b203cc78b2b517e
  plan_head_after: 39c4bc88d3ac11bfcbfa5459d085f0307a3406d6
actuals:
  tasks: 3
  commits: 3
---

# Phase 32 Plan 03: Shared UI Building Blocks & SecretRefField Upgrade Summary

Created the reusable Phase 32 catalog card (`IntegrationCatalogCard`), data-flow cadence strip (`DataFlowSummary`), and read-only scope disclosure panel (`SecurityAccessPanel`); upgraded `SecretRefField` with an existing `secret_ref` picker, storage explanation, and audited pointer rotation (`rotateSecretRef`); and added Wave 2/3 StyleX layout tokens in `connections.stylex.ts`.

## Tasks Completed

| Task | Name | Commit | Key Files |
|---|---|---|---|
| 1 | Create `DataFlowSummary.tsx`, `SecurityAccessPanel.tsx`, and `IntegrationCatalogCard.tsx` | `c5fe61d` | `ui/packages/mfe-connections/src/components/DataFlowSummary.tsx`, `ui/packages/mfe-connections/src/components/SecurityAccessPanel.tsx`, `ui/packages/mfe-connections/src/components/IntegrationCatalogCard.tsx` |
| 2 | Upgrade `SecretRefField.tsx` with store picker, storage explanation, and Rotate action `[HUMAN REVIEW]` | `ae08adf` | `ui/packages/mfe-connections/src/components/SecretRefField.tsx` |
| 3 | Add StyleX tokens in `connections.stylex.ts` for catalog grid, wizard stepper, data flow, and JSON picker | `39c4bc8` | `ui/packages/mfe-connections/src/connections.stylex.ts` |

## `[HUMAN REVIEW]` Security Notes

Per `AGENTS.md` and `32-03-PLAN.md` (`T-32-06`):

1. **Pointer-only `SecretRefField` rotation (`ui/packages/mfe-connections/src/components/SecretRefField.tsx`):**
   - Validates `new_secret_ref` client-side via `validateSecretRef` (rejecting inline tokens, PEM blocks, whitespace, traversal segments, and `password=` strings) before calling `rotateSecretRef` (`POST /api/v1/connections/secrets/rotate`).
   - Never renders, stores, or transmits raw secret values; only displays and submits Vault KV v2 or `env:HUMMINGBIRD_*` pointer strings.
   - Displays a `"Where secrets live"` notice explaining that credentials live in Vault KV v2 or host environment variables and are never persisted in Postgres.

## Verification Results

1. **TypeScript lint (`npm --prefix ui run lint`, runs `tsc --noEmit`):**
   - Exited with code `1` solely due to the 7 expected temporary errors in out-of-scope `packages/mfe-connections/src/ConnectionsHubView.tsx` (lines 51, 52, 53, 54, 298, 303, 305) from `32-02`'s 5-tab -> 8-tab type change (to be updated in Wave 4 `32-06`).
   - **0 TypeScript errors** in `IntegrationCatalogCard.tsx`, `DataFlowSummary.tsx`, `SecurityAccessPanel.tsx`, `SecretRefField.tsx`, or `connections.stylex.ts`.

2. **Targeted Vitest run (`npm --prefix ui test -- packages/mfe-connections/src/ConnectionsHub.test.tsx packages/mfe-connections/src/Wizards.test.tsx`):**
   - `packages/mfe-connections/src/Wizards.test.tsx`: `3 passed` (all 3 tests passed).
   - `packages/mfe-connections/src/ConnectionsHub.test.tsx`: `5 passed | 2 failed`. The `SecretRefField` test (`SecretRefField switches pointer modes and validates inline...`) passed; the 2 failures are in `ConnectionsHubView` tests (`ClickHouse Primary TSDB` not rendered because `ConnectionsHubView.tsx` still checks old `'databases'` tab until Wave 4 `32-06`).

## Deviations from Plan

None — all 3 tasks executed within `32-03-PLAN.md` scope; StyleX tokens in `connections.stylex.ts` were applied before TypeScript verification of Task 1 components so all files compiled cleanly.

## Self-Check: PASSED

- `ui/packages/mfe-connections/src/components/DataFlowSummary.tsx`: FOUND
- `ui/packages/mfe-connections/src/components/SecurityAccessPanel.tsx`: FOUND
- `ui/packages/mfe-connections/src/components/IntegrationCatalogCard.tsx`: FOUND
- `ui/packages/mfe-connections/src/components/SecretRefField.tsx`: FOUND
- `ui/packages/mfe-connections/src/connections.stylex.ts`: FOUND
- Commits `c5fe61d`, `ae08adf`, `39c4bc8`: FOUND in `git log`
