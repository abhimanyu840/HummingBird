---
phase: 23-ui-first-run-experience-onboarding
plan: 02
subsystem: ui
tags: [react, stylex, redux, onboarding, design-system, shell, i18n]
requires: []
provides:
  - "Backwards-compatible contextual EmptyState and PageHeader '?' help trigger in @hummingbird/design-system"
  - "Onboarding, guided tour, and in-context help state + actions in uiShellSlice"
  - "Plain-language U2 i18n copy in en.json (onboarding, tour, inContextHelp, emptyStates)"
  - "InContextHelpDrawer with offline inline SVG diagrams and GuidedTourOverlay 6-step keyboard-accessible tour"
  - "HelpPage > Guides Onboarding & Quick Actions controls"
affects:
  - ui/packages/design-system
  - ui/packages/shell
tech-stack:
  added: []
  patterns:
    - "Tenant-scoped localStorage boolean dismissal flags with try/catch safety"
    - "useSyncExternalStore + ReactReduxContext guard in HelpPage for provider-optional rendering"
    - "Offline inline SVG schematic diagrams styled with CSS custom properties"
key-files:
  created:
    - ui/packages/shell/src/components/InContextHelpDrawer.tsx
    - ui/packages/shell/src/components/GuidedTourOverlay.tsx
  modified:
    - ui/packages/design-system/src/primitives/Controls.tsx
    - ui/packages/design-system/src/primitives/PageHeader.tsx
    - ui/packages/design-system/src/index.ts
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/index.ts
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/layout/HelpPage.tsx
    - ui/packages/design-system/src/__tests__/Primitives.test.tsx
    - ui/packages/shell/src/__tests__/HelpPage.test.tsx
    - ui/packages/shell/src/AppShell.test.tsx
decisions:
  - "Used ReactReduxContext + useSyncExternalStore in HelpPage so it renders safely without a Redux Provider while staying reactive when mounted inside Provider."
  - "Used footerRef querySelector('[data-tour-next=\"true\"]') in GuidedTourOverlay to manage focus across step changes without altering Button's ref-less props."
metrics:
  tasks: 3
  commits: 0
  completed: "2026-12-06"
status: complete
---

# Phase 23 Plan 02: Shared Design System & Shell Onboarding Foundation Summary

**Built contextual `EmptyState`, `PageHeader` `"?"` help trigger, `InContextHelpDrawer` with offline inline SVGs, 6-step keyboard-accessible `GuidedTourOverlay`, tenant-scoped `uiShellSlice` onboarding state, `en.json` U2 copy, and `HelpPage` onboarding re-entry controls.**

## Tasks Completed

1. **Task 1 — Upgrade `EmptyState` and `PageHeader` in `@hummingbird/design-system`**
   - Exported `EmptyStateProps` (`icon`, `title`, `description`, `primaryAction`, `secondaryAction`, `sampleAction`) in `ui/packages/design-system/src/primitives/Controls.tsx` while keeping `{ message }` 100% backwards-compatible.
   - Added `inContextHelpLabel` and `onInContextHelpClick` to `PageHeaderProps` in `ui/packages/design-system/src/primitives/PageHeader.tsx`, rendering an accessible `"?"` icon button beside the `<h2>` title.
   - Re-exported `type EmptyStateProps` from `ui/packages/design-system/src/index.ts`.

2. **Task 2 — Add onboarding/tour/help state to `uiShellSlice` and U2 copy to `en.json`**
   - Added `HelpTopicId`, `helpDrawerTopic`, `tourOpen`, `tourStep`, `welcomeDismissed`, and `checklistDismissed` (persisted per `activeTenantId` via `localStorage` with `try/catch`) plus `openHelpDrawer`, `closeHelpDrawer`, `startTour`, `setTourStep`, `stopTour`, `dismissWelcome`, `reopenWelcome`, `dismissChecklist`, and `reopenChecklist` in `ui/packages/shell/src/store/uiShellSlice.ts`.
   - Added plain-language, jargon-free `onboarding`, `tour` (6 steps), `inContextHelp` (8 topics), and `emptyStates` (7 views) sections to `ui/packages/shell/src/i18n/en.json`.

3. **Task 3 — Create `InContextHelpDrawer` & `GuidedTourOverlay` and wire into `AppShell` & `HelpPage`**
   - Created `ui/packages/shell/src/components/InContextHelpDrawer.tsx` using `Drawer` (`side="right"`), offline inline `<svg>` walkthrough diagrams, and `#/help/guides` navigation.
   - Created `ui/packages/shell/src/components/GuidedTourOverlay.tsx` using `Modal` (`size="sm"`), 6-step navigation (`Next`, `Back`, `Finish`, `Skip tour`), `Escape`/`ArrowLeft`/`ArrowRight` keyboard support, focus management, and zero `<HummingbirdLogo />` duplication.
   - Wired both components and updated the `DEMO DATA` banner copy in `ui/packages/shell/src/layout/AppShell.tsx`.
   - Added `Onboarding & Quick Actions` to `ui/packages/shell/src/layout/HelpPage.tsx` (`Guides` tab) guarded with `ReactReduxContext` + `useSyncExternalStore`.
   - Exported new components, actions, and `HelpTopicId` from `ui/packages/shell/src/index.ts`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Button `ref` TypeScript error in `GuidedTourOverlay.tsx`**
- **Found during:** Task 3 (`npm run lint`)
- **Issue:** `Button` in `Controls.tsx` does not forward `ref`, causing `TS2322` when passing `ref={nextBtnRef}`.
- **Fix:** Attached `footerRef` to the footer container and focused `[data-tour-next="true"]` on open/step change.
- **Files modified:** `ui/packages/shell/src/components/GuidedTourOverlay.tsx`

**2. [Rule 1 - Bug] Non-reactive store read in `HelpPage.tsx`**
- **Found during:** Task 3 (`HelpPage.test.tsx`)
- **Issue:** Reading `store.getState()` directly did not re-render `HelpPage` when toggling `dataMode`.
- **Fix:** Switched to `useSyncExternalStore` subscribed to `store` when `ReactReduxContext` is present.
- **Files modified:** `ui/packages/shell/src/layout/HelpPage.tsx`

## Verification Results

Ran `Push-Location ui; npm run lint; npx vitest run packages/design-system/src/__tests__/Primitives.test.tsx packages/shell/src/__tests__/i18n.test.ts packages/shell/src/__tests__/HelpPage.test.tsx packages/shell/src/AppShell.test.tsx; Pop-Location`:
- `npm run lint` (`tsc --noEmit`): passed (0 errors)
- `packages/shell/src/__tests__/i18n.test.ts`: 4/4 passed
- `packages/design-system/src/__tests__/Primitives.test.tsx`: 11/11 passed
- `packages/shell/src/__tests__/HelpPage.test.tsx`: 4/4 passed
- `packages/shell/src/AppShell.test.tsx`: 14/14 passed
- Total: 4 test files passed, 33 tests passed.

## Self-Check: PASSED

All created and modified files exist on disk, `tsc --noEmit` and all 33 Vitest tests pass. No `git commit` or `git push` was run per instructions.
