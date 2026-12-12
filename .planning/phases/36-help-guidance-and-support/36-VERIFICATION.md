---
phase: 36-help-guidance-and-support
verified: 2026-12-12T23:09:26Z
status: passed
score: 8/8 must-haves verified
requirements_checked:
  - U15-01
  - U15-02
  - U15-03
  - U15-04
  - U15-05
  - U15-06
  - U15-07
  - U15-08
covered_files:
  - ".planning/phases/36-help-guidance-and-support/36-01-PLAN.md"
  - ".planning/phases/36-help-guidance-and-support/36-01-SUMMARY.md"
  - ".planning/phases/36-help-guidance-and-support/36-02-PLAN.md"
  - ".planning/phases/36-help-guidance-and-support/36-02-SUMMARY.md"
  - ".planning/phases/36-help-guidance-and-support/36-03-PLAN.md"
  - ".planning/phases/36-help-guidance-and-support/36-03-SUMMARY.md"
  - ".planning/phases/36-help-guidance-and-support/36-04-PLAN.md"
  - ".planning/phases/36-help-guidance-and-support/36-04-SUMMARY.md"
  - "api/app/routers/admin.py"
  - "api/app/routers/overview.py"
  - "api/app/services/health_probe.py"
  - "api/tests/test_workspace_status_u15.py"
  - "e2e/help-support-u15.spec.ts"
  - "tests/api/pytest/test_rbac_matrix_api.py"
  - "ui/packages/design-system/src/primitives/CommandPalette.tsx"
  - "ui/packages/design-system/src/primitives/PageHeader.tsx"
  - "ui/packages/design-system/src/primitives/Popover.tsx"
  - "ui/packages/mfe-dashboards/src/DashboardsView.tsx"
  - "ui/packages/mfe-dashboards/src/ReportsView.tsx"
  - "ui/packages/mfe-metrics/src/MetricsView.tsx"
  - "ui/packages/mfe-service-health/src/ServiceHealthSlosView.tsx"
  - "ui/packages/shell/src/__tests__/HelpPage.test.tsx"
  - "ui/packages/shell/src/__tests__/NavigationAndI18n.test.tsx"
  - "ui/packages/shell/src/__tests__/OnboardingAndTour.test.tsx"
  - "ui/packages/shell/src/components/InContextHelpDrawer.tsx"
  - "ui/packages/shell/src/components/KeyboardShortcutsModal.tsx"
  - "ui/packages/shell/src/data/helpDocs.ts"
  - "ui/packages/shell/src/i18n/en.json"
  - "ui/packages/shell/src/layout/AppShell.tsx"
  - "ui/packages/shell/src/layout/HelpPage.tsx"
  - "ui/packages/shell/src/router/AppRouter.tsx"
  - "ui/packages/shell/src/store/uiShellSlice.ts"
covered_digest: "v4:sha256:13beae541b06659f092ff1d7c73273c07b49cc96104d61609b21995e81aa6415"
behavior_unverified: 0
overrides_applied: 0
---

# Phase 36 (`U15: Help, Guidance and Support`) Verification Report

**Phase Goal:** Deliver a 100% offline Help Center, contextual help deep-links across all views, upgraded Command Palette (`Ctrl/Cmd+K`), Keyboard Shortcuts overlay (`?`) + `g-*` navigation chords, What's New / Changelog, local-first Feedback & Support bundle, sanitized Workspace Status (`/help/status`, `/status`), and tooltip/microcopy accessibility (`U15-01`..`U15-08`).
**Verified:** 2026-12-12T23:09:26Z
**Status:** `passed`
**Re-verification:** No — initial verification (head `176bb2b`)

## Goal Achievement

### Observable Truths (`U15-01`..`U15-08`)

