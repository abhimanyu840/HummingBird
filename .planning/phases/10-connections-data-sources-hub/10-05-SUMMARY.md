---
phase: 10-connections-data-sources-hub
plan: "10-05"
subsystem: testing
tags: [playwright, e2e, air-gap, vitest, vite, connections, agt-19, saas-04a]

requires:
  - phase: 10-connections-data-sources-hub
    plan: "10-04"
    provides: "Complete 5-tab @hummingbird/mfe-connections hub, UniversalTelemetryTab, AgentOnboardingTab (AGT-19), and 38/38 UI Vitest suite"
provides:
  - "Headless Chromium Playwright E2E and air-gap verifier (ui/e2e/verify_phase10_connections.py) covering CommandPalette & left-rail #/connections navigation, all 5 tabs, D-08 two-step seed-presets, AGT-19 ephemeral token & localStorage isolation, Pitch Demo/Live toggle, Dark/Light themes, and 1440x900/375x812 responsive layout"
  - "Full Phase 10 release gate verification: tsc --noEmit (0), Vitest (7 files, 38/38), offline Vite build (783 modules), verify_phase7_saas_shell.py (6/6), and verify_phase10_connections.py (9/9)"
affects: [phase-10-verify-work, phase-11]

actuals:
  tokens: 9905
  tasks: 1
  commits: 1
plan_head_before: 89d6c46d0f9e10bd2cc609c4e14700c69d5f8a40
plan_head_after: 32c268ec39fa4a4479578e6c98fdb503f4388552

tech-stack:
  added: []
  patterns:
    - "Stateful Playwright **/api/v1/** mock backend (MockConnectionsBackend) returning summary-only seed-presets rows followed by full GET /profiles to exercise D-08 two-step hydration"
    - "Clipboard permissions granted on Playwright browser context to verify navigator.clipboard.writeText ToastRegion confirmations end-to-end"

key-files:
  created:
    - ui/e2e/verify_phase10_connections.py
  modified: []

key-decisions:
  - "Grant clipboard-read and clipboard-write permissions in Playwright context so Copy URL and Copy Script ToastRegion confirmations execute deterministically in headless Chromium"
  - "Compute dynamic future expires_at timestamps in MockConnectionsBackend for generated enrollment tokens so active-token Revoke flows remain time-independent"

patterns-established:
  - "Air-gap Playwright E2E gate pattern: ALLOWED_PREFIXES + woff2_200 >= 1 + external_requests == 0 + console_errors == 0 + page_errors == 0 + 0 horizontal overflow across 1440x900 and 375x812"

requirements-completed: [SAAS-04a, AGT-19]

coverage:
  - id: D-01..D-11
    description: "End-to-end Playwright verification of #/connections across all 5 tabs, D-08 two-step seed-presets, AGT-19 ephemeral token & localStorage isolation, Pitch Demo/Live toggle, Dark/Light themes, and 1440x900/375x812 responsive layout"
    requirement: SAAS-04a
    verification:
      - kind: e2e
        ref: "ui/e2e/verify_phase10_connections.py"
        status: pass
    human_judgment: false
  - id: AGT-19
    description: "Playwright verification of AgentOnboardingTab KpiSparkCard strip, 15m one-time token reveal, OS script tabs, clipboard Toast, active-only Revoke, tab-switch wipe, and zero hb_enroll_* in localStorage"
    requirement: AGT-19
    verification:
      - kind: e2e
        ref: "ui/e2e/verify_phase10_connections.py"
        status: pass
    human_judgment: false
  - id: REG-07
    description: "Offline Vite build (783 modules), tsc --noEmit, Vitest (38/38), and Phase 7 shell regression E2E (verify_phase7_saas_shell.py) remain green"
    requirement: SAAS-04a
    verification:
      - kind: e2e
        ref: "ui/e2e/verify_phase7_saas_shell.py"
        status: pass
    human_judgment: false

duration: 4min
completed: 2026-12-06
status: complete
---

# Phase 10 Plan 05: Playwright Air-Gap E2E Verifier & Full Phase 10 Release Gate Summary

**Delivered `ui/e2e/verify_phase10_connections.py` and passed the full Phase 10 release gate (`tsc --noEmit` 0 errors, `38/38` Vitest tests, `783`-module offline Vite build, `6/6` `verify_phase7_saas_shell.py`, and `9/9` `verify_phase10_connections.py` with zero external requests, zero console/page errors, and zero horizontal overflow).**

## Performance

