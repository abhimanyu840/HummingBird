# Phase 38: Accessibility, Internationalization, Responsive (U17) - Research

**Researched:** 2026-12-13
**Domain:** React 19 + StyleX + Redux Toolkit UI Accessibility (WCAG 2.2 AA), Internationalization (i18n / RTL / `Intl`), Responsive / Mobile On-Call Layouts, Large-Display NOC & High-Contrast Modes
**Confidence:** HIGH
**Baseline Commit:** `3166913` (`docs(37): verify Phase 37 (U16: Design System and Visual Polish) complete`)

## Summary

Phase 37 (U16) established WCAG AA contrast tokens (`themes.stylex.ts`), color-blind-safe chart palettes (`chartTheme.ts`), `prefers-reduced-motion` guards (`base.css`), and Playwright `e2e/a11y.spec.ts` / `e2e/theme.spec.ts` baselines. However, five structural gaps remain to satisfy `U17-01` through `U17-06`:

1. **WCAG 2.2 AA & Keyboard Completeness (`U17-01`, `U17-02`):** `AppShell.tsx` has no skip-to-content link and `<main>` (`AppShell.tsx:1503`) lacks `id="main-content"`. `CommandPalette.tsx:76-78` suppresses input focus outlines (`outlineWidth: 0, outlineStyle: 'none'`) and lacks `:focus-visible` on result items. `PopoverMenu` (`Popover.tsx`) lacks arrow-key menu navigation and focus restoration on outside-click/selection. `MetricPicker.tsx:306` and `TargetPicker.tsx:303` use non-native `role="dialog"` divs without focus trapping. `e2e/a11y.spec.ts` only tests keyboard Tab on `/#/login` and is not wired into `.github/workflows/ci.yml:201-221`.
2. **i18n, Pluralization, Formatting & RTL (`U17-03`):** `ui/packages/shell/src/i18n/index.ts` only resolves `en.json` (1,205 lines) with zero locale switching, zero pluralization, zero `Intl` formatters, and zero RTL (`dir="rtl"`) support. `uiShellSlice.ts:94-95` already persists `hummingbird.language` and `hummingbird.timezone`, but `AppShell.tsx:1462-1463` hardcodes `dispatch(setLanguage('en'))`, and **51** hardcoded date/time formatting calls (`toLocaleString`, `toLocaleDateString`, `toLocaleTimeString`, `toISOString().slice`) exist across 7 MFE packages (`mfe-overview`: 16, `mfe-dashboards`: 12, `mfe-hosts`: 9, `mfe-admin`: 6, `mfe-logs`: 5, `mfe-alerts`: 2, `mfe-metrics`: 1) while `Intl.*` is only used twice (`AppShell.tsx:334`, `uiShellSlice.ts:476` for timezone detection).
3. **Responsive & Mobile On-Call (`U17-04`):** Only 4 stylex files in `ui/packages` define `@media (max-width: ...)` breakpoints (`AppShell.stylex.ts`, `LoginPage.stylex.ts`, `connections.stylex.ts`, `overview.stylex.ts`). `mfe-incidents/src/incidents.stylex.ts` has **0** `@media` queries; `IncidentListView.tsx` relies on a desktop `DataTable` (`overflowX: 'auto'`) without a mobile on-call card list, and `ProblemDetailView.tsx` lacks a mobile sticky Ack/Resolve action bar. `e2e/responsive.spec.ts` checks 10 routes at `[390, 768, 1440]` for horizontal overflow only (missing `1280`, `1024`, and interactive mobile workflows).
4. **Large-Display NOC & High-Contrast Mode (`U17-05`, `U17-06`):** `themes.stylex.ts` only defines `darkTheme` and `lightTheme` — no high-contrast theme (`highContrastDark` / `highContrastLight` or `data-contrast="high"`). `KioskDashboardView.tsx` and `AppShell.tsx` wallboard mode lack distance-readable typography scaling and user-selectable color-blind/high-contrast/reduced-motion preferences.

