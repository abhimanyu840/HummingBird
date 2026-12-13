---
phase: 38-accessibility-internationalization-responsive
plan: 02
subsystem: ui-shell-i18n
tags: [i18n, intl, pluralization, timezone, rtl, spanish]
dependency-graph:
  requires: []
  provides:
    - "@hummingbird/shell es.json second-locale bundle with 100% key parity"
    - "tp() Intl.PluralRules pluralization, setActiveLocale/getActiveLocale, getLocaleDirection"
    - "formatDateTime, formatDate, formatTime, formatNumber, formatRelativeTime, useFormatters"
  affects:
    - "Phase 38 Plan 03 (AppShell & MFE date/time migration)"
tech-stack:
  added: []
  patterns:
    - "Native Intl.PluralRules, Intl.DateTimeFormat, Intl.NumberFormat, Intl.RelativeTimeFormat"
    - "Allowlist locale normalization + try/catch UTC timezone fallback (T-38-02)"
key-files:
  created:
    - ui/packages/shell/src/i18n/es.json
    - ui/packages/shell/src/i18n/format.ts
  modified:
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/i18n/index.ts
    - ui/packages/shell/src/index.ts
    - ui/packages/shell/src/__tests__/i18n.test.ts
decisions:
  - "Validated locale inputs against SUPPORTED_LOCALES allowlist and wrapped Intl.DateTimeFormat({ timeZone }) in try/catch falling back to 'UTC' to prevent RangeError on untrusted localStorage values."
  - "Wrapped useAppSelector in try/catch inside useI18n() so non-React callers/tests can invoke useI18n() without throwing outside a Redux Provider."
metrics:
  tasks: 3
  commits: 1
  status: complete
---

# Phase 38 Plan 02: i18n Engine, Spanish Locale & Intl Formatters Summary

Built the complete i18n engine, Spanish (`es.json`) second-locale bundle with 100% key parity, `Intl.PluralRules` pluralization (`tp()`), centralized `Intl` date/time/timezone/number/relative-time formatters (`i18n/format.ts`), and RTL direction helpers (`getLocaleDirection()`), with zero new npm packages.

## What Was Built

1. **Spanish Locale & Plural Pairs (`en.json`, `es.json`, `i18n/index.ts`)**
   - Created `ui/packages/shell/src/i18n/es.json` with 100% recursive leaf-key parity and `{{var}}` placeholder parity against `en.json`.
   - Added `_one` / `_other` plural pairs (`common.items_*`, `common.hosts_*`, `common.problems_*`, `common.alerts_*`, `common.minutesAgo_*`) to both `en.json` and `es.json`.
   - Upgraded `ui/packages/shell/src/i18n/index.ts` with `SUPPORTED_LOCALES`, `RTL_LOCALES`, `setActiveLocale()`, `getActiveLocale()`, `getLocaleDirection()`, `t()` with English fallback, `tp()` via `Intl.PluralRules`, and `useI18n()`.

2. **Centralized `Intl` Formatters (`i18n/format.ts`, `shell/src/index.ts`)**
   - Created `ui/packages/shell/src/i18n/format.ts` exporting `formatDateTime`, `formatDate`, `formatTime`, `formatNumber`, `formatRelativeTime`, and `useFormatters()` (reading `uiShell.language` and `uiShell.timezone`).
   - Re-exported all new i18n and formatter APIs from `ui/packages/shell/src/index.ts`.

3. **Unit Tests (`i18n.test.ts`)**
   - Added recursive leaf-key + `{{var}}` placeholder parity test between `en.json` and `es.json`.
   - Added tests for `setActiveLocale('es')`, English fallback, `tp()` pluralization (`0, 1, 5`), `getLocaleDirection()`, and timezone-aware `Intl` formatting (`UTC` vs `America/New_York`, invalid date/timezone fallback, `formatNumber`, `formatRelativeTime`).

## Commits

- `58ee5c1`: `feat(38-02): add es.json locale, Intl pluralization, and timezone-aware formatters`

## Verification Output

```text
> hummingbird-ui@0.2.0 lint
> tsc --noEmit

> hummingbird-ui@0.2.0 test
> vitest run --run --maxWorkers=4 packages/shell/src/__tests__/i18n.test.ts

 ✓ packages/shell/src/__tests__/i18n.test.ts (11 tests) 73ms

 Test Files  1 passed (1)
      Tests  11 passed (11)
```

## Self-Check: PASSED
