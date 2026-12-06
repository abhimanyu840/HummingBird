---
phase: "09"
slug: "babylon-js-3d-fleet-topology-twins-command-center-noc-wallbo"
status: draft
nyquist_compliant: false
wave_0_complete: false
created: "2026-12-06"
---

# Phase 09 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest `5.1.2` + `@testing-library/react` `16.3.0` (unit); Python Playwright (E2E) |
| **Config file** | `ui/vite.config.ts` (`test` block: `environment: 'jsdom'`, `setupFiles: ['./packages/shell/src/vitest.setup.ts']`) |
| **Quick run command** | `npm --prefix ui test -- --run packages/mfe-overview packages/mfe-topology packages/shell` |
| **Full suite command** | `npm --prefix ui test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run build` |
| **Estimated runtime** | ~15 seconds (unit + lint + build) |

---

## Sampling Rate

- **After every task commit:** Run `npm --prefix ui test -- --run packages/mfe-overview packages/mfe-topology packages/shell`
- **After every plan wave:** Run `npm --prefix ui test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run build`
- **Before `/gsd-verify-work`:** Full suite + `python ui/e2e/verify_phase9_showcase.py` + `python ui/e2e/verify_critical_flows.py` must be green
- **Max feedback latency:** 20 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 09-01-01 | 01 | 1 | SAAS-03a | T-09-01 | Deep ES6 `@babylonjs/core` imports only, zero CDN URLs, valid `package-lock.json` | build + audit | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run build` | ✅ | ⬜ pending |
| 09-02-01 | 02 | 2 | SAAS-03a | T-09-02 | Safe React text rendering in `Drawer` & graceful WebGL fallback | unit | `npm --prefix ui test -- --run packages/mfe-overview` | ❌ W0 | ⬜ pending |
| 09-03-01 | 03 | 2 | SAAS-03b | T-09-02 | Shared `nodes`/`edges`/selection, 2D Cytoscape default, WebGL fallback | unit | `npm --prefix ui test -- --run packages/mfe-topology` | ✅ | ⬜ pending |
| 09-04-01 | 04 | 3 | SAAS-03c | — | NOC Wallboard auto-rotate, Pause/Resume, interval selector, `Escape` exit | unit | `npm --prefix ui test -- --run packages/shell` | ✅ | ⬜ pending |
| 09-05-01 | 05 | 4 | SAAS-03a..c | T-09-01 | Air-gapped `vite preview` (`woff2_200=6`, `external=0`, `errors=0`, Dark/Light, `1440x900` & `375x812`) | E2E | `python ui/e2e/verify_phase9_showcase.py` | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `ui/packages/mfe-overview/src/OverviewView.test.tsx` — unit tests for Command Center KPI cards, live `/api/v1/overview` + `dataMode === 'demo'`, WebGL fallback badge, and cluster click-to-inspect `Drawer` (`SAAS-03a`)
- [ ] `ui/e2e/verify_phase9_showcase.py` — offline `vite preview` Playwright E2E verifying `#/overview`, `#/topology` (2D default + 3D toggle), NOC Wallboard auto-rotate/Pause/Resume/`Escape` exit, Dark/Light themes, `1440x900` & `375x812`, `woff2_200=6`, `external=0`, `errors=0` (`SAAS-03a..c`)

---

## Manual-Only Verifications

All phase behaviors have automated unit and/or Playwright E2E verification.

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 20s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
