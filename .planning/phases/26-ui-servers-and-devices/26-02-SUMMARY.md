---
phase: 26-ui-servers-and-devices
plan: 02
subsystem: ui
tags: [design-system, shell, i18n, redux, tanstack-table, stylex]
requires: []
provides:
  - "StatusPill optional icon prop for icon + color + text status indicators"
  - "DataTable density, row selection, controlled columnVisibility, and toolbarExtras"
  - "Centralized servers.* i18n copy in en.json"
  - "Per-tenant hostsDensity and hostsSavedViews persistence in uiShellSlice"
affects:
  - ui/packages/mfe-hosts
tech-stack:
  added: []
  patterns:
    - "Controlled/uncontrolled state fallback pattern for DataTable columnVisibility and rowSelection"
    - "Per-tenant localStorage persistence with defensive JSON parsing in uiShellSlice"
key-files:
  created: []
  modified:
    - ui/packages/design-system/src/primitives/StatusPill.tsx
    - ui/packages/design-system/src/primitives/DataTable.tsx
    - ui/packages/design-system/src/__tests__/DropdownAndDataTable.test.tsx
    - ui/packages/shell/src/i18n/en.json
    - ui/packages/shell/src/store/uiShellSlice.ts
    - ui/packages/shell/src/index.ts
decisions:
  - "Used controlled/uncontrolled fallback for DataTable columnVisibility and rowSelection so existing callers remain unaffected"
  - "Validated hostsDensity and hostsSavedViews loaded from localStorage with try/catch and shape guards (T-26-05)"
metrics:
  tasks: 2
  completed_date: "2026-12-06"
status: complete
---

# Phase 26 Plan 02: Design System & Shell Foundations Summary

**Extended `StatusPill` with an optional `icon` prop, upgraded `DataTable` with `density`, row selection checkboxes, controlled `columnVisibility`, and `toolbarExtras`, added `servers.*` copy to `en.json`, and added per-tenant `hostsDensity`/`hostsSavedViews` state to `uiShellSlice`.**

## Tasks Completed

### Task 1: Design System (`StatusPill` & `DataTable`)
- **`ui/packages/design-system/src/primitives/StatusPill.tsx`**: Added `icon?: IconName` to `StatusPillProps`; renders `<Icon name={icon} size={14} />` when provided while preserving the default status dot when omitted.
- **`ui/packages/design-system/src/primitives/DataTable.tsx`**:
  - Added `density?: 'comfortable' | 'compact'` (`effectiveRowHeight = rowHeightProp ?? (density === 'compact' ? 34 : 44)` and `tdCompact` `paddingBlock: '4px'`).
  - Added `enableRowSelection`, `rowSelection`, `onRowSelectionChange` with prepended `__select__` column (`aria-label="Select all rows"` / `"Select row"`) and `stopPropagation()` on click/change so `onRowActivate` does not fire when toggling checkboxes.
  - Added controlled `columnVisibility` / `onColumnVisibilityChange` with internal state fallback, and `toolbarExtras` rendered before the Columns button.
- **`ui/packages/design-system/src/__tests__/DropdownAndDataTable.test.tsx`**: Added unit tests for `StatusPill` `icon` rendering and `DataTable` compact density, row selection propagation guard, controlled `columnVisibility`, and `toolbarExtras`.

### Task 2: Shell (`en.json`, `uiShellSlice.ts`, `index.ts`)
- **`ui/packages/shell/src/i18n/en.json`**: Added top-level `"servers"` dictionary covering KPIs, columns, density, saved views, filters/grouping, row/bulk actions, not-reporting diagnostics, maintenance modal, CSV/tag import, agent management, and host detail tabs.
- **`ui/packages/shell/src/store/uiShellSlice.ts`**: Added `HostsDensity`, `HostsSavedView`, `hostsDensity`, `hostsSavedViews`, per-tenant `localStorage` loaders (`hb.hostsDensity.<tenant>`, `hb.hostsSavedViews.<tenant>`) with `try/catch` and shape validation, `setActiveTenantId` reload, and `setHostsDensity`, `saveHostsView`, `deleteHostsView` reducers.
- **`ui/packages/shell/src/index.ts`**: Re-exported `setHostsDensity`, `saveHostsView`, `deleteHostsView`, `type HostsDensity`, and `type HostsSavedView`.

## Deviations from Plan

None - plan executed as written (with `git commit` omitted per caller instructions).

## Verification

Ran from `ui/`:
- `npm run lint` (`tsc --noEmit`): exited 0.
- `npx vitest run packages/design-system/src/__tests__/DropdownAndDataTable.test.tsx packages/shell/src/__tests__/i18n.test.ts`:
  - `packages/shell/src/__tests__/i18n.test.ts`: 8 passed
  - `packages/design-system/src/__tests__/DropdownAndDataTable.test.tsx`: 8 passed
  - Total: 2 test files passed, 16 tests passed.

## Self-Check: PASSED
