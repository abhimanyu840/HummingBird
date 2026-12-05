---
phase: 07-charcoal-saas-design-system-shell-auth
plan: 01
subsystem: ui-design-system
tags: [stylex, react-19, design-system, fontsource, native-dialog, popover, wcag-aa, vitest]

# Dependency graph
requires:
  - phase: 06-delivery
    provides: Baseline v1.0/v2.1 @hummingbird/design-system and Vite 8 + StyleX 0.19.2 UI workspace
provides:
  - WCAG AA-verified Charcoal Dark (#121417) and Alabaster Light (#F5F6F8) StyleX tokens and themes
  - Self-hosted @fontsource/plus-jakarta-sans@5.3.0 and @fontsource/jetbrains-mono@5.3.0 packages
  - jsdom 26.1.0 polyfills for HTMLDialogElement.showModal/show/close and HTMLElement popover APIs
  - Native top-layer & brand primitives (Icon, HummingbirdLogo, Sparkline, KpiSparkCard, StatusPill, Modal, Drawer, PopoverMenu, ToastRegion, CommandPalette)
affects: [07-02-PLAN, shell, mfe-overview, mfe-metrics, mfe-hosts, mfe-logs, mfe-alerts, mfe-incidents, mfe-topology, mfe-admin]

# Actuals
actuals:
  tokens: 16333
  tasks: 3
  commits: 2
commits: 2
plan_head_before: 85e4df2403973dff1a355effdf26d497338f1e3e
plan_head_after: 0e5d408dcfbde83f974d7fefcca74b3cfd0c723c

# Tech tracking
tech-stack:
  added:
    - "@fontsource/plus-jakarta-sans@5.3.0"
    - "@fontsource/jetbrains-mono@5.3.0"
  patterns:
    - "Native <dialog closedby='any'> controlled solely via showModal()/show()/close() without JSX open prop and with returnValue reset"
    - "Native popover='auto' with popoverTarget and inner flex container to preserve browser closed display:none semantics"
    - "Longhand-only StyleX properties across all new primitives"

key-files:
  created:
    - ui/packages/design-system/src/primitives/Icon.tsx
    - ui/packages/design-system/src/primitives/HummingbirdLogo.tsx
    - ui/packages/design-system/src/primitives/Sparkline.tsx
    - ui/packages/design-system/src/primitives/KpiSparkCard.tsx
    - ui/packages/design-system/src/primitives/StatusPill.tsx
    - ui/packages/design-system/src/primitives/Dialog.tsx
    - ui/packages/design-system/src/primitives/Popover.tsx
    - ui/packages/design-system/src/primitives/Toast.tsx
    - ui/packages/design-system/src/primitives/CommandPalette.tsx
    - ui/packages/design-system/src/__tests__/Primitives.test.tsx
  modified:
    - ui/package.json
    - ui/package-lock.json
    - ui/packages/design-system/src/tokens.stylex.ts
    - ui/packages/design-system/src/themes.stylex.ts
    - ui/packages/design-system/src/index.ts
    - ui/packages/shell/src/vitest.setup.ts

key-decisions:
  - "Wrapped <dialog> and [popover] contents in inner flex containers instead of setting display:flex on the top-layer host element so browser UA display:none when closed remains intact."
  - "Defined HTMLDialogElement.prototype.returnValue getter/setter in vitest.setup.ts alongside showModal/show/close because jsdom 26.1.0 lacks returnValue on HTMLDialogElement."
  - "Kept all existing token keys in tokens.stylex.ts and all existing exports in design-system/src/index.ts intact for zero-regression compatibility across all 7 MFEs."

patterns-established:
  - "useTopLayerDialog hook in Dialog.tsx managing imperative showModal()/show()/close() synchronization and returnValue cleanup."
  - "Inline SVG Icon and HummingbirdLogo primitives with aria-hidden='true' and zero external network dependencies."

requirements-completed: [SAAS-01a, SAAS-01b, SAAS-01c]

coverage:
  - id: D1
    description: "Charcoal Dark (#121417) + Precision Teal (#14B8A6) + Crisp Cobalt (#3B82F6) and Alabaster Light (#F5F6F8) StyleX tokens & themes"
    requirement: "SAAS-01a"
    verification:
      - kind: unit
        ref: "npm --prefix ui run lint && npm --prefix ui test"
        status: pass
    human_judgment: false
  - id: D2
    description: "Self-hosted @fontsource/plus-jakarta-sans@5.3.0 and @fontsource/jetbrains-mono@5.3.0 installed with zero postinstall scripts and referenced in fontSans/fontMono"
    requirement: "SAAS-01b"
    verification:
      - kind: unit
        ref: "npm --prefix ui run build"
        status: pass
    human_judgment: false
  - id: D3
    description: "Native <dialog closedby='any'>, popover='auto', Modal, Drawer, PopoverMenu, ToastRegion, StatusPill, Icon, HummingbirdLogo, Sparkline, KpiSparkCard, and CommandPalette primitives"
    requirement: "SAAS-01c"
    verification:
      - kind: unit
        ref: "ui/packages/design-system/src/__tests__/Primitives.test.tsx"
        status: pass
    human_judgment: false

# Metrics
duration: 6min
completed: 2026-12-06
status: complete
---

# Phase 07 Plan 01: Charcoal SaaS Design System & Native Top-Layer Primitives Summary

**WCAG AA Charcoal/Alabaster StyleX tokens, self-hosted `@fontsource` WOFF2 packages, `jsdom` `<dialog>`/`popover` shims, and 9 native top-layer & telemetry primitives exported from `@hummingbird/design-system`.**

## Performance

- **Duration:** 6 min
- **Started:** 2026-12-06T04:12:34+05:30
- **Completed:** 2026-12-06T04:18:00+05:30
- **Tasks:** 3 (Task 1 user-approved prior to execution; Tasks 2–3 executed and committed)
- **Files modified:** 16 (5 in Task 2, 11 in Task 3)

## Accomplishments
- Installed `@fontsource/plus-jakarta-sans@5.3.0` and `@fontsource/jetbrains-mono@5.3.0` (verified zero `postinstall` scripts and 0 npm audit vulnerabilities) and updated `tokens.stylex.ts` / `themes.stylex.ts` with WCAG AA-verified Charcoal Dark and Alabaster Light palettes (`accentSecondary`, `accentSecondarySoft`, `fontSans`, `fontMono`, updated contrast tokens).
- Extended `ui/packages/shell/src/vitest.setup.ts` with idempotent `jsdom@26.1.0` polyfills for `HTMLDialogElement.prototype.showModal`/`show`/`close`/`returnValue` and `HTMLElement.prototype.showPopover`/`hidePopover`/`togglePopover` plus `[popovertarget]` click delegation.
- Implemented and exported `Icon`, `HummingbirdLogo`, `Sparkline`, `KpiSparkCard`, `StatusPill`, `Modal`, `Drawer`, `PopoverMenu`, `ToastRegion`, and `CommandPalette` (plus all TypeScript interfaces) in `@hummingbird/design-system`, verified by 6 new unit/accessibility tests in `Primitives.test.tsx` and all 9 existing MFE/shell tests (15/15 passing), `tsc --noEmit`, and `vite build`.

## Task Commits

Each task was committed atomically:

1. **Task 1: Pre-execution approval for air-gap self-hosted @fontsource npm packages** - Approved by user prior to dispatch
2. **Task 2: Install fonts, update Charcoal/Alabaster StyleX tokens & themes, and add jsdom dialog/popover shims** - `22a7c3e` (`feat`)
3. **Task 3: Implement and test Modern Web Guidance primitives in @hummingbird/design-system** - `0e5d408` (`feat`)

## Files Created/Modified
- `ui/package.json` & `ui/package-lock.json` - Added `@fontsource/plus-jakarta-sans@5.3.0` and `@fontsource/jetbrains-mono@5.3.0`
- `ui/packages/design-system/src/tokens.stylex.ts` - Updated Charcoal Dark defaults, `accentSecondary`/`accentSecondarySoft`, and `fontSans`/`fontMono` stacks
- `ui/packages/design-system/src/themes.stylex.ts` - Updated `darkTheme` (Charcoal) and `lightTheme` (Alabaster) WCAG AA tokens
- `ui/packages/shell/src/vitest.setup.ts` - Added `HTMLDialogElement` & `popover` jsdom polyfills and `[popovertarget]` delegation
- `ui/packages/design-system/src/primitives/Icon.tsx` - 20 inline SVG shell/control icons (`aria-hidden="true"`)
- `ui/packages/design-system/src/primitives/HummingbirdLogo.tsx` - Inline teal/cyan Hummingbird SVG emblem
- `ui/packages/design-system/src/primitives/Sparkline.tsx` - Pure inline SVG mini area sparkline
- `ui/packages/design-system/src/primitives/KpiSparkCard.tsx` - Metric KPI card with icon, `tabular-nums` value, delta badge, and sparkline
- `ui/packages/design-system/src/primitives/StatusPill.tsx` - Semantic status dot + label pill (`ok`, `warn`, `crit`, `info`, `neutral`)
- `ui/packages/design-system/src/primitives/Dialog.tsx` - Native `<dialog closedby="any">` `Modal` and `Drawer` primitives
- `ui/packages/design-system/src/primitives/Popover.tsx` - Native `popover="auto"` `PopoverMenu` primitive
- `ui/packages/design-system/src/primitives/Toast.tsx` - Accessible `role="status"` / `aria-live="polite"` `ToastRegion`
- `ui/packages/design-system/src/primitives/CommandPalette.tsx` - Native `<dialog closedby="any">` `CommandPalette` with search filter and keyboard navigation
- `ui/packages/design-system/src/index.ts` - Re-exported all new components and types while preserving all existing exports
- `ui/packages/design-system/src/__tests__/Primitives.test.tsx` - Unit and accessibility tests for all new primitives

## Decisions Made
- Wrapped `<dialog>` and `[popover="auto"]` contents in inner flex containers rather than applying `display: flex` directly to the host element so browser UA `display: none` when closed is preserved.
- Added a `returnValue` property polyfill on `HTMLDialogElement.prototype` in `vitest.setup.ts` after probing `jsdom@26.1.0` and observing `'returnValue' in dialog === false`.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added `returnValue` getter/setter polyfill on `HTMLDialogElement.prototype` in `vitest.setup.ts`**
- **Found during:** Task 2 (`vitest.setup.ts` polyfill verification)
- **Issue:** Probing `jsdom@26.1.0` showed `'returnValue' in document.createElement('dialog')` returned `false`.
- **Fix:** Added an idempotent `WeakMap`-backed `returnValue` property descriptor on `HTMLDialogElement.prototype` defaulting to `''`.
- **Files modified:** `ui/packages/shell/src/vitest.setup.ts`
- **Verification:** `Modal` test in `Primitives.test.tsx` verified `dialog.returnValue` resets to `''` on close.
- **Committed in:** `22a7c3e` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 blocking)
**Impact on plan:** Necessary for accurate `returnValue` semantics in `jsdom@26.1.0`. No scope creep.

