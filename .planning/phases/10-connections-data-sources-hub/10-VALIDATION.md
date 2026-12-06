---
phase: "10"
slug: "connections-data-sources-hub"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-06"
---

# Phase 10 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest `5.1.2` + `@testing-library/react` `16.3.0` + `jsdom` `26.1.0` + Python Playwright |
| **Config file** | `ui/vite.config.ts` |
| **Quick run command** | `npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx` |
| **Full suite command** | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run build` |
| **Estimated runtime** | ~10 seconds (Vitest + TypeScript + Vite build) |

---

## Sampling Rate

- **After every task commit:** `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test`
- **After every plan wave:** `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run build`
- **Before `/gsd-verify-work`:** Full `tsc --noEmit` + `vitest run` + `vite build` + `python ui/e2e/verify_phase7_saas_shell.py` + `python ui/e2e/verify_phase10_connections.py` must be green
- **Max feedback latency:** 15 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 10-02-01 | 10-02 | 1 | SAAS-04a | T-10-01 | Lazy `#/connections` routing + `422` Pydantic detail formatting in `apiFetch` | unit/integration | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui exec vitest run packages/shell/src/AppShell.test.tsx` | ✅ (`AppShell.test.tsx`) | ⬜ pending |
| 10-02-02 | 10-02 | 1 | SAAS-04a | T-10-01, T-10-02 | Secret-free `secret_ref` & `user:pass@`/SSRF validation, local preset preview, and `resetConnectionsState` + `requestEpoch` | unit | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui exec vitest run packages/mfe-connections/src/validation.test.ts` | ❌ W1 | ⬜ pending |
| 10-03-01 | 10-03 | 2 | SAAS-04a | T-10-03 | `SecretRefField`, `AllowPrivateField` (`false` default + metadata IP notice), and `Drawer` CRUD tabs (`DatabasesTab`, `ConnectorsTab`) | build/unit | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test` | ❌ W2 | ⬜ pending |
| 10-03-02 | 10-03 | 2 | SAAS-04a | T-10-03, T-10-04 | `AiEngineTab` (`allow_private: false`), `ConnectionsHubView` live/demo isolation, and Wave 2 component tests | component | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run build` | ❌ W2 | ⬜ pending |
| 10-04-01 | 10-04 | 3 | SAAS-04a, AGT-19 | T-10-05, T-10-06 | `UniversalTelemetryTab` (`seed-presets` -> `GET /profiles`, `<= 16 / <= 128B`, Poll Target `allow_private: false`) + `AgentOnboardingTab` (live & demo ephemeral token) | build/unit | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test` | ❌ W3 | ⬜ pending |
| 10-04-02 | 10-04 | 3 | SAAS-04a, AGT-19 | T-10-05, T-10-06 | Full 5-tab `ConnectionsHubView` wiring + expanded `ConnectionsHub.test.tsx` (token wipe, zero `localStorage`, XSS safety) | component | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test` | ❌ W3 | ⬜ pending |
| 10-05-01 | 10-05 | 4 | SAAS-04a, AGT-19 | T-10-07 | Offline `vite build`, `verify_phase7_saas_shell.py`, and `verify_phase10_connections.py` (0 external CDN requests, 0 console errors, Dark/Light 1440x900 & 375x812) | e2e | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run build` (plus `python ui/e2e/verify_phase7_saas_shell.py` & `python ui/e2e/verify_phase10_connections.py` in task action) | ❌ W4 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `ui/packages/mfe-connections/package.json` & workspace registration in `ui/vite.config.ts` and `ui/tsconfig.base.json` (Wave 1 / `10-02`)
- [ ] `ui/packages/mfe-connections/src/validation.test.ts` — Vitest unit tests for `validateSecretRef`, `validateEndpointUrl`, `previewMappingRulesLocally`, `demoFixtures`, and `connectionsSlice` epoch/reset (Wave 1 / `10-02`)
- [ ] `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx` — Vitest component tests for all 5 tabs, `Drawer` validation (`secret_ref`, `allow_private`), Universal Telemetry dry-run + presets, demo/live toggle, and `AGT-19` token reveal/revoke/clear (Wave 2 / `10-03`, expanded Wave 3 / `10-04`)
- [ ] `ui/e2e/verify_phase10_connections.py` — Playwright E2E harness patterned on `ui/e2e/verify_phase7_saas_shell.py` (Wave 4 / `10-05`)

*Vitest DOM shims (`HTMLDialogElement.showModal`/`close`, `popover`) already exist in `ui/packages/shell/src/vitest.setup.ts`.*

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Visual polish review of split-pane Mapping Studio & Charcoal/Alabaster contrast | SAAS-04a | Aesthetic inspection beyond DOM/CSS assertions | Inspect Playwright screenshots at `1440x900` and `375x812` captured by `verify_phase10_connections.py` in both themes |

*All functional and security behaviors have automated Vitest, TypeScript, Vite offline-build, and Playwright E2E verification.*

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [ ] Feedback latency < 15s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