**Primary recommendation:** Implement all `U17-01..U17-06` capabilities using zero new `npm` packages — leveraging native `<dialog>`, browser `Intl.DateTimeFormat`/`Intl.NumberFormat`/`Intl.PluralRules`, CSS logical properties + `dir="rtl"`, StyleX high-contrast theme overrides, and Playwright + `@axe-core/playwright` (`^4.14.1`, already installed) in CI.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|---|---|---|
| U17-01 | WCAG 2.2 AA audit: axe automated checks in CI; manual keyboard & screen-reader pass on login, home, servers, problems, alert rule builder, add-server wizard | Wire `@axe-core/playwright` (`ui/package.json:33`) into `.github/workflows/ci.yml:201-221`; expand `e2e/a11y.spec.ts` to cover all 6 core journeys, remove/narrow `disableRules(['label-content-name-mismatch'])` (`e2e/a11y.spec.ts:43`), and add skip link + landmark `id="main-content"`. |
| U17-02 | Focus & keyboard: visible focus rings; logical tab order; dialogs trap focus; all actions reachable by keyboard | Fix `CommandPalette.tsx:76-78` outline removal + item `:focus-visible`; add focus trap/restore to non-blocking `Drawer` (`Dialog.tsx:290`), `MetricPicker.tsx:306`, `TargetPicker.tsx:303`; add ArrowUp/ArrowDown + focus restore to `PopoverMenu` (`Popover.tsx:220-296`). |
| U17-03 | i18n readiness: externalized strings; pluralization; date/number/time zone formatting per user; RTL-ready layout; ship English + one more language as proof | Upgrade `ui/packages/shell/src/i18n/index.ts` with `es.json` (or `fr.json`) + English fallback + `_one`/`_other` `Intl.PluralRules` + `formatDateTime`/`formatRelativeTime`/`formatNumber` bound to `uiShell.language` & `uiShell.timezone`; replace all 51 hardcoded date/time calls; convert physical left/right styles to logical properties (`marginInlineStart`, `paddingInline`, `insetInlineStart`) and set `document.documentElement.dir`. |
| U17-04 | Responsive layouts: usable at 1280, 1024, tablet; mobile "on-call" view for Problems (list, detail, acknowledge) and Home summary | Add mobile on-call card layout (`@media (max-width: 768px)`) in `IncidentListView.tsx` + sticky mobile Ack/Resolve bar (`>= 44px` tap targets) in `ProblemDetailView.tsx`; verify `1280`, `1024`, `768`, `390` in `e2e/responsive.spec.ts` including Home summary & mobile Problems flow. |
| U17-05 | Large-display NOC mode: readable at distance; high-contrast option | Add `highContrast` boolean/theme mode in `uiShellSlice.ts` + `themes.stylex.ts` (`data-contrast="high"` / `highContrastDarkTheme` & `highContrastLightTheme`); upgrade `KioskDashboardView.tsx` & `AppShell` wallboard mode with distance-readable typography (`>= 18px` body, `>= 36px` KPIs) and user timezone clock instead of hardcoded UTC (`KioskDashboardView.tsx:107,203`). |
| U17-06 | Reduced motion and color-blind modes: verified | Add explicit `reducedMotion` (`system` \| `reduce`) & `colorBlindMode` (`default` \| `deuteranopia-safe`) toggles or integrate with `chartTheme.ts` + `StatusPill.tsx`; verify via `e2e/theme.spec.ts` and `e2e/a11y.spec.ts` with `prefers-reduced-motion: reduce`, `data-contrast="high"`, and color-blind chart/status checks. |
</phase_requirements>

## Project Constraints (from AGENTS.md)