## Issues Encountered
- Initial `npm --prefix ui exec vitest run ...` invocation ran from repo root rather than `ui/`, skipping `ui/vite.config.ts` StyleX plugin setup; running `npm --prefix ui test` executes Vitest inside `ui/` with the workspace config and passes cleanly.
- Initial `Modal` test assertion re-rendered `open={true}` without transitioning through `open={false}` after clicking Close (with a `vi.fn()` mock); updated test to transition `open={false}` -> `open={true}` matching React controlled dialog usage.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness
- `@hummingbird/design-system` tokens, themes, self-hosted fonts, and native top-layer primitives are ready for `07-02` (`AppShell`, `Sidebar`, `Topbar`, `AuthModal`, and `CommandPalette` integration).
- Existing `AppShell.test.tsx`, `TopologyView.test.tsx`, and `AdminView.test.tsx` suites remain 100% green.

## Self-Check: PASSED

- All 16 created/modified files verified present on disk.
- Task commits `22a7c3e` and `0e5d408` verified in `git log`.
- `npm --prefix ui run lint` exited 0; `npm --prefix ui test` passed 4 test files / 15 tests; `npm --prefix ui run build` exited 0.

---
*Phase: 07-charcoal-saas-design-system-shell-auth*
*Completed: 2026-12-06*
