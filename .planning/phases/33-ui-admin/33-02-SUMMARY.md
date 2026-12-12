---
phase: 33
plan: 02
subsystem: ui-admin
tags: [shell, mfe-admin, redux, stylex, i18n, u12]
requires: []
provides:
  - "White-label settings and dynamic tenant list state in @hummingbird/shell"
  - "Plain-language admin i18n keys for U12-01..U12-13 in en.json"
  - "Typed adminApi.ts wrappers for all U12-01..U12-13 endpoints"
  - "Expanded adminSlice.ts state and admin.stylex.ts layout primitives"
affects:
  - ui/packages/shell/src/store/uiShellSlice.ts
  - ui/packages/shell/src/i18n/en.json
  - ui/packages/mfe-admin/src/adminApi.ts
  - ui/packages/mfe-admin/src/adminSlice.ts
  - ui/packages/mfe-admin/src/admin.stylex.ts
tech-stack:
  added: []
  patterns:
    - "Air-gap brandLogoDataUri sanitization rejecting external http(s)://, //, javascript:, and data:image/svg+xml"
    - "Backwards-compatible AdminTab union keeping 'resolution' and 'sso' alongside new 4-route sections"
    - "Copy-once API token metadata isolation (never persisting raw token secrets in Redux)"
key-files:
  created: []
  modified:
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/mfe-admin/src/adminApi.ts
    - ui/packages/mfe-admin/src/adminSlice.ts
    - ui/packages/mfe-admin/src/admin.stylex.ts
decisions:
  - "Kept 'resolution' and 'sso' in AdminTab and initialState.activeTab='resolution' so existing AdminView.tsx and AdminView.test.tsx continue to pass in Wave 1 before Wave 2 UI re-routing."
  - "exportAuditLogs uses native fetch with response.text() rather than apiFetch (which expects JSON) so CSV exports work cleanly."
metrics:
  duration: "~5m"
  completed: "2026-12-07"
status: complete
actuals:
  tasks: 3
  commits: 3
  plan_head_before: "4bba00f"
  plan_head_after: "5c99d05"
---

# Phase 33 Plan 02: Shell White-Labeling, Admin API Client, Redux Slice & StyleX Summary

Extended `@hummingbird/shell` and `@hummingbird/mfe-admin` with white-labeling state, plain-language U12 i18n keys, typed API clients for all 13 `U12` capabilities, expanded Redux state, and StyleX layout primitives.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Extend `uiShellSlice.ts` for white-label settings & tenants and add U12 i18n keys in `en.json` `[HUMAN REVIEW]` | `76c46ce` | `ui/packages/shell/src/store/uiShellSlice.ts`, `ui/packages/shell/src/i18n/en.json` |
| 2 | Expand `adminApi.ts` with typed U12-01..U12-13 API clients and fix audit log parsing | `53af0f4` | `ui/packages/mfe-admin/src/adminApi.ts` |
| 3 | Expand `adminSlice.ts` and `admin.stylex.ts` for 4-route Admin console and U12 layouts | `5c99d05` | `ui/packages/mfe-admin/src/adminSlice.ts`, `ui/packages/mfe-admin/src/admin.stylex.ts` |

## `[HUMAN REVIEW]` Notes

- **Air-gap & SSRF logo validation (`uiShellSlice.ts` — `T-33-05`):** `sanitizeBrandLogoDataUri` rejects `http://`, `https://`, `//`, `javascript:`, `data:image/svg+xml`, and payloads > 128 KiB, allowing only `data:image/(png|webp|jpeg|jpg|gif);base64,...` or local `/...` asset paths. Applied both in `setWhiteLabelSettings` and when loading persisted settings from `localStorage`.
- **Token secrecy (`adminSlice.ts` — `T-33-06`):** `adminSlice.apiTokens` stores `ApiTokenMetadata` (`id`, `name`, `prefix`, `role`, `scopes`, `token_kind`, `expires_at`, `last_used_at`, `revoked_at`, `created_at`) only; raw copy-once token strings from `createApiToken` are never stored in Redux or `localStorage`.

## Verification Results

- `npm --prefix ui run lint` (`tsc --noEmit`): **PASSED** (exit code 0)
- `npm --prefix ui run build` (`tsc -b && vite build`): **PASSED** (exit code 0, `✓ 1367 modules transformed.`, `✓ built in 9.95s`)
- `npm --prefix ui test -- packages/mfe-admin/src/AdminView.test.tsx`: **PASSED** (4/4 tests passed)

## Deviations from Plan

None - plan executed as written.

## Self-Check: PASSED

- All 5 target files exist and were committed atomically (`76c46ce`, `53af0f4`, `5c99d05`).
- No files outside `33-02-PLAN.md` scope were modified.
