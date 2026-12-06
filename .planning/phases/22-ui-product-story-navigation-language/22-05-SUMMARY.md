---
phase: 22-ui-product-story-navigation-language
plan: 05
subsystem: ui-testing-and-verification
tags: [vitest, playwright, e2e, i18n, rbac, navigation, jargon-audit]
status: complete
requires:
  - 22-02
  - 22-03
  - 22-04
provides:
  - U1-aligned Vitest unit/component test suite (19 files, 104 tests)
  - Role-based navigation, Help > Scope/Glossary, workspace switcher, and document.title unit coverage (NavigationAndI18n.test.tsx)
  - U1-aligned Playwright E2E specs (navigation.spec.ts, truth.spec.ts, theme.spec.ts) preserving all U0 truth assertions
  - Clean repo-wide UI jargon audit (0 banned matches outside TechnicalDetails/Glossary)
affects:
  - ui/packages/shell/src/AppShell.test.tsx
  - ui/packages/shell/src/Phase6ShellAndLogin.test.tsx
  - ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx
  - ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx
  - ui/packages/mfe-overview/src/OverviewView.test.tsx
  - ui/packages/mfe-connections/src/ConnectionsHub.test.tsx
  - ui/packages/mfe-topology/src/TopologyView.test.tsx
  - e2e/navigation.spec.ts
  - e2e/truth.spec.ts
  - e2e/theme.spec.ts
tech-stack:
  added: []
  patterns:
    - Role-based AppShell rendering tests via authSlice.setAuthSession
    - Profile-menu theme toggle and PageHeader/TechnicalDetails test selectors
key-files:
  created:
    - ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx
  modified:
    - ui/packages/shell/src/AppShell.test.tsx
    - ui/packages/shell/src/Phase6ShellAndLogin.test.tsx
    - ui/packages/shell/src/__tests__/SummaryAndTruth.test.tsx
    - ui/packages/mfe-overview/src/OverviewView.test.tsx
    - ui/packages/mfe-connections/src/ConnectionsHub.test.tsx
    - ui/packages/mfe-topology/src/TopologyView.test.tsx
    - ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx
    - ui/packages/mfe-connections/src/ConnectionsHubView.tsx
    - ui/packages/mfe-incidents/src/IncidentListView.tsx
    - ui/packages/mfe-overview/src/OverviewView.tsx
    - ui/packages/mfe-topology/src/TopologyView.tsx
    - ui/packages/shell/src/layout/SignInModal.tsx
    - e2e/navigation.spec.ts
    - e2e/truth.spec.ts
    - e2e/theme.spec.ts
decisions:
  - Updated mfe-connections and mfe-topology unit tests alongside the planned 4 Vitest files so the entire 19-file Vitest suite passes under U1 labels.
  - Replaced 9 remaining stray jargon strings in MFE ErrorPanel contexts, skeleton labels, empty state, SignInModal hint, and TopologyView TechnicalDetails to achieve 0 banned matches in the repo-wide Select-String audit.
metrics:
  completed: "2026-12-06"
  tasks: 3
---

# Phase 22 Plan 05: Test Alignment, Role/I18n Coverage & Jargon Audit Summary

Aligned all Vitest and Playwright E2E suites with Phase 22 (U1) navigation labels, plain-language copy, profile-menu theme toggle, and Home Wallboard button, added `NavigationAndI18n.test.tsx` for role/Help/title coverage, and verified zero remaining banned jargon hits across UI source.

## Tasks Completed

1. **Task 1: Vitest alignment & `NavigationAndI18n.test.tsx`**
   - Updated `AppShell.test.tsx`, `Phase6ShellAndLogin.test.tsx`, `SummaryAndTruth.test.tsx`, and `OverviewView.test.tsx` for U1 nav labels, `Wallboard` on Home, `Switch workspace`, and profile-menu theme toggle (`Switch to light theme` / `Switch to dark theme`).
   - Updated `ConnectionsHub.test.tsx` (`Secret Store Key`, `prod/metrics-token`) and `TopologyView.test.tsx` (`Inventory check`, `2D Map`) where U1 label updates affected selectors.
   - Created `ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx` covering `viewer` (<= 9 nav items, no Connect/Admin), `operator` (Connect visible, no Admin), `auditor` (`Audit Log` only in Admin), `admin` (all 4 Admin items), direct `/admin/users` permission `ErrorPanel` for `viewer`, workspace switcher visibility for 1 vs >1 tenants, `Help > Scope` (3 promises + 4 non-goals) & `Help > Glossary` filtering, `document.title` updates (`"{PageName} · Hummingbird"`), and `PageHeader` / `TechnicalDetails`.

2. **Task 2: Playwright E2E alignment**
   - Updated `e2e/navigation.spec.ts` to traverse all U1 sidebar links (`/home`, `/servers`, `/service-map`, `/metrics`, `/logs`, `/problems`, `/alert-rules`, `/dashboards`, `/slos`, `/integrations`, `/admin/users`, `/admin/privacy`, `/admin/audit`, `/admin/settings`, `/help`) and verify legacy U0 hash redirects (`/#/overview`, `/#/hosts`, `/#/topology`, `/#/incidents`, `/#/alerts`, `/#/connections`, `/#/admin`).
   - Updated `e2e/truth.spec.ts` and `e2e/theme.spec.ts` for U1 labels and profile-menu theme toggle while preserving all U0 seeded truth assertions (`5` hosts, `125` metrics/s, `2` open problems, `3` firing alerts, `nav-badge-incidents`, `nav-badge-alerts`, and 500 `ErrorPanel`).

3. **Task 3: Jargon audit & final verification gate**
   - Ran repo-wide PowerShell `Select-String` jargon audit across `ui/packages/*/src/` (excluding tests, `HelpPage.tsx`, and `i18n`); fixed 9 remaining stray occurrences in `AlertRuleBuilderView.tsx`, `ConnectionsHubView.tsx`, `IncidentListView.tsx`, `OverviewView.tsx`, `TopologyView.tsx`, and `SignInModal.tsx`.
   - Re-ran jargon audit (`0` matches), `tsc --noEmit`, `vitest run`, `vite build`, and Playwright E2E.

## Verification Results

- **Jargon audit (`Select-String`):** `JARGON_AUDIT=0_MATCHES` (exit code 0)
- **TypeScript (`tsc --noEmit` via `npm run lint`):** exit code 0
- **Vitest (`npm test`):** `Test Files  19 passed (19)`, `Tests  104 passed (104)` (exit code 0)
- **Vite production build (`npm run build`):** `built in 5.32s` (exit code 0)
- **Playwright E2E (`npx playwright test navigation.spec.ts truth.spec.ts theme.spec.ts`):** `5 passed (14.3s)` (exit code 0)

## Deviations from Plan

- **Additional test files updated:** `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx` and `ui/packages/mfe-topology/src/TopologyView.test.tsx` also had pre-existing assertions referencing old U0 labels (`Vault KV v2`, `CMDB Accuracy Diff`, `2D Cytoscape (Default)`) and were updated so the full Vitest suite passes.
- **Additional source files cleaned up from jargon audit:** Fixed stray U0 strings in `AlertRuleBuilderView.tsx`, `ConnectionsHubView.tsx`, `IncidentListView.tsx`, `OverviewView.tsx`, `TopologyView.tsx`, and `SignInModal.tsx`.

## Self-Check: PASSED

- All created/modified test and source files exist on disk.
- All verification gates (`Select-String` jargon audit, `npm run lint`, `npm test`, `npm run build`, and Playwright `navigation.spec.ts`, `truth.spec.ts`, `theme.spec.ts`) passed after the final edit.
