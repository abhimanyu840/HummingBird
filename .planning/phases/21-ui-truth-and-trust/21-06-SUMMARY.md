---
phase: 21-ui-truth-and-trust
plan: 06
subsystem: ui-testing
tags: [vitest, playwright, e2e, truth-parity, error-panel, freshness-badge]
requires:
  - 21-03
  - 21-04
  - 21-05
provides:
  - "Unit tests for ErrorPanel and FreshnessBadge truth primitives (TruthPrimitives.test.tsx)"
  - "Integration tests for summarySlice lockstep parity, Demo/Live isolation, and all 6 UI states (SummaryAndTruth.test.tsx)"
  - "Updated shell and MFE Vitest suites aligned to HostSummary and U0 truth semantics"
  - "Playwright truth-parity E2E suite (e2e/truth.spec.ts) with dark & light screenshots"
affects:
  - ui/packages/design-system/src/__tests__/TruthPrimitives.test.tsx
  - ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx
  - ui/packages/shell/src/AppShell.test.tsx
  - ui/packages/shell/src/Phase6ShellAndLogin.test.tsx
  - ui/packages/shell/src/SignInModal.test.tsx
  - ui/packages/mfe-overview/src/OverviewView.test.tsx
  - ui/packages/mfe-hosts/src/HostInventoryView.test.tsx
  - e2e/truth.spec.ts
status: complete
---

# Phase 21 Plan 06: Truth Verification & E2E Gate Summary

**Automated Vitest, repo-wide literal audit, and Playwright `e2e/truth.spec.ts` truth-parity verification for Phase 21 (U0).**

## Accomplishments

1. **Truth Primitives & Summary Parity Vitest Suites (Task 1)**
   - Created `ui/packages/design-system/src/__tests__/TruthPrimitives.test.tsx` (6 tests) covering `ErrorPanel` (`network`, `permission`, `not_found`, `server` plain-language copy, `Request ID`, `Retry`, `Copy diagnostics` clipboard payload, absence of raw `"HTTP 404: Not Found"` / `"HTTP 500: Internal Server Error"`) and `FreshnessBadge` (`Updated 5s ago`, amber `Updated 2m ago`, `Unavailable` crit on error without green `Live`, and `Live` ok when connected).
   - Created `ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx` (4 tests) verifying `summarySlice` lockstep parity across `useFleetSummary`, `useProblemSummary`, and `useAlertSummary` (`U0-04`), zero demo-fixture leakage (`1,248` / `48,620`) in `dataMode === 'live'` on 404/500 (`U0-07`), and all 6 UI states (`loading`, `empty`, `partial`, `error`, `stale`, `populated`) across `OverviewView` and `ConnectionsHubView`.
   - Updated `AppShell.test.tsx`, `Phase6ShellAndLogin.test.tsx`, `SignInModal.test.tsx`, `OverviewView.test.tsx`, and `HostInventoryView.test.tsx` to align `HostSummary` fixtures (`series_count`, `metrics_per_sec`, `source`, `status`), sidebar badge assertions (`nav-badge-incidents`, `nav-badge-alerts`), absence of `TOKEN` chip and unmeasured claims, and lazy-MFE timeouts.

2. **Repo-Wide Literal & Claim Audit (Task 2)**
   - Ran PowerShell `Select-String` across `ui/packages/*/src/**/*.tsx` (excluding `__tests__`, `*.test.*`, `Fixtures`, `demo`) for `sparkline={[`, `MTTR 11m`, `99.98%`, `340k`, `10,000+`, `500k`, `All systems operational`, `Air-Gapped · 100% Local AI`, `Gorilla+ZSTD`, `mTLS :9443`, and `badge: '[0-9]+'`.
   - Result: `AUDIT_MATCHES=0`.

3. **Playwright Truth Parity E2E & Screenshots (Task 3)**
   - Created `e2e/truth.spec.ts` (2 tests) intercepting `/api/v1/overview`, `/api/v1/hosts*`, `/api/v1/incidents*`, `/api/v1/alerts/rules*`, and `/api/v1/connections/**` with deterministic counts (`5` hosts: `3` online, `1` stale, `1` offline, `125.0/s` ingest; `2` open problems; `3` firing alert rules out of `7` total).
   - Verified Command Center, Monitored Estate, Problems & RCA, Alert Policies, and Sidebar badges (`nav-badge-incidents` = `2`, `nav-badge-alerts` = `3`, hidden on 0/error), absence of `DEMO DATA` banner and `1,248`/`48,620`, and `ErrorPanel` with `Request ID: req-truth-500` on `500`.
   - Captured dark and light screenshots in `ai-workspace/screenshots/u0/truth-overview-dark.png` and `ai-workspace/screenshots/u0/truth-overview-light.png`.

## Verification Results

- `Push-Location ui; npm run lint; npm test; Pop-Location`:
  - `tsc --noEmit`: `LINT_EXIT=0`
  - `vitest run`: `Test Files 16 passed (16)`, `Tests 85 passed (85)`, `TEST_EXIT=0`
- Repo-wide `Select-String` audit: `AUDIT_MATCHES=0` (exit 0)
- `Push-Location ui; $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test truth.spec.ts; Pop-Location`:
  - `2 passed (17.3s)`, `PW_EXIT=0`
  - Note: on Windows, running `npx playwright test` from `ui/` against `../e2e/truth.spec.ts` requires `NODE_PATH` pointing to `ui/node_modules` so Node resolves `@playwright/test` from outside `ui/`.

## Deviations from Plan

- **[Rule 1 - Test Bug] `SignInModal.test.tsx` lazy-dialog timeout:** Increased `findByRole('dialog', { name: 'Workspace Authentication' })` timeout to `5000ms` to prevent 1000ms default timeout flakes when 16 Vitest workers load `SignInModal` lazily in parallel.
- **[Rule 3 - Environment] Playwright `NODE_PATH` for `../e2e/`:** Passed `$env:NODE_PATH = (Resolve-Path node_modules).Path` when invoking `npx playwright test truth.spec.ts` from `ui/` so `e2e/truth.spec.ts` resolves `@playwright/test` from `ui/node_modules`.

## Self-Check: PASSED

- `ui/packages/design-system/src/__tests__/TruthPrimitives.test.tsx`: FOUND
- `ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx`: FOUND
- `e2e/truth.spec.ts`: FOUND
- `ai-workspace/screenshots/u0/truth-overview-dark.png`: FOUND
- `ai-workspace/screenshots/u0/truth-overview-light.png`: FOUND
