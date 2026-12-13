---
phase: 38-accessibility-internationalization-responsive
plan: 01
subsystem: design-system
tags: [accessibility, wcag, keyboard-nav, high-contrast, color-blind, stylex]
status: complete
---

# Phase 38 Plan 01: Accessibility Primitives, High-Contrast Themes & Color-Blind Charts Summary

Hardened `@hummingbird/design-system` and `@hummingbird/mfe-metrics` pickers for WCAG 2.2 AA focus visibility, keyboard navigation, dialog focus trapping/restoration (`U17-01`, `U17-02`), high-contrast themes (`U17-05`), and color-blind/reduced-motion chart & status support (`U17-06`).

## What Was Built

- **Dialog & Drawer (`ui/packages/design-system/src/primitives/Dialog.tsx`)**:
  - `useTopLayerDialog` captures `document.activeElement` before opening and restores focus on close if still connected.
  - Non-blocking `Drawer` (`blocking={false}`) traps `Tab`/`Shift+Tab` among focusable descendants.
  - Converted `drawerRight` and `drawerLeft` physical properties to CSS logical properties (`marginInlineStart`/`marginInlineEnd`, `borderStartStartRadius`/`borderEndStartRadius`, etc.) for RTL compatibility.
- **PopoverMenu (`ui/packages/design-system/src/primitives/Popover.tsx`)**:
  - Focuses the first enabled `[role="menuitem"]` on open.
  - Added `ArrowDown`, `ArrowUp`, `Home`, `End` roving keyboard navigation (wrapping around) and `Tab` close, plus focus restoration to `triggerRef.current` on `Escape` and selection.
- **CommandPalette (`ui/packages/design-system/src/primitives/CommandPalette.tsx`)**:
  - Added `:focus-within` outline on `styles.searchBar` and `:focus-visible` outline on `styles.item`, plus `textAlign: 'start'`.
- **MetricPicker & TargetPicker (`ui/packages/mfe-metrics/src/MetricPicker.tsx`, `TargetPicker.tsx`)**:
  - Added `aria-modal="true"` and `Tab`/`Shift+Tab` focus trapping inside the `role="dialog"` popover, plus focus restoration on outside click.
- **High-Contrast Themes & Color-Blind Charts (`ui/packages/design-system/src/themes.stylex.ts`, `charts/chartTheme.ts`)**:
  - Exported `highContrastDarkTheme` and `highContrastLightTheme` with >= 7:1 AAA text contrast and crisp borders.
  - Extended `ChartThemeOptions` and `getBaseChartTheme` with `highContrast` and `colorBlindMode` (`'standard' | 'high-differentiation'`).
- **Unit Tests (`ui/packages/design-system/src/__tests__/Primitives.test.tsx`)**:
  - Added tests for `PopoverMenu` keyboard navigation + focus restore, `Drawer` focus capture/restore, and `getBaseChartTheme` (`highContrast`, `reducedMotion`, `colorBlindMode`).

## Verification

- `npm --prefix ui run lint` (`tsc --noEmit`): exited `0`.
- `npm --prefix ui test -- --run --maxWorkers=4 packages/design-system/src/__tests__/Primitives.test.tsx`: `18 passed (18)`.

## Self-Check: PASSED
