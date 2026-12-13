---
phase: 40-pitch-kit-and-demo-mode
plan: 03
subsystem: e2e-docs
tags: [playwright, screenshots, pitch-script, demo-mode, documentation]
requires:
  - phase: 40-pitch-kit-and-demo-mode
    provides: Demo mode, Try with sample data CTA, 6-stage scenario engine, and PresenterOverlay (40-01, 40-02)
provides:
  - Automated Playwright 1440x900@2x pitch-deck screenshot generator in e2e/pitch-screenshots.spec.ts (U19-03)
  - Audience-specific NOC, SRE, Executive, and Security demo flows in docs/pitch.md (U19-08)
affects: [e2e, docs]
tech-stack:
  added: []
  patterns: [Playwright Demo Mode screenshot capture, structured audience-tailored pitch script]
key-files:
  created:
    - e2e/pitch-screenshots.spec.ts
    - docs/pitch.md
  modified: []
decisions:
  - "Used hash-router URLs (/#/home, /#/service-map, /#/problems, /#/servers, /#/metrics, /#/logs, /#/help/status) matching AppRouter.tsx and entered Demo Mode via [data-testid='try-sample-data-btn'] on /#/login."
  - "Mocked /api/v1/workspace-status with deterministic healthy component probes so 07-how-it-works.png captures cleanly without live backend dependencies."
metrics:
  tasks: 2
  commits: 2
  plan_head_before: 013cdc8
  plan_head_after: 6d02543
  completed_date: 2026-12-13
status: complete
---

# Phase 40 Plan 03: Pitch Deck Screenshots & `docs/pitch.md` Summary

Created the automated Playwright `1440x900@2x` pitch-deck screenshot generator (`U19-03`) and the audience-specific `docs/pitch.md` script (`U19-08`) with zero new npm packages.

## What Was Built

1. **Task 1 — `e2e/pitch-screenshots.spec.ts` (`e155ae2`):**
   - Configured Playwright viewport at `1440x900` with `deviceScaleFactor: 2`.
   - Boots `/#/login`, clicks `[data-testid="try-sample-data-btn"]`, verifies `[data-testid="demo-data-banner"]`, and steps the deterministic `"Checkout is slow"` scenario to `Step 5/6` (peak Problem/RCA state).
   - Captures 7 PNGs into `ai-workspace/screenshots/pitch/`:
     - `01-overview.png` (`/#/home`) — `435406` bytes
     - `02-service-map.png` (`/#/service-map`) — `318241` bytes
     - `03-problems-rca.png` (`/#/problems`) — `391511` bytes
     - `04-hosts.png` (`/#/servers`) — `402613` bytes
     - `05-metrics.png` (`/#/metrics`) — `322968` bytes
     - `06-logs.png` (`/#/logs`) — `330601` bytes
     - `07-how-it-works.png` (`/#/help/status`) — `389513` bytes

2. **Task 2 — `docs/pitch.md` (`6d02543`):**
   - Documented Demo Mode launch paths (`Try with sample data` on `/#/login` and Admin toggle on `/#/admin/privacy`) and Presenter Mode controls.
   - Documented the 6-stage, 10-minute `"Checkout is slow"` scenario (`t=0m` Baseline through `t=10m` Resolved).
   - Authored 4 audience-specific demo flows (**NOC**, **SRE**, **Executive**, **Security**) with exact click paths, expected screen states, timing, and talking points.

## Commits

- `e155ae2` — `test(40-03): add Playwright pitch-deck screenshot generator in demo mode`
- `6d02543` — `docs(40-03): add audience-specific NOC, SRE, Executive, and Security pitch flows`

## Verification Output

### `Push-Location ui; $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test ../e2e/pitch-screenshots.spec.ts; Pop-Location`
```text
Running 1 test using 1 worker

  ok 1 [chromium] › ..\e2e\pitch-screenshots.spec.ts:23:3 › Phase 40 Pitch Deck Screenshots (U19-03) › boots in demo mode via Try with sample data, steps to peak RCA state, and captures 7 1440x900@2x PNGs (13.8s)

  1 passed (17.7s)
```

### `npm --prefix ui run build`
```text
> hummingbird-ui@0.2.0 build
> tsc -b && vite build

vite v8.4.1 building client environment for production...
transforming...
✓ 1413 modules transformed.
✓ built in 9.02s
```

### `Test-Path "docs\pitch.md"`
```text
True
```

## Deviations from Plan

- Used hash-router paths (`/#/home`, `/#/service-map`, `/#/problems`, `/#/servers`, `/#/metrics`, `/#/logs`, `/#/help/status`) in `e2e/pitch-screenshots.spec.ts` instead of bare paths because `AppRouter.tsx` runs under `HashRouter`.

## Self-Check: PASSED

- `e2e/pitch-screenshots.spec.ts` and `docs/pitch.md` exist on disk and are committed (`e155ae2`, `6d02543`).
- All 7 pitch screenshots generated in `ai-workspace/screenshots/pitch/`.
- `npm --prefix ui run build` and Playwright `pitch-screenshots.spec.ts` passed after final edits.
