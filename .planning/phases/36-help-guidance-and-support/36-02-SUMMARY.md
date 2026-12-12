---
phase: 36-help-guidance-and-support
plan: 02
subsystem: ui-shell
tags: [help-center, offline-docs, changelog, support-bundle, workspace-status, vitest]
dependency_graph:
  requires:
    - 36-01 (GET /api/v1/workspace-status)
  provides:
    - Offline 10-topic Help Center (U15-01)
    - Versioned What's New / Changelog (U15-05)
    - Local-first Feedback & role-aware Support Bundle UI (U15-06)
    - Workspace System Status UI at /help/status and /status (U15-07)
  affects:
    - ui/packages/shell/src/data/helpDocs.ts
    - ui/packages/shell/src/layout/HelpPage.tsx
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/__tests__/HelpPage.test.tsx
tech_stack:
  added: []
  patterns:
    - Typed offline documentation data module with zero dangerouslySetInnerHTML and zero external http(s):// URLs
    - LocalStorage per-tenant feedback persistence + Blob JSON export
    - Role-aware diagnostics bundle download (POST /api/v1/admin/diagnostics/bundle for admin)
    - Authenticated workspace status polling (GET /api/v1/workspace-status) with ErrorPanel fallback
key_files:
  created:
    - ui/packages/shell/src/data/helpDocs.ts
  modified:
    - ui/packages/shell/src/layout/HelpPage.tsx
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/__tests__/HelpPage.test.tsx
decisions:
  - Kept all Help/Changelog/Support/Status tabs inside HelpPage (/help/* and /status alias) rather than primary NAV_ITEMS so viewer primary nav stays <= 9 links.
  - Used distinct relatedLabel strings on HELP_GUIDE_SECTIONS so existing quick-start link uniqueness assertions in HelpPage.test.tsx remain intact.
metrics:
  tasks: 3
  commits: 2
  status: complete
  completed: 2026-12-13
---

# Phase 36 Plan 02: Offline Help Center, Changelog, Support & Workspace Status Summary

**Built the 100% offline 10-topic Help Center, What's New Changelog, local-first Feedback & role-aware Support Bundle UI, and Workspace System Status page in `@hummingbird/shell`.**

## What Was Built

1. **Offline Documentation & Changelog Data (`ui/packages/shell/src/data/helpDocs.ts`):**
   - `APP_VERSION = '0.2.0'` matching `ui/package.json`.
   - `HELP_GUIDE_SECTIONS` covering all 10 required `U15-01` topics (`getting-started`, `add-servers`, `alerts`, `problems`, `integrations`, `admin`, `security-and-data`, `glossary`, `faq`, `scope`), `HELP_FAQ_ITEMS`, and `HELP_TOPIC_TO_SECTION` mapping all 12 `HelpTopicId` views to guide slugs.
   - `CHANGELOG_RELEASES` for `0.2.0`, `v2.2`, `v2.1`, and `v1.0` (`U15-05`).
   - Verified zero `http://` or `https://` URLs and zero `dangerouslySetInnerHTML`.

2. **Unified Help Center UI (`ui/packages/shell/src/layout/HelpPage.tsx`, `AppRouter.tsx`, `en.json`):**
   - Added `/help/changelog`, `/help/support`, `/help/status`, and `/status` routes in `AppRouter.tsx` (all imports from `'react-router'`).
   - Added `v0.2.0` badge and 6 tabs (`Glossary`, `Scope`, `Guides`, `What's New`, `Feedback & Support`, `System Status`).
   - Added full-text documentation search across all 10 topics + FAQ and `?section=<slug>` deep-linking via `useSearchParams()`.
   - Added local-first Feedback form (`localStorage` key `hummingbird.feedback.<tenantId>`, capped at 50 entries, JSON download), Version & Workspace Context card, and role-aware `POST /api/v1/admin/diagnostics/bundle` download (`U15-06`).
   - Added Workspace System Status tab fetching `GET /api/v1/workspace-status` with `StatusPill` (`ok` / `warn` / `crit`), `ErrorPanel` retry on failure, and honest sign-in / Live-mode prompt when unauthenticated (`U15-07`).

3. **Tests (`ui/packages/shell/src/__tests__/HelpPage.test.tsx`):**
   - Preserved all 4 existing Glossary/Scope/Guides tests unchanged.
   - Added 5 new tests covering all 10 offline topics, search, `?section=alerts` deep-link, zero external URLs, Changelog, local feedback + JSON export + admin support bundle gating, and Workspace Status + ErrorPanel + unauthenticated prompt.

## Commits

- `8eb655b`: `feat(36-02): add offline 10-topic Help Center, Changelog, Support, and System Status`
- `03cb263`: `test(36-02): add Vitest coverage for Help Center, Changelog, Support, and Status`

## Deviations from Plan

- `ui/packages/shell/tsconfig.json` does not exist in this workspace; TypeScript checking was run via `npm --prefix ui run lint` (`tsc --noEmit` against `ui/tsconfig.json`) and `npm --prefix ui run build` (`tsc -b && vite build`).
- Vitest was invoked from inside `ui/` (`Push-Location ui; npx vitest run ...`) so Vite's StyleX plugin config in `ui/vite.config.ts` applies during test transformation.

## Verification Output

- `npm --prefix ui run lint` (`tsc --noEmit`): exited `0`.
- `npx vitest run packages/shell/src/__tests__/HelpPage.test.tsx packages/shell/src/__tests__/NavigationAndI18n.test.tsx` (from `ui/`):
  - `packages/shell/src/__tests__/HelpPage.test.tsx`: `9 passed (9)`
  - `packages/shell/src/__tests__/NavigationAndI18n.test.tsx`: `9 passed (9)`
  - Total: `Test Files 2 passed (2)`, `Tests 18 passed (18)`.
- `npm --prefix ui run build` (`tsc -b && vite build`): `1397 modules transformed`, `built in 7.02s`.

## Self-Check: PASSED
