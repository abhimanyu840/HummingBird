---
phase: 24-ui-login-and-access
plan: 05
subsystem: ui/mfe-admin
tags: [admin, invites, sso, ldap, human-review, u3]
requires:
  - 24-01
  - 24-02
provides:
  - Team invite creation and listing in AdminView (`POST /api/v1/auth/invites`, `GET /api/v1/auth/invites`)
  - Copyable one-time air-gapped invite link (`#/invite?token=...`)
  - SSO provider `email_domains` configuration
  - `[HUMAN REVIEW]` backend-enablement notice on authenticated LDAP directory section
affects:
  - ui/packages/mfe-admin/src/adminApi.ts
  - ui/packages/mfe-admin/src/AdminView.tsx
  - ui/packages/mfe-admin/src/AdminView.test.tsx
tech-stack:
  added: []
  patterns:
    - Transient component state for one-time `invite_url` display (`T-24-14`)
    - Graceful `fetchInvites` fallback in `loadTabData('sso')` so SSO management remains available
key-files:
  created: []
  modified:
    - ui/packages/mfe-admin/src/adminApi.ts
    - ui/packages/mfe-admin/src/AdminView.tsx
    - ui/packages/mfe-admin/src/AdminView.test.tsx
decisions:
  - Keep one-time `invite_url` in transient `latestInvite` state only; never persist or fetch raw tokens from `GET /api/v1/auth/invites`.
  - Keep all LDAP directory configuration strictly inside authenticated `AdminView.tsx` with an explicit `[HUMAN REVIEW]` backend-enablement notice.
requirements:
  - U3-01
  - U3-02
  - U3-08
status: complete
commits: 0
---

# Phase 24 Plan 05: Admin Team Invites, SSO Email Domains & LDAP Human-Review Gate Summary

Implemented admin team invites with one-time copyable air-gapped invite links, SSO `email_domains` configuration, and `[HUMAN REVIEW]` labeling on the authenticated LDAP directory section in `mfe-admin`.

## Tasks Completed

1. **Task 1 — `ui/packages/mfe-admin/src/adminApi.ts`:**
   - Added `email_domains?: string[]` to `SsoProviderConfig` and `CreateSsoProviderInput`.
   - Added `InviteRole`, `UserInvite`, `CreateInviteInput`, `CreateInviteResponse`, `fetchInvites(token, signal?)` (`GET /api/v1/auth/invites`), and `createInvite(input, token)` (`POST /api/v1/auth/invites`).

2. **Task 2 — `ui/packages/mfe-admin/src/AdminView.tsx` & `AdminView.test.tsx`:**
   - Added the **Invite teammate** form (`Email`, `Role` selector for `viewer`/`operator`/`auditor`/`admin`) in `Users & Access` (`Sign-in & Access` tab).
   - Displayed the returned one-time air-gapped invite link (`#/invite?token=...`) in transient component state with a **Copy invite link** button (`navigator.clipboard.writeText`), plus a list of pending/used/expired invites.
   - Added **Email domains (comma-separated)** input to the SSO Provider creation form and rendered configured `email_domains` on provider cards.
   - Added a `[HUMAN REVIEW]` `StatusPill` and `role="note"` security review notice to the authenticated **Configure LDAP / Active Directory Server (UI)** card (`U3-01`, `U3-02`).
   - Updated `AdminView.test.tsx` with assertions for SSO `email_domains`, `[HUMAN REVIEW]` LDAP notice, and team invite creation/copy/listing.

## Verification

- `npx vitest run packages/mfe-admin/src/AdminView.test.tsx`: **4/4 tests passed**.
- `npm run lint` (`tsc --noEmit` in `ui/`): **0 errors in `packages/mfe-admin`**; failed overall (`exit 2`) due to a separate error in `packages/shell/src/layout/LoginPage.tsx(484,19)` (`Property 'ref' does not exist on type 'IntrinsicAttributes & InputHTMLAttributes<HTMLInputElement>'`, outside Plan `24-05` scope).

## Deviations from Plan

- Also updated `ui/packages/mfe-admin/src/AdminView.test.tsx` to cover the new invite flow, `email_domains`, and `[HUMAN REVIEW]` LDAP notice.
- Did not run `git commit` or `git push` per orchestrator instructions.

## Self-Check: PASSED

- Verified `ui/packages/mfe-admin/src/adminApi.ts`, `ui/packages/mfe-admin/src/AdminView.tsx`, and `ui/packages/mfe-admin/src/AdminView.test.tsx` exist on disk and pass `AdminView.test.tsx` (4/4).
