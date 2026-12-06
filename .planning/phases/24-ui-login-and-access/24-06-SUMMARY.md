---
phase: 24-ui-login-and-access
plan: 06
subsystem: ui-testing
tags: [vitest, playwright, axe-core, wcag-aa, auth, sso, invites, a11y]
dependency-graph:
  requires: [24-03, 24-04, 24-05]
  provides: [U3-01..U3-10 automated unit and E2E verification]
  affects: [ui/packages/shell, ui/packages/mfe-admin, e2e]
tech-stack:
  added: []
  patterns:
    - "Vitest + Testing Library assertions for SSO discovery, 5 auth error states, idle/re-auth modals, invite acceptance, and localStorage secret-free guarantees"
    - "Playwright + @axe-core/playwright WCAG 2.2 AA & air-gap network checks across /#/login and /#/invite"
key-files:
  created:
    - ui/packages/shell/src/__tests__/LoginAndSession.test.tsx
  modified:
    - ui/packages/shell/src/Phase6ShellAndLogin.test.tsx
    - ui/packages/shell/src/SignInModal.test.tsx
    - ui/packages/shell/src/api/authApi.ts
    - e2e/auth.spec.ts
    - e2e/a11y.spec.ts
    - e2e/onboarding.spec.ts
decisions:
  - "Checked HTTP 403 before context.flow === 'sso' in classifyAuthError (authApi.ts) so SSO/login 403 responses surface the 'no_permission' guidance instead of being shadowed by 'sso_failed'."
  - "Updated e2e/onboarding.spec.ts viewer sign-in step to use collapsible Advanced -> Use API token instead of the removed API token tab."
metrics:
  duration: "~8m"
  completed_date: "2026-12-06"
status: complete
---

# Phase 24 Plan 06: Login, Session & Access Verification Summary

**Automated Vitest, Axe WCAG 2.2 AA, Playwright E2E, and backend pytest suites verify all 10 Phase U3 Login & Access requirements (`U3-01..U3-10`) with zero regressions.**

## What Was Built / Updated

1. **`ui/packages/shell/src/__tests__/LoginAndSession.test.tsx` (created):**
   - Verifies email SSO discovery (`POST /api/v1/auth/sso/discover`) for configured domains and friendly fallback for unconfigured domains (`U3-05`).
   - Verifies all 5 sign-in error states (`expired_session`, `wrong_credentials`, `locked_account`, `no_permission`, `sso_failed`) render inside `role="alert"` with `aria-live="assertive"` (`U3-06`, `U3-10`).
   - Verifies `"Remember this device"` tooltip (`aria-describedby` → `role="note"`) and non-secret `localStorage` persistence while confirming bearer tokens are never written to `localStorage` (`U3-07`).
   - Verifies `IdleTimeoutModal` `"Stay signed in"`, `"Sign out"`, and sensitive-action re-authentication (`U3-07`).
   - Verifies `InvitePage` (`#/invite?token=...`) acceptance (`POST /api/v1/auth/invites/accept`) and missing/expired/used error handling (`U3-08`).
   - Verifies `AppShell` profile menu displays Workspace, Language, Time zone, Personal API tokens, theme toggle, and Sign out (`U3-09`).
2. **`ui/packages/shell/src/Phase6ShellAndLogin.test.tsx` (updated):**
   - Replaced the removed LDAP-setup-on-login test with assertions that `/#/login` omits LDAP admin setup (`ldap-setup-panel`, `Save LDAP Server`, `LDAP Server Name`), renders the 3 true promises and offline SVG preview (`U3-01`, `U3-04`), and signs in via collapsible `"Advanced"` → `"Use API token"` under `prefers-reduced-motion` (`U3-03`).
3. **`ui/packages/shell/src/SignInModal.test.tsx` (updated):**
   - Preserved all existing modal tests and added an assertion that the LDAP tab contains no `"Set one up on the Login page"` copy or `••••••••` placeholder.
4. **`ui/packages/mfe-admin/src/AdminView.test.tsx` (verified):**
   - Already covers team invite creation + copyable air-gapped link, SSO `email_domains`, and the authenticated LDAP `[HUMAN REVIEW]` notice (all 4 tests passing).
5. **`e2e/auth.spec.ts` & `e2e/a11y.spec.ts` (updated):**
   - `e2e/auth.spec.ts` verifies zero LDAP setup on `/#/login`, zero external network requests (air-gap), email SSO discovery + fallback, collapsible `"Advanced"` → `"Use API token"` sign-in with zero `localStorage` token persistence, `#/invite?token=...` rendering, and profile menu sign-out.
   - `e2e/a11y.spec.ts` runs `@axe-core/playwright` with WCAG 2.2 AA tags across `/#/login`, `/#/invite?token=a11y-preview&role=viewer`, and all workspace routes in dark and light themes, plus keyboard `Tab` order verification on `/#/login`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Fixed HTTP 403 classification shadowed by `flow: 'sso'` in `authApi.ts`**
- **Found during:** Task 1 (`LoginAndSession.test.tsx`)
- **Issue:** `classifyAuthError` checked `context.flow === 'sso'` before `status === 403`, preventing `LoginPage` from surfacing `no_permission` ("Access denied") on 403 responses from `/api/v1/auth/sso/discover`.
- **Fix:** Moved the `if (status === 403)` check above `if (context.flow === 'sso' ...)` in `ui/packages/shell/src/api/authApi.ts`.
- **Files modified:** `ui/packages/shell/src/api/authApi.ts`

**2. [Rule 3 - Blocking] Updated `e2e/onboarding.spec.ts` viewer sign-in selector**
- **Found during:** Task 3 (Playwright verification)
- **Issue:** `e2e/onboarding.spec.ts` line 175 still clicked the removed `API token` tab on `/#/login` instead of opening `"Advanced"` → `"Use API token"`.
- **Fix:** Updated `e2e/onboarding.spec.ts` lines 175–177 to click `"Advanced"`, fill `"Bearer Token"`, and submit `"Use API token"`.
- **Files modified:** `e2e/onboarding.spec.ts`

## Verification Results

- `api\.venv\Scripts\python.exe -m pytest api/tests/test_enterprise.py -v`: **3 passed** (`1.94s`)
- `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`): **0 errors**
- `Push-Location ui; npm test; Pop-Location`: **22 passed (22)** test files, **129 passed (129)** tests (`17.63s`)
- `Push-Location ui; npm run build; Pop-Location`: **built in 6.26s** (exit code 0)
- `Push-Location ui; $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test auth.spec.ts a11y.spec.ts navigation.spec.ts onboarding.spec.ts truth.spec.ts theme.spec.ts; Pop-Location`: **36 passed** (`58.6s`)

## Self-Check: PASSED
- Created `ui/packages/shell/src/__tests__/LoginAndSession.test.tsx` (exists, passing).
- Updated `Phase6ShellAndLogin.test.tsx`, `SignInModal.test.tsx`, `e2e/auth.spec.ts`, `e2e/a11y.spec.ts`, `e2e/onboarding.spec.ts`, `ui/packages/shell/src/api/authApi.ts` (all verified).
- No `git commit` or `git push` executed per orchestrator instruction.
