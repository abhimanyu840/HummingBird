# Phase 24 (U3): Login and Access — Research

**Researched:** 2026-12-06
**Domain:** Authentication UI (`ui/packages/shell`, `ui/packages/mfe-admin`), FastAPI Auth/Enterprise (`api/app`), PostgreSQL Migrations (`storage/postgres/migrations`), Vitest & Playwright E2E
**Confidence:** HIGH (all claims grounded in direct file reads and Vitest execution in this session)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Scope & Locked Decisions (`U3-01..U3-10`)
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
  - Left panel shows the 3 true value statements (from Section 2 of `03-improvement-ui.md`) and a real offline product preview/screenshot (local static asset or faithful inline SVG UI preview, zero external URLs) instead of decorative `api-gateway / database / storage / collector` node diagram; zero unmeasured stats.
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

### Constraints & Hard Rules
- **Offline / Air-gapped:** Zero external CDNs, fonts, scripts, or images.
- **Security `[HUMAN REVIEW]`:** Any auth/LDAP/SSO/token/RBAC backend changes MUST be flagged `[HUMAN REVIEW]` and tested thoroughly (injection, SSRF, secret redaction, RBAC).
- **Preserve U0–U2 guarantees:** Keep all existing Vitest + Playwright tests passing (update `Phase6ShellAndLogin.test.tsx` / `e2e/auth.spec.ts` / `e2e/a11y.spec.ts` cleanly where login UI changes).
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U3-01 | Remove LDAP configuration from the login page (`F-39`, `F-40`) | `LoginPage.tsx:477-518,842-950` contains unauthenticated LDAP setup form + `addLdapServer` dispatch; `SignInModal.tsx:585-612` references setting up LDAP on the Login page. Remove setup from both; keep LDAP config solely in `AdminView.tsx:656-781`. |
| U3-02 | LDAP security review gate `[HUMAN REVIEW]` | `Select-String` across `api/app/*.py` and `api/app/routers/*.py` confirms **zero** LDAP backend code or `ldap3` dependency exists (`api/requirements.txt:1-12`). `U3-02` is therefore a **decision + security gate**: either formally defer/remove backend LDAP for first customers (keeping UI-only LDAP sign-in disabled or gated until backend LDAP is implemented) OR gate any new LDAP endpoint behind `[HUMAN REVIEW]`. |
| U3-03 | Login redesign (`F-31`, `F-33`) | `LoginPage.tsx:775-803` uses 4 segmented tabs (`oidc`, `saml`, `ldap`, `token`) plus a redundant `"Use API bearer token"` button at `LoginPage.tsx:1019-1029` (`F-33`). `styles.authBox` (`LoginPage.tsx:204-214`) and `styles.authFooter` (`LoginPage.tsx:449-456`) can crowd/overlap on smaller viewports (`F-31`). Redesign to single-column vertically centered auth box with `"Continue with company SSO"`, `"Sign in with email"`, and collapsible `"Advanced"` disclosure for `"Use API token"` / SAML. |
| U3-04 | Replace hero content (`F-32`, `F-09`) | `LoginPage.tsx:666-696` has 3 stat cards (with `t('login.unifiedTelemetrySub')`, `t('login.rcaTitle')`, `t('login.rcaSub')`) and `LoginPage.tsx:703-747` renders a decorative SVG node diagram (`api-gateway`, `database`, `storage`, `collector`). Replace with the 3 promises from `03-improvement-ui.md` Section 2 (`en.json:282-295` already has them!) and a faithful offline inline SVG UI preview (zero external URLs). |
| U3-05 | SSO discovery by email | No `/api/v1/auth/sso/discover` endpoint exists in `api/app/`. `enterprise.py:269-275` has `GET /api/v1/sso/providers` gated by `require_role("admin")`. Add an unauthenticated, rate-limited, non-enumerating `POST /api/v1/auth/sso/discover` endpoint (or `sso_domains` lookup on `sso_providers` / `tenants`) plus frontend discovery UX with friendly fallback. |
| U3-06 | Sign-in error states | `LoginPage.tsx:805-809` and `SignInModal.tsx:465-469` render a plain `role="alert"` div with generic strings (`"SAML authentication failed (HTTP ${res.status})."`). Add structured error mapping for wrong credentials, locked account, SSO failure, expired session, and no permission, with plain-language next steps. |
| U3-07 | Session handling | `authSlice.ts:17-59` stores `token` strictly in-memory (`DEFAULT_DEV_TOKEN` in dev). No idle timeout timer, no warning modal, no re-auth prompt, and `rememberDevice` in `LoginPage.tsx:485,1032-1039` is an unwired local state boolean with no tooltip or persistence. Add idle timeout tracker + warning modal (`Dialog`/`Modal`), re-auth prompt for sensitive actions, and safe non-secret `hummingbird.rememberDevice` preference + tooltip. |
| U3-08 | Invite and first-login flow | No invite table or `/api/v1/auth/invites` endpoints exist in `storage/postgres/migrations/00001..00008` or `api/app/`. `AppRouter.tsx:79-271` has no `/invite` route. Add `00009_user_invites.sql` (RLS-enforced `user_invites` table with SHA-256 token hash, `role`, `expires_at`, `used_at`), `/api/v1/auth/invites` + `/api/v1/auth/invites/accept` endpoints (`[HUMAN REVIEW]`), admin invite UI in `AdminView.tsx` (with copyable air-gap link), and `#/invite?token=...` route in `AppRouter.tsx`. |
| U3-09 | Profile menu | `AppShell.tsx:426-456,824-873` currently renders `PopoverMenu` with `userLabel`, `email`, `authMethod · role`, and items: `Profile` (opens `SignInModal`), `toggle-theme`, `Settings` (admin only), `sign-out` / `open-login-page`. Missing: workspace display, language indicator/selector (`en`), time zone preference (`uiShellSlice.ts` has no `timezone` or `language` state), and personal API tokens link (`#/admin/users` or modal). |
| U3-10 | Accessibility of login | `LoginPage.tsx:876-929` (to be removed) had wrapped `<label>` without `htmlFor`; `LoginPage.tsx:1032-1039` checkbox has no `id`/`htmlFor`; `LoginPage.tsx:805-809` uses `role="alert"` without `aria-live="assertive"` or `aria-describedby` linkage; `styles.primaryCta` (`LoginPage.tsx:324-353`) and `styles.segmentedTab` (`LoginPage.tsx:247-268`) lack `:focus-visible` outlines (unlike `SignInModal.tsx:96-101`). |
</phase_requirements>

