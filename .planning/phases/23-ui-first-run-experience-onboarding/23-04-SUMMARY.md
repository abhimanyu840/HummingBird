---
phase: 23-ui-first-run-experience-onboarding
plan: 04
subsystem: ui
tags: [react, redux, stylex, onboarding, overview, role-based-home, vitest]
requires:
  - phase: 23-02
    provides: uiShellSlice onboarding state (welcomeDismissed, checklistDismissed, startTour, openHelpDrawer) and en.json onboarding keys
provides:
  - Non-blocking WelcomeCard with 3 promises, guided tour trigger, sample data trigger, and dismiss action
  - 6-step SetupChecklistCard with lazy live metadata fetches after overview resolves and deterministic demo mode counts
  - Role-specific Home starting points (admin, operator, viewer/auditor) and PageHeader '?' quick help in OverviewView
affects: [ui/packages/mfe-overview, phase-23-verification]
tech-stack:
  added: []
  patterns: [lazy secondary fetches after primary overview resolves, role-branched landing focus card]
key-files:
  created:
    - ui/packages/mfe-overview/src/components/WelcomeCard.tsx
    - ui/packages/mfe-overview/src/components/SetupChecklistCard.tsx
  modified:
    - ui/packages/mfe-overview/src/OverviewView.tsx
    - ui/packages/mfe-overview/src/OverviewView.test.tsx
key-decisions:
  - "Styled WelcomeCard's inner <section> rather than passing style prop to Card, matching Card's { children: ReactNode } contract"
  - "Mounted role-specific starting point cards (including SetupChecklistCard) only when overview !== null && !loading so initial GET /api/v1/overview single-call invariant stays intact"
patterns-established:
  - "Secondary onboarding count fetches use AbortController + Promise.allSettled in live mode and deterministic constants in demo mode"
requirements-completed: [U2-01, U2-04, U2-06, U2-08, U2-09]
duration: 4min
completed: 2026-12-06
status: complete
---

# Phase 23 Plan 04: Home Onboarding, Setup Checklist, and Role-Specific Starting Points Summary

**Non-blocking `WelcomeCard`, lazy 6-step `SetupChecklistCard`, `'?'` in-context help, and role-specific Home focus cards (`admin`, `operator`, `viewer`/`auditor`) implemented in `ui/packages/mfe-overview/`**

## Performance

- **Duration:** ~4 min
- **Tasks:** 2
- **Files created/modified:** 4 (2 created, 2 modified)

## Accomplishments

- Created `ui/packages/mfe-overview/src/components/WelcomeCard.tsx` (`U2-04`, `U2-06`): renders a non-blocking `Card` with no extra `<HummingbirdLogo />`, displays `onboarding.welcome.title`, `onboarding.welcome.subtitle`, and the 3 product promises from `en.json`, plus `"Take a 60-second tour"` (`startTour()`), `"Explore with sample data"` (`setDataMode('demo')`), and dismiss actions (`dismissWelcome()`).
- Created `ui/packages/mfe-overview/src/components/SetupChecklistCard.tsx` (`U2-01`): displays 6 live-computed steps (`Add your first server`, `Create your first alert rule`, `Add a notification channel`, `Invite a teammate`, `Connect an existing tool (optional)`, `Turn on AI explanations (optional)`), linear progress bar, canonical hash deep links, and `"Dismiss checklist"` button; in `live` mode fetches `/api/v1/alerts/rules`, `/api/v1/alerts/webhooks`, and `/api/v1/auth/tokens` via `AbortController` + `Promise.allSettled`, and in `demo` mode uses deterministic counts with zero network calls.
- Updated `ui/packages/mfe-overview/src/OverviewView.tsx` (`U2-08`, `U2-09`): wired `onInContextHelpClick={() => dispatch(openHelpDrawer('home'))}` on `PageHeader`, mounted `<WelcomeCard />` when `!welcomeDismissed`, and added role-specific focus cards gated on `overview !== null && !loading` (`admin` -> `SetupChecklistCard`, `operator` -> `Needs Attention`, `viewer`/`auditor` -> `Workspace Health Summary`) while preserving all KPI cards and subsystem panels.
- Extended `ui/packages/mfe-overview/src/OverviewView.test.tsx` with 3 new tests covering `WelcomeCard`, `SetupChecklistCard`, role-specific starting points, and `'?'` quick help.

## Verification

- `Push-Location ui; npx vitest run packages/mfe-overview; Pop-Location`: **8/8 tests passed** (`OverviewView.test.tsx`).
- `Push-Location ui; npx tsc --noEmit; Pop-Location`: **0 errors** in `packages/mfe-overview/*`; `tsc --noEmit` exited with code 2 due to pre-existing/parallel-plan TypeScript errors in `packages/mfe-alerts/src/AlertRuleBuilderView.tsx` and `packages/mfe-connections/src/` (out of scope for Plan 23-04).

## Deviations from Plan

### Out-of-Scope Issues Observed

- `npx tsc --noEmit` (run via `npm run lint`) reported TypeScript errors in `packages/mfe-alerts/src/AlertRuleBuilderView.tsx` (line 289) and `packages/mfe-connections/src/{ConnectionsHubView.tsx,components/AddServerWizard.tsx,components/RemoteMonitorWizard.tsx}`. Per deviation scope rules, these unrelated files were not modified.

## Self-Check: PASSED

- Created `ui/packages/mfe-overview/src/components/WelcomeCard.tsx`
- Created `ui/packages/mfe-overview/src/components/SetupChecklistCard.tsx`
- Updated `ui/packages/mfe-overview/src/OverviewView.tsx`
- Updated `ui/packages/mfe-overview/src/OverviewView.test.tsx`
- `npx vitest run packages/mfe-overview` passed 8/8 tests after final edit
- No `git commit` or `git push` executed
