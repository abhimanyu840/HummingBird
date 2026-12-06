---
phase: 21-ui-truth-and-trust
plan: 03
subsystem: ui
tags: [shell, mfe-admin, summarySlice, ErrorPanel, FreshnessBadge, demo-banner]
requires:
  - phase: 21-02
    provides: ErrorPanel, FreshnessBadge, SerializedApiError, summarySlice
provides:
  - Dynamic sidebar badges in AppShell from useProblemSummary().openCount and useAlertSummary().firingCount (hidden when 0)
  - Persistent DEMO DATA banner in AppShell when dataMode === 'demo' with Live mode switch
  - Truthful identity display in AppShell and SignInModal without 'TOKEN' chip or hardcoded 'Admin' role
  - LoginPage stripped of unmeasured numeric claims, 'All systems operational' pill, and telemetry debug strip
  - AdminSlice with SerializedApiError and lastFetchedAt; AdminView without hardcoded SLA KPIs or fake sparklines, wired to ErrorPanel and FreshnessBadge
affects: [ui-shell, mfe-admin, playwright-truth-test]
tech-stack:
  added: []
  patterns:
    - summarySlice hook consumption in AppShell
    - ErrorPanel + FreshnessBadge governance view pattern
key-files:
  created: []
  modified:
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/layout/AppShell.stylex.ts
    - ui/packages/shell/src/layout/SignInModal.tsx
    - ui/packages/shell/src/layout/LoginPage.tsx
    - ui/packages/mfe-admin/src/adminSlice.ts
    - ui/packages/mfe-admin/src/AdminView.tsx
key-decisions:
  - Added resetAdminData reducer to adminSlice to clear candidates, mergeLinks, auditLogs, ssoProviders, error, and lastFetchedAt on demo-to-live mode switch.
  - Omitted the 4 unbacked SLA & Capacity KPI cards from AdminView rather than rendering placeholder values.
  - Replaced LoginPage's 3 numeric stat cards with concise non-numeric product value statements.
patterns-established:
  - Persistent DEMO DATA banner rendered above <main> inside contentColumn whenever dataMode === 'demo'.
requirements-completed: [U0-03, U0-04, U0-05, U0-07, U0-09, U0-10, U0-11, U0-12]
status: complete
---

# Phase 21 Plan 03: Shell & Admin Truth and Trust Summary

**Wired dynamic `summarySlice` sidebar badges, persistent `DEMO DATA` banner, truthful auth identity menus, and removed unmeasured marketing claims and hardcoded SLA KPIs across Shell and Admin.**

## Performance

- **Tasks:** 3
- **Files modified:** 6

## Accomplishments
- **Task 1 (`AppShell.tsx`, `AppShell.stylex.ts`, `SignInModal.tsx`):**
  - Removed hardcoded `badge: '3'` and `badge: '12'` from `NAV_ITEMS`; dispatched `fetchSummary()` on mount and when `activeTenantId`, `dataMode`, or `token` changes (and `resetSummary()` when signed out in live mode).
  - Rendered `data-testid="nav-badge-incidents"` and `data-testid="nav-badge-alerts"` from `useProblemSummary().openCount` and `useAlertSummary().firingCount`, hidden when `0`.
  - Added persistent `data-testid="demo-data-banner"` (`DEMO DATA — Simulated environment, not your live workspace`) with a `Switch to Live mode` button when `dataMode === 'demo'`.
  - Removed the `TOKEN` status pill from the header, removed hardcoded `Admin` from the profile menu, displayed `userLabel`, `email` (when present), and actual `role` from `authSlice`, and updated `SignInModal.tsx` to show `Signed in with API token` when `currentMethod === 'token'`.
  - Removed the static `Air-Gapped · 100% Local AI` trust pill from the sidebar rail.
- **Task 2 (`LoginPage.tsx`):**
  - Removed unmeasured numeric claims (`10,000+` Hosts, `500k` Metrics/sec, `100%` Air-gapped ready) and replaced with non-numeric product value statements.
  - Removed the unauthenticated `All systems operational` `StatusPill` and the monospace `LOCAL TELEMETRY | PII MASKING ENABLED | PRIVATE AI ENGINE` strip.
  - Left LDAP configuration intact (deferred to Phase U3 / `U3-01`).
- **Task 3 (`adminSlice.ts`, `AdminView.tsx`):**
  - Updated `AdminState.error` and `setAdminError` to accept `SerializedApiError | string | null`; added `lastFetchedAt: number | null` updated on data setters and cleared via `resetAdminData`.
  - Removed all 4 hardcoded SLA KPI cards and fabricated sparklines from `AdminView.tsx`.
  - Replaced static `Live Governance` `StatusPill` with `<FreshnessBadge updatedAt={lastFetchedAt} hasError={Boolean(error)} />`.
  - Replaced raw error banner with `<ErrorPanel error={error} onRetry={() => void loadTabData(activeTab)} context="Admin & Governance" />` and switched catch blocks to `serializeApiError(err)`.

## Deviations from Plan

- Also updated `ui/packages/shell/src/layout/AppShell.stylex.ts` to add `demoBanner`, `demoBannerText`, and `demoBannerBtn` StyleX rules for the persistent `DEMO DATA` banner.

## Verification

- `npm test -- packages/mfe-admin` in `ui/`: **3 passed (3)** (`packages/mfe-admin/src/AdminView.test.tsx`).
- `npm run lint` (`tsc --noEmit`) in `ui/`: **0 errors** in `packages/shell` and `packages/mfe-admin` (exited 2 solely due to 5 pre-existing/parallel-wave type errors in `packages/mfe-hosts/src/HostInventoryView.tsx`, outside this plan's scope).

## Self-Check: PASSED
