---
phase: 21-ui-truth-and-trust
verified: 2026-12-06T17:24:00+05:30
status: passed
score: 13/13 must-haves verified
behavior_unverified: 0
overrides_applied: 0
---

# Phase 21 (U0): Truth and Trust Verification Report

**Phase Goal:** Nothing on screen is false, broken, or contradictory.
**Verified:** 2026-12-06T17:24:00+05:30
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (`U0-01` .. `U0-13`)

| # | Requirement | Status | Evidence (`path:line`) |
|---|---|---|---|
| 1 | **U0-01:** Fix the `404` on Command Center (`F-01`) | ✓ VERIFIED | `api/app/main.py:59` mounts `overview_router.router`; `api/app/routers/overview.py:19,391` serves `GET /api/v1/overview`; `ui/packages/mfe-overview/src/OverviewView.tsx:147-167` renders `ErrorPanel` without silent fallback; `api/tests/test_connections.py` regression tests pass (`26 passed`). |
| 2 | **U0-02:** Fix the `404` on Integrations Hub (`F-02`) | ✓ VERIFIED | `api/app/main.py:58` mounts `connections_router.router`; `ui/packages/mfe-connections/src/connectionsSlice.ts` and `ConnectionsHubView.tsx:201,235` collect `Promise.allSettled` rejections into `partialErrors` and render `ErrorPanel` + `FreshnessBadge`; contract tests pass in `api/tests/test_connections.py` and `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx`. |
| 3 | **U0-03:** Remove or label all hardcoded values (`F-04`, `F-05`, `F-06`, `F-08`, `F-34`) | ✓ VERIFIED | Repo-wide PowerShell `Select-String` audit across `ui/packages/*/src` (excluding `__tests__`, `*.test.*`, `Fixtures`, `demo`) for `sparkline={[`, `MTTR 11m`, `99.98%`, `340k`, `10,000+`, `500k`, `All systems operational`, `Air-Gapped · 100% Local AI`, `Gorilla+ZSTD`, `mTLS :9443`, and `badge: '[0-9]+'` returned `AUDIT_MATCHES=0`. |
| 4 | **U0-04:** Single source of truth for counts (`F-03`, `F-04`, `F-07`) | ✓ VERIFIED | `ui/packages/shell/src/store/summarySlice.ts:65-160` defines `fetchSummary`, `useFleetSummary`, `useProblemSummary`, `useAlertSummary`; consumed in `AppShell.tsx:181-182`, `OverviewView.tsx:59-61`, and `HostInventoryView.tsx:90,146-153`. Parity verified by `SummaryAndTruth.test.tsx` and `e2e/truth.spec.ts`. |
| 5 | **U0-05:** Sidebar badges come from real counts | ✓ VERIFIED | `ui/packages/shell/src/layout/AppShell.tsx:395-396,419-427` computes `badgeCount` from `openCount` (`incidents`) and `firingCount` (`alerts`) and renders `data-testid="nav-badge-..."` only when `badgeCount > 0`. `api/app/routers/overview.py:173-182` queries `firing_rules` from `incident_alerts` joined to `open`/`acknowledged` `incidents`. |
| 6 | **U0-06:** Status derived from real heartbeats (`F-07`) | ✓ VERIFIED | `api/app/storage.py:132-142` (`_compute_host_status`: `<=2m` online, `<=15m` stale, `>15m` offline) and `api/app/storage.py:98-109,387-413` (`metrics_per_sec` from 60s `metrics_samples`); `api/app/routers/overview.py:30-50,277-299` buckets `online_hosts`/`stale_hosts`/`offline_hosts`; `ui/packages/mfe-hosts/src/HostInventoryView.tsx:145-172` derives KPIs from real fields. |
| 7 | **U0-07:** Separate demo fixtures from live (`F-05`, `F-11`, `F-12`, `F-28`) | ✓ VERIFIED | `ui/packages/shell/src/store/summarySlice.ts:74-76,112-136` resets counts to zero on `setDataMode('live')`; `OverviewView.tsx:147-167` never falls back to `DEMO_OVERVIEW` in live mode; `AppShell.tsx:694-712` renders persistent `data-testid="demo-data-banner"` in `demo` mode. Enforced by `SummaryAndTruth.test.tsx`. |
| 8 | **U0-08:** Hide or tag test/load hosts (`F-12`) | ✓ VERIFIED | `api/app/storage.py:397-401`, `api/app/routers/hosts.py:33`, and `api/app/routers/overview.py:46-47,156-157` exclude `load-test`/`simulated` and `load-host-%` by default; `ui/packages/mfe-hosts/src/HostInventoryView.tsx:92,109,309-316` provides the `"Show simulated / load-test hosts"` toggle (`includeSimulated`). |
| 9 | **U0-09:** Remove unmeasured claims from UI (`F-09`, `F-10`, `F-22`) | ✓ VERIFIED | `ui/packages/shell/src/layout/LoginPage.tsx` and `AppShell.tsx` stripped of `10,000+`, `500k`, `All systems operational`, and `Air-Gapped · 100% Local AI` (`AUDIT_MATCHES=0`; `Phase6ShellAndLogin.test.tsx` passed). |
| 10 | **U0-10:** Remove misleading identity chips (`F-13`) | ✓ VERIFIED | `ui/packages/shell/src/store/authSlice.ts:8-24` adds `role` and `email`; `AppShell.tsx:541-549,643-690` displays `userLabel`, `email`, `role`, `"Signed in as ..."`, `"Sign out"` / `"Sign out / Switch workspace"`, and removes the `"TOKEN"` chip. |
| 11 | **U0-11:** Global error handling (Rule 5) | ✓ VERIFIED | `ui/packages/design-system/src/primitives/ErrorPanel.tsx:6-21,100-188` implements `ErrorPanel` with `network`/`permission`/`not_found`/`server`/`unknown` cause classification, `Request ID`, `Retry`, and `Copy diagnostics`. Wired in all 9 MFE views (`AdminView.tsx:363`, `AlertRuleBuilderView.tsx:334`, `ConnectionsHubView.tsx:235`, `HostInventoryView.tsx:328`, `IncidentListView.tsx:207`, `LogExplorerView.tsx:281`, `MetricsView.tsx:557`, `OverviewView.tsx:164,224`, `TopologyView.tsx:322`). |
| 12 | **U0-12:** Stale-data guard | ✓ VERIFIED | `ui/packages/design-system/src/primitives/FreshnessBadge.tsx:21-76` renders `"Unavailable"` on error, `"Live"` (`pulse`) only when `streamConnected && !hasError`, `"Updated Ns ago"` (`warn` when `> 30_000`ms) with ISO `title`. Wired in all 9 MFE views (`AdminView.tsx:343`, `AlertRuleBuilderView.tsx:255`, `ConnectionsHubView.tsx:201`, `HostInventoryView.tsx:305`, `IncidentListView.tsx:188`, `LogExplorerView.tsx:276`, `MetricsView.tsx:547`, `OverviewView.tsx:157,210`, `TopologyView.tsx:246`). |
| 13 | **U0-13:** Playwright "truth test" | ✓ VERIFIED | `e2e/truth.spec.ts:117-262` seeds 5 hosts, 2 open problems, and 3 firing rules (7 total), asserts exact parity across Command Center, Monitored Estate, Problems, Alert Policies, and Sidebar badges, and verifies 0-count badge hiding + 500 `ErrorPanel`. Both Playwright tests passed (`2 passed (7.9s)`). |

