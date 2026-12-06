---
phase: 25-ui-home
plan: 04
subsystem: ui-shell
tags: [wallboard, stylex, react, redux, accessibility]
requires:
  - 25-01
provides:
  - TV-scale Wallboard typography and spacing in AppShell.stylex.ts
  - Configurable wallboardRoutes rotation and Views toggle group in AppShell.tsx
affects:
  - ui/packages/shell/src/layout/AppShell.tsx
  - ui/packages/shell/src/layout/AppShell.stylex.ts
tech-stack:
  added: []
  patterns:
    - StyleX TV-scale typography (18px base, 1.45 line-height, 28px/36px padding) for 3m viewing
    - Redux-persisted wallboardRoutes selection with aria-pressed toggle buttons
key-files:
  created: []
  modified:
    - ui/packages/shell/src/layout/AppShell.tsx
    - ui/packages/shell/src/layout/AppShell.stylex.ts
decisions:
  - Removed local static WALLBOARD_ROUTES in AppShell.tsx in favor of WALLBOARD_ROUTE_OPTIONS and uiShell.wallboardRoutes from uiShellSlice.ts
metrics:
  tasks: 2
  completed_date: "2026-12-06"
status: complete
---

# Phase 25 Plan 04: Wallboard Mode Upgrade (`U4-08`) Summary

Upgraded NOC Wallboard mode (`U4-08`) in `AppShell.tsx` and `AppShell.stylex.ts` with TV-distance readable typography (3m viewing), configurable rotating views (`Home`, `Service Map`, `Problems`, `Metrics`) persisted via `uiShellSlice`, rotation interval controls (`15s`, `30s`, `60s`), and `Escape` exit.

## Tasks Completed

1. **Task 1: Add TV-scale typography and spacing to `AppShell.stylex.ts`**
   - Updated `wallboardMain` (`ui/packages/shell/src/layout/AppShell.stylex.ts`) with `paddingBlock: '28px'`, `paddingInline: '36px'`, `fontSize: '18px'`, and `lineHeight: 1.45`.
   - Added `wallboardHudGroup`, `wallboardHudLabel`, and `wallboardHudDivider` styles for clean grouping of view toggles and interval controls inside the floating HUD.

2. **Task 2: Wire configurable `wallboardRoutes` into `AppShell.tsx`**
   - Imported `WALLBOARD_ROUTE_OPTIONS`, `toggleWallboardRoute`, and `type WallboardRoute` from `../store/uiShellSlice` in `ui/packages/shell/src/layout/AppShell.tsx`.
   - Selected `uiShell.wallboardRoutes` (with fallback to `WALLBOARD_ROUTE_OPTIONS`) and updated `advanceWallboardRoute`, the auto-rotation `useEffect`, and command palette `action:toggle-wallboard` to use the configured routes.
   - Added a `"Views:"` toggle group (`role="group"`, `aria-label="Rotating views"`) inside `wallboard-hud` with `aria-pressed` buttons for `/home`, `/service-map`, `/problems`, and `/metrics`, while keeping `Pause`/`Resume`, `15s`/`30s`/`60s` interval buttons, `Next`, `Exit Wallboard (Esc)`, and `Escape` key handling intact.

## Deviations from Plan

None - plan executed as written.

## Verification

- `npx vitest run packages/shell/src/AppShell.test.tsx`: **14 passed (14)** (`Test Files 1 passed`).
- `npm run lint` (`tsc --noEmit` in `ui/`): exited with code 2 due to 3 pre-existing/parallel-wave errors in `packages/mfe-overview/src/OverviewView.tsx` (`twinHeader` / `kpiGrid`, being updated by Plan `25-03`). Zero TypeScript errors in `packages/shell/`.

## Self-Check: PASSED
