---
phase: 07-charcoal-saas-design-system-shell-auth
plan: 02
subsystem: ui-shell-auth
tags: [react-19, redux-toolkit, stylex, fontsource, sso, saml, oidc, native-dialog, popover]

# Dependency graph
requires:
  - phase: 07-01
    provides: Charcoal/Alabaster StyleX tokens & themes, Modal, Drawer, PopoverMenu, CommandPalette, Icon, HummingbirdLogo
provides:
  - Self-hosted @fontsource weight imports in main.tsx and top-layer dialog/popover rules in base.css
  - Backward-compatible uiShellSlice (railCollapsed, activeTenantId, tenants, dataMode, commandPaletteOpen) and authSlice (authMethod, userLabel, signInModalOpen, setAuthSession, signOut)
  - SignInModal (<dialog closedby="any">) supporting API Token, OIDC SSO, SAML 2.0 exchange, MNC Pitch Demo, and Sign Out
  - Split-screen LoginPage (#/login) matching login-page.png with air-gapped inline SVG topology diagram
  - Charcoal Enterprise SaaS AppShell with collapsible 240px/64px left rail, mobile Drawer, Topbar Tenant Switcher, Ctrl+K CommandPalette, Live|Pitch Demo toggle, and Theme switcher
affects: [07-03-PLAN, 08-backend-connections-api, 10-connections-data-sources-hub, 11-promql-studio-mfe-polish]

# Actuals
actuals:
  tokens: 26713
  tasks: 4
  commits: 3
commits: 3
plan_head_before: 185e538
plan_head_after: 4c46ecc

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "In-memory Redux Bearer token isolation with localStorage allowlist validation for UI preferences only"
    - "Full-screen #/login route rendered inside themed data-testid='app-shell' without authenticated rail/topbar chrome"
    - "containerType: 'inline-size' on main content area so MFE grids respond to rail collapse"

key-files:
  created:
    - ui/packages/shell/src/layout/SignInModal.tsx
    - ui/packages/shell/src/layout/LoginPage.tsx
  modified:
    - ui/packages/shell/src/main.tsx
    - ui/packages/shell/src/base.css
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/store/authSlice.ts
    - ui/packages/shell/src/index.ts
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/layout/AppShell.stylex.ts
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/AppShell.test.tsx

key-decisions:
  - "Preserved all 7 existing MFE routes and Redux exports while adding customer-first rail labels and /overview -> /metrics, /connections -> /admin Phase 7 preview redirects."
  - "Human-verified security review gate (Task 4) approved in-memory token handling, masked password inputs, SSO 401/403 fallback, and SAML authenticated === true verification."

patterns-established:
  - "SignInModal and LoginPage share consistent SAML 2.0 exchange validation against /api/v1/enterprise/sso/saml/exchange"

requirements-completed: [SAAS-01b, SAAS-01d]

coverage:
  - id: D1
    description: "Self-hosted @fontsource weights imported in main.tsx and top-layer overscroll-behavior: contain rules in base.css"
    requirement: "SAAS-01b"
    verification:
      - kind: unit
        ref: "npm --prefix ui run build"
        status: pass
    human_judgment: false
  - id: D2
    description: "Charcoal SaaS AppShell (collapsible rail, mobile Drawer, Tenant PopoverMenu, Ctrl+K CommandPalette, Live|Demo toggle), SignInModal, and split LoginPage (#/login)"
    requirement: "SAAS-01d"
    verification:
      - kind: unit
        ref: "ui/packages/shell/src/AppShell.test.tsx"
        status: pass
    human_judgment: false

# Metrics
duration: 6min
completed: 2026-12-06
status: complete
---

# Phase 07 Plan 02: Charcoal SaaS Shell, Split LoginPage & SignInModal Summary

**Refactored `@hummingbird/shell` into the Charcoal Enterprise SaaS layout with self-hosted `@fontsource` weights, customer-first collapsible navigation rail, mobile `Drawer`, `Ctrl+K` `CommandPalette`, `SignInModal`, and full-screen `#/login` split auth experience.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-12-06T04:19:10+05:30
- **Completed:** 2026-12-06T04:25:05+05:30
- **Tasks:** 4 (Tasks 1–3 executed and committed; Task 4 security human-review gate approved)
- **Files modified:** 11

## Accomplishments
- Imported self-hosted `@fontsource/plus-jakarta-sans` (`400`, `500`, `600`, `700`) and `@fontsource/jetbrains-mono` (`400`, `500`) in `main.tsx` and added top-layer `dialog:modal`, `dialog::backdrop`, `[popover]`, and `prefers-reduced-motion` rules in `base.css`.
- Extended `uiShellSlice` (`railCollapsed`, `activeTenantId`, `tenants`, `dataMode`, `commandPaletteOpen` with `localStorage` allowlist validation) and `authSlice` (`authMethod`, `userLabel`, `signInModalOpen`, `setAuthSession`, `signOut`) with zero breaking changes to existing MFE imports.
- Built `SignInModal.tsx` (API Bearer Token, OIDC SSO with `401`/`403`/offline fallback, SAML 2.0 exchange, MNC Pitch Demo, and Sign Out) and split-screen `LoginPage.tsx` (`#/login`), plus redesigned `AppShell.tsx` and `AppShell.stylex.ts`.

## Task Commits

1. **Task 1: Wire @fontsource imports, top-layer base.css, and backward-compatible Redux slices** - `5bbc5c7` (`feat`)
2. **Task 2: Build SignInModal and split-screen LoginPage (#/login)** - `a3995e2` (`feat`)
3. **Task 3: Redesign AppShell with collapsible left rail, mobile Drawer, and Topbar command bar** - `4c46ecc` (`feat`)
4. **Task 4: Security human-review gate for Auth, SSO, and Tenant Switcher** - Approved by user

## Deviations from Plan
- Updated the 5 existing nav link label assertions in `ui/packages/shell/src/AppShell.test.tsx` in Task 3 (instead of deferring solely to `07-03`) so `npm --prefix ui test` remained green immediately after Task 3 changed the rail labels to customer-first names.

## Verification
- `npm --prefix ui run lint` (`tsc --noEmit`): passed (`exit 0`).
- `npm --prefix ui test` (`vitest run`): 4 test files passed, 15 tests passed.
- `npm --prefix ui run build` (`tsc -b && vite build`): passed (`769 modules transformed`, built in `2.88s`).

## Self-Check: PASSED
- Task commits `5bbc5c7`, `a3995e2`, and `4c46ecc` verified in git log.
- Task 4 security human-review gate approved prior to Wave 3.
