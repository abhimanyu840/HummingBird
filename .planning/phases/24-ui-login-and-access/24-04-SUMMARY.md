---
phase: 24-ui-login-and-access
plan: 04
subsystem: ui
tags: [react, redux, stylex, auth, session, invite, profile-menu]
requires:
  - phase: 24-ui-login-and-access
    plan: 01
    provides: authApi (acceptInvite, classifyAuthError), authSlice (touchSessionActivity, expireSession, setReauthRequired), uiShellSlice (language, timezone), en.json i18n keys
provides:
  - IdleTimeoutModal for idle session warnings and sensitive-action re-authentication
  - InvitePage for #/invite?token=... first-login onboarding
  - Upgraded AppShell profile menu (workspace, language, timezone, personal API tokens) and idle activity tracker
  - /invite route in AppRouter and public exports in shell/src/index.ts
affects: [ui/packages/shell]
tech-stack:
  added: []
  patterns:
    - Idle activity tracking with throttled touchSessionActivity and 14m warning / 15m expiration
    - Standalone unauthenticated route handling for /login and /invite
key-files:
  created:
    - ui/packages/shell/src/layout/IdleTimeoutModal.tsx
    - ui/packages/shell/src/layout/InvitePage.tsx
  modified:
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/index.ts
decisions:
  - Render IdleTimeoutModal only when reauthRequired or idleWarningOpen is active to avoid extra closed dialog nodes in unrelated views.
  - Keep invite token strictly in component/URL search state and clear form input on submit without persisting to localStorage/sessionStorage.
metrics:
  completed_date: "2026-12-06"
status: complete
---

# Phase 24 Plan 04: Idle Session, Invite Flow, and Profile Menu Summary

Implemented idle session timeout and re-authentication modal (`U3-07`), first-login invite acceptance screen (`U3-08`), and the full user profile/preference menu and activity tracker in `AppShell.tsx` (`U3-07`, `U3-09`).

## Tasks Completed

1. **Task 1: Create `IdleTimeoutModal.tsx` and `InvitePage.tsx`**
   - `ui/packages/shell/src/layout/IdleTimeoutModal.tsx`: Implements `mode="idle"` (seconds countdown, "Stay signed in" -> `touchSessionActivity`, "Sign out" -> `expireSession` + `/login` redirect) and `mode="reauth"` (API token confirmation form with `<label htmlFor>`, `role="alert" aria-live="assertive"` validation, and `setReauthRequired(false)`).
   - `ui/packages/shell/src/layout/InvitePage.tsx`: Reads `token` from `useSearchParams()`, shows pre-assigned role notice, validates and submits display name to `acceptInvite`, dispatches `setAuthSession` + `setActiveTenantId`, navigates to `/home`, and renders plain-language `role="alert" aria-live="assertive"` errors for expired, already-used, or missing/invalid tokens.

2. **Task 2: Upgrade `AppShell.tsx` profile menu and idle timeout tracker**
   - Extended the profile `PopoverMenu` header to display the current workspace name alongside `userLabel`, `email`, `authMethod`, and `role`.
   - Added `Language: English (en)` (`setLanguage`), `Time zone: <tz>` cycling (`setTimezone`), and `Personal API tokens` (`/admin/users` navigation) while preserving existing `menuitem` accessible names (`Profile`, `Switch to light theme` / `Switch to dark theme`, `Settings`, `Sign out`, `Sign in`).
   - Added throttled `pointerdown` / `keydown` activity tracking (`touchSessionActivity`), 14-minute warning / 15-minute expiration timer, and `IdleTimeoutModal` mounting for idle warnings and `reauthRequired`.

3. **Task 3: Wire `/invite` route in `AppRouter.tsx` and exports in `index.ts`**
   - Registered lazy-loaded `/invite` route in `ui/packages/shell/src/router/AppRouter.tsx` and treated `/invite` as a standalone unauthenticated route alongside `/login` in `AppShell.tsx`.
   - Exported `IdleTimeoutModal`, `IdleTimeoutModalProps`, and `InvitePage` from `ui/packages/shell/src/index.ts`.

## Deviations from Plan

- Fixed TypeScript strict null-check error `TS18048` on `err.detail` in `InvitePage.tsx` by falling back to `err.message`.
- Git commits were intentionally omitted per orchestrator instructions.

## Verification

- `npm run lint` (`tsc --noEmit` in `ui/`): **PASSED** (exit code 0).
- `npx vitest run packages/shell/src/AppShell.test.tsx` (in `ui/`): **PASSED** (1 file, 14/14 tests passed).

## Self-Check: PASSED