- **Zero new packages without approval:** Do not add `npm` or `pip` dependencies unless strictly justified (`AGENTS.md` Safety; prompt constraint). Zero new packages are needed for Phase 38.
- **Air-gap UI rule:** Never load external fonts, scripts, or images (`uiShellSlice.ts:142` air-gap rule; `ui/package.json` bundles `@fontsource/*`). All i18n bundles (`en.json`, `es.json`) must be statically bundled in `ui/`.
- **StyleX & Design System conventions:** All styling uses `@stylexjs/stylex` tokens (`ui/packages/design-system/src/tokens.stylex.ts`) and themes (`themes.stylex.ts`).
- **Honest reporting:** Never claim tests, builds, or checks pass unless run and output observed.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|---|---|---|---|
| Focus rings, dialog trapping, `<Popover>`/`<DataTable>` a11y | Design System (`ui/packages/design-system/`) | Shell / MFEs | Shared primitives (`Dialog`, `Popover`, `CommandPalette`, `Controls`, `DataTable`) enforce WCAG 2.2 AA once for all 11 MFEs. |
| High-contrast tokens & chart palette | Design System (`themes.stylex.ts`, `chartTheme.ts`) | Shell (`uiShellSlice.ts`) | Token-level contrast overrides propagate automatically to every StyleX component without per-MFE CSS forks. |
| Skip link, landmarks, i18n engine, `Intl` formatters, `dir="rtl"`, theme/language/timezone state | Shell (`ui/packages/shell/`) | All MFEs | `uiShellSlice.ts` already persists `language`, `timezone`, `themeMode`, and `uiDensity`; `i18n/index.ts` is already imported by all 11 MFEs (156 hits). |
| Mobile "on-call" Problems view & Home summary | Feature MFEs (`mfe-incidents`, `mfe-overview`) | Shell (`AppShell.stylex.ts`) | Domain-specific responsive card views and sticky Ack/Resolve bars belong in `mfe-incidents` and `mfe-overview`. |
| NOC large-display Kiosk / Wallboard mode | Feature MFE (`mfe-dashboards`) & Shell (`AppShell.tsx`) | Design System | `KioskDashboardView.tsx` owns `/kiosk/dashboards/:id`; `AppShell.tsx` owns `/home` wallboard mode. |
| Automated WCAG 2.2 AA, keyboard, responsive & theme E2E | `e2e/` + `.github/workflows/ci.yml` | `vitest` unit tests | Playwright + `@axe-core/playwright` validates real rendered DOM, computed styles, focus order, and viewports. |

## Standard Stack

### Core (All Already Installed — Zero New Packages)
| Library | Version | Purpose | Why Standard |
|---|---|---|---|
| `@stylexjs/stylex` | `^0.19.2` (`ui/package.json:21`) | Atomic CSS, themes (`createTheme`), logical properties, `@media` queries | Existing UI styling system across all 12 packages |
| `@reduxjs/toolkit` | `^2.16.0` (`ui/package.json:20`) | Persist `language`, `timezone`, `themeMode`, `highContrast`, `reducedMotion` | Existing `uiShellSlice.ts` state store |
| Browser `Intl` API (`DateTimeFormat`, `NumberFormat`, `PluralRules`) | Native ES2022+ | Locale-aware date/time/timezone, numbers, and pluralization | Zero bundle overhead, air-gap safe, supports all BCP-47 locales |
| Native `<dialog>` (`showModal()`) | HTML5 Top Layer | Modal focus trapping, inert background, Escape handling | Already used by `Dialog.tsx:248,301` and `CommandPalette.tsx:284` |
| `@axe-core/playwright` | `^4.14.1` (`ui/package.json:33`) | Automated WCAG 2.2 AA E2E auditing | Already installed and used in `e2e/a11y.spec.ts:1` |
| `@playwright/test` | `^1.65.2` (`ui/package.json:34`) | Keyboard, responsive (`390`/`768`/`1024`/`1280`/`1440`), theme E2E | Existing E2E runner configured in `ui/playwright.config.ts` |

## Package Legitimacy Audit