---

## Project Constraints (from `AGENTS.md`)

- **Multi-tenancy everywhere:** Every table, query, and API endpoint enforces `tenant_id` (`FORCE ROW LEVEL SECURITY` in Postgres).
- **Bounded resources:** All buffers, queues, retries, and JSON bodies are hard-capped.
- **Security human-review gate:** Auth/SSO/SAML, agent enrollment/tokens, RBAC/RLS tenancy, Vault `secret_ref`, and `cel-go` sandbox rules require `[HUMAN REVIEW]` before merge.
- **Air-gap / Offline:** Zero external CDNs, fonts, scripts, or images.
- **Honest reporting:** Never claim scale, accuracy, or test results that were not run end to end; always report failures and skipped checks.
- **Repo baseline commit:** `d76215c` (`docs(phase-23): verify Phase 23 (U2) passed and mark complete in ROADMAP/STATE`).

---

## Summary

Phase 24 (U3) secures and modernizes Hummingbird's authentication, session lifecycle, invite onboarding, and profile menu. Codebase inspection across `ui/packages/shell`, `ui/packages/mfe-admin`, `api/app`, `storage/postgres/migrations`, and `e2e` reveals that:

1. **Unauthenticated Admin Config (`F-39`, `F-40`):** `LoginPage.tsx:477-518,842-950` exposes an unauthenticated LDAP server configuration form (`Server Name`, `Host`, `Port`, `Base DN`, `Bind DN`, `User Filter`, `Use LDAPS`, `"Save LDAP Server"`) that dispatches `addLdapServer` into `localStorage` (`uiShellSlice.ts:345-355`). Removing this from `LoginPage.tsx` and `SignInModal.tsx` ensures admin configuration lives solely in authenticated `AdminView.tsx:656-781`.
2. **No Backend LDAP / SSO Discovery / Invites Yet:** A full search of `api/app/*.py` and `api/app/routers/*.py` confirms zero LDAP code (`ldap3` is not in `api/requirements.txt`), zero `/api/v1/auth/sso/discover` endpoint, and zero `/api/v1/auth/invites` endpoints or invite tables in `storage/postgres/migrations/00001..00008`.
3. **Login Layout & Hero (`F-31`, `F-32`, `F-33`, `F-09`):** `LoginPage.tsx` currently renders 4 segmented tabs, a decorative node diagram (`LoginPage.tsx:703-747`), and a redundant `"Use API bearer token"` button (`LoginPage.tsx:1019-1029`). Meanwhile, `en.json:282-295` already contains the 3 plain-language product promises from `03-improvement-ui.md` Section 2, which can be reused on the hero panel alongside a faithful offline SVG UI preview.
4. **Session & Profile Menu (`U3-07`, `U3-09`):** `authSlice.ts` keeps tokens strictly in-memory (`DEFAULT_DEV_TOKEN` in dev), which is secure, but lacks idle-timeout warning, sensitive-action re-auth, and a wired `"Remember this device"` preference. `AppShell.tsx:824-873` has a `PopoverMenu` for user auth, but lacks workspace display, timezone preference, language indicator, and personal API tokens link.

