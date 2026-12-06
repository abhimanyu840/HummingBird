---
phase: 22-ui-product-story-navigation-language
plan: 01
subsystem: ui
tags: [design-system, shell, i18n, brand-config, help-page, auth]
requires: []
provides:
  - PageHeader primitive in @hummingbird/design-system
  - TechnicalDetails expandable disclosure primitive in @hummingbird/design-system
  - Icon names help, bell, dashboard, report, info in @hummingbird/design-system
  - BRAND_CONFIG token in @hummingbird/shell
  - Centralized en.json dictionary and t()/useI18n() helpers in @hummingbird/shell
  - authSlice initialState.role aligned to 'admin' for DEFAULT_DEV_TOKEN
  - HelpPage with Glossary, Scope, and Guides tabs in @hummingbird/shell
affects:
  - 22-02
  - 22-03
  - 22-04
tech-stack:
  added: []
  patterns:
    - StyleX token-styled primitives (PageHeader, TechnicalDetails)
    - Lightweight static JSON i18n dictionary with dot-path lookup and {{var}} interpolation (no external i18n library, plain React text nodes)
    - Centralized BRAND_CONFIG token for product name, tagline, and offline SVG favicon data URI
key-files:
  created:
    - ui/packages/design-system/src/primitives/PageHeader.tsx
    - ui/packages/design-system/src/primitives/TechnicalDetails.tsx
    - ui/packages/shell/src/config/brand.ts
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/i18n/index.ts
    - ui/packages/shell/src/layout/HelpPage.tsx
    - ui/packages/shell/src/__tests__/i18n.test.ts
    - ui/packages/shell/src/__tests__/HelpPage.test.tsx
  modified:
    - ui/packages/design-system/src/primitives/Icon.tsx
    - ui/packages/design-system/src/index.ts
    - ui/packages/design-system/src/__tests__/Primitives.test.tsx
    - ui/packages/shell/src/store/authSlice.ts
    - ui/packages/shell/src/index.ts
decisions:
  - Exported BRAND_CONFIG, t, useI18n, enDictionary, and HelpPage from ui/packages/shell/src/index.ts so Wave 2 MFE packages can import them from @hummingbird/shell.
  - Added dedicated ui/packages/shell/src/__tests__/HelpPage.test.tsx alongside i18n.test.ts to cover HelpPage Scope, Glossary live filtering, and Guides tab navigation.
metrics:
  tasks: 3
  commits: 0
  completed_date: "2026-12-06"
status: complete
---

# Phase 22 Plan 01: Shared UI Foundation, Copy Dictionary, and Help Page Summary

**Built the Wave 1 foundation for Phase 22: `PageHeader` and `TechnicalDetails` primitives in `@hummingbird/design-system`, `BRAND_CONFIG` + `en.json`/`t()`/`useI18n()` + `authSlice` admin default alignment + `HelpPage` (`Glossary`, `Scope`, `Guides`) in `@hummingbird/shell`.**

## Tasks Completed

1. **Task 1: Add `PageHeader`, `TechnicalDetails`, and new icons to `@hummingbird/design-system`**
   - Extended `IconName` and `renderIconPath` in `ui/packages/design-system/src/primitives/Icon.tsx` with inline SVGs for `help`, `bell`, `dashboard`, `report`, and `info`.
   - Created `ui/packages/design-system/src/primitives/PageHeader.tsx` (`h2` title, one-line description, `secondaryControls`, `primaryAction`, and optional `Help` link or button).
   - Created `ui/packages/design-system/src/primitives/TechnicalDetails.tsx` (collapsed by default behind `Show technical details` with `aria-expanded` toggle and `role="region"` content).
   - Re-exported `PageHeader`, `PageHeaderProps`, `TechnicalDetails`, and `TechnicalDetailsProps` from `ui/packages/design-system/src/index.ts`.
   - Added unit tests in `ui/packages/design-system/src/__tests__/Primitives.test.tsx`.

2. **Task 2: Create `BRAND_CONFIG`, centralized `en.json` + `t()`/`useI18n()`, and align `authSlice` default role**
   - Created `ui/packages/shell/src/config/brand.ts` exporting `BRAND_CONFIG` (`name`, `tagline`, and offline SVG `faviconDataUri` from `ui/index.html`).
   - Created `ui/packages/shell/src/i18n/en.json` with `title.format`, `nav.*`, `pages.*`, `header.*`, `common.*`, `scope.*` (3 promises + 4 non-goals), `glossary.terms` (10 terms), and `help.*`.
   - Created `ui/packages/shell/src/i18n/index.ts` exporting `t(key, vars?)`, `useI18n()`, and `enDictionary` with plain string interpolation.
   - Updated `ui/packages/shell/src/store/authSlice.ts` line 21 so `initialState.role` defaults to `'admin'` for `DEFAULT_DEV_TOKEN`, while `signOut` resets `role` to `'viewer'`.
   - Added unit tests in `ui/packages/shell/src/__tests__/i18n.test.ts`.

3. **Task 3: Create `HelpPage.tsx` (`Glossary`, `Scope`, `Guides`) in `@hummingbird/shell`**
   - Created `ui/packages/shell/src/layout/HelpPage.tsx` using `PageHeader`, `Card`, `Input`, `Button`, `Badge`, `BRAND_CONFIG`, and `useI18n()`, synced with `/help/glossary`, `/help/scope`, and `/help/guides` routes.
   - Re-exported `HelpPage`, `BRAND_CONFIG`, `t`, `useI18n`, and `enDictionary` from `ui/packages/shell/src/index.ts`.
   - Added unit tests in `ui/packages/shell/src/__tests__/HelpPage.test.tsx`.

## Verification Results

Ran in `ui/`:
- `npm run lint` (`tsc --noEmit`): **PASSED** (exit code 0)
- `npx vitest run packages/design-system/src/__tests__/Primitives.test.tsx`: **PASSED** (1 file, 9/9 tests passed)
- `npm test -- packages/shell` (`vitest run packages/shell`): **PASSED** (6 test files, 32/32 tests passed, including `i18n.test.ts` 4/4 and `HelpPage.test.tsx` 3/3)

## Deviations from Plan

- **Added `HelpPage.test.tsx` and `@hummingbird/shell` re-exports:** Exported `HelpPage`, `BRAND_CONFIG`, `t`, `useI18n`, and `enDictionary` from `ui/packages/shell/src/index.ts` (matching `22-CONTEXT.md` U1-03) and added `ui/packages/shell/src/__tests__/HelpPage.test.tsx` to cover Task 3 behaviors directly.
- **No git commit run:** Per orchestrator instructions, changes are left unstaged/uncommitted for Wave 1 commit by the orchestrator.

## Self-Check: PASSED

- All 13 created/modified files verified on disk via `git status --short`.
- `npm run lint`, `Primitives.test.tsx` (9/9), and `packages/shell` (32/32) all ran after the final edit and passed.
