---
phase: 41-saas-grade-completeness
verified: 2026-12-13T12:16:30Z
status: gaps_found
score: 9/10 must-haves verified
behavior_unverified: 0
overrides_applied: 0
gaps:
  - truth: "U20-02: UserPreferencesModal persists defaultLandingPage, theme, density, timezone, language, and notification rules to /api/v1/users/me/preferences and Redux"
    status: partial
    reason: "SaasCompletenessShell.test.tsx U20-02 fails in jsdom: store.getState().uiShell.defaultLandingPage remains '/home' instead of '/problems' after clicking 'Save preferences'."
    artifacts:
      - path: "ui/packages/shell/src/layout/SaasCompletenessShell.test.tsx"
        issue: "Test times out at line 104 waiting for defaultLandingPage to become '/problems'"
      - path: "ui/packages/shell/src/layout/UserPreferencesModal.tsx"
        issue: "Verify draftLanding state / handleSave wiring when switching tabs before saving in jsdom"
    missing:
      - "Fix UserPreferencesModal / SaasCompletenessShell.test.tsx so U20-02 passes in vitest"
---

# Phase 41: U20 SaaS-Grade Completeness Verification Report

**Phase Goal:** Deliver SaaS-grade completeness across backend RLS/API (`41-01`), shell UX (`41-02`), cross-MFE governance (`41-03`), and admin/stakeholder tooling (`41-04`) for requirements `U20-01` through `U20-10`.
**Verified:** 2026-12-13T12:16:30Z
**Status:** `gaps_found`
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (`U20-01..U20-10`)

| # | Requirement | Truth | Status | Evidence |
| --- | --- | --- | --- | --- |
| 1 | `U20-01` | In-app Notification Center with unread badge, category filters, mark-read/mark-all-read, and `/api/v1/notifications` | ✓ VERIFIED | `storage/postgres/migrations/00017_u20_saas_completeness.sql:6-22` (`user_notifications` + RLS), `api/app/routers/saas_completeness.py:5`, `ui/packages/shell/src/store/notificationsSlice.ts`, `SaasCompletenessShell.test.tsx` (`U20-01` passed) |
| 2 | `U20-02` | Unified User Preferences Modal + `defaultLandingPage` routing + `/api/v1/users/me/preferences` | ✗ FAILED (test) | `00017_u20_saas_completeness.sql:25-38`, `saas_completeness.py:6`, `UserPreferencesModal.tsx:73`; **however**, `SaasCompletenessShell.test.tsx:104` (`U20-02`) failed in vitest (`Expected: "/problems"`, `Received: "/home"` after clicking `Save preferences` in jsdom) |
| 3 | `U20-03` | Per-object Activity Feed (`ActivityFeedPanel`) wired into Host, Alert Rule, and Problem detail views backed by `GET /api/v1/activity` | ✓ VERIFIED | `saas_completeness.py:7`, `ui/packages/design-system/src/components/ActivityFeedPanel.tsx:25-32`, wired in `HostDetailView.tsx`, `AlertRuleBuilderView.tsx`, `ProblemDetailView.tsx` |
| 4 | `U20-04` | Uniform `tags` (`<= 16` tags, `<= 128` chars) and `owner_team` across resources (`TagEditorBar`) | ✓ VERIFIED | `00017_u20_saas_completeness.sql:73-79` (`alert_rules`, `incidents`), `ui/packages/design-system/src/components/TagEditorBar.tsx:21-22` (`DEFAULT_MAX_TAGS = 16`, `DEFAULT_MAX_LENGTH = 128`) |
| 5 | `U20-05` | Team-shared saved views with `visibility` (`private`/`team`/`workspace`), `shared_team_ids`, and `permission_level` (`view`/`edit`) | ✓ VERIFIED | `00017_u20_saas_completeness.sql:62-70`, `ui/packages/shell/src/api/savedViewsApi.ts`, `ui/packages/shell/src/store/savedViewsSlice.ts`, `ui/packages/mfe-logs/src/LogExplorerView.tsx` |
| 6 | `U20-06` | Multi-workspace switcher with `X-Tenant-ID` header propagation and `/api/v1/workspaces` | ✓ VERIFIED | `saas_completeness.py:8`, `ui/packages/shell/src/api/client.ts`, `SaasCompletenessShell.test.tsx:114` (`U20-06` passed) |
| 7 | `U20-07` | Sanitized read-only `/status` page (`StatusPageView`) backed by `GET /api/v1/status-page` | ✓ VERIFIED | `saas_completeness.py:9`, `ui/packages/mfe-service-health/src/StatusPageView.tsx:45-73`, wired in `ui/packages/shell/src/router/AppRouter.tsx` |
| 8 | `U20-08` | Bulk config export/import with dry-run diff preview, 2 MiB cap, SSRF validation, and secret redaction | ✓ VERIFIED | `saas_completeness.py:10,38` (`MAX_CONFIG_IMPORT_BYTES = 2 * 1024 * 1024`), `ui/packages/mfe-admin/src/AdminCompletenessU20.test.tsx:31-60` (passed) |
| 9 | `U20-09` | Air-gapped invite delivery status (`email_delivery_status`) and shareable invite URL copy | ✓ VERIFIED | `ui/packages/mfe-admin/src/sections/UsersAccessSection.tsx`, `AdminCompletenessU20.test.tsx` (passed) |
| 10 | `U20-10` | Tenant usage & quota meters (`GET /api/v1/admin/usage`) with accessible progressbars and threshold badges | ✓ VERIFIED | `ui/packages/mfe-admin/src/sections/SettingsLicenseSection.tsx`, `AdminCompletenessU20.test.tsx:31-46` (passed) |

**Score:** 9/10 requirements verified (`U20-02` has a failing vitest assertion in `SaasCompletenessShell.test.tsx`).

### Verification Command Results

| Check | Command | Result |
| --- | --- | --- |
| Backend U20 pytest | `api\.venv\Scripts\python.exe -m pytest api\tests\test_saas_completeness_u20.py -q` | **PASSED** — `6 passed, 2 warnings in 3.04s` (exit code 0) |
| UI lint | `npm --prefix ui run lint` | **PASSED** — `tsc --noEmit` + `lint-i18n-content.mjs` passed (exit code 0) |
| UI build | `npm --prefix ui run build` | **PASSED** — `tsc -b && vite build` built 1418 modules in 11.70s (exit code 0) |
| UI vitest suite | `npm --prefix ui test -- --run --maxWorkers=4` | **FAILED** — `Test Files 2 failed \| 35 passed (37)`, `Tests 2 failed \| 256 passed (258)` (exit code 1) |

#### UI Vitest Failures Observed
1. `packages/shell/src/layout/SaasCompletenessShell.test.tsx` (`U20-02`):
   - `Expected: "/problems"`, `Received: "/home"` at `SaasCompletenessShell.test.tsx:104` after clicking `Save preferences` in jsdom.
2. `packages/mfe-incidents/src/ProblemDetailView.test.tsx`:
   - `renders all 7 required sections and evidence-gated Plain-English summary in demo mode` failed (125ms) with `Error: Not implemented: navigation (except hash changes)` in jsdom and `act(...)` warnings from `ActivityFeedPanel`.

---

_Verified: 2026-12-13T12:16:30Z_
_Verifier: the agent (gsd-verifier)_