**Primary recommendation:** Remove unauthenticated LDAP setup immediately (`U3-01`), gate any backend auth/invite/discovery additions behind `[HUMAN REVIEW]` (`U3-02`, `U3-05`, `U3-08`), redesign `LoginPage.tsx` around email-first SSO discovery + collapsible Advanced token/SAML (`U3-03`, `U3-04`, `U3-06`, `U3-10`), and extend `uiShellSlice.ts` + `AppShell.tsx` for idle timeout, timezone/language preferences, and profile menu completeness (`U3-07`, `U3-09`).

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Login form, hero preview, error display, accessibility | Browser / Client (`ui/packages/shell`) | — | Pure presentation, form validation, ARIA live announcements, and in-memory `authSlice` dispatch |
| SSO discovery by work email | API / Backend (`api/app/routers/enterprise.py`) | Database (`storage/postgres` `sso_providers`) | Tenant/domain lookup must happen server-side without leaking tenant existence or requiring auth |
| LDAP authentication & security controls | API / Backend (`api/app/auth.py` / `enterprise.py`) | Vault / Secrets | Bind credentials, TLS cert verification, filter escaping, and rate limiting cannot live in browser |
| Invite creation, token hashing, acceptance | API / Backend (`api/app/routers/enterprise.py`) | Database (`00009_user_invites.sql` RLS) | Cryptographic token generation (`secrets`), SHA-256 hashing, expiry/single-use enforcement |
| Idle timeout, re-auth modal, device preference | Browser / Client (`ui/packages/shell`) | API / Backend (token expiry) | Client tracks user activity & prompts `"Stay signed in"` / `"Sign out"`; never persists bearer tokens to `localStorage` |
| Profile menu & user preferences (theme, timezone, language) | Browser / Client (`AppShell.tsx`, `uiShellSlice.ts`) | — | Non-secret UI preferences stored in `localStorage`; personal API tokens managed via `/api/v1/auth/tokens` |

---

## Standard Stack

No new external npm or PyPI packages are required for Phase 24 unless backend LDAP (`ldap3`) is explicitly approved at the `[HUMAN REVIEW]` gate (`U3-02`).

### Core (Already Installed & Verified)
| Library | Version | Purpose | Verification |
|---------|---------|---------|--------------|
| `react` / `react-dom` | `^19.3.1` | UI rendering | `[VERIFIED: ui/package.json:27-28]` |
| `@reduxjs/toolkit` | `^2.16.0` | `authSlice`, `uiShellSlice` state | `[VERIFIED: ui/package.json:20]` |
| `@stylexjs/stylex` | `^0.19.2` | Zero-runtime scoped CSS | `[VERIFIED: ui/package.json:21]` |
| `react-router` | `^8.5.3` | Hash routing (`/login`, `/invite`, `/admin/users`) | `[VERIFIED: ui/package.json:30]` |
| `@hummingbird/design-system` | workspace `*` | `Button`, `Input`, `Select`, `Modal`, `PopoverMenu`, `ErrorPanel`, `StatusPill`, `Icon` | `[VERIFIED: ui/packages/design-system/src/]` |
| `fastapi` | `0.165.1` | Control-plane REST API | `[VERIFIED: api/requirements.txt:1]` |
| `pydantic` | `2.14.4` | Request/response validation | `[VERIFIED: api/requirements.txt:3]` |
| `psycopg[binary]` | `3.3.9` | RLS-enforced Postgres queries | `[VERIFIED: api/requirements.txt:5]` |
| `PyJWT[crypto]` + `defusedxml` + `cryptography` | `2.15.1` / `0.7.1` / `51.0.1` | OIDC & SAML verification | `[VERIFIED: api/requirements.txt:8-10]` |

