---
phase: 29
plan: 03
subsystem: ui-alerts
tags: [mfe-alerts, echarts, rule-templates, guided-builder, u8]
requires:
  - 29-02
provides:
  - "6 built-in alert rule templates (ALERT_TEMPLATES) and plain-English condition/scope formatters in ruleTemplates.ts"
  - "7-day ECharts backtest preview component (RuleBacktestChart) with threshold markLine and deterministic buildDemoPreview"
  - "Guided sentence alert rule builder (GuidedRuleBuilder) with template bar, critical-without-channel warning, runbook URL validation, ?metric=&threshold= pre-fill, and edit/duplicate support"
affects: [29-05]
tech-stack:
  added: []
  patterns:
    - "Guided sentence rule builder ('Notify [channels] when [metric] on [scope] is [aggregation + operator + threshold] for [duration]')"
    - "Optional runbook URL validation (http:/https: or empty) in ruleTemplates.ts (T-29-08)"
    - "Critical-without-channel warning banner with explicit confirmation gate (U8-01)"
    - "Safe ECharts lifecycle in RuleBacktestChart with ResizeObserver and jsdom try/catch guard"
key-files:
  created:
    - ui/packages/mfe-alerts/src/ruleTemplates.ts
    - ui/packages/mfe-alerts/src/RuleBacktestChart.tsx
    - ui/packages/mfe-alerts/src/GuidedRuleBuilder.tsx
  modified: []
decisions:
  - "Kept ruleTemplates.ts isSafeRunbookUrl permissive for empty strings while rejecting non-http/https URLs so optional runbook fields validate cleanly in GuidedRuleBuilder."
  - "Supported both KNOWN_METRIC_CATALOG friendly selection and custom metric fallback in GuidedRuleBuilder, automatically switching to custom mode when ?metric= is not in the catalog."
metrics:
  duration: ~3m
  completed_date: 2026-12-07
  status: complete
  commits: 2
  plan_head_before: 7c01e50a24290595e0620fd4fa08e0830b228ee7
  plan_head_after: c75c097
---

# Phase 29 Plan 03: Guided Rule Builder, Built-in Templates, and 7-Day Backtest Chart Summary

Implemented the Wave 2 guided alert rule creation workflow in `ui/packages/mfe-alerts/src/`: 6 built-in rule templates with plain-English condition formatting (`ruleTemplates.ts`), an ECharts 7-day backtest preview chart with threshold `markLine` (`RuleBacktestChart.tsx`), and the F-18 guided sentence rule builder (`GuidedRuleBuilder.tsx`) with critical-without-channel gating and runbook URL validation.

## Tasks Completed

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Create ruleTemplates.ts and RuleBacktestChart.tsx | `4d1d1b6` | `ui/packages/mfe-alerts/src/ruleTemplates.ts`, `ui/packages/mfe-alerts/src/RuleBacktestChart.tsx` |
| 2 | Create GuidedRuleBuilder.tsx (F-18 sentence builder, templates, and preview) | `c75c097` | `ui/packages/mfe-alerts/src/GuidedRuleBuilder.tsx` |

## Verification Results

1. `npm --prefix ui run lint` (`tsc --noEmit`) after Task 1:
   - Exited with code `0`.
2. `npm --prefix ui run lint` (`tsc --noEmit`) after Task 2:
   - Exited with code `0`.

## Deviations from Plan

None - plan executed exactly as written.

## Security & Threat Mitigations

- **T-29-08:** `GuidedRuleBuilder.tsx` validates `runbookUrl` with `isSafeRunbookUrl(runbookUrl)` (`http://` / `https://` or empty) inline and blocks submission on invalid URLs.
- **T-29-SC:** Zero new npm packages installed; uses existing `echarts` and `@hummingbird/mfe-metrics`.

## Self-Check: PASSED

- All 3 created files exist on disk (`ui/packages/mfe-alerts/src/ruleTemplates.ts`, `ui/packages/mfe-alerts/src/RuleBacktestChart.tsx`, `ui/packages/mfe-alerts/src/GuidedRuleBuilder.tsx`).
- Both task commits (`4d1d1b6`, `c75c097`) are present in `git log`.