No external `npm`, `pip`, or `cargo` packages are added in Phase 38. All capabilities use existing dependencies in `ui/package.json` and native Web Platform APIs (`Intl`, `<dialog>`).

## Architecture Patterns

### 1. WCAG 2.2 AA, Focus Management & Keyboard Navigation (`U17-01`, `U17-02`)
- **Skip-to-content link & landmarks (`AppShell.tsx`, `AppShell.stylex.ts`):**
  - Add a visually-hidden-until-focused `<a href="#main-content">` as the first focusable element inside `AppShell` (`AppShell.tsx`), styled with `:focus-visible` (high-contrast border + `position: fixed; top: 8px; insetInlineStart: 8px; zIndex: 2000`).
  - Add `id="main-content"` and `tabIndex={-1}` to `<main>` (`AppShell.tsx:1503`) so skipping moves programmatic focus into the main region.
  - Ensure `<nav>` regions have distinct `aria-label`s (desktop rail vs mobile drawer vs pinned views).
- **Focus trapping & restoration across all dialogs/pickers:**
  - `Dialog.tsx:290`: When `Drawer` is rendered with `blocking={false}`, `dialog.show()` does not trap focus or make the background inert. Either default all drawers to `blocking={true}` (`showModal()`) or add a lightweight `useFocusTrap` hook for `blocking={false}` / custom `role="dialog"` containers (`MetricPicker.tsx:306`, `TargetPicker.tsx:303`), and store `document.activeElement` before opening to restore focus on close.
  - `CommandPalette.tsx:76-78`: Remove bare `outlineStyle: 'none'` without replacement; apply `:focus-within` outline on `searchBar` (`2px solid tokens.accentPrimary`) and `:focus-visible` on `item` buttons (`CommandPalette.tsx:101`).
  - `Popover.tsx:220-296`: Add `ArrowDown` / `ArrowUp` / `Home` / `End` roving focus between `[role="menuitem"]` buttons when open, close on `Tab`, and restore focus to `triggerRef.current` on `Escape` and item selection.
- **Axe CI Gate & Keyboard Journeys (`e2e/a11y.spec.ts`, `.github/workflows/ci.yml`):**
  - Investigate and fix any `label-content-name-mismatch` violations so `disableRules(['label-content-name-mismatch'])` (`e2e/a11y.spec.ts:43`) can be removed.
  - Add keyboard-only Playwright tests covering: Login, Home, Servers + Add-Server wizard, Problems (list -> detail -> Ack/Resolve), Alert Rule Builder, Dashboards, and Service Health.
  - Add an `e2e-a11y` job (or step) in `.github/workflows/ci.yml` running `npx playwright test e2e/a11y.spec.ts` against `npm run preview` (or `npm run dev`).

### 2. Internationalization, Pluralization, Formatting & RTL (`U17-03`)
- **Multi-locale dictionary + fallback + pluralization (`ui/packages/shell/src/i18n/`):**
  - Ship `en.json` + one complete second locale (e.g., `es.json` — Spanish, or `fr.json`) plus a key-parity Vitest check in `i18n.test.ts` ensuring every key in `en.json` exists in `es.json`.
  - Add `tp(key, count, vars)` (or `count` parameter in `t(key, vars)`) using `new Intl.PluralRules(locale).select(count)` resolving `key_one` / `key_other` (with fallback to `enDictionary`).
  - Wire `AppShell.tsx:1462-1463` language menu item to cycle/select between supported locales (`en`, `es`) instead of hardcoding `'en'`, and sync `document.documentElement.lang = language`.
