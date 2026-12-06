---
phase: 22-ui-product-story-navigation-language
plan: 04
subsystem: ui
tags: [react, stylex, i18n, page-header, technical-details, mfe-metrics, mfe-logs, mfe-incidents, mfe-alerts, mfe-admin]
requires:
  - phase: 22-01
    provides: PageHeader, TechnicalDetails, useI18n(), en.json plain-language dictionary
provides:
  - Secondary MFEs (Metrics, Logs, Problems, Alert Rules, Admin) with PageHeader matching nav labels
  - Plain-language Section 3.2 copy and TechnicalDetails progressive disclosure across secondary MFEs
affects: [ui-navigation, mfe-metrics, mfe-logs, mfe-incidents, mfe-alerts, mfe-admin]
tech-stack:
  added: []
  patterns:
    - PageHeader with title matching nav label and FreshnessBadge in secondaryControls
    - TechnicalDetails wrapping PromQL, sample counts, mTLS transport, BFS/z-score, and duplicate-server confidence thresholds
key-files:
  created: []
  modified:
    - ui/packages/mfe-metrics/src/MetricsView.tsx
    - ui/packages/mfe-logs/src/LogExplorerView.tsx
    - ui/packages/mfe-incidents/src/IncidentListView.tsx
    - ui/packages/mfe-incidents/src/AiEvidenceDrawer.tsx
    - ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx
    - ui/packages/mfe-admin/src/AdminView.tsx
    - ui/packages/mfe-admin/src/AdminView.test.tsx
    - ui/packages/mfe-incidents/src/IncidentListView.test.tsx
decisions:
  - Wrapped AdminView.test.tsx in MemoryRouter so useLocation() works in unit tests without altering runtime routing
  - Updated existing test assertions in AdminView.test.tsx and IncidentListView.test.tsx to match the new plain-language labels
metrics:
  tasks: 3
  completed: "2026-12-06"
status: complete
---

# Phase 22 Plan 04: Secondary MFEs PageHeader & Plain-Language Overhaul Summary

**Adopted `PageHeader`, `TechnicalDetails`, `useI18n()`, and Section 3.2 plain-language copy across `mfe-metrics`, `mfe-logs`, `mfe-incidents`, `mfe-alerts`, and `mfe-admin`.**

## Performance

- **Tasks:** 3/3
- **Files modified:** 8 (6 MFE source files + 2 MFE test files)

## Accomplishments

- **Task 1 (`MetricsView.tsx`, `LogExplorerView.tsx`):**
  - Added `PageHeader` with `title={t('nav.metrics')}` (`"Metrics"`) and `title={t('nav.logs')}` (`"Logs"`), demoted chart card headings to `<h3>`.
  - Replaced `"Raw (none)"` with `"Each reading"` (`t('common.aggregationEach')`), `"Live Push"`/`"ClickHouse"` with `"Live"`/`"History"` (`t('common.live')` / `t('common.history')`), and demo log `"mTLS heartbeat acknowledged by gateway :9443..."` with `"Server check-in received"`.
  - Moved sample/series counts, PromQL expressions, and raw log/mTLS transport metadata behind `<TechnicalDetails />`.
- **Task 2 (`IncidentListView.tsx`, `AiEvidenceDrawer.tsx`, `AlertRuleBuilderView.tsx`):**
  - Replaced `<h2>Incidents</h2>` with `<PageHeader title={t('nav.problems')} ... />` (`"Problems"`).
  - Replaced `"PII-Masked AI Explanation"` / `"Deterministic BFS + z-score correlation..."` / `"Ranked Root-Cause Candidates"` with `"Likely cause"` (`t('common.likelyCause')`) and `"How we know"` (`t('common.howWeKnow')`), moving BFS/z-score/EWMA/provider details into `<TechnicalDetails />`.
  - Replaced `<h2>Create Alert Rule</h2>` with `<PageHeader title={t('nav.alertRules')} ... />` (`"Alert Rules"`), demoted form heading to `<h3>`, replaced `"ClickHouse Disk Watermark"` with `"Database disk usage"`, and `"Window (s)"` with `"For (seconds)"`.
- **Task 3 (`AdminView.tsx`):**
  - Derived `PageHeader` title and description from `useLocation()` (`/admin/users` -> `"Users & Access"`, `/admin/privacy` -> `"Data & Privacy"`, `/admin/audit` -> `"Audit Log"`, `/admin/settings` -> `"Settings & License"`).
  - Replaced `TABS` labels (`"Entity Resolution"` -> `"Possible duplicate servers"`, `"Audit Logs"` -> `"Audit Log"`, `"SSO Providers"` -> `"Sign-in & Access"`).
  - Replaced `"Review Queue (0.60–0.84 Confidence)"`, `"Merge"`, and `"Active Merge Links"` with `"Possible duplicate servers — Same server? Confirm / Not the same"`, `"Confirm same server"`, and `"Confirmed server matches"`.
  - Added `<TechnicalDetails />` at the bottom of `AdminView` showing duplicate-server confidence thresholds (`0.60–0.84`, auto-match `>= 0.85`) and active workspace ID.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Updated unit tests for plain-language labels and Router context**
- **Found during:** Verification of Task 2 and Task 3
- **Issue:** `AdminView.test.tsx` rendered `<AdminView />` without a Router (throwing on `useLocation()`) and asserted on old labels (`"Merge"`, `"Audit Logs"`, `"SSO Providers"`, `"No pending entity resolution candidates."`). `IncidentListView.test.tsx` asserted on `"PII-Masked AI Explanation"` and `"Ranked Root-Cause Candidates"`.
- **Fix:** Wrapped `renderAdmin()` in `<MemoryRouter initialEntries={['/admin/users']}>` and updated the asserted strings in both test files to match the new plain-language labels.
- **Files modified:** `ui/packages/mfe-admin/src/AdminView.test.tsx`, `ui/packages/mfe-incidents/src/IncidentListView.test.tsx`

## Verification

- `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`) — exited 0.
- `npx vitest run packages/mfe-metrics/src/MetricsView.test.tsx packages/mfe-incidents/src/IncidentListView.test.tsx packages/mfe-admin/src/AdminView.test.tsx` — 3 test files passed, 11 tests passed.

## Self-Check: PASSED