### Conditional (Only If Backend LDAP Is Kept After `U3-02` `[HUMAN REVIEW]`)
| Library | Purpose | Status |
|---------|---------|--------|
| `ldap3` | Pure-Python LDAPv3 client with `escape_filter_chars` & `ssl.CERT_REQUIRED` | `[ASSUMED]` — **NOT** in `api/requirements.txt`; requires explicit human approval & offline wheel check before adding |

---

## Detailed Codebase Findings

### 1. LoginPage & SignInModal (`U3-01`, `U3-03`, `U3-04`, `U3-06`, `U3-10`)

- **Unauthenticated LDAP Configuration (`F-39`, `F-40`):**
  - `LoginPage.tsx:477-484` initializes `ldapSetupOpen`, `ldapName`, `ldapHost`, `ldapPort`, `ldapUseTls`, `ldapBaseDn`, `ldapBindDn`, `ldapUserFilter` with hardcoded sample values (`'Corp Active Directory'`, `'ldap.corp.local'`, `'dc=corp,dc=local'`, `'cn=readonly,dc=corp,dc=local'`).
  - `LoginPage.tsx:492-518` defines `handleSaveLdapServer`, which dispatches `addLdapServer(...)` into `uiShellSlice` (persisting to `localStorage` under `hummingbird.ldapServers`, `uiShellSlice.ts:63,345-355`) **without any authentication**.
  - `LoginPage.tsx:844-950` renders `"Setup LDAP server"` toggle and `data-testid="ldap-setup-panel"` with 6 admin inputs + `"Use LDAPS (TLS)"` + `"Save LDAP Server"` button.
  - `LoginPage.tsx:975` and `SignInModal.tsx:655` use `placeholder="••••••••"` (prefilled password dots, `F-40`).
  - `SignInModal.tsx:585-587,610-612` tells unauthenticated users: `"No LDAP server configured. Set one up on the Login page or Users & Access."` and `"Add one on the Login page or in SLA & Governance → SSO Providers."` (stale nav name + directs to Login page).
- **Redundant Button & Layout Issues (`F-31`, `F-33`):**
  - `LoginPage.tsx:1013-1029` renders an `OR` divider and a secondary button `"Use API bearer token"` unconditionally — even when `tab === 'token'` (`F-33`), where the primary CTA at `LoginPage.tsx:1008` already reads `'Sign in with API token'`.
  - `LoginPage.tsx:26-36,166-176,204-214,449-456` uses a 2-column grid (`minmax(0, 1.05fr) minmax(0, 0.95fr)`), `authBox` with `marginTop: 'auto'; marginBottom: 'auto'`, and `authFooter` at the bottom. On shorter viewports or when the LDAP setup card expands, the form pushes into `authFooter` (`F-31`).
- **Hero Content (`F-32`, `F-09`):**
  - `LoginPage.tsx:666-696` renders `statGrid` with 3 cards (`"Unified telemetry"`, `t('login.rcaTitle')`, `"Self-hosted"`).
  - `LoginPage.tsx:699-748` renders `diagramBox` containing a decorative 176px SVG with 4 pills (`api-gateway`, `database`, `storage`, `collector`) and a pulsing cross (`F-32`).
  - Meanwhile, `ui/packages/shell/src/i18n/en.json:282-295` already defines the 3 true value promises (`"One place to see everything"`, `"Know what is wrong and why"`, `"Your data stays with you"`).
- **ARIA & Focus Gaps (`U3-10`):**
  - `LoginPage.tsx:1032-1039` renders `<label><input type="checkbox" .../><span>Remember this device</span></label>` without an explicit `id` / `htmlFor` or tooltip explaining what is remembered.
  - `LoginPage.tsx:805-809` renders `<div role="alert">` without `aria-live="assertive"` or `id` linked via `aria-describedby` to invalid inputs.
  - `LoginPage.tsx:247-268,324-353,367-388,403-415` (`segmentedTab`, `primaryCta`, `secondaryBtn`, `linkAction`) do not define `:focus-visible` outline styles (whereas `SignInModal.tsx:96-101` does).

### 2. Backend Auth, LDAP, SSO Discovery & Invites (`U3-02`, `U3-05`, `U3-08`)

