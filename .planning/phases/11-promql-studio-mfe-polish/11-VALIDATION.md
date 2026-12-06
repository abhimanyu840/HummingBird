---
phase: 11
slug: promql-studio-mfe-polish
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-06
---

# Phase 11 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest `5.1.2` + `@testing-library/react` `16.3.0` + `jsdom` `26.1.0` + Python Playwright |
| **Config file** | `ui/vite.config.ts` (`test` block) |
| **Quick run command** | `npm --prefix ui test` |
| **Full suite command** | `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run build; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; python ui/e2e/verify_critical_flows.py` |
| **Estimated runtime** | ~25 seconds (unit + build + Playwright E2E) |

---

## Sampling Rate

- **After every task commit:** Run `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test`
- **After every plan wave:** Run `npm --prefix ui run lint; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui test; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; npm --prefix ui run build`
- **Before `/gsd-verify-work`:** Full suite (`lint`, `test`, `build`, `python ui/e2e/verify_critical_flows.py`) must be green
- **Max feedback latency:** 30 seconds

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 11-02-01 | 11-02 | 1 | SAAS-05b | T-11-01, T-11-02 | React JSX escaping & O(viewport) 10k windowing | unit | `npm --prefix ui test -- packages/design-system/src/__tests__/VirtualTable.test.tsx` | ❌ W1 | ⬜ pending |
| 11-03-01 | 11-03 | 2 | SAAS-05a | T-11-03, T-11-04 | `URLSearchParams` PromQL encoding & Bearer header SSE | unit | `npm --prefix ui test -- packages/mfe-metrics/src/MetricsView.test.tsx` | ❌ W2 | ⬜ pending |
| 11-03-02 | 11-03 | 2 | SAAS-05a | T-11-03, T-11-04 | PromQL Studio drawer + Visual Builder + demo/live parity | unit | `npm --prefix ui test -- packages/mfe-metrics/src/MetricsView.test.tsx` | ❌ W2 | ⬜ pending |
| 11-04-01 | 11-04 | 3 | SAAS-05b | T-11-05, T-11-06 | `10,000+` demo hosts `VirtualTable` + `AbortController` reset | unit | `npm --prefix ui test -- packages/mfe-hosts/src/HostInventoryView.test.tsx` | ❌ W3 | ⬜ pending |
| 11-04-02 | 11-04 | 3 | SAAS-05a, SAAS-05b | T-11-05, T-11-06 | Native `<dialog>` `AiEvidenceDrawer`, SLA cards, 2D Cytoscape default | unit | `npm --prefix ui test` | ⚠️ Partial | ⬜ pending |
| 11-05-01 | 11-05 | 4 | SAAS-05a, SAAS-05b | T-11-07 | 6 critical journeys air-gap (`external=0`, `errors=0`) | e2e | `python ui/e2e/verify_critical_flows.py` | ❌ W4 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements (Vitest `5.1.2`, `tsc --noEmit`, `vite build`, Python `3.11.9`, and Playwright are installed and operational).

---

## Manual-Only Verifications

All phase behaviors have automated verification via Vitest (`jsdom`) and `ui/e2e/verify_critical_flows.py` (`vite preview` + Chromium).

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
