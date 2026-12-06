---
phase: 24-ui-login-and-access
verified: 2026-12-06T21:15:00Z
status: passed
score: 10/10 must-haves verified
covered_files:
  - .planning/phases/24-ui-login-and-access/24-01-PLAN.md
  - .planning/phases/24-ui-login-and-access/24-01-SUMMARY.md
  - .planning/phases/24-ui-login-and-access/24-02-PLAN.md
  - .planning/phases/24-ui-login-and-access/24-02-SUMMARY.md
  - .planning/phases/24-ui-login-and-access/24-03-PLAN.md
  - .planning/phases/24-ui-login-and-access/24-03-SUMMARY.md
  - .planning/phases/24-ui-login-and-access/24-04-PLAN.md
  - .planning/phases/24-ui-login-and-access/24-04-SUMMARY.md
  - .planning/phases/24-ui-login-and-access/24-05-PLAN.md
  - .planning/phases/24-ui-login-and-access/24-05-SUMMARY.md
  - .planning/phases/24-ui-login-and-access/24-06-PLAN.md
  - .planning/phases/24-ui-login-and-access/24-06-SUMMARY.md
  - api/app/routers/enterprise.py
  - api/tests/test_enterprise.py
  - e2e/a11y.spec.ts
  - e2e/auth.spec.ts
  - e2e/onboarding.spec.ts
  - storage/postgres/migrations/00009_user_invites.sql
  - ui/packages/mfe-admin/src/AdminView.test.tsx
  - ui/packages/mfe-admin/src/AdminView.tsx
  - ui/packages/mfe-admin/src/adminApi.ts
  - ui/packages/shell/src/Phase6ShellAndLogin.test.tsx
  - ui/packages/shell/src/SignInModal.test.tsx
  - ui/packages/shell/src/__tests__/LoginAndSession.test.tsx
  - ui/packages/shell/src/api/authApi.ts
  - ui/packages/shell/src/i18n/en.json
  - ui/packages/shell/src/index.ts
  - ui/packages/shell/src/layout/AppShell.tsx
  - ui/packages/shell/src/layout/IdleTimeoutModal.tsx
  - ui/packages/shell/src/layout/InvitePage.tsx
  - ui/packages/shell/src/layout/LoginPage.stylex.ts
  - ui/packages/shell/src/layout/LoginPage.tsx
  - ui/packages/shell/src/layout/SignInModal.tsx
  - ui/packages/shell/src/router/AppRouter.tsx
  - ui/packages/shell/src/store/authSlice.ts
  - ui/packages/shell/src/store/uiShellSlice.ts
covered_digest: "v4:sha256:360ce0b78e9dc8a3e79cb7785aba6cbf4c38bab9910ae58f81d1e1441fd423d5"
behavior_unverified: 0
overrides_applied: 0
human_review_gate:
  plan: 24-01
  requirement: U3-02
  status: pending_human_signoff_before_merge
  items:
    - "U3-02 LDAP decision: zero ldap3/backend LDAP implementation in api/; unauthenticated LDAP setup/bypass removed; future backend LDAP bind gated behind [HUMAN REVIEW]."
    - "00009_user_invites.sql FORCE ROW LEVEL SECURITY + SHA-256 token_hash + SECURITY DEFINER helpers."
    - "POST /api/v1/auth/sso/discover per-IP sliding-window rate limit (30/60s) and zero-secret non-enumerating response."
    - "POST/GET /api/v1/auth/invites admin RBAC, atomic single-use accept, and AuditLogger events."
---

# Phase 24 (U3): Login and Access Verification Report

**Phase Goal:** Secure and redesign Login & Access: remove admin LDAP configuration from the unauthenticated login page (`U3-01`), apply `[HUMAN REVIEW]` security hardening for LDAP/auth (`U3-02`), ship a clean single-column vertically centered login with real product hero preview, email SSO discovery, clear auth error states, idle session handling, invite/first-login flow, full profile menu, and WCAG AA login accessibility.
**Verified:** 2026-12-06T21:15:00Z
**Status:** passed
**Re-verification:** No — initial verification

