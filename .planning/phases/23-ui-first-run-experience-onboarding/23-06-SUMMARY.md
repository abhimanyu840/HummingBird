---
phase: 23-ui-first-run-experience-onboarding
plan: 06
subsystem: ui-testing
tags: [vitest, playwright, e2e, onboarding, air-gap, pytest]
requires:
  - 23-03
  - 23-04
  - 23-05
provides:
  - "Unit/component coverage for GuidedTourOverlay, InContextHelpDrawer, HelpPage, and uiShellSlice onboarding persistence"
  - "Playwright E2E coverage for Phase 23 U2-01..U2-09 onboarding journeys and air-gap compliance"
affects:
  - ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx
  - e2e/onboarding.spec.ts
tech-stack:
  added: []
  patterns:
    - "Playwright request listener asserting zero external http(s) requests outside localhost/127.0.0.1"
key-files:
  created:
    - ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx
    - e2e/onboarding.spec.ts
  modified: []
decisions:
  - "Verified existing Primitives.test.tsx, HelpPage.test.tsx, Wizards.test.tsx, and OverviewView.test.tsx alongside new OnboardingAndTour.test.tsx without duplicating existing assertions."
  - "Mocked /api/v1/overview with non-null ai_engine and agent_footprint objects in e2e/onboarding.spec.ts to match OverviewView's expected response shape."
metrics:
  duration: ~8m
  completed: "2026-12-06"
status: complete
---

# Phase 23 Plan 06: Onboarding & First-Run Verification Summary

**Added Vitest unit tests (`OnboardingAndTour.test.tsx`) and Playwright E2E suite (`e2e/onboarding.spec.ts`) verifying all Phase 23 (`U2-01..U2-09`) onboarding journeys, air-gap compliance, and zero regressions across U0/U1 specs.**

## Accomplishments

1. **Vitest Unit & Component Tests (`ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx`):**
   - Verified `GuidedTourOverlay` 6-step progression (`Next`, `Back`, `ArrowRight`, `ArrowLeft`, `Skip tour`, `Finish`) and route synchronization.
   - Verified `InContextHelpDrawer` renders offline inline SVG diagrams for all 8 help topics (`home`, `hosts`, `problems`, `alerts`, `logs`, `topology`, `connections`, `admin`) with zero external URLs and links to `#/help/guides`.
   - Verified `uiShellSlice` per-tenant persistence of `welcomeDismissed` and `checklistDismissed` in `localStorage` and re-opening via `HelpPage` (`Re-open Welcome screen`, `Show Setup checklist`, `Explore with sample data` / `Exit sample data`).
   - Verified existing `ui/packages/mfe-connections/src/Wizards.test.tsx` (3 tests) and `ui/packages/mfe-overview/src/OverviewView.test.tsx` (8 tests) pass.

2. **Playwright E2E Suite (`e2e/onboarding.spec.ts`):**
   - Verified non-blocking `WelcomeCard` on `#/home` (1 visible `hummingbird-logo`, clickable sidebar navigation), 60-second Guided Tour (`Next`/`Back`/`Escape`), re-run from `#/help/guides`, and Sample Data mode (`DEMO DATA` banner + `Switch to Live mode`).
   - Verified 6-step `SetupChecklistCard` on `#/home` for `admin` and `Workspace Health Summary` (`role-focus-viewer`) for `viewer` after sign-out/sign-in.
   - Verified contextual `EmptyState` on `#/servers` (`No servers or devices reporting yet`, `Add your first server`) and `?` `InContextHelpDrawer` with inline SVG and `#/help/guides` link.
   - Verified `AddServerWizard` (`#/integrations?wizard=add-server`, token generation, host arrival polling) and `RemoteMonitorWizard` (`Windows via WinRM`, `SecretRefField`, `Test connection`, `Save`) with mocked APIs.
   - Verified air-gap compliance across all 4 tests: zero external `http://` or `https://` requests outside `localhost`/`127.0.0.1`.

## Verification Results

- **UI Lint (`tsc --noEmit`):** Passed (0 errors)
- **UI Tests (`vitest run`):** Passed — 21 test files, 118 tests passed
- **UI Build (`tsc -b && vite build`):** Passed
- **Playwright E2E (`onboarding.spec.ts`, `navigation.spec.ts`, `truth.spec.ts`, `theme.spec.ts`):** Passed — 9/9 tests passed (22.0s)
- **Backend Tests (`api\.venv\Scripts\python.exe -m pytest api/tests/test_connections.py -v`):** Passed — 11/11 tests passed (11.02s)

## Deviations from Plan

- `Primitives.test.tsx`, `HelpPage.test.tsx`, `Wizards.test.tsx`, and `OverviewView.test.tsx` already contained the unit tests from Plans `23-02`..`23-05`; added `ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx` to cover `GuidedTourOverlay`, `InContextHelpDrawer`, and `uiShellSlice` per-tenant persistence & Help re-open controls.
- Did not run `git commit` or `git push` per caller instruction.

## Self-Check: PASSED

- `ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx`: FOUND
- `e2e/onboarding.spec.ts`: FOUND
- `.planning/phases/23-ui-first-run-experience-onboarding/23-06-SUMMARY.md`: FOUND
