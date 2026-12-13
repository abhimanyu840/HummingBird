# Phase 39: Quality, Testing and Measurement (U18) - Research

**Researched:** 2026-12-13
**Domain:** Frontend E2E Testing (Playwright), Visual Regression, Error-Path Resilience, Performance Budgets, Content QA, Air-Gap Verification, Local Analytics, and Offline Component Gallery
**Confidence:** HIGH

## Summary

Phase 39 (`U18-01` through `U18-10`) closes the quality, testing, and measurement gates for the Hummingbird UI (`ui/`) before Phase 40 (Demo Mode) and v2.3 Pilot-Ready sign-off. The repository already has a strong Playwright and Vitest foundation: `21` `e2e/*.spec.ts` files, `32` visual baseline snapshots in `e2e/visual.spec.ts-snapshots/`, `e2e/truth.spec.ts` (268 lines), `e2e/a11y.spec.ts` (already wired into `.github/workflows/ci.yml:223-227`), and `33` Vitest test files (`239` passing, `5` pre-existing failures in `ui/packages/shell/src/SignInModal.test.tsx:171,188`).

However, several `U18` acceptance criteria have specific gaps:
1. `e2e/truth.spec.ts` is not yet wired into `.github/workflows/ci.yml` (`U18-02`).
2. `e2e/visual.spec.ts` only captures `dark` and `light` themes in an empty-API state (`EMPTY_API_PAYLOAD`), missing `loading`, `error`, and `populated` states (`U18-03`).
3. No dedicated `e2e/error-paths.spec.ts` exists to systematically mock `401/403/404/500` and timeouts across data calls and assert `ErrorPanel`, zero raw stack traces, and no green "Live" indicator during errors (`U18-04`).
4. No `e2e/performance.spec.ts` or `e2e/airgap.spec.ts` exists to enforce 10k-row `DataTable` virtualization, 5k-node topology usability, bundle-size budgets (`vendor-babylon` lazy chunking), or zero external network requests (`U18-05`, `U18-09`).
5. No Content QA lint script exists for `ui/packages/shell/src/i18n/en.json` (`47,535` bytes) (`U18-07`), no usability test script (`U18-06`), no local-only privacy-safe usage analytics (`U18-08`), and no Storybook/component gallery (`U18-10` — must be built with zero new npm packages per `AGENTS.md` package-approval rule).

**Primary recommendation:** Execute Phase 39 in 3 parallelizable waves: (1) fix `SignInModal.test.tsx` + wire `e2e/truth.spec.ts` in CI + add `e2e/journeys.spec.ts` + `e2e/error-paths.spec.ts`; (2) expand `e2e/visual.spec.ts` states + add `e2e/performance.spec.ts` + `e2e/airgap.spec.ts` + Content QA i18n lint script; (3) add local-only usage analytics (`U18-08`), usability test script (`U18-06`), and an offline `#/stories` Component Gallery (`U18-10`) covering all `26` design-system primitives.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U18-01 | Playwright E2E for 6 core journeys (first login->server online, alert rule from template, problem RCA->ack, connect tool, invite user/role limits, wallboard open/exit) | Existing `e2e/onboarding.spec.ts`, `e2e/alerts-u8.spec.ts`, `e2e/problems-u9.spec.ts`, `e2e/admin-u12.spec.ts` cover pieces; add unified `e2e/journeys.spec.ts` covering all 6 end-to-end |
| U18-02 | Truth tests (`U0-13`) run in CI on every PR | `e2e/truth.spec.ts` exists (`268` lines); add `npx playwright test ../e2e/truth.spec.ts` to `.github/workflows/ci.yml:227` |
| U18-03 | Visual regression: dark/light, empty/loading/error/populated states | `e2e/visual.spec.ts:56-88` covers `15` routes x `2` themes (`30` + `2` login F-31 = `32` snapshots) in empty state only; extend with `loading`, `error`, `populated` states |
| U18-04 | Error-path tests: mock 401/403/404/500/timeouts, verify `ErrorPanel`, no raw codes, no green "Live" during errors | New `e2e/error-paths.spec.ts` using `page.route('**/api/v1/**', ...)` |
| U18-05 | Performance: Web Vitals budgets, 10k+ row virtualized table, 5k-node topology, bundle size budget with lazy 3D | `DataTable.tsx:30,441` already uses `@tanstack/react-virtual`; `ui/vite.config.ts:52-61` splits `vendor-babylon`, `vendor-echarts`, `vendor-cytoscape`; add `e2e/performance.spec.ts` + build budget check |
| U18-06 | Usability test script: 5 users, 6 tasks, time & error recording, 5/6 unaided target | Deliverable markdown script in `docs/usability-test-script.md` (or `ai-workspace/testing/usability-test-script.md`) |
| U18-07 | Content QA: spell-check, glossary compliance, no banned jargon in `en.json` | Node script `ui/scripts/lint-i18n-content.mjs` checking `ui/packages/shell/src/i18n/en.json` (`47,535` bytes) wired into `npm run lint` |
| U18-08 | Privacy-safe usage analytics (optional, local only, admin view & disable) | Local `localStorage` / Redux slice counter with zero external calls, exposed in `mfe-admin` with toggle + reset |
| U18-09 | Air-gap UI test: zero external requests (fonts, scripts, images) | New `e2e/airgap.spec.ts` intercepting all `page.on('request', ...)` and failing on any non-`127.0.0.1`/`localhost` URL |
| U18-10 | Unit/story coverage: offline build for all shared components with all states | Zero-dependency `#/stories` (or `/stories`) offline Component Gallery in `ui/` rendering all `26` primitives in `ui/packages/design-system/src/primitives/` across all states |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| E2E Journeys, Truth, Visual, Error-Path, Air-Gap, Perf | `e2e/*.spec.ts` (Playwright) | `.github/workflows/ci.yml` | Browser-level verification against built/dev Vite app with mocked `/api/v1/**` |
| Content QA (i18n jargon/glossary lint) | `ui/scripts/` (Node ESM) | `ui/package.json` (`lint`) | Static check on `en.json` before build/PR |
| Privacy-safe Usage Analytics | `ui/packages/shell` (Redux/localStorage) | `ui/packages/mfe-admin` | Client-only feature counter; zero backend/external egress |
| Offline Component Gallery (`U18-10`) | `ui/packages/design-system` + `shell` | `e2e/` / `vitest` | Renders all `26` primitives offline without adding Storybook npm deps |
| Usability Test Script (`U18-06`) | `docs/` (Markdown) | — | Human-facilitated 5-user, 6-task protocol |