- **Current Backend Auth (`api/app/auth.py`, `api/app/routers/enterprise.py`):**
  - `api/app/auth.py:1` states: `"""Bearer SHA-256, OIDC JWT/JWKS, and SAML 2.0 XML-DSig authentication."""`.
  - `get_current_tenant` (`api/app/auth.py:513-580`) supports `Authorization: Bearer <token>` (OIDC JWT if `raw_token.count(".") == 2` and `oidc_verifier` is configured, else SHA-256 `resolve_api_token`) and `X-SAML-Assertion` (when `settings.saml_enabled` is `True`).
  - `api/app/routers/enterprise.py:269-344` provides:
    - `GET /api/v1/sso/providers` (`require_role("admin")`)
    - `POST /api/v1/sso/providers` (`require_role("admin")`, validates `jwks_url` via `validate_webhook_url` SSRF guard, checks `settings.saml_enabled` for `saml`)
    - `POST /api/v1/sso/saml/exchange` (unauthenticated SAML assertion exchange, gated by `settings.saml_enabled`)
  - `api/app/routers/enterprise.py:545-593` provides `/api/v1/auth/tokens` (`POST`, `GET`, `DELETE /{token_id}`) using `require_permission("tokens:write")` / `require_permission("tokens:read")`.
- **What Does NOT Exist Yet (Verified via `Select-String` on `api/app/*.py`, `api/app/routers/*.py`):**
  - **LDAP:** Zero backend LDAP endpoints, zero `ldap3` package in `api/requirements.txt`, and zero LDAP columns/tables in `storage/postgres/migrations/00001..00008`.
    - *Security implication (`U3-02`):* Today's UI-only LDAP login (`LoginPage.tsx:569-576`) fakes authentication by dispatching `DEFAULT_DEV_TOKEN`! Under `03-improvement-ui.md` U3-02: *"If not needed for first customers, remove it; if kept: escape/parameterize filter input, require LDAPS/StartTLS with CERT_REQUIRED, bind credentials via Vault `secret_ref`, rate limit, lockout, audit."*
  - **SSO Discovery (`U3-05`):** No `/api/v1/auth/sso/discover` endpoint exists. `sso_providers` table (`00005_rca_resolution_enterprise.sql:70-86`) has `tenant_id, protocol, name, issuer, audience, jwks_url, jwks_json, saml_cert_pem, role_claim, tenant_claim, enabled`, but no `email_domain` / `domains` column for domain-based discovery.
  - **Invites (`U3-08`):** `00001_init_core.sql:29-38` defines `users (id, tenant_id, email, display_name, status, created_at, updated_at)` and `roles (id, tenant_id, name, permissions)`, but there is no `user_invites` table in `00001..00008` and no `/api/v1/auth/invites` endpoints.

### 3. Session Handling & Profile Menu (`U3-07`, `U3-09`)

- **Auth State (`ui/packages/shell/src/store/authSlice.ts:8-59`):**
  - `AuthState` has `{ token, authMethod, userLabel, role, email, signInModalOpen }`.
  - Tokens are kept strictly in-memory in Redux (`SignInModal.test.tsx:114-115` explicitly asserts `localStorage` never contains the bearer token).
  - Missing: `lastActivityAt` / idle timeout warning state, `sessionExpiredReason` (to show `"Your session expired"` on `/login`), and re-auth confirmation callback/modal for sensitive actions (e.g., revoking tokens, changing SSO/privacy settings).
- **UI Shell Preferences (`ui/packages/shell/src/store/uiShellSlice.ts:228-271`):**
  - Stores `themeMode`, `railCollapsed`, `activeTenantId`, `dataMode`, `ldapServers`, `welcomeDismissed`, `checklistDismissed` in `localStorage`.
  - Missing: `timezone` (e.g., `'UTC'` or `Intl.DateTimeFormat().resolvedOptions().timeZone`), `language` (`'en'`), and `rememberDevice` (non-secret boolean preference, e.g., `hummingbird.rememberDevice` + optional remembered non-secret work email hint).
- **Profile Menu (`ui/packages/shell/src/layout/AppShell.tsx:426-456,824-873`):**
  - Currently displays `userLabel`, `email` (when non-empty), `authMethod · role` in the header, and 4 menu items: `Profile` (opens `SignInModal`), `toggle-theme`, `Settings` (admin only -> `/admin/settings`), and `Sign out` / `Sign in`.
  - Missing per `U3-09`:
    1. Current **Workspace** name (`tenants.find(t => t.id === activeTenantId)?.name`).
    2. **Language** indicator/selector (`English (en)`).
    3. **Time zone** preference selector (e.g., Browser local / UTC / common IANA zones).
    4. **Personal API tokens** link (navigates to `#/admin/users` for admins or opens a personal tokens modal/view).

### 4. Tests Impacted (`U3-01..U3-10`)