> **[HUMAN REVIEW] Gate (`24-01` / `U3-02`):** Automated verification **passed**, and the `U3-02` security gate is properly documented in code and `24-01-SUMMARY.md:59-64`. Per `AGENTS.md`, human security sign-off on `00009_user_invites.sql`, `api/app/routers/enterprise.py` (SSO discovery, invites, RBAC/RLS), and the `U3-02` LDAP decision remains **PENDING BEFORE MERGE**.

## Goal Achievement

### Observable Truths (Requirements `U3-01..U3-10`)

| # | Requirement | Status | Evidence (`path:line`) |
| --- | --- | --- | --- |
| 1 | `U3-01`: Remove LDAP configuration from unauthenticated login page (`F-39`, `F-40`) | ✓ VERIFIED | `ui/packages/shell/src/layout/LoginPage.tsx:1-661` contains zero LDAP setup state/inputs (`Select-String` for `addLdapServer\|Save LDAP Server\|ldap-setup-panel\|••••••••` returned 0 matches). `ui/packages/shell/src/layout/SignInModal.tsx:583-668` has only LDAP sign-in fields, rejects client-side token bypass (`:607-610`), and directs admins to `Users & Access → Sign-in methods` (`:594-596, 616`). Admin LDAP config lives in authenticated `ui/packages/mfe-admin/src/AdminView.tsx:893-1014`. |
| 2 | `U3-02`: LDAP security review gate `[HUMAN REVIEW]` | ✓ VERIFIED (`[HUMAN REVIEW]` pending merge sign-off) | `Select-String` across `api/**/*.py` for `ldap` returned 0 matches outside comments. `api/app/routers/enterprise.py:3-13` documents the `[HUMAN REVIEW]` U3-02 gate (requiring `escape_filter_chars`, LDAPS/StartTLS `CERT_REQUIRED`, Vault `secret_ref`, rate limit, lockout, audit for any future LDAP bind). `ui/packages/mfe-admin/src/AdminView.tsx:895-900` renders `<StatusPill tone="warn" label="[HUMAN REVIEW]" />` and `role="note"` notice. |
| 3 | `U3-03`: Login redesign (single-column, vertically centered, collapsible Advanced, no overlapping footer) | ✓ VERIFIED | `ui/packages/shell/src/layout/LoginPage.stylex.ts:144-156` uses flex column `minHeight: 100vh` with normal-flow `authFooter` (`F-31`). `ui/packages/shell/src/layout/LoginPage.tsx:461-501` renders `"Continue with company SSO"` and `"Sign in with email"`; `:529-624` renders collapsible `"Advanced"` (`aria-expanded`) with `"Use API token"` (no duplicate button `F-33`) and `"Sign in with SAML"`. |
| 4 | `U3-04`: Replace hero content with 3 true promises & offline product preview (`F-32`, `F-09`) | ✓ VERIFIED | `ui/packages/shell/src/layout/LoginPage.tsx:334-349` maps `dictionary.login.promises` (`ui/packages/shell/src/i18n/en.json:279-292`); `:352-425` renders an inline SVG workspace preview (`role="img"`, zero external URLs, zero unmeasured stats). Verified in `e2e/auth.spec.ts:4-33` with `externalRequests` = `[]`. |
| 5 | `U3-05`: SSO discovery by email | ✓ VERIFIED | `storage/postgres/migrations/00009_user_invites.sql:2-7, 34-53` adds `email_domains` + `discover_sso_by_domain(TEXT)`. `api/app/routers/enterprise.py:928-954` implements rate-limited (`30/60s` via `_SlidingWindowRateLimiter:685-711`) `POST /api/v1/auth/sso/discover`. `ui/packages/shell/src/api/authApi.ts:52-61` and `LoginPage.tsx:150-192, 503-527` wire discovery and friendly fallback (`en.json:300-301`). |
| 6 | `U3-06`: Sign-in error states (wrong credentials, locked account, SSO failure, expired session, no permission) | ✓ VERIFIED | `ui/packages/shell/src/api/authApi.ts:77-180` classifies HTTP 401/403/410/423/429 and flow contexts into `AuthErrorGuidance`. `ui/packages/shell/src/layout/LoginPage.tsx:64-112, 448-459` renders all 5 localized error states (`en.json:304-330`) in `<div id={errorId} role="alert" aria-live="assertive">`. |
| 7 | `U3-07`: Session handling (idle timeout, re-auth, safe `"Remember this device"`) | ✓ VERIFIED | `ui/packages/shell/src/store/authSlice.ts:15-17, 61-76` adds `sessionExpiredReason`, `lastActivityAt`, `reauthRequired`, `touchSessionActivity`, `expireSession`, `setReauthRequired`. `ui/packages/shell/src/store/uiShellSlice.ts:66-67, 500-520` persists only non-secret `hummingbird.rememberDevice` and `hummingbird.rememberedEmail` (never bearer tokens). `ui/packages/shell/src/layout/IdleTimeoutModal.tsx:69-193` and `AppShell.tsx:423-461, 1025-1035` implement 14m warning / 15m expiry and re-auth modal. `LoginPage.tsx:626-649` links `"Remember this device"` to `login.rememberDeviceTooltip` (`role="note"`). |
| 8 | `U3-08`: Invite and first-login flow | ✓ VERIFIED | `storage/postgres/migrations/00009_user_invites.sql:9-31, 57-79` creates `user_invites` with `FORCE ROW LEVEL SECURITY` and `resolve_user_invite`. `api/app/routers/enterprise.py:957-1027` implements `POST/GET /api/v1/auth/invites` (admin RBAC, SHA-256 `token_hash`, `#/invite?token=...`, audit events) and atomic single-use `POST /api/v1/auth/invites/accept` (`400`/`410`). `ui/packages/mfe-admin/src/adminApi.ts` & `AdminView.tsx:418-460, 742-765` create/copy/list invites; `ui/packages/shell/src/layout/InvitePage.tsx:158-322` & `AppRouter.tsx:15-16, 263-266` handle `#/invite?token=...`. |
| 9 | `U3-09`: Profile menu | ✓ VERIFIED | `ui/packages/shell/src/layout/AppShell.tsx:496-538, 920-967` renders `userLabel`, `email`, `authMethod`/`role`, `Workspace: ...`, theme toggle, `Language: English (en)`, `Time zone: ...`, `Personal API tokens` (`/admin/users`), and `Sign out`. |
| 10 | `U3-10`: Accessibility of login (keyboard flow, labels, ARIA live, contrast) | ✓ VERIFIED | `ui/packages/shell/src/layout/LoginPage.tsx:448-459, 479-495, 530-539, 579-636` provides `<label htmlFor>`, `role="alert" aria-live="assertive"`, `aria-describedby`, and `aria-expanded`. `LoginPage.stylex.ts` provides `:focus-visible` `2px solid` outlines. `e2e/a11y.spec.ts:4-77` passes `@axe-core/playwright` (`wcag2a/aa/21a/21aa/22aa`) in dark & light themes + keyboard `Tab` order. |