**Score:** 13/13 truths verified (0 behavior-unverified)

## Verification Runs (Observed Output)

1. **Backend pytest:**
   - Command: `api\.venv\Scripts\python.exe -m pytest api/tests/test_connections.py api/tests/test_alerts.py -q`
   - Result: `26 passed, 3 warnings in 7.81s` (exit code `0`; uses fake/mocked Postgres and ClickHouse stores).
2. **UI TypeScript lint & Vitest suite:**
   - Command: `Push-Location ui; npm run lint; npm test; Pop-Location`
   - Result: `tsc --noEmit` (`LINT_EXIT=0`), `vitest run` (`Test Files 16 passed (16)`, `Tests 85 passed (85)`, `TEST_EXIT=0`).
3. **Repo-wide literal & claim audit:**
   - Command: `Get-ChildItem -Path ui\packages\*\src -Recurse -Include *.tsx,*.ts | Where-Object { $_.FullName -notmatch '(__tests__|\.test\.|Fixtures|demo)' } | Select-String -Pattern "sparkline=\{\[|MTTR 11m|99\.98%|340k|10,000\+|500k|All systems operational|Air-Gapped · 100% Local AI|Gorilla\+ZSTD|mTLS :9443|badge: '[0-9]+'"`
   - Result: `AUDIT_MATCHES=0` (exit code `0`).
4. **Playwright truth-parity E2E:**
   - Command: `Push-Location ui; $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test truth.spec.ts; Pop-Location`
   - Result: `2 passed (7.9s)` (`PW_EXIT=0`; uses `page.route` API interception).

---

_Verified: 2026-12-06T17:24:00+05:30_
_Verifier: the agent (gsd-verifier)_