| File | Current Assertions That Will Change | Action Required |
|------|-------------------------------------|-----------------|
| `ui/packages/shell/src/Phase6ShellAndLogin.test.tsx:45-184` | Line 150-183 (`it('configures an LDAP server in UI and signs in via LDAP')`) clicks `tab: 'LDAP'`, fills `LDAP Server Name`, `LDAP Host`, `LDAP Port`, `LDAP Base DN`, clicks `Save LDAP Server`, and asserts `hummingbird.ldapServers` in `localStorage`. Line 58-61 asserts `Profile`, `Settings`, `Sign out` in profile menu. | Replace LDAP-setup-on-login test with tests for: (1) no LDAP admin config on `/login`, (2) SSO email discovery, (3) collapsible Advanced API token sign-in, (4) error states, (5) updated profile menu items. |
| `ui/packages/shell/src/SignInModal.test.tsx:89-184` | Tests `SignInModal` opening, API Token tab, OIDC SSO tab, SAML tab. | Preserve all 4 tests; update any LDAP tab copy if `SignInModal` removes `"Set one up on the Login page"`. |
| `ui/packages/mfe-admin/src/AdminView.test.tsx:151-210` | Tests `Sign-in & Access` tab creating OIDC provider. | Keep passing; add tests for admin LDAP config (moved here exclusively) and user invite creation/copyable link. |
| `e2e/auth.spec.ts:31-51` | `test('configures an LDAP server in UI and signs in via LDAP')` navigates to `/#/login`, clicks `LDAP` tab, clicks `Setup LDAP server`, fills host/port/baseDn, clicks `Save LDAP Server`. | Update to test the new login flow (SSO discovery, Advanced API token sign-in, error states, invite acceptance) and verify LDAP setup is NOT present on `/#/login`. |
| `e2e/a11y.spec.ts:4-47` | Runs `@axe-core/playwright` on `/#/login` in dark & light themes (`serious`/`critical` = 0). | Keep passing; remove `.disableRules(['label-content-name-mismatch'])` if possible or ensure `/#/login` passes full Axe + keyboard Tab order check. |

---

## Architecture Patterns