- **Duration:** 4 min
- **Started:** 2026-12-06T01:42:12Z
- **Completed:** 2026-12-06T01:46:30Z
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments
- Created `ui/e2e/verify_phase10_connections.py` with a stateful `MockConnectionsBackend` covering `/api/v1/connections/*`, `/api/v1/telemetry/*`, and `/api/v1/overview`, including summary-only `POST /profiles/seed-presets` responses paired with full `GET /profiles` hydration (`D-08`).
- Verified in headless Chromium against offline `vite preview`:
  - `SignInModal` Bearer authentication + `CommandPalette` (`Ctrl+K`) jump to `#/connections` + active left-rail `Integrations Hub` link.
  - `Databases & Storage`: `allow_private` defaults unchecked, `Bearer tok` `secret_ref` blocked pre-submit, ClickHouse creation with `prod/clickhouse`, and `Test` probe updating `healthy` + `4.2 ms`.
  - `Enterprise Connectors & Collectors`: `Secret Ref Set` `StatusPill` and `Sync Now` toast confirmation.
  - `Universal Telemetry Studio`: `Seed 5 Built-In Presets` auto-selecting `prof-redfish` with sample payload, `Run Dry-Run Test` extracting `storage.volume.capacity_bytes` with `<= 128B per value` meter, `Add Poll Target` Drawer (`allow_private=false`), and `/api/v1/ingest/json/payments-queue-depth` `Copy URL` toast.
  - `Agent Onboarding & Fleet` (`AGT-19`): 3 `KpiSparkCard` footprint tiles, `15m` one-time token reveal (`"Shown once — copy now"`), `Windows PowerShell` script tab + `Copy Script` toast, zero `hb_enroll_*` or auth tokens in `localStorage`, active-only `Revoke`, and ephemeral token wipe on tab switch (`D-11`).
  - `AI & LLM Engine`: `vllm` provider config saved with `allow_private=false`.
  - `Pitch Demo` -> `Live` toggle: zero API calls during simulated demo probe & demo token generation, followed by live API reload (`D-01`, `D-02`).
  - Charcoal Dark (`rgb(18, 20, 23)`) & Alabaster Light (`rgb(245, 246, 248)`) theme parity and `0` horizontal overflow at `1440x900` and `375x812`, plus `woff2_200=6`, `external=0`, `errors=0`.
- Verified `npm --prefix ui run lint` (`0`), `npm --prefix ui test` (`7` files, `38` tests), `npm --prefix ui run build` (`783` modules), and `python ui/e2e/verify_phase7_saas_shell.py` (`6/6` cases).

## Task Commits

Each task was committed atomically:

1. **Task 1: Create Playwright E2E verifier verify_phase10_connections.py and run offline build + Phase 7 & Phase 10 E2E gates** - `32c268e` (test)

## Files Created/Modified
- `ui/e2e/verify_phase10_connections.py` - Headless Chromium Playwright E2E, air-gap, theme parity, and responsive verifier for `#/connections`

## Decisions Made
- Granted `clipboard-read` and `clipboard-write` permissions on the Playwright browser context so `Copy URL` and `Copy Script` clipboard `ToastRegion` assertions run deterministically in headless Chromium.
- Computed dynamic future `expires_at` timestamps in `MockConnectionsBackend` so generated enrollment tokens always evaluate as `Active` regardless of wall-clock execution time.

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
- Initial E2E run surfaced three test-harness adjustments in `verify_phase10_connections.py`: using `.first` on `get_by_role("alert")` and `get_by_text("hb_enroll_*")` where both inline field/script and banner/token elements matched, checking `"Members"` in the Redfish sample payload, and computing `expires_at` relative to `datetime.now(timezone.utc)` so generated tokens are not immediately expired. All three were resolved and `verify_phase10_connections.py` exited `0`.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- Phase 10 (`10-02` through `10-05`) is complete and verified end-to-end; ready for `/gsd:verify-work` or Phase 11 (`11-promql-studio-mfe-polish`).

## Self-Check: PASSED

- `ui/e2e/verify_phase10_connections.py` verified present on disk.
- `10-01-PLAN.md` and `ROADMAP.md` verified untouched.
- Commit `32c268e` verified in `git log`.
- `npm --prefix ui run lint` (`0`), `npm --prefix ui test` (`38/38`), `npm --prefix ui run build` (`783` modules), `python ui/e2e/verify_phase7_saas_shell.py` (`6/6`), and `python ui/e2e/verify_phase10_connections.py` (`9/9`) all passed.

---
*Phase: 10-connections-data-sources-hub*
*Completed: 2026-12-06*
