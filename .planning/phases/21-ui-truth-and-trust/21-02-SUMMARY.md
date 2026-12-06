---
phase: 21-ui-truth-and-trust
plan: 02
subsystem: ui
tags: [react, redux-toolkit, stylex, design-system, error-handling, freshness]
requires: []
provides:
  - "ErrorPanel component and error classification in @hummingbird/design-system"
  - "FreshnessBadge component and formatRelativeTime helper in @hummingbird/design-system"
  - "ApiError with X-Request-ID, ErrorCauseClass, and serializeApiError in @hummingbird/shell"
  - "AuthState role and email fields in @hummingbird/shell"
  - "summarySlice with fetchSummary, useFleetSummary, useProblemSummary, useAlertSummary in @hummingbird/shell"
affects:
  - 21-03
  - 21-04
  - 21-05
tech-stack:
  added: []
  patterns:
    - "Plain-language ErrorPanel with cause classification and clipboard diagnostics"
    - "FreshnessBadge stale-data guard (Unavailable / Live / Updated Ns ago)"
    - "Single-source-of-truth Redux summarySlice with strict live/demo isolation"
key-files:
  created:
    - ui/packages/design-system/src/primitives/ErrorPanel.tsx
    - ui/packages/design-system/src/primitives/FreshnessBadge.tsx
    - ui/packages/shell/src/store/summarySlice.ts
  modified:
    - ui/packages/design-system/src/index.ts
    - ui/packages/shell/src/api/client.ts
    - ui/packages/shell/src/api/overviewApi.ts
    - ui/packages/shell/src/store/authSlice.ts
    - ui/packages/shell/src/store/store.ts
    - ui/packages/shell/src/index.ts
decisions:
  - "Used StatusPill inside FreshnessBadge with a wrapping span title for exact ISO timestamp hover tooltip"
  - "Reset summarySlice counts to zero when switching dataMode to live so demo counts cannot linger in live mode"
  - "Avoided importing RootState in summarySlice.ts by typing thunk state with AuthState and UiShellState to prevent circular imports with store.ts"
metrics:
  completed: "2026-12-06"
status: complete
---

# Phase 21 Plan 02: Shared UI Truth Primitives & Summary Store Summary

**Implemented `ErrorPanel` and `FreshnessBadge` in `@hummingbird/design-system`, `X-Request-ID` / `ErrorCauseClass` / `serializeApiError` in `apiFetch`, `role`/`email` in `authSlice`, and the single-source-of-truth `summarySlice` in `@hummingbird/shell`.**

## Tasks Completed

1. **Task 1: Create ErrorPanel and FreshnessBadge primitives in `@hummingbird/design-system`**
   - Created `ui/packages/design-system/src/primitives/ErrorPanel.tsx` (`ErrorPanel`, `ErrorPanelErrorLike`, `ErrorPanelProps`, `ErrorCause`) with `role="alert"`, plain-language cause classification (`network`, `permission`, `not_found`, `server`, `unknown`), `Request ID` display, optional `Retry` button, and `Copy diagnostics` JSON clipboard action.
   - Created `ui/packages/design-system/src/primitives/FreshnessBadge.tsx` (`FreshnessBadge`, `FreshnessBadgeProps`, `formatRelativeTime`) rendering `StatusPill` (`crit` `"Unavailable"` on error, `ok` `"Live"` with `pulse` only when `streamConnected && !hasError`, `warn` `"Updated Ns ago"` when stale > `30_000`ms, `neutral` when fresh) with exact ISO timestamp `title`.
   - Exported all new symbols from `ui/packages/design-system/src/index.ts`.

2. **Task 2: Preserve `X-Request-ID`, `causeClass`, and `serializeApiError` in `client.ts`; add `role` and `email` to `authSlice`**
   - Extended `ApiError` in `ui/packages/shell/src/api/client.ts` with `requestId`, `causeClass: ErrorCauseClass`, and `detail`, extracted `X-Request-ID` from response headers or `body.request_id`, wrapped `fetch` in `try/catch` for network error classification (preserving `AbortError`), and exported `serializeApiError`.
   - Added `role` (default `'viewer'`) and `email` (default `''`) to `AuthState`, `setAuthSession`, and `signOut` in `ui/packages/shell/src/store/authSlice.ts`.

3. **Task 3: Extend `OverviewResponse` and create `summarySlice` in `@hummingbird/shell`**
   - Added optional `firing_rules`, `online_hosts`, `stale_hosts`, and `offline_hosts` fields to `OverviewResponse` in `ui/packages/shell/src/api/overviewApi.ts`.
   - Created `ui/packages/shell/src/store/summarySlice.ts` with `fetchSummary` thunk (deterministic demo counts in `demo` mode; `/api/v1/overview` with zero demo fallback in `live` mode) and selector hooks `useFleetSummary`, `useProblemSummary`, `useAlertSummary`.
   - Registered `summarySlice` in `ui/packages/shell/src/store/store.ts` and exported all new types, actions, hooks, and helpers from `ui/packages/shell/src/index.ts`.

## Verification

- `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`) — exited with code 0.
- `Push-Location ui; npm test -- packages/shell; Pop-Location` (`vitest run packages/shell`) — 3 test files passed, 21 tests passed.

## Deviations from Plan

None — plan executed as written. Git commit was intentionally skipped per orchestrator instructions for atomic Wave 1 commit.

## Self-Check: PASSED

- All 9 created/modified files exist on disk and pass TypeScript typecheck (`tsc --noEmit`) and shell tests (`vitest run packages/shell`).