### Recommended Project Structure for U3 Changes
```text
ui/packages/shell/src/
├── layout/
│   ├── LoginPage.tsx          # Redesigned single-column login + offline product preview hero
│   ├── InvitePage.tsx         # New: #/invite?token=... first-login & password/token setup
│   ├── IdleTimeoutModal.tsx   # New: idle session warning + sensitive-action re-auth modal
│   ├── SignInModal.tsx        # Cleaned: remove "Set up on Login page" copy
│   └── AppShell.tsx           # Updated: profile menu (workspace, lang, tz, API tokens) + idle tracker
├── store/
│   ├── authSlice.ts           # Extended: sessionExpiredReason, lastActivityAt, reauthRequired
│   └── uiShellSlice.ts        # Extended: timezone, language, rememberDevice (non-secret only)
└── i18n/en.json               # All new login, error, invite, session, and profile strings

api/app/routers/enterprise.py  # Extended: /auth/sso/discover, /auth/invites, /auth/invites/accept
storage/postgres/migrations/
└── 00009_user_invites.sql     # New: user_invites table (FORCE RLS) + sso_providers.email_domains
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Error display on login/invite | Custom one-off error banners with raw HTTP codes | `ErrorPanel` or consistent `role="alert" aria-live="assertive"` mapping `401/403/423/429/5xx` to plain-language guidance | Rule 5 of `03-improvement-ui.md` requires human-readable errors with next steps |
| Modal / focus trap for idle timeout & re-auth | Custom `div` overlay | `Modal` from `@hummingbird/design-system` (`Dialog.tsx`) | Native `<dialog>` with `closedby`, focus trapping, and Escape handling already tested in `SignInModal.test.tsx:101-102` |
| Token hashing & generation | Custom PRNG or plaintext invite tokens | `secrets.token_urlsafe(32)` + `hashlib.sha256` (`enterprise.py:447-450` pattern) | Matches existing `api_tokens` security pattern |
| SSRF validation on SSO URLs | Custom URL regex | `validate_webhook_url` (`api/app/ssrf.py`) | Already used in `enterprise.py:293` |

---

## Common Pitfalls

1. **Persisting bearer tokens when `"Remember this device"` is checked:**
   - *Pitfall:* Saving `auth.token` to `localStorage` violates `SignInModal.test.tsx:114-115` and `SEC` rules.
   - *Avoidance:* `"Remember this device"` must ONLY persist a non-secret device preference (`hummingbird.rememberDevice = "true"`) and optionally the non-secret work email hint (`hummingbird.rememberedEmail`), never the bearer token. Explain this in a tooltip.
2. **Tenant enumeration on `/api/v1/auth/sso/discover`:**
   - *Pitfall:* Returning `"Tenant Acme Corp found"` vs `"Domain not found"` allows attackers to enumerate customer domains.
   - *Avoidance:* Rate-limit by IP, validate email format, and when no SSO provider matches, return `{ "sso_configured": false, "providers": [] }` with a friendly UI message (`"No company SSO is configured for this email domain. Use your API token or contact your workspace admin."`).
3. **Breaking `SignInModal.test.tsx` or `Phase6ShellAndLogin.test.tsx`:**
   - *Pitfall:* Renaming `"Profile"` or `"Sign out"` in `AppShell.tsx` without updating tests, or leaving `DEFAULT_DEV_TOKEN` broken.
   - *Avoidance:* Keep existing `menuitem` accessible names (`Profile`, `Sign out`, `Switch to light theme`) or update `Phase6ShellAndLogin.test.tsx` in the same commit.

---

## Open Questions (RESOLVED)

1. **Q1 (`U3-02`): Should backend LDAP be implemented in Phase 24 or removed/deferred?**
   - **Resolution:** No backend LDAP code or `ldap3` package exists in `api/` (`Select-String` confirmed 0 hits in `api/app/`). Per `03-improvement-ui.md` U3-02 (*"If not needed for first customers, remove it"*) and `AGENTS.md` (`[HUMAN REVIEW]` gate), **remove LDAP configuration from the unauthenticated login page (`U3-01`)**, remove the fake client-side LDAP login bypass (`LoginPage.tsx:569-576`), and gate any future backend LDAP authentication behind a `[HUMAN REVIEW]` checkpoint before adding `ldap3` or an LDAP bind endpoint. In `AdminView.tsx`, clearly label the existing UI-only LDAP directory section as requiring backend LDAP enablement (or hide behind a feature flag until `[HUMAN REVIEW]` approves backend LDAP).
2. **Q2 (`U3-05`): How should SSO discovery work in air-gapped environments?**
   - **Resolution:** Add `email_domains TEXT[] NOT NULL DEFAULT '{}'` to `sso_providers` (in `00009_user_invites.sql`) and `POST /api/v1/auth/sso/discover` in `api/app/routers/enterprise.py` (accepting `{ "email": "user@company.com" }`, extracting domain, returning `{ "sso_configured": bool, "providers": [{ id, name, protocol, issuer }] }` without exposing secrets). In offline/demo mode when the API is unreachable, gracefully fall back to a friendly message or local configured providers.
3. **Q3 (`U3-08`): How should invites work without an SMTP server (air-gapped)?**
   - **Resolution:** `POST /api/v1/auth/invites` creates a `user_invites` row (storing `token_hash = sha256(raw_token)`, `email`, `role`, `expires_at`, `created_by`) and returns the one-time `invite_url` (`#/invite?token=<raw_token>`) so admins can copy and share it out-of-band in air-gapped sites (`U20-09` / `U3-08`). `POST /api/v1/auth/invites/accept` validates the hash, expiry, and `used_at IS NULL`, creates/activates the `users` row, issues a scoped session/API token, and marks `used_at = now()`.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js + npm | UI build, Vitest, Playwright | ✓ | `v24.22.1` / `11.19.1` | — |