- **Locale & timezone-aware formatting (`ui/packages/shell/src/i18n/format.ts`):**
  - Create `formatDateTime(isoOrDate, options?)`, `formatDate(isoOrDate)`, `formatTime(isoOrDate)`, `formatNumber(value, options?)`, and `formatRelativeTime(isoOrDate)` backed by `Intl.DateTimeFormat(locale, { timeZone })`, `Intl.NumberFormat(locale)`, and `Intl.RelativeTimeFormat(locale)`.
  - Read `locale` and `timezone` from `uiShellSlice` (via hook `useFormatters()` in components, or store-aware helper).
  - Replace all **51** hardcoded `toLocaleString` / `toLocaleDateString` / `toLocaleTimeString` / `toISOString().slice` calls across the 7 MFE packages (`mfe-overview`: 16, `mfe-dashboards`: 12, `mfe-hosts`: 9, `mfe-admin`: 6, `mfe-logs`: 5, `mfe-alerts`: 2, `mfe-metrics`: 1).
- **RTL-ready layout:**
  - Add `dir` support (`'ltr' | 'rtl'`) in `uiShellSlice.ts` (derived from RTL locales like `ar`/`he` or an explicit RTL preview toggle for verification) and set `document.documentElement.dir = dir`.
  - Audit StyleX files for physical directional properties (`borderLeft*`, `borderRight*`, `paddingLeft`, `paddingRight`, `marginLeft`, `marginRight`, `left`, `right`, `textAlign: 'left'|'right'`) and migrate layout-critical ones (e.g. `AppShell.stylex.ts:45-47` `borderRight*` -> `borderInlineEnd*`, `Drawer` `side` positioning) to CSS logical properties (`inlineStart`/`inlineEnd`, `textAlign: 'start'`).

### 3. Responsive Layouts & Mobile On-Call View (`U17-04`)
- **Breakpoints (`1280`, `1024`, `768`, `390`):**
  - `AppShell.stylex.ts:56`: Rail hides at `<= 900px` and switches to `mobileMenuBtn` + `Drawer`. At `1024px`, `240px` rail leaves `784px` for `<main>`. Auto-collapsing rail or ensuring all MFE grids/toolbars wrap cleanly at `784px` prevents horizontal overflow at `1024px`.
  - Expand `e2e/responsive.spec.ts` to test `[390, 768, 1024, 1280, 1440]` across all routes (adding `/#/dashboards`, `/#/reports`, `/#/slos`, `/#/help`, `/#/status`, `/#/incidents/:id`).
- **Mobile "On-Call" Problems View (`mfe-incidents`):**
  - In `IncidentListView.tsx` + `incidents.stylex.ts`: Below `768px`, render a stacked mobile card list (severity `StatusPill`, title, affected host/service, duration, and 1-tap `Acknowledge` button with `minHeight: '44px'`) instead of forcing horizontal table scrolling.
  - In `ProblemDetailView.tsx`: Below `768px`, render a sticky bottom action bar (`position: sticky; bottom: 0`) with `44px+` touch targets for `Acknowledge` and `Resolve` so an on-call responder can triage one-handed.
  - Verify `mfe-overview/src/OverviewView.tsx` (`overview.stylex.ts:39-41` already collapses `homeGrid` at `640px`) stacks KPIs and "Needs attention" cleanly at `390px`.

### 4. Large-Display NOC Mode, High-Contrast & Reduced Motion / Color-Blind (`U17-05`, `U17-06`)
- **High-Contrast Theme (`themes.stylex.ts`, `uiShellSlice.ts`):**
  - Add `highContrast: boolean` to `uiShellSlice.ts` (persisted at `hummingbird.highContrast`, reflected on `html` & `app-shell` as `data-contrast="high"`).
  - Define `highContrastDarkTheme` and `highContrastLightTheme` in `themes.stylex.ts` using `stylex.createTheme(tokens, ...)` with pure `#000000`/`#FFFFFF` surfaces, `#FFFFFF`/`#000000` primary text, `>= 7:1` AAA contrast, and `2px` crisp borders (`borderStrong`).