| # | Requirement / Truth | Status | Evidence |
|---|---|---|---|
| 1 | **U15-01 (Offline Help Center):** Bundled 10-topic docs (`getting-started`, `add-servers`, `alerts`, `problems`, `integrations`, `admin`, `security-and-data`, `glossary`, `faq`, `scope`), full-text search, versioned (`v0.2.0`), zero external `http(s)://` URLs. | ✓ VERIFIED | `ui/packages/shell/src/data/helpDocs.ts:46-274` (10 guide sections + 5 FAQ items, `0` `http://`/`https://` hits), `ui/packages/shell/src/layout/HelpPage.tsx:3,20,379,602` (`APP_VERSION` badge, `useSearchParams`), `ui/packages/shell/src/router/AppRouter.tsx:2,268-325`; tested in `ui/packages/shell/src/__tests__/HelpPage.test.tsx` (9 tests passed). |
| 2 | **U15-02 (Contextual help panels):** Every MFE view wires `openHelpDrawer(...)` and `InContextHelpDrawer` deep-links to `/help/guides?section=<slug>`. | ✓ VERIFIED | `ui/packages/shell/src/store/uiShellSlice.ts:55-67` (all 12 `HelpTopicId`s), `ui/packages/shell/src/components/InContextHelpDrawer.tsx:238-241` (`HELP_TOPIC_TO_SECTION[topic]`, `/help/guides?section=...`), `ui/packages/shell/src/i18n/en.json:551-566`; `onInContextHelpClick` wired in `MetricsView.tsx:1167`, `DashboardsView.tsx:776,1051`, `ReportsView.tsx:603`, `ServiceHealthSlosView.tsx:119`, `OverviewView.tsx:284,377`, `HostInventoryView.tsx:1188`, `HostDetailView.tsx:456`, `IncidentListView.tsx:636`, `ProblemDetailView.tsx:938`, `AlertRuleBuilderView.tsx:740`, `LogExplorerView.tsx:755`, `TopologyView.tsx:527`, `ConnectionsHubView.tsx:296`, plus `AdminView.tsx:222` (`openHelpDrawer('admin')`); tested in `OnboardingAndTour.test.tsx` (4 tests passed). |
| 3 | **U15-03 (Command Palette `Ctrl/Cmd+K`):** Jumps to pages, live hosts/problems/alert rules, role-aware quick actions, per-tenant recent items in `localStorage`, and keyboard hints footer. | ✓ VERIFIED | `ui/packages/design-system/src/primitives/CommandPalette.tsx:6-22,167-207` (`subtitle`, keyboard hints footer), `ui/packages/shell/src/layout/AppShell.tsx:213,271,299,859-980,1511` (`hummingbird.recentCommands.<tenantId>`, lazy live fetch + quick actions + nav shortcuts); tested in `NavigationAndI18n.test.tsx` (12 tests passed). |
| 4 | **U15-04 (Keyboard shortcuts):** Documented `?` overlay (`KeyboardShortcutsModal`) and `g-*` navigation chords (`g h`, `g s`, `g p`, `g a`, `g m`, `g l`, `g d`, `g o`, `g ?`) that do not fire inside form inputs. | ✓ VERIFIED | `ui/packages/shell/src/components/KeyboardShortcutsModal.tsx:15-31,127-145`, `ui/packages/shell/src/layout/AppShell.tsx:23,466,676-732,1536`; tested in `NavigationAndI18n.test.tsx`. |
| 5 | **U15-05 (What's new / changelog):** Bundled in-app release notes by version at `/help/changelog`. | ✓ VERIFIED | `ui/packages/shell/src/data/helpDocs.ts:279-350` (`0.2.0`, `v2.2`, `v2.1`, `v1.0`), `ui/packages/shell/src/router/AppRouter.tsx:300`, `ui/packages/shell/src/i18n/en.json:261`, `HelpPage.tsx`; tested in `HelpPage.test.tsx`. |
| 6 | **U15-06 (Feedback & support):** Local-first feedback persisted per tenant with JSON export, version/workspace context, and role-aware redacted support bundle (`POST /api/v1/admin/diagnostics/bundle`). | ✓ VERIFIED | `ui/packages/shell/src/layout/HelpPage.tsx:501,517,1009`, `ui/packages/shell/src/router/AppRouter.tsx:308`, `ui/packages/shell/src/i18n/en.json:262`; tested in `HelpPage.test.tsx`. |
| 7 | **U15-07 (Status / health page):** Workspace-wide `/api/v1/workspace-status` endpoint with `require_role('viewer', 'operator', 'auditor', 'admin')`, shared `probe_system_health`, sanitized component statuses (`healthy`/`degraded`/`unavailable`), and `/help/status` + `/status` UI. | ✓ VERIFIED | `api/app/services/health_probe.py:20-175` (`probe_system_health`, `sanitize_workspace_status`), `api/app/routers/overview.py:21-22,404-426` (`require_role("viewer", "operator", "auditor", "admin")`), `api/app/routers/admin.py:30,1671-1690` (shared probe), `ui/packages/shell/src/layout/HelpPage.tsx:442`, `ui/packages/shell/src/router/AppRouter.tsx:316,324`; tested in `api/tests/test_workspace_status_u15.py` (8 passed), `test_rbac_matrix_api.py`, and `HelpPage.test.tsx`. |
| 8 | **U15-08 (Tooltips & microcopy):** Icon-only buttons across `AppShell` and `PageHeader` have both `aria-label` and `title` tooltips; viewer primary nav remains `<= 9` links. | ✓ VERIFIED | `ui/packages/design-system/src/primitives/PageHeader.tsx:148-156` (`aria-label` + `title`), `ui/packages/shell/src/layout/AppShell.tsx:1058,1115,1264,1319,1335,1394,1498`, `ui/packages/design-system/src/primitives/Popover.tsx:1-120`; tested in `NavigationAndI18n.test.tsx` (`<= 9` viewer nav links + icon-only button accessibility assertions). |

**Score:** 8/8 truths verified (`0` behavior-unverified)

### Verification Commands Executed Directly

| Suite | Command | Output | Status |
|---|---|---|---|
| Backend U15 (`pytest`) | `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest api/tests/test_workspace_status_u15.py -q` | `8 passed, 2 warnings in 2.26s` (exit 0) | ✓ PASS |
| FastAPI authz gate (`pytest`) | `$env:PYTHONPATH='api;.'; api\.venv\Scripts\python.exe -m pytest tests/api/pytest/test_rbac_matrix_api.py -k "test_no_endpoint_missing_auth_dependency" -q` | `1 passed, 48 deselected, 1 warning in 0.83s` (exit 0) | ✓ PASS |
| Backend lint (`ruff`) | `api\.venv\Scripts\ruff.exe check api/app/services/health_probe.py api/app/routers/admin.py api/app/routers/overview.py api/tests/test_workspace_status_u15.py` | `All checks passed!` (exit 0) | ✓ PASS |
| UI TypeScript lint | `npm --prefix ui run lint` | `tsc --noEmit` — 0 errors (exit 0) | ✓ PASS |
| UI Vitest (U15 shell suites) | `npm --prefix ui test -- --run packages/shell/src/__tests__/HelpPage.test.tsx packages/shell/src/__tests__/OnboardingAndTour.test.tsx packages/shell/src/__tests__/NavigationAndI18n.test.tsx` | `Test Files 3 passed (3) \| Tests 25 passed (25)` (exit 0) | ✓ PASS |

*Note: `e2e/help-support-u15.spec.ts` (218 lines on disk) was not re-executed against a live browser in this verification pass; `36-04-SUMMARY.md` recorded Playwright E2E and `vite build` runs at commit `176bb2b`.*

### Anti-Pattern, Air-Gap & Package Checks

| Check | Result | Evidence |
|---|---|---|
| Zero external `http://` / `https://` URLs in `helpDocs.ts` & `HelpPage.tsx` | ✓ PASS (`0` hits) | `Select-String` across `helpDocs.ts` and `HelpPage.tsx` returned `0` `http://`/`https://` hits. |
| Zero `react-router-dom` in U15 shell files | ✓ PASS (`0` hits) | `AppRouter.tsx:2` and `HelpPage.tsx:3` import from `'react-router'`; `Select-String` for `react-router-dom` returned `0` hits. |
| Zero `dangerouslySetInnerHTML` / `innerHTML` in U15 files | ✓ PASS (`0` hits) | `Select-String` across U15 shell and design-system files returned `0` hits. |
| Zero debt markers (`TBD`/`FIXME`/`XXX`) | ✓ PASS (`0` hits) | `Select-String` across U15 shell and design-system files returned `0` hits. |
| Shared `health_probe` deduplication | ✓ PASS | `api/app/routers/admin.py:30,1671` and `api/app/routers/overview.py:21-22,425` both delegate to `api/app/services/health_probe.py`. |

### `[HUMAN REVIEW]` Security Gate Checklist (Required Before Merge per `AGENTS.md`)

1. **RBAC & `__authz__` gate on `/api/v1/workspace-status`:** `api/app/routers/overview.py:419-426` enforces `require_role("viewer", "operator", "auditor", "admin")` and passes `test_no_endpoint_missing_auth_dependency`.
2. **Sanitized workspace status output:** `api/app/services/health_probe.py:100-175` strips raw exception messages, internal hostnames, ports, DSNs, and filesystem paths, returning only `healthy` / `degraded` / `unavailable` and safe generic detail strings.
3. **Role-aware support bundle:** `ui/packages/shell/src/layout/HelpPage.tsx:517` only invokes `POST /api/v1/admin/diagnostics/bundle` for admin sessions; non-admin roles receive guidance rather than calling admin endpoints.

### Gaps Summary

None. All 8 requirements (`U15-01`..`U15-08`) are implemented, wired, and verified with zero regressions.

---

_Verified: 2026-12-12T23:09:26Z_
_Verifier: the agent (gsd-verifier)_
