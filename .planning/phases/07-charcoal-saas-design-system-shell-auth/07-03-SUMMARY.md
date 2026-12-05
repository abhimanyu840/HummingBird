---
phase: 07-charcoal-saas-design-system-shell-auth
plan: 03
subsystem: ui-testing-e2e
tags: [vitest, playwright, chrome-devtools, air-gap, woff2, e2e, charcoal-saas]

# Dependency graph
requires:
  - phase: 07-02
    provides: Charcoal SaaS AppShell, SignInModal, LoginPage, extended uiShellSlice & authSlice
provides:
  - Expanded AppShell.test.tsx (7 tests covering theme, chart cap, lazy MFEs, rail collapse, tenant switcher, Ctrl+K CommandPalette, Live|Demo persistence)
  - SignInModal.test.tsx (4 tests covering API Token, OIDC, SAML 2.0 exchange, MNC Pitch Demo, and Sign Out)
  - Python Playwright 6-case browser E2E verifier (ui/e2e/verify_phase7_saas_shell.py)
  - Verified air-gap production bundle (20 .woff2 assets, 0 external CDN URLs) and Chrome DevTools MCP live visual audit
affects: [08-backend-connections-api, 10-connections-data-sources-hub, 11-promql-studio-mfe-polish]

# Actuals
actuals:
  tokens: 8500
  tasks: 3
  commits: 3
commits: 3
plan_head_before: dbfc39d
plan_head_after: 6923602

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Python Playwright E2E verifier spawning vite preview with guaranteed finally-block cleanup and offline /api/v1/** routing"
    - "Inline data:image/svg+xml favicon in ui/index.html to eliminate /favicon.ico 404 console errors air-gap safe"

key-files:
  created:
    - ui/packages/shell/src/SignInModal.test.tsx
    - ui/e2e/verify_phase7_saas_shell.py
  modified:
    - ui/packages/shell/src/AppShell.test.tsx
    - ui/index.html

key-decisions:
  - "Added an inline SVG data-URI favicon in ui/index.html after Chrome DevTools MCP audit flagged /favicon.ico 404 on cold page load."

patterns-established:
  - "Air-gap Vite dist verification gate: count >= 4 .woff2 files and assert 0 external font/icon CDN URLs in dist/"

requirements-completed: [SAAS-01a, SAAS-01b, SAAS-01c, SAAS-01d]

coverage:
  - id: D1
    description: "Expanded AppShell.test.tsx (7 tests) and SignInModal.test.tsx (4 tests) passing under Vitest"
    requirement: "SAAS-01d"
    verification:
      - kind: unit
        ref: "npm --prefix ui test"
        status: pass
    human_judgment: false
  - id: D2
    description: "Air-gap production build emitting 20 .woff2 files with 0 external CDN font/icon URLs"
    requirement: "SAAS-01b"
    verification:
      - kind: e2e
        ref: "npm --prefix ui run build"
        status: pass
    human_judgment: false
  - id: D3
    description: "6-case Python Playwright E2E suite and Chrome DevTools MCP live visual audit across 1440x900, 1280x800, and 375x812"
    requirement: "SAAS-01a"
    verification:
      - kind: automated_ui
        ref: "python ui/e2e/verify_phase7_saas_shell.py"
        status: pass
    human_judgment: false

# Metrics
duration: 10min
completed: 2026-12-06
status: complete
---

# Phase 07 Plan 03: Vitest Coverage, Air-Gap Build Gate & Browser E2E Summary

**Verified the complete Phase 7 Charcoal SaaS design system, shell, `SignInModal`, and `#/login` split screen across 23 Vitest tests, an air-gapped 20-WOFF2 production bundle, 6 Playwright E2E testcases, and a live Chrome DevTools MCP visual audit.**

## Performance

- **Duration:** 10 min
- **Started:** 2026-12-06T04:25:35+05:30
- **Completed:** 2026-12-06T04:35:45+05:30
- **Tasks:** 3
- **Files modified:** 4

## Accomplishments
- Expanded `AppShell.test.tsx` (7 tests) with left-rail collapse/expand persistence, Tenant `PopoverMenu` switching, `Ctrl+K` `CommandPalette` filtering & `Enter` navigation, and `Live | Pitch Demo` persistence; created `SignInModal.test.tsx` (4 tests) covering API Token, OIDC, SAML 2.0 exchange, MNC Pitch Demo, and Sign Out (5 Vitest files / 23 tests passing).
- Authored and passed `ui/e2e/verify_phase7_saas_shell.py` across all 6 browser testcases (`1440x900`, `1280x800`, `375x812`, `CommandPalette`, `SignInModal` + `localStorage` reload persistence, air-gap network gate with 0 external requests, and `#/login` split-screen + `Enter pitch demo`).
- Completed live Chrome DevTools MCP audit on `http://127.0.0.1:4173/#/login` and `http://127.0.0.1:4173/#/metrics`, confirming Charcoal Dark (`rgb(18, 20, 23)`), Alabaster Light (`rgb(245, 246, 248)`), self-hosted `.woff2` loading (`200`), visual parity with `login-page.png` and `image.png`, and zero console errors after adding an inline SVG data-URI favicon to `ui/index.html`.

## Task Commits
1. **Task 1: Expand AppShell.test.tsx and add SignInModal.test.tsx** - `f89fbfc` (`test`)
2. **Task 2 & Task 3 Step 1: Build gate + Python Playwright E2E verifier** - `6923602` (`test`)
3. **Task 3 Step 2: Inline SVG data-URI favicon fix from Chrome DevTools MCP audit** - committed on `main` (`ui/index.html`)

## Deviations from Plan
- **Auto-fixed during Chrome DevTools MCP audit:** Added an inline `data:image/svg+xml` `<link rel="icon">` to `ui/index.html` after Chrome reported `GET /favicon.ico [404]` on cold load; re-ran `lint`, `test`, `build`, `verify_phase7_saas_shell.py`, and Chrome DevTools MCP check (`0` console errors).

## Verification
- `npm --prefix ui run lint` (`tsc --noEmit`): passed (`exit 0`).
- `npm --prefix ui test` (`vitest run`): `5` test files passed, `23` tests passed.
- `npm --prefix ui run build`: `769` modules transformed, `20` `.woff2` files in `ui/dist/assets/`, `0` external CDN font/icon URLs.
- `python ui\e2e\verify_phase7_saas_shell.py`: all `6` testcases passed (`exit 0`).
- Chrome DevTools MCP live audit (`#/login`, `#/metrics` Dark & Light): `<no console messages found>`, 8/8 local `200` requests, `overflow: false`.

## Self-Check: PASSED
- All created/modified files verified on disk and committed explicitly.
- All automated and live browser checks ran and passed after the final `ui/index.html` edit.