- **Large-Display NOC Mode (`KioskDashboardView.tsx`, `AppShell.tsx`):**
  - In `KioskDashboardView.tsx` and `AppShell` wallboard mode: add distance-readable typography scale (`kioskTitle >= 28px`, widget KPIs `>= 40px`, labels `>= 16px`), replace hardcoded `new Date().toISOString().slice(11, 19)` (`KioskDashboardView.tsx:107,167`) with user-timezone `formatTime()`, and allow toggling High Contrast directly from the wallboard/kiosk header.
- **Reduced Motion & Color-Blind Modes (`U17-06`):**
  - Add user-toggleable `reducedMotion` (`system` | `reduce`) and `colorBlindMode` (`standard` | `high-differentiation`) in `uiShellSlice.ts` (with `data-reduced-motion="true"` CSS rule in `base.css` mirroring `@media (prefers-reduced-motion: reduce)`), plus E2E verification in `e2e/theme.spec.ts` / `e2e/a11y.spec.ts`.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---|---|---|---|
| Date/time/number/plural formatting | Custom regex date slicers (`toISOString().slice`) or `count === 1 ? '' : 's'` | `Intl.DateTimeFormat`, `Intl.NumberFormat`, `Intl.PluralRules` | Handles leap years, DST, IANA timezones, locale-specific decimal/thousands separators, and plural rules natively |
| Modal focus trapping | Custom `keydown` Tab-index walkers for modals | Native `<dialog>.showModal()` (`Dialog.tsx:195`) | Browser top-layer automatically traps focus, makes background inert, and restores focus on close |
| WCAG 2.2 AA rule checking | Manual contrast/ARIA regex scripts | `@axe-core/playwright` (`e2e/a11y.spec.ts`) | Industry-standard WCAG 2.0/2.1/2.2 A/AA rule engine already installed |

## Common Pitfalls

1. **Non-blocking `<dialog>` (`dialog.show()`)**: `Drawer` in `Dialog.tsx:290` supports `blocking={false}`, which calls `dialog.show()` and does NOT trap focus or set background inert. Always use `showModal()` for overlay drawers or attach a focus trap.
2. **Physical CSS properties breaking RTL**: StyleX properties like `borderRightWidth` (`AppShell.stylex.ts:45`) or `marginLeft` do not flip in `dir="rtl"`. Use `borderInlineEndWidth`, `marginInlineStart`, `paddingInline`, `insetInlineStart`.
3. **Hardcoded `UTC` or browser-local `toLocaleString()`**: Using `new Date(ts).toLocaleString()` ignores the user's selected `timezone` in `uiShellSlice.ts`. All timestamp renders must pass `{ timeZone: userTimezone }` via the centralized formatter.
4. **Axe `label-content-name-mismatch` disabled**: `e2e/a11y.spec.ts:43` currently disables this rule. Re-enabling it may surface buttons whose `aria-label` differs from their visible text — fix the `aria-label` to include the visible text (WCAG 2.5.3 Label in Name).
5. **StyleX `createTheme` specificity**: Ensure `highContrastDarkTheme` / `highContrastLightTheme` are applied on the same root element (`AppShell.tsx` and `LoginPage.tsx` / `KioskDashboardView.tsx`) so portals (`Popover.tsx:262` queries `[data-theme]`) inherit high-contrast tokens.

## Code Examples

### Centralized `Intl` + Pluralization Helper (`ui/packages/shell/src/i18n/`)
```typescript
export function formatDateTime(
  value: string | number | Date,
  locale: string,
  timeZone: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone,
    ...options,
  }).format(date);
}

export function tp(
  key: string,
  count: number,
  locale: string,
  vars?: Record<string, string | number>,
): string {
  const rule = new Intl.PluralRules(locale).select(count);
  const pluralKey = `${key}_${rule}`;
  const template = resolveKey(locale, pluralKey) ?? resolveKey(locale, `${key}_other`) ?? key;
  return interpolate(template, { count, ...vars });
}
```

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|---|---|---|---|---|
| Node.js / npm | `ui/` lint, vitest, vite build, Playwright | ✓ (configured in `ui/package.json` & `.github/workflows/ci.yml`) | Node 24 in CI | — |
| `@axe-core/playwright` | `U17-01` WCAG 2.2 AA E2E | ✓ (`ui/package.json:33`) | `^4.14.1` | — |
| `@playwright/test` | `U17-01..U17-06` E2E | ✓ (`ui/package.json:34`) | `^1.65.2` | — |