## Standard Stack

All tools are already installed in `ui/package.json` (`[VERIFIED: ui/package.json:9-46]`):

| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@playwright/test` | `^1.65.2` | E2E, visual, error-path, air-gap, perf tests | Already configured in `ui/playwright.config.ts` |
| `@axe-core/playwright` | `^4.14.1` | Accessibility gate in `e2e/a11y.spec.ts` | Already wired in `.github/workflows/ci.yml:227` |
| `vitest` | `^5.1.2` | Unit & component tests (`jsdom`) | `33` test files, `npm test` in `ui/package.json:13` |
| `@testing-library/react` | `^16.3.0` | Component DOM testing | Used across `ui/packages/**/*.test.tsx` |
| `@tanstack/react-virtual` | `^3.14.32` | 10k+ row table virtualization | Used in `DataTable.tsx:30,441` |
| `vite` | `^8.4.1` | Bundler with `manualChunks` | Configured in `ui/vite.config.ts:52-61` |

**Constraint:** Per `AGENTS.md`, **never install npm dependencies without explicit approval**. Do not install `@storybook/*` or `lighthouse` via npm; use Playwright's built-in Performance/Navigation Timing APIs + Vite bundle size checks for `U18-05`, and a built-in offline Component Gallery route for `U18-10`.

## Codebase Inventory & Gap Analysis

### 1. Existing `e2e/` Suite (`21` spec files, `32` snapshots)
- `e2e/truth.spec.ts` (`268` lines): Tests `U0-13` truth parity across Home, Servers & Devices, Problems, Alert Rules, and Sidebar badges. **Gap:** Not in `.github/workflows/ci.yml:223-227`.
- `e2e/visual.spec.ts` (`132` lines): Tests `15` routes x `2` themes (`dark`, `light`) + `2` LoginPage F-31 viewport checks = `32` snapshots in `e2e/visual.spec.ts-snapshots/`. **Gap:** Only tests `EMPTY_API_PAYLOAD` (`e2e/visual.spec.ts:21-53`); missing `loading`, `error`, and `populated` states (`U18-03`).
- `e2e/a11y.spec.ts`: Already wired in `.github/workflows/ci.yml:227`.
- **Missing specs:** `e2e/journeys.spec.ts` (unified 6 core journeys for `U18-01`), `e2e/error-paths.spec.ts` (`U18-04`), `e2e/performance.spec.ts` (`U18-05`), `e2e/airgap.spec.ts` (`U18-09`).

### 2. Vitest Unit Suite (`33` files, `244` tests)
- Running `npm test -- --run` in `ui/` yields: `Test Files 1 failed | 32 passed (33)`, `Tests 5 failed | 239 passed (244)`.
- All `5` failures are in `ui/packages/shell/src/SignInModal.test.tsx:171,188` (`fireEvent.click(screen.getAllByRole('button', { name: /Workspace a…`)` — button selector no longer matches rendered DOM). Fixing this restores 100% green Vitest.

### 3. Design System Primitives (`26` components)
- `ui/packages/design-system/src/primitives/` contains `26` `.tsx` component files (excluding `.test.tsx`).
- An offline Component Gallery route (e.g. `#/stories` or `/stories` gated/accessible in dev & test builds) can render all `26` primitives with interactive state toggles (`default`, `loading`, `empty`, `error`, `disabled`, `dark/light`) with zero new dependencies (`U18-10`).

### 4. Performance & Bundle Chunking
- `ui/packages/design-system/src/primitives/DataTable.tsx:30,441` already uses `useVirtualizer` from `@tanstack/react-virtual`.
- `ui/vite.config.ts:52-61` splits `vendor-babylon`, `vendor-echarts`, `vendor-cytoscape`, `vendor-tanstack`, `vendor-react`.
- `e2e/performance.spec.ts` should verify: (a) 10,000-row `DataTable` renders `< 100` DOM `<tr>` nodes (virtualized) and scrolls smoothly; (b) 5,000-node topology payload renders without page crash/freeze; (c) initial route load does not fetch `vendor-babylon` until 3D mode is activated.

## Common Pitfalls & Guardrails

1. **No new npm packages (`AGENTS.md`):** Installing `@storybook/*` or `lighthouse` without approval violates `AGENTS.md`. Use native Playwright APIs (`page.evaluate(() => performance.getEntriesByType('navigation'))`, `page.on('request')`) and a zero-dependency React Component Gallery.
2. **CI Playwright environment:** `.github/workflows/ci.yml:226` runs `npx playwright install chromium --with-deps`. Any new CI E2E spec must use `page.route('**/api/v1/**', ...)` mocks (no live backend required in the `ui` job).
3. **Visual snapshot OS variance:** Snapshots in `e2e/visual.spec.ts-snapshots/` are `*-win32.png`. Linux CI (`ubuntu-latest`) will differ on font rendering unless `visual.spec.ts` is run locally or with `maxDiffPixelRatio` / OS-agnostic assertions for state-transition checks.
4. **Zero external egress (`U18-08` & `U18-09`):** Local usage analytics must never call `fetch`/`navigator.sendBeacon` to any external host; `e2e/airgap.spec.ts` must fail on any request whose hostname is not `localhost` or `127.0.0.1` (and not `data:`/`blob:`).

## Suggested Wave / Plan Breakdown

- **Plan 39-01 (Vitest Fix + CI Truth Gate + Core Journeys):**
  - Fix 5 failing tests in `ui/packages/shell/src/SignInModal.test.tsx`.
  - Wire `e2e/truth.spec.ts` into `.github/workflows/ci.yml` (`U18-02`).
  - Add `e2e/journeys.spec.ts` covering all 6 core user journeys (`U18-01`).
- **Plan 39-02 (Error-Paths, Visual States, Performance & Air-Gap):**
  - Add `e2e/error-paths.spec.ts` (`401/403/404/500`/timeout -> `ErrorPanel`, no raw codes, no green "Live") (`U18-04`).
  - Extend `e2e/visual.spec.ts` with `loading`, `error`, and `populated` state checks (`U18-03`).
  - Add `e2e/performance.spec.ts` (10k-row virtualized table, 5k-node topology, lazy `vendor-babylon` check) (`U18-05`).
  - Add `e2e/airgap.spec.ts` (zero external requests) (`U18-09`).
- **Plan 39-03 (Content QA, Local Analytics, Usability Script & Offline Component Gallery):**
  - Add `ui/scripts/lint-i18n-content.mjs` for `en.json` banned-jargon/glossary/spell-check (`U18-07`).
  - Add privacy-safe local-only usage analytics slice + `mfe-admin` viewer/toggle (`U18-08`).
  - Write `docs/usability-test-script.md` (5 users, 6 tasks, timing/error sheet) (`U18-06`).
  - Add offline `#/stories` Component Gallery covering all `26` design-system primitives (`U18-10`).

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified directly in `ui/package.json` and `ui/vite.config.ts`.
- Architecture & gaps: HIGH — verified via `e2e/` listing, `.github/workflows/ci.yml`, and `npm test` run.
- Pitfalls: HIGH — grounded in `AGENTS.md` rules and observed `SignInModal.test.tsx` output.

**Research date:** 2026-12-13
**Valid until:** 2027-01-12
