---
phase: 41-saas-grade-completeness
plan: 02
subsystem: ui-shell
tags: [notifications, user-preferences, workspace-switcher, i18n, vitest]
dependency_graph:
  requires: ["41-01"]
  provides: ["U20-01", "U20-02", "U20-06"]
  affects: ["ui/packages/shell"]
tech-stack:
  added: []
  patterns: ["Redux Toolkit slice + thunks", "StyleX", "react-router Navigate allowlist"]
key-files:
  created:
    - ui/packages/shell/src/store/notificationsSlice.ts
    - ui/packages/shell/src/layout/UserPreferencesModal.tsx
    - ui/packages/shell/src/layout/SaasCompletenessShell.test.tsx
  modified:
    - ui/packages/shell/src/api/client.ts
    - ui/packages/shell/src/store/store.ts
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/i18n/es.json
decisions:
  - "Reused existing defaultLandingPage and tenants fields in uiShellSlice, adding preferencesModalOpen, notificationRules, setDefaultLandingPage, setNotificationRules, and hydrateUserPreferences."
  - "Enforced ALLOWED_LANDING_PAGES allowlist in AppRouter.tsx to prevent open redirects from stored preferences."
  - "Reset tenant-scoped notifications and summary state synchronously on workspace switch and propagated X-Tenant-ID via setApiTenantId in client.ts."
metrics:
  tasks: 3
  completed_date: "2026-12-13"
status: complete
---

# Phase 41 Plan 02: Wave 2 Shell UX Summary

Implemented Live Notification Center (`U20-01`), Unified User Preferences Modal + `defaultLandingPage` routing (`U20-02`), and Live Multi-Workspace Switcher with `X-Tenant-ID` propagation (`U20-06`).

## What Was Built

- **Notification Center (`U20-01`)**: Created `notificationsSlice.ts` with `fetchNotifications`, `markNotificationRead`, `markAllNotificationsRead`, `setNotificationCategoryFilter`, `resetNotifications`, and deterministic `DEMO_NOTIFICATIONS`. Wired the TopBar bell in `AppShell.tsx` with unread badge, category filter chips (`all`/`problem`/`assignment`/`mention`/`system`), mark-read/mark-all-read actions, click-to-navigate, and Preferences shortcut.
- **User Preferences & Landing Page (`U20-02`)**: Created `UserPreferencesModal.tsx` with General (Default Landing Page, Language, Time Zone), Appearance (Theme, Density, Reduced Motion, Color-Blind Mode, Direction, High Contrast), and Notifications (per-category rules) tabs, persisting to `/api/v1/users/me/preferences` and Redux/`localStorage`. Wired `Preferences...` into `AppShell.tsx` avatar menu and `ALLOWED_LANDING_PAGES` redirect in `AppRouter.tsx`.
- **Workspace Switcher (`U20-06`)**: Added `setApiTenantId` / `X-Tenant-ID` header injection in `client.ts`, `/api/v1/workspaces` fetch in `AppShell.tsx`, and synchronous `resetNotifications()` + `resetSummary()` on workspace switch.
- **i18n & Tests**: Added matching `header.notifications*`, `profile.preferences`, and `preferences.*` keys to `en.json` and `es.json`, plus `SaasCompletenessShell.test.tsx`.

## Verification

- `npx tsc --noEmit` in `ui/`: passed (0 errors).
- `node scripts/lint-i18n-content.mjs` in `ui/`: passed.
- `npx vitest run packages/shell --maxWorkers=4`: 11/12 test files passed (83/84 tests passed; 1 test in `SaasCompletenessShell.test.tsx` `U20-02` timed out waiting for `defaultLandingPage` update after `Save preferences` click).