## Validation Architecture

### Test Framework
| Property | Value |
|---|---|
| Unit / Component | Vitest `^5.1.2` (`ui/vite.config.ts:73-78`, `environment: 'jsdom'`, `include: ['packages/**/*.test.{ts,tsx}']`) |
| E2E / A11y / Responsive | Playwright `^1.65.2` + `@axe-core/playwright` `^4.14.1` (`ui/playwright.config.ts`, `testDir: '../e2e'`) |
| Quick run command | `cd ui && npm test` (unit) / `cd ui && npx playwright test ../e2e/a11y.spec.ts` |
| Full suite command | `cd ui && npm run lint && npm test && npm run build` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|---|---|---|---|---|
| U17-01 | WCAG 2.2 AA zero severe axe violations + CI gate | E2E (axe) | `npx playwright test e2e/a11y.spec.ts` | ✅ (needs expansion + CI wire) |
| U17-02 | Skip link, focus trap, keyboard-only core journeys | E2E + Unit | `npx playwright test e2e/a11y.spec.ts` | ✅ (needs keyboard journeys) |
| U17-03 | `en` + `es` parity, pluralization, `Intl` timezone/number, RTL | Unit + E2E | `npm test -- i18n` | ✅ `i18n.test.ts` (needs expansion) |
| U17-04 | 390/768/1024/1280/1440 zero overflow + mobile Problems on-call | E2E | `npx playwright test e2e/responsive.spec.ts` | ✅ (needs 1024/1280 + mobile flow) |
| U17-05 | High-contrast theme & NOC distance-readable kiosk/wallboard | E2E | `npx playwright test e2e/theme.spec.ts` | ✅ (needs high-contrast & NOC) |
| U17-06 | Reduced motion & color-blind mode verified | E2E + Unit | `npx playwright test e2e/a11y.spec.ts e2e/theme.spec.ts` | ✅ (needs color-blind/toggle E2E) |

### Wave 0 Gaps
- No blocking framework gaps — Vitest, Playwright, and `@axe-core/playwright` are already installed and configured.
- CI gap: `.github/workflows/ci.yml:201-221` does not yet run `e2e/a11y.spec.ts`; add a Playwright axe step to the `ui` job.

## Security Domain

| ASVS Category | Applies | Standard Control |
|---|---|---|
| V5 Input Validation | Yes (minor) | Locale/timezone/theme values from `localStorage` or API must be validated against allowlists (`SUPPORTED_LOCALES`, `Intl.supportedValuesOf` / try-catch `Intl.DateTimeFormat`, `ThemeMode`) as already patterned in `uiShellSlice.ts:133-162`. |
| V2/V3/V4/V6 | No | No auth, session, RBAC, or crypto changes in Phase 38. |

## Suggested Plan / Wave Breakdown

- **Plan 38-01 (Wave 1 — Design System & Shell A11y / High-Contrast / Reduced Motion Foundation):**
  - Skip-to-content link + `id="main-content"` (`AppShell.tsx`, `AppShell.stylex.ts`).
  - Fix `CommandPalette.tsx:76-78` focus rings, `Popover.tsx` arrow-key navigation + focus restore, `Dialog.tsx` non-blocking focus trap, `MetricPicker.tsx:306` & `TargetPicker.tsx:303` focus trap + Escape.
  - Add `highContrastDarkTheme` / `highContrastLightTheme` (`themes.stylex.ts`), `highContrast` / `reducedMotion` / `colorBlindMode` state (`uiShellSlice.ts`), and `data-reduced-motion="true"` (`base.css`).
