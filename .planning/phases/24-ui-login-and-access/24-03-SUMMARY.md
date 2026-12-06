---
phase: 24-ui-login-and-access
plan: 03
subsystem: ui
tags: [react, stylex, auth, sso, a11y, wcag-aa, security]
requires:
  - phase: 24-01
    provides: "POST /api/v1/auth/sso/discover and backend LDAP/SSO hardening"
  - phase: 24-02
    provides: "authApi.ts (discoverSsoByEmail, classifyAuthError), uiShellSlice rememberDevice/rememberedEmail, en.json login copy"
provides:
  - "LoginPage.stylex.ts: vertically centered single-column auth card, non-overlapping footer, :focus-visible rings"
  - "LoginPage.tsx: redesigned login without LDAP admin setup or bypass, SSO email discovery, offline SVG hero preview, 5 error states, WCAG AA"
  - "SignInModal.tsx: removed Login-page LDAP setup copy, prefilled password dots, and fake client-side LDAP bypass"
affects: [ui-shell, login, auth, accessibility]
tech-stack:
  added: []
  patterns:
    - "Single-column vertically centered auth panel with normal-flow footer"
    - "Email SSO discovery via discoverSsoByEmail with plain-language fallback"
    - "aria-live='assertive' role='alert' error banner linked via aria-describedby"
key-files:
  created:
    - ui/packages/shell/src/layout/LoginPage.stylex.ts
  modified:
    - ui/packages/shell/src/layout/LoginPage.tsx
    - ui/packages/shell/src/layout/SignInModal.tsx
decisions:
  - "Removed unauthenticated LDAP configuration and fake DEFAULT_DEV_TOKEN LDAP bypass from both LoginPage.tsx and SignInModal.tsx (U3-01, U3-02, F-39, F-40)."
  - "Replaced decorative node diagram and unmeasured stats in LoginPage hero with the 3 true value promises and an offline inline SVG workspace preview (U3-04, F-32, F-09)."
  - "Focused email input via document.getElementById(emailInputId)?.focus() instead of ref prop on design-system Input."
metrics:
  tasks: 3
  commits: 0
  completed_date: "2026-12-06"
status: complete
---

# Phase 24 Plan 03: Login Redesign, Hero Preview, and SignInModal Cleanup Summary

Redesigned `LoginPage.tsx` + `LoginPage.stylex.ts` and cleaned `SignInModal.tsx` to remove unauthenticated LDAP setup (`F-39`, `F-40`), ship a single-column vertically centered login with email SSO discovery, offline inline SVG product preview (`F-32`), 5 specific error states, safe `"Remember this device"` preference persistence, and WCAG AA accessibility.

## Tasks Completed

1. **Task 1 — `ui/packages/shell/src/layout/LoginPage.stylex.ts`:**
   - Extracted StyleX styles using `@hummingbird/design-system/tokens.stylex`.
   - Configured `authPanel` with `display: flex; flexDirection: column; justifyContent: space-between; minHeight: 100vh`, `authCenter` with `flexGrow: 1; justifyContent: center`, and `authFooter` in normal flex flow with `marginTop: tokens.spaceLg` (`F-31`).
   - Added `:focus-visible` `2px solid` outlines using `tokens.accentPrimary` across interactive buttons, links, disclosure trigger, and checkbox row (`U3-10`).

2. **Task 2 — `ui/packages/shell/src/layout/LoginPage.tsx`:**
   - Removed all LDAP server setup state, form fields, `addLdapServer` import, `data-testid="ldap-setup-panel"`, prefilled password dots (`F-40`), and fake `authMethod: 'ldap'` bypass (`U3-01`, `U3-02`, `F-39`).
   - Replaced the hero node diagram with the 3 value promises from `en.json` (`login.promises`) and a faithful offline inline SVG workspace preview (`U3-04`, `F-32`, `F-09`).
   - Implemented single-column login with `"Continue with company SSO"`, `"Sign in with email"` (`discoverSsoByEmail` via `POST /api/v1/auth/sso/discover` with `login.ssoFound` / `login.ssoNotConfigured`), collapsible `"Advanced"` (`aria-expanded`) for `"Use API token"` (no duplicate button `F-33`) and `"Sign in with SAML"`, `"Remember this device"` with `login.rememberDeviceTooltip` (persisting only `rememberDevice` and `rememberedEmail`, never tokens), `sessionExpiredReason` display, and all 5 error states in `<div role="alert" aria-live="assertive">` linked via `aria-describedby` (`U3-03`, `U3-05`, `U3-06`, `U3-10`).

3. **Task 3 — `ui/packages/shell/src/layout/SignInModal.tsx`:**
   - Removed `"Set one up on the Login page"` and `"Add one on the Login page or in SLA & Governance -> SSO Providers"` copy, `placeholder="••••••••"`, and the fake client-side `DEFAULT_DEV_TOKEN` LDAP bypass (`[HUMAN REVIEW]`).
   - Updated SAML error handling to use `classifyAuthError` and added `aria-live="assertive"` to the modal error alert.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Removed `ref` prop from design-system `Input` in `LoginPage.tsx`**
- **Found during:** Verification (`npm run lint`)
- **Issue:** `tsc --noEmit` failed with `TS2322: Property 'ref' does not exist on type 'IntrinsicAttributes & InputHTMLAttributes<HTMLInputElement>'`.
- **Fix:** Replaced `emailInputRef.current?.focus()` with `document.getElementById(emailInputId)?.focus()`.
- **Files modified:** `ui/packages/shell/src/layout/LoginPage.tsx`

## Verification

- `npm run lint` (`tsc --noEmit` in `ui/`): **PASSED** (`exit code 0`).
- `npx vitest run packages/shell/src/SignInModal.test.tsx` (in `ui/`): **PASSED** (`1` test file, `4` passed tests: in-memory Bearer token, OIDC SSO, SAML 2.0 exchange, Sign Out / omit MNC Demo).
- Grep check across `LoginPage.tsx` and `SignInModal.tsx` for `addLdapServer|Setup LDAP server|••••••••|Set one up on the Login page|SLA &amp; Governance|ldapSetupOpen`: **0 matches**.
- Note: `Phase6ShellAndLogin.test.tsx` was not modified or run as part of this plan's scope.

## Self-Check: PASSED

- `ui/packages/shell/src/layout/LoginPage.stylex.ts`: FOUND
- `ui/packages/shell/src/layout/LoginPage.tsx`: FOUND
- `ui/packages/shell/src/layout/SignInModal.tsx`: FOUND
- Git commit/push: skipped as instructed.