**Score:** 10/10 truths verified (0 behavior-unverified).

### Required Artifacts

| Artifact | Expected | Status | Details |
| --- | --- | --- | --- |
| `storage/postgres/migrations/00009_user_invites.sql` | `sso_providers.email_domains`, `user_invites` with `FORCE ROW LEVEL SECURITY`, `SECURITY DEFINER` helpers | ✓ VERIFIED | 88 lines; `FORCE ROW LEVEL SECURITY` (`:27`), `tenant_isolation` policy (`:28-31`), `discover_sso_by_domain` (`:34-53`), `resolve_user_invite` (`:57-75`). |
| `api/app/routers/enterprise.py` | SSO discover, invites CRUD/accept, U3-02 LDAP gate docstring | ✓ VERIFIED | 1027 lines; `[HUMAN REVIEW]` docstring (`:3-13`), `_SlidingWindowRateLimiter` (`:685-711`), endpoints at `:928`, `:957`, `:978`, `:987`. |
| `api/tests/test_enterprise.py` | Backend tests for SSO discovery and invites | ✓ VERIFIED | 3/3 pytest tests pass; `ruff check` passes with 0 errors. |
| `ui/packages/shell/src/api/authApi.ts` | `discoverSsoByEmail`, `acceptInvite`, `classifyAuthError` | ✓ VERIFIED | 202 lines; exported via `ui/packages/shell/src/index.ts`. |
| `ui/packages/shell/src/store/authSlice.ts` | Session lifecycle fields & reducers | ✓ VERIFIED | 97 lines; `sessionExpiredReason`, `lastActivityAt`, `reauthRequired`, `touchSessionActivity`, `expireSession`, `setReauthRequired`. |
| `ui/packages/shell/src/store/uiShellSlice.ts` | Non-secret `language`, `timezone`, `rememberDevice`, `rememberedEmail` | ✓ VERIFIED | 552 lines; `localStorage` keys at `:64-67`, reducers at `:484-519`. |
| `ui/packages/shell/src/layout/LoginPage.tsx` & `LoginPage.stylex.ts` | Redesigned single-column login, SVG preview, SSO discovery, 5 errors | ✓ VERIFIED | 661 lines (`LoginPage.tsx`), 551 lines (`LoginPage.stylex.ts`). |
| `ui/packages/shell/src/layout/SignInModal.tsx` | Modal without LDAP setup copy or client-side bypass | ✓ VERIFIED | 672 lines; `:583-668` LDAP sign-in tab has no setup form or token bypass. |
| `ui/packages/shell/src/layout/IdleTimeoutModal.tsx` | Idle countdown & re-auth modal | ✓ VERIFIED | 193 lines; `mode="idle"` (`:117-142`) and `mode="reauth"` (`:144-192`). |
| `ui/packages/shell/src/layout/InvitePage.tsx` | `#/invite?token=...` onboarding page | ✓ VERIFIED | 322 lines; wired at `AppRouter.tsx:263-266`. |
| `ui/packages/shell/src/layout/AppShell.tsx` | Idle tracker + full profile menu | ✓ VERIFIED | 1042 lines; idle tracker (`:423-461`), profile menu (`:496-538, 920-967`), `IdleTimeoutModal` (`:1025-1035`). |
| `ui/packages/mfe-admin/src/AdminView.tsx` & `adminApi.ts` | Team invites, SSO `email_domains`, `[HUMAN REVIEW]` LDAP notice | ✓ VERIFIED | Invite form/list (`:742-765`), SSO domains (`:872-873`), `[HUMAN REVIEW]` LDAP notice (`:893-900`). |
| `e2e/auth.spec.ts` & `e2e/a11y.spec.ts` | Playwright E2E + Axe WCAG 2.2 AA verification | ✓ VERIFIED | 114 lines (`auth.spec.ts`), 77 lines (`a11y.spec.ts`); 27/27 tests passed. |