- **Plan 38-02 (Wave 1 — i18n Engine, `Intl` Formatters, `es.json` & RTL Logical CSS):**
  - Upgrade `ui/packages/shell/src/i18n/index.ts` with pluralization (`Intl.PluralRules`), `es.json` + fallback, `formatDateTime`/`formatTime`/`formatNumber`/`formatRelativeTime` bound to `uiShell.language` and `uiShell.timezone`.
  - Wire `AppShell.tsx:1462-1463` language selector & `document.documentElement.lang`/`dir`.
  - Convert directional StyleX rules (`AppShell.stylex.ts`, `Dialog.tsx`, etc.) to CSS logical properties.
- **Plan 38-03 (Wave 2 — MFE Date/Time Migration, Mobile On-Call Problems & NOC Kiosk Upgrade):**
  - Replace all 51 hardcoded date/time formatting calls across the 7 MFEs with centralized `Intl` formatters.
  - Add mobile on-call card view (`<= 768px`) in `IncidentListView.tsx` + sticky mobile Ack/Resolve bar (`>= 44px` tap targets) in `ProblemDetailView.tsx` (`mfe-incidents`).
  - Upgrade `KioskDashboardView.tsx` & `AppShell` wallboard mode with distance-readable NOC typography, user timezone clock, and High Contrast toggle.
- **Plan 38-04 (Wave 3 — E2E Verification & CI Axe Gate):**
  - Re-enable `label-content-name-mismatch` in `e2e/a11y.spec.ts` and add keyboard-only E2E journeys (login, home, servers/add-server, problems ack/resolve, alert rule builder, dashboards, service health).
  - Expand `e2e/responsive.spec.ts` (`390`, `768`, `1024`, `1280`, `1440` + mobile Problems flow) and `e2e/theme.spec.ts` (high-contrast, NOC mode, color-blind, reduced motion, `es` locale + RTL).
  - Add Playwright `@axe-core/playwright` check to `.github/workflows/ci.yml`.

## Sources

### Primary (Verified in Repo)
- `ai-workspace/prompts/specs/03-improvement-ui.md:488-499` — Phase U17 requirements (`U17-01..U17-06`)
- `ui/package.json:1-47`, `ui/vite.config.ts:1-80`, `ui/playwright.config.ts:1-29`
- `e2e/a11y.spec.ts:1-113`, `e2e/theme.spec.ts:1-100`, `e2e/responsive.spec.ts:1-32`
- `ui/packages/design-system/src/primitives/Dialog.tsx:1-336`, `Popover.tsx:1-317`, `CommandPalette.tsx:1-362`, `DataTable.tsx:1-726`
- `ui/packages/design-system/src/themes.stylex.ts:1-72`, `tokens.stylex.ts:1-52`, `charts/chartTheme.ts:1-178`
- `ui/packages/shell/src/i18n/index.ts:1-38`, `en.json` (1,205 lines), `store/uiShellSlice.ts`, `layout/AppShell.tsx`, `layout/AppShell.stylex.ts`, `base.css:1-256`
- `ui/packages/mfe-incidents/src/incidents.stylex.ts`, `IncidentListView.tsx`, `ProblemDetailView.tsx`
- `ui/packages/mfe-dashboards/src/KioskDashboardView.tsx:1-254`
- `ui/packages/mfe-metrics/src/MetricPicker.tsx:290-335`, `TargetPicker.tsx:290-335`
- `.github/workflows/ci.yml:201-221`

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — zero new packages; all tools verified in `ui/package.json`.
- Architecture: HIGH — every gap measured with exact `path:line` citations and counts.
- Pitfalls: HIGH — directly observed in `Dialog.tsx`, `CommandPalette.tsx`, `AppShell.tsx`, `e2e/a11y.spec.ts`.

**Research date:** 2026-12-13
**Valid until:** 2027-01-12
