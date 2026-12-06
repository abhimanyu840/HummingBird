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
| 10-02-01 | 10-02 | 1 | SAAS-04a | T-10-01 | Secret-free `secret_ref` validation + `422` Pydantic detail formatting in `apiFetch` | unit/build | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test` | ✅ (existing workspace) | ⬜ pending |
| 10-02-02 | 10-02 | 1 | SAAS-04a | T-10-02 | `allow_private` default `false` + metadata IP notice + demo/live state isolation | component | `npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx` | ❌ W0 | ⬜ pending |
| 10-03-01 | 10-03 | 2 | SAAS-04a | T-10-03 | `seed-presets` -> `GET /profiles` refresh + bounded labels (`<= 16` / `<= 128B`) | component | `npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx` | ❌ W0 | ⬜ pending |
| 10-03-02 | 10-03 | 2 | AGT-19 | T-10-04 | Ephemeral token reveal never stored in `localStorage` and cleared on dismiss/tab leave | component | `npm --prefix ui exec vitest run packages/mfe-connections/src/ConnectionsHub.test.tsx` | ❌ W0 | ⬜ pending |
| 10-04-01 | 10-04 | 3 | SAAS-04a, AGT-19 | T-10-05 | Zero external CDN requests, zero console errors, responsive desktop/mobile layout | e2e | `python ui/e2e/verify_phase10_connections.py` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `ui/packages/mfe-connections/package.json` & workspace registration in `ui/vite.config.ts` and `ui/tsconfig.base.json`
- [ ] `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx` — Vitest component tests for all 5 tabs, `Drawer` validation (`secret_ref`, `allow_private`), Universal Telemetry dry-run + presets, demo/live toggle, and `AGT-19` token reveal/revoke/clear
- [ ] `ui/e2e/verify_phase10_connections.py` — Playwright E2E harness patterned on `ui/e2e/verify_phase7_saas_shell.py`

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