| Python | FastAPI control plane & pytest | ✓ | `3.11.9` | — |
| Vitest | Unit/component tests | ✓ | `5.1.2` (5/5 passed in `Phase6ShellAndLogin.test.tsx`) | — |
| Playwright | E2E & Axe accessibility tests | ✓ | `@playwright/test ^1.65.2` in `ui/package.json` | — |

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Frontend Unit/Component | Vitest `5.1.2` (`ui/package.json:13`) |
| Quick run command | `npm --prefix ui test -- packages/shell/src/Phase6ShellAndLogin.test.tsx packages/shell/src/SignInModal.test.tsx packages/mfe-admin/src/AdminView.test.tsx` |
| Typecheck command | `npm --prefix ui run lint` (`tsc --noEmit`) |
| E2E + Axe Accessibility | Playwright (`e2e/auth.spec.ts`, `e2e/a11y.spec.ts`) |
| Backend Tests | `pytest` in `api/tests/` (`api/pyproject.toml:7-9`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| U3-01 | No LDAP admin setup on `/#/login` | unit + e2e | `npm --prefix ui test -- packages/shell/src/Phase6ShellAndLogin.test.tsx` | ✅ (update) |
| U3-02 | `[HUMAN REVIEW]` LDAP gate / no unauthenticated bypass | unit + human review | `pytest api/tests/test_enterprise_security.py` | ✅ |
| U3-03, U3-04 | Single-column login, no redundant button, no overlapping footer, 3 promises hero | unit + e2e | `npm --prefix ui test -- packages/shell/src/Phase6ShellAndLogin.test.tsx` | ✅ (update) |
| U3-05 | Email SSO discovery + friendly fallback | unit + backend | `npm --prefix ui test -- packages/shell/src/Phase6ShellAndLogin.test.tsx` | ✅ (extend) |
| U3-06 | Plain-language auth error states | unit | `npm --prefix ui test -- packages/shell/src/Phase6ShellAndLogin.test.tsx` | ✅ (extend) |
| U3-07 | Idle timeout modal + safe `"Remember this device"` | unit | `npm --prefix ui test -- packages/shell/src/Phase6ShellAndLogin.test.tsx` | ✅ (extend) |
| U3-08 | Admin invite creation + `#/invite?token=...` acceptance | unit + backend | `npm --prefix ui test -- packages/mfe-admin/src/AdminView.test.tsx` | ✅ (extend) |
| U3-09 | Profile menu (workspace, lang, tz, tokens, sign out) | unit | `npm --prefix ui test -- packages/shell/src/AppShell.test.tsx` | ✅ (extend) |
| U3-10 | Login keyboard flow, labels, ARIA live, Axe AA | e2e (Axe) | `npx --prefix ui playwright test e2e/a11y.spec.ts e2e/auth.spec.ts` | ✅ |

---

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | SHA-256 bearer tokens (`resolve_api_token`), OIDC RS256/ES256 (`OidcTokenVerifier`), SAML XML-DSig (`verify_saml_assertion` + `defusedxml`), rate-limited SSO discovery, `[HUMAN REVIEW]` for any LDAP |
| V3 Session Management | yes | In-memory Redux token only (never `localStorage`), idle timeout warning + sign-out, re-auth for sensitive actions |
| V4 Access Control | yes | `require_role` / `require_permission` in FastAPI; `FORCE ROW LEVEL SECURITY` in Postgres (`user_invites`, `sso_providers`, `api_tokens`) |
| V5 Input Validation | yes | Pydantic v2 models (`Field(min_length=..., max_length=...)`), `validate_webhook_url` SSRF guard |
| V6 Cryptography | yes | `secrets.token_urlsafe(32)` + `hashlib.sha256` for invite & API tokens; never hand-roll crypto |

---

## Sources

### Primary (HIGH confidence — directly read in this session)
- `.planning/phases/24-ui-login-and-access/24-CONTEXT.md`
- `ai-workspace/prompts/specs/03-improvement-ui.md`
- `ui/packages/shell/src/layout/LoginPage.tsx` (lines 1–1058)
- `ui/packages/shell/src/layout/SignInModal.tsx` (lines 1–668)
- `ui/packages/shell/src/layout/AppShell.tsx` (lines 415–470, 820–880)
- `ui/packages/shell/src/router/AppRouter.tsx` (lines 1–273)
- `ui/packages/shell/src/store/authSlice.ts` (lines 1–62)
- `ui/packages/shell/src/store/uiShellSlice.ts` (lines 1–430)
- `ui/packages/shell/src/i18n/en.json` (lines 1–120, 270–320)
- `ui/packages/mfe-admin/src/AdminView.tsx` (lines 645–790)
- `api/app/auth.py` (lines 1–580)
- `api/app/routers/enterprise.py` (lines 1–593)
- `api/app/config.py` (lines 1–77) & `api/app/main.py` (lines 1–100)
- `api/requirements.txt` (lines 1–12) & `api/pyproject.toml` (lines 1–16)
- `storage/postgres/migrations/00001_init_core.sql`, `00005_rca_resolution_enterprise.sql`, `00008_api_token_lifecycle.sql`
- `ui/packages/shell/src/Phase6ShellAndLogin.test.tsx`, `SignInModal.test.tsx`, `e2e/auth.spec.ts`, `e2e/a11y.spec.ts`

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified from `ui/package.json` and `api/requirements.txt`
- Architecture & code findings: HIGH — every claim backed by `path:line` from files read in this session
- Test execution: HIGH — Vitest verified running (`5 passed` in `Phase6ShellAndLogin.test.tsx`)

**Research date:** 2026-12-06
**Valid until:** 2027-01-05 (stable internal codebase)
