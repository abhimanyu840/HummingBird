# Phase 24 (U3): Login and Access — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 1.4/1.5 `F-31..F-33`, `F-39`, `F-40`, Section 5 Phase U3, Section 6, Section 9)
**Milestone:** v2.5 UI/UX Overhaul (User-First, SaaS-Grade, Pitch-Ready)
**Goal:** Secure and redesign Login & Access: remove admin LDAP configuration from the unauthenticated login page (`U3-01`), apply `[HUMAN REVIEW]` security hardening for LDAP/auth (`U3-02`), ship a clean single-column vertically centered login with real product hero preview, email SSO discovery, clear auth error states, idle session handling, invite/first-login flow, full profile menu, and WCAG AA login accessibility.

## Scope (Phase U3 Tasks: `U3-01..U3-10`)

- **U3-01: Remove LDAP configuration from the login page (`F-39`)**
  - Remove LDAP server setup (`host`, `bind DN`, `user filter`, `"Save LDAP Server"`, prefilled password dots `F-40`) from the unauthenticated `LoginPage.tsx` (and `SignInModal.tsx` if any admin config lives there).
  - LDAP server setup lives ONLY in authenticated `Users & Access > Sign-in methods` (admin only, `AdminView.tsx`).
  - Login page shows only sign-in fields (username/password for LDAP sign-in if enabled, SSO, email, API token).
- **U3-02: LDAP security review gate `[HUMAN REVIEW]`**
  - Audit backend LDAP handling (`api/app/routers/enterprise.py`, `api/app/auth.py` or wherever LDAP lives):
    - Escape/parameterize LDAP filter input (`ldap3.utils.conv.escape_filter_chars` or strict allowlist, no LDAP injection).
    - Require LDAPS (`ldaps://`) or StartTLS with certificate verification (`CERT_REQUIRED`) by default.
    - Bind credentials stored via Vault `secret_ref` (`validate_secret_ref`, never plaintext inline secrets or echoed in responses).
    - Rate limit, lockout/backoff, and audit logging.
    - Mark `[HUMAN REVIEW]` checkpoint clearly in the plan!
- **U3-03: Login redesign**
  - Single column, vertically centered form; clear sign-in options: `"Continue with company SSO"`, `"Sign in with email"`, `"Use API token"` under `"Advanced"` (collapsible/disclosure); no redundant buttons (`F-33` — remove duplicate `"Use API bearer token"` while already on API token tab); no overlapping footer (`F-31`).
- **U3-04: Replace hero content (`F-32`, `F-09`)**
  - Left panel shows the 3 true value statements (from Section 2) and a real offline product preview/screenshot (local static asset or faithful inline SVG UI preview, zero external URLs) instead of decorative `api-gateway / database / storage / collector` node diagram; zero unmeasured stats.
- **U3-05: SSO discovery by email**
  - Enter work email -> detect workspace SSO config (API endpoint `/api/v1/auth/sso/discover` or tenant SSO lookup, or friendly message if none configured), redirect/initiate SSO cleanly.
- **U3-06: Sign-in error states**
  - Specific plain-language messages and next steps for: wrong credentials, locked account, SSO failure, expired session, no permission (`ErrorPanel` / inline `role="alert"`).
- **U3-07: Session handling**
  - Idle timeout warning modal with `"Stay signed in"` / `"Sign out"`; re-auth prompt for sensitive actions; `"Remember this device"` explained via tooltip and stored safely (non-secret device preference only — NEVER persist bearer tokens to `localStorage`).
- **U3-08: Invite and first-login flow**
  - Admin invites by email (or copyable invite link for air-gapped environments); invitee sets up access via `#/invite?token=...` (or invite view); role pre-assigned; clear expired/used invite messages.
- **U3-09: Profile menu**
  - Profile menu in `AppShell.tsx` shows: name, email, role, workspace, theme toggle, language selector (or `en` indicator), time zone preference, personal API tokens link (`#/admin/users` or personal tokens modal), and sign out.
- **U3-10: Accessibility of login**
  - Logical keyboard tab order, explicit `<label htmlFor>` associations, error announcements (`aria-live="assertive"` / `role="alert"`), visible focus rings, and WCAG AA contrast.

## Constraints & Hard Rules
- **Offline / Air-gapped:** Zero external CDNs, fonts, scripts, or images.
- **Security `[HUMAN REVIEW]`:** Any auth/LDAP/SSO/token/RBAC backend changes MUST be flagged `[HUMAN REVIEW]` and tested thoroughly (injection, SSRF, secret redaction, RBAC).
- **Preserve U0–U2 guarantees:** Keep all existing Vitest + Playwright tests passing (update `Phase6ShellAndLogin.test.tsx` / `e2e/auth.spec.ts` / `e2e/a11y.spec.ts` cleanly where login UI changes).
