---
phase: 24-ui-login-and-access
plan: 02
subsystem: ui-shell
tags: [auth, redux, i18n, sso, session, security]
dependency_graph:
  requires: []
  provides:
    - authSlice session lifecycle (sessionExpiredReason, lastActivityAt, reauthRequired)
    - uiShellSlice non-secret preferences (language, timezone, rememberDevice, rememberedEmail)
    - authApi (discoverSsoByEmail, acceptInvite, classifyAuthError, mapAuthErrorMessage)
    - en.json Phase U3 copy (login, session, invite, profile)
  affects:
    - 24-03 (LoginPage & SignInModal)
    - 24-04 (Idle timeout & re-auth modal)
    - 24-05 (Invite flow & profile menu)
tech_stack:
  added: []
  patterns:
    - In-memory bearer token in Redux authSlice; non-secret preferences only in localStorage
    - Structured auth error classification via ApiError status codes without stack traces
key_files:
  created:
    - ui/packages/shell/src/api/authApi.ts
    - .planning/phases/24-ui-login-and-access/24-02-SUMMARY.md
  modified:
    - ui/packages/shell/src/store/authSlice.ts
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/index.ts
    - ui/packages/shell/src/__tests__/i18n.test.ts
decisions:
  - Keep bearer tokens strictly in Redux memory; localStorage only stores non-secret hummingbird.language, hummingbird.timezone, hummingbird.rememberDevice, and hummingbird.rememberedEmail (cleared when rememberDevice is disabled).
  - Export both classifyAuthError (structured AuthErrorGuidance) and mapAuthErrorMessage (formatted string) from authApi.ts and re-export via shell index.ts.
metrics:
  tasks: 3
  completed_date: 2026-12-06
status: complete
---

# Phase 24 Plan 02: Shell Auth State, API Client & Phase U3 i18n Summary

Extended shell Redux state (`authSlice`, `uiShellSlice`), created `authApi.ts` for email SSO discovery, invite acceptance, and safe auth error classification, and populated `en.json` with all Phase U3 plain-language copy.

## Tasks Completed

1. **Task 1: Extend `authSlice.ts` and `uiShellSlice.ts`**
   - Added `sessionExpiredReason`, `lastActivityAt`, and `reauthRequired` to `AuthState` with `touchSessionActivity`, `expireSession`, and `setReauthRequired` reducers; updated `setAuthSession` and `signOut` to reset expiration/reauth flags cleanly.
   - Added `language`, `timezone`, `rememberDevice`, and `rememberedEmail` to `UiShellState` with SSR-safe `localStorage` persistence under `hummingbird.language`, `hummingbird.timezone`, `hummingbird.rememberDevice`, and `hummingbird.rememberedEmail` (clearing `rememberedEmail` when `rememberDevice` is `false`; never storing bearer tokens).
2. **Task 2: Create `ui/packages/shell/src/api/authApi.ts`**
   - Implemented `discoverSsoByEmail` (`POST /api/v1/auth/sso/discover`), `acceptInvite` (`POST /api/v1/auth/invites/accept`), `classifyAuthError`, and `mapAuthErrorMessage` reusing `apiFetch` and `ApiError`.
   - Re-exported all new actions, functions, and types from `ui/packages/shell/src/index.ts`.
3. **Task 3: Add Phase U3 copy to `ui/packages/shell/src/i18n/en.json`**
   - Added `login` (title, subtitle, 3 hero promises, SSO/email/API token/SAML labels, SSO discovery messages, `"Remember this device"` label & tooltip, and 5 structured error states), `session` (idle warning & re-auth prompt), `invite`, and `profile` keys while preserving existing keys.

## Deviations from Plan

- Added unit tests in `ui/packages/shell/src/__tests__/i18n.test.ts` covering `authSlice` lifecycle reducers, `uiShellSlice` non-secret `localStorage` persistence, `authApi` error classification & endpoint calls, and `en.json` Phase U3 keys.
- Did not run `git commit` or `git push` per orchestrator instructions.

## Verification

- `Push-Location ui; npm run lint; npx vitest run packages/shell/src/__tests__/i18n.test.ts packages/shell/src/AppShell.test.tsx; Pop-Location`
  - `tsc --noEmit`: exited `0` (zero errors).
  - `vitest run`: 2 test files passed, 22 tests passed (`i18n.test.ts`: 8 tests, `AppShell.test.tsx`: 14 tests).

## Self-Check: PASSED