### Behavioral Spot-Checks & Command Verification

| Check | Command | Result | Status |
| --- | --- | --- | --- |
| Backend Ruff Lint | `api\.venv\Scripts\ruff.exe check api/app/routers/enterprise.py api/tests/test_enterprise.py` | `All checks passed!` (exit 0) | ✓ PASS |
| Backend Enterprise Pytest | `api\.venv\Scripts\python.exe -m pytest api/tests/test_enterprise.py -q` | `3 passed, 2 warnings in 1.99s` (exit 0) | ✓ PASS |
| UI TypeScript Lint | `Push-Location ui; npm run lint; Pop-Location` | `tsc --noEmit` exited 0 | ✓ PASS |
| UI Vitest Suite | `Push-Location ui; npm test; Pop-Location` | `Test Files 22 passed (22)`, `Tests 129 passed (129)` (exit 0). *(Note: an earlier concurrent run hit 1 timing flake in `NavigationAndI18n.test.tsx:253` on `document.title` under CPU contention; isolated re-run `9/9` and full clean re-run `129/129` both passed.)* | ✓ PASS |
| UI Production Build | `Push-Location ui; npm run build; Pop-Location` | `vite build` `✓ built in 6.99s` (exit 0) | ✓ PASS |
| Playwright E2E (`auth` + `a11y`) | `Push-Location ui; $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test auth.spec.ts a11y.spec.ts; Pop-Location` | `27 passed (41.3s)` (exit 0) | ✓ PASS |

### Anti-Patterns Found

None in Phase 24 deliverables. Zero `TBD`/`FIXME`/`XXX` debt markers, zero external CDN/URL calls on `/#/login`, zero bearer tokens written to `localStorage`, and zero client-side LDAP bypasses.

### Gaps Summary

No automated implementation or test gaps found. The only open gate is the mandatory **`[HUMAN REVIEW]`** security sign-off for `24-01` / `U3-02` (`AGENTS.md` security human-review gate & `24-01-SUMMARY.md:59-64`) before merging to `main`.

---

_Verified: 2026-12-06T21:15:00Z_
_Verifier: gsd-verifier_
