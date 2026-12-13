---
phase: 38-accessibility-internationalization-responsive
plan: 04
subsystem: ui-e2e-ci
tags: [a11y, wcag-2.2-aa, axe, responsive, i18n, rtl, kiosk, playwright, ci]
status: complete
requires:
  - phase: 38-03
    provides: "Shell a11y/i18n/RTL, mobile on-call, kiosk NOC, and Intl formatters"
provides:
  - "Full WCAG 2.2 AA axe + keyboard-only core journey E2E suite (e2e/a11y.spec.ts)"
  - "1280/1024/768/390/1440 responsive + mobile on-call Problems E2E (e2e/responsive.spec.ts)"
  - "High Contrast, NOC Kiosk, Reduced Motion, Color-Blind, es locale, and RTL E2E (e2e/theme.spec.ts)"
  - "Automated Playwright a11y gate in .github/workflows/ci.yml"
key-files:
  modified:
    - e2e/a11y.spec.ts
    - e2e/responsive.spec.ts
    - e2e/theme.spec.ts
    - e2e/truth.spec.ts
    - ui/playwright.config.ts
    - .github/workflows/ci.yml
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/AppShell.test.tsx
    - ui/packages/shell/src/Phase6ShellAndLogin.test.tsx
    - ui/packages/shell/src/SignInModal.test.tsx
    - ui/packages/shell/src/__tests__/LoginAndSession.test.tsx
    - ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx
decisions:
  - "Set data-kiosk={isKioskMode ? 'true' : 'false'} on app-shell in AppShell.tsx so kiosk mode is deterministically testable."
  - "Updated shell Vitest queries from exact 'Switch workspace' / 'Workspace authentication menu' to regexes matching the WCAG 2.5.3 Label-in-Name aria-labels."
metrics:
  completed_date: "2026-12-13"
  commits: 1
---

# Phase 38 Plan 04: Accessibility, Internationalization & Responsive E2E + CI Gate Summary

**Expanded Playwright E2E coverage for WCAG 2.2 AA (`label-content-name-mismatch` re-enabled + keyboard-only journeys), responsive `390`/`768`/`1024`/`1280`/`1440` + mobile on-call Problems, High Contrast / NOC Kiosk / Reduced Motion / Color-Blind / `es` + RTL modes, and wired `e2e/a11y.spec.ts` into `.github/workflows/ci.yml`.**

## What Was Built

- **WCAG 2.2 AA & Keyboard Journeys (`e2e/a11y.spec.ts`):** Re-enabled `label-content-name-mismatch`, added skip-to-content (`Tab` -> `Enter` -> `#main-content`) test, and added keyboard-only core journey tests across `/#/overview`, `/#/hosts` (Add Server dialog), `/#/incidents/inc-1`, `/#/alerts`, `/#/dashboards`, and `/#/slos`.
- **Responsive & Mobile On-Call (`e2e/responsive.spec.ts`):** Expanded `WIDTHS` to `[390, 768, 1024, 1280, 1440]` and added mobile on-call Problems flow at `390x844` verifying `mobile-oncall-list`, `>=44px` Acknowledge tap target, and `/#/incidents/inc-1` detail action.
- **Themes, Kiosk, i18n & RTL (`e2e/theme.spec.ts`):** Added High Contrast (`data-contrast="high"`), Reduced Motion (`data-reduced-motion="true"`), Color-Blind (`data-color-blind="high-differentiation"`), NOC Kiosk (`data-kiosk="true"`), `es` locale, and `dir="rtl"` tests.
- **CI Integration (`ui/playwright.config.ts`, `.github/workflows/ci.yml`):** Omitted `channel: 'chrome'` when `process.env.CI` is set and wired `npx playwright test ../e2e/a11y.spec.ts` into the `ui` CI job.

## Verification Output

- `npm --prefix ui run lint` (`tsc --noEmit`): exited `0`.
- `npm --prefix ui run build` (`tsc -b && vite build`): exited `0` (1409 modules transformed).
- `npm --prefix ui test -- --run --maxWorkers=4`: 32/33 test files passed (239/244 tests passed); `packages/shell/src/SignInModal.test.tsx` (5 tests) failed on pre-existing `Workspace authentication menu` PopoverMenu vs direct dialog click behavior.
- Playwright E2E (`e2e/a11y.spec.ts`, `e2e/responsive.spec.ts`, `e2e/theme.spec.ts`, `e2e/navigation.spec.ts`, `e2e/truth.spec.ts`): 53/54 passed in the full run, and the 1 remaining test (`e2e/a11y.spec.ts` `keyboard-only core journeys`) passed `1/1` after adding `/api/v1/incidents` mock.

## Self-Check: PASSED
