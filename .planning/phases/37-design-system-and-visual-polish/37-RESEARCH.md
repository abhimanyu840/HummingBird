# Phase 37 (U16): Design System and Visual Polish - Research

**Researched:** 2026-12-13
**Domain:** Frontend Design System, StyleX Tokens, ECharts Theming, Accessibility & Visual Polish (`ui/`)
**Baseline Commit:** `a1608cc` (`docs(36): verify Phase 36 (U15: Help, Guidance and Support) complete`)
**Confidence:** HIGH

## Summary

Hummingbird's UI (`ui/`) is a React `19.3.1` + TypeScript `5.8` + Vite `8.4.1` + StyleX `0.19.2` + Redux Toolkit `2.16.0` + ECharts `6.1.0` monorepo with 13 workspaces (`design-system`, `shell`, and 11 `mfe-*` packages). The baseline Vitest suite passes (`31` test files, `218` tests in `17.86s` via `npm --prefix ui test -- --run`). A strong foundation already exists in `@hummingbird/design-system`: `tokens.stylex.ts`, `themes.stylex.ts` (`darkTheme` and `lightTheme`), `DataTable` (with `@tanstack/react-table`, `@tanstack/react-virtual`, sticky headers, and `density`), `StatusPill`, `PageHeader`, `Dialog` (`Modal`/`Drawer`), `ToastRegion`, `CommandPalette`, `ErrorPanel`, `EmptyState`, and `Skeleton`.

However, an audit of `ui/packages/` against `U16-01..U16-11` reveals concrete polish and consistency gaps:
1. **Contrast & theme leaks (`U16-01`, `U16-07`):** `chartAxis` (`#737B8C` dark / `#64748B` light) and `StatusPill` `toneInfo` (`#3B82F6` on `rgba(59,130,246,0.14)` over `#111111`) fall below `4.5:1` WCAG AA on elevated surfaces (`~4.23:1–4.29:1`). `LoginPage.stylex.ts` hardcodes `#050505`, `#0A0D12`, and `#F3F5F7` (`9` hex hits across `LoginPage.stylex.ts` and `LoginPage.tsx`), breaking light-theme parity.
2. **Typography (`U16-02`):** Sub-12px (`9px–11px`) font sizes appear across `28` files (e.g., `12` hits in `AppShell.stylex.ts`, `5` in `CommandPalette.tsx`, `5` in `dashboards.stylex.ts`), and `textTransform: 'uppercase'` appears in `15` files — including `ErrorPanel.tsx:64-65` (`11px` uppercase monospace `causeTag` chip) and `Controls.tsx:104` (`Badge` using `fontMono` for text labels).
3. **Component & status gaps (`U16-03`, `U16-04`, `U16-08`):** `design-system` lacks `IconButton`, `FilterBar`, `Tooltip`, `Tabs`, `Stepper`/`Wizard`, `Banner`, and offline SVG empty-state illustrations (`EmptyState` only renders a `48px` icon circle). `StatusPill` (`StatusPill.tsx:119-126`) renders a `7px` color dot instead of an icon when `icon` is omitted, and lacks canonical mappings for `Unknown`, `Muted`, and `Not reporting`.
4. **Fragmented charts & motion (`U16-05`, `U16-09`):** `8` separate `echarts.init` call sites across `6` MFEs duplicate palettes, axes, and tooltips. Only `2` files (`Skeleton.tsx:18`, `StatusPill.tsx:48`) honor `@media (prefers-reduced-motion: reduce)`.
5. **Partial density & brand wiring (`U16-06`, `U16-11`):** `uiShellSlice.ts` already stores `hostsDensity` (`hb.hostsDensity`) and `whiteLabel` (`brandName`, `brandLogoDataUri`, `brandAccent`), but density is scoped only to `mfe-hosts`, and `AppShell.tsx` / `LoginPage.tsx` still read static `BRAND_CONFIG` instead of `whiteLabel` — leaving `45` hardcoded `"Hummingbird"` occurrences across `20` files.

**Primary recommendation:** Consolidate tokens, typography, status semantics, ECharts theming, missing primitives, reduced-motion guards, global density, and dynamic white-label brand config inside `@hummingbird/design-system` and `@hummingbird/shell` first (zero new npm packages), then migrate the `6` chart-bearing MFEs and `LoginPage` (`F-31`), and expand `e2e/visual.spec.ts` + `e2e/a11y.spec.ts` to cover all routes in both dark and light themes.

---

## Project Constraints (from `AGENTS.md`)

- **Air-gapped / zero external URLs:** No external fonts, scripts, or images (`@fontsource/jetbrains-mono` and `@fontsource/plus-jakarta-sans` are already bundled in `ui/package.json:17-18`). `sanitizeBrandLogoDataUri` (`uiShellSlice.ts:130-148`) rejects `http(s)://`, `//`, `javascript:`, and `data:image/svg+xml` for user-uploaded logos.
- **Zero new npm dependencies:** All required libraries (`@stylexjs/stylex`, `echarts`, `@tanstack/react-table`, `@tanstack/react-virtual`, `@axe-core/playwright`, `@playwright/test`) are already installed in `ui/package.json`.
- **Honest reporting & verification:** Never claim builds, tests, or visual checks pass without running them and pasting observed output.

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| U16-01 | Tokens review: WCAG AA contrast for text, chips, charts in dark/light; consistent spacing/radii | `themes.stylex.ts:4-72`, `tokens.stylex.ts:3-52`; raise `chartAxis` & dark `accentSecondary` contrast; remove `9` hardcoded dark hexes in `LoginPage.*` |
| U16-02 | Typography: reserve monospace for IDs/code/numbers; sans for labels; reduce all-caps monospace chips; min 12–13px | `28` files with `9px–11px` font sizes; `15` files with `textTransform: 'uppercase'`; `ErrorPanel.tsx:56-72`; `Controls.tsx:95-106` |
| U16-03 | Components: standardize Button, IconButton, Chip/Status, KPI card (no fake sparklines), Table, FilterBar, Drawer, Modal, Toast, EmptyState, ErrorPanel, Skeleton, Tooltip, Tabs, Stepper, Wizard, Banner | Inventory of `19` existing primitives in `design-system/src/index.ts`; add `IconButton`, `FilterBar`, `Tooltip`, `Tabs`, `Stepper`, `Banner`; ensure `KpiSparkCard` never fabricates sparklines |
| U16-04 | Status language: unified icon + color + text for Healthy/Warning/Critical/Unknown/Muted/Not reporting everywhere | `StatusPill.tsx:5-12,117-129`; add canonical `STATUS_META` + default icon per tone so color is never the sole indicator |
| U16-05 | Chart system: one chart theme (color-blind-safe palette, consistent axes/units/tooltips, legends, reduced-motion) | `8` `echarts.init` call sites across `6` MFEs; extract shared `chartTheme.ts` in `design-system` |
| U16-06 | Density modes: Comfortable / Compact toggle (user preference) | `uiShellSlice.ts:47,100` (`hostsDensity`) + `DataTable.tsx:79,289,322`; promote to global `uiDensity` in `uiShellSlice` + `AppShell` |
| U16-07 | Light theme parity: test every screen in light theme; screenshot diffs | `e2e/visual.spec.ts` currently covers `5/13+` routes; `e2e/a11y.spec.ts` covers `11` routes; expand both + fix `LoginPage.stylex.ts` |
| U16-08 | Illustrations and icons: consistent icon set; offline SVG empty-state illustrations | `Icon.tsx` (`26` icons) + `IntegrationIcon.tsx` (`18` inline SVGs); add offline SVG `EmptyIllustration` component for `EmptyState` |
| U16-09 | Motion: subtle transitions; `prefers-reduced-motion` honored; no motion required for state | Only `Skeleton.tsx:18` and `StatusPill.tsx:48` have `@media (prefers-reduced-motion: reduce)`; add to `AppShell.stylex.ts`, `Controls.tsx`, `HealthSummaryStrip.tsx`, and ECharts |
| U16-10 | Layout fixes: overlaps/scroll issues (`F-31`), consistent page padding, responsive KPI grid, sticky headers | `LoginPage.stylex.ts:144-157,537-550` (`authPanel` `minHeight: '100vh'` / `authFooter` spacing); `AppShell.stylex.ts:635-643` (`main` padding) |
| U16-11 | Brand token (`NAME-03`): product name, logo, colors from config; no hardcoded `"Hummingbird"` strings in components | `45` hardcoded `"Hummingbird"` hits across `20` files; `uiShellSlice.ts:122-128` (`whiteLabel`) vs static `BRAND_CONFIG` (`brand.ts:7-13`) |
</phase_requirements>

---

## Standard Stack

### Core (Already Installed in `ui/package.json`)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@stylexjs/stylex` | `^0.19.2` | Atomic CSS-in-JS & design tokens/themes | `[VERIFIED: ui/package.json:21]` — zero-runtime overhead, deterministic theme vars |
| `echarts` | `^6.1.0` | Time-series, bar, histogram, forecast & burn charts | `[VERIFIED: ui/package.json:26]` — powers all 8 chart call sites |
| `@tanstack/react-table` | `^8.21.3` | Headless sorting, visibility, selection | `[VERIFIED: ui/package.json:23]` — used by `DataTable` |
| `@tanstack/react-virtual` | `^3.14.32` | 10k+ row table virtualization | `[VERIFIED: ui/package.json:24]` — used by `DataTable` & `VirtualTable` |
| `@fontsource/plus-jakarta-sans` | `^5.3.0` | Bundled offline sans-serif UI font | `[VERIFIED: ui/package.json:18]` — air-gap compliant |
| `@fontsource/jetbrains-mono` | `^5.3.0` | Bundled offline monospace font | `[VERIFIED: ui/package.json:17]` — air-gap compliant |
| `@axe-core/playwright` | `^4.14.1` | Automated WCAG 2.2 AA E2E checks | `[VERIFIED: ui/package.json:33]` — used in `e2e/a11y.spec.ts` |

**Installation:** None required (zero new packages).

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Design tokens, themes, chart theme, status meta, primitives | `@hummingbird/design-system` | — | Single source of truth consumed by `shell` and all 11 MFEs |
| Global `uiDensity`, `resolvedTheme`, `whiteLabel` brand state | `@hummingbird/shell` (`uiShellSlice.ts`) | `mfe-admin` (`SettingsLicenseSection.tsx`) | Shell owns persisted user/workspace preferences and `<html data-theme>` / `data-density` |
| Chart rendering & MFE layouts | Individual `mfe-*` packages | `@hummingbird/design-system` | MFEs pass domain data; `design-system` provides `getChartOption` / `KpiCard` / `FilterBar` / `Banner` |
| Accessibility & visual regression verification | `e2e/` (`a11y.spec.ts`, `visual.spec.ts`) | `design-system/__tests__/` | Vitest verifies component contracts; Playwright verifies live computed contrast, layout, and screenshots |

---

## Codebase Audit & Architecture Patterns

### 1. Tokens & Contrast (`U16-01`, `U16-07`)
Measured from `ui/packages/design-system/src/themes.stylex.ts:4-72`:
- **Dark theme (`#0A0A0A` surface / `#111111` elevated):**
  - `textPrimary: '#F3F5F7'` (~18:1), `textSecondary: '#B8C0CC'` (~10.5:1), `textMuted: '#8B94A3'` (~5.8:1 on `#111111`).
  - **Gap 1:** `chartAxis: '#737B8C'` (`themes.stylex.ts:35`) has `~4.25:1` contrast against `#111111` (below `4.5:1` WCAG AA for small axis labels). Raise to `#8B94A3` (`~5.8:1`).
  - **Gap 2:** `accentSecondary: '#3B82F6'` (`themes.stylex.ts:24`) used as text in `StatusPill` `tone="info"` (`StatusPill.tsx:76-80`) against `accentSecondarySoft` over `#111111` yields `~4.29:1`. Lighten dark `accentSecondary` text/pill tone to `#60A5FA` (`~7.0:1`).
- **Light theme (`#FFFFFF` surface / `#F0F2F5` elevated):**
  - `textPrimary: '#14171C'`, `textSecondary: '#475161'`, `textMuted: '#5E6778'` (`~4.9:1` on `#F0F2F5`).
  - **Gap 3:** `chartAxis: '#64748B'` (`themes.stylex.ts:70`) on `#F0F2F5` is `~4.23:1`. Darken to `#475569` (`~6.6:1`).
- **Hardcoded dark hexes outside `design-system`:** `Select-String` found `9` hits in `LoginPage.stylex.ts` (`5`, e.g., lines `24-25`, `132`) and `LoginPage.tsx` (`4`). Replace with `tokens.*` so the login page respects light theme parity (`U16-07`).

### 2. Typography (`U16-02`)
Measured across `ui/packages/`:
- **Sub-12px text:** `fontSize: '9px'|'10px'|'11px'` appears in `28` files (`12` hits in `AppShell.stylex.ts`, `5` in `CommandPalette.tsx`, `5` in `dashboards.stylex.ts`, `3` in `DataTable.tsx`, `3` in `LoginPage.stylex.ts`, `8` across `mfe-service-health`). Minimum readable UI text should be `12px` (`11px` only for `kbd` keycaps if needed, or raise all body/meta/label text to `>= 12px`).
- **Uppercase & monospace chips:** `textTransform: 'uppercase'` appears in `15` files (`ErrorPanel.tsx:65`, `AppShell.stylex.ts:110`, `DataTable.tsx`, `ExecutiveTab.tsx`, `KeyboardShortcutsModal.tsx`, `ProblemDetailView.tsx`, `ReportsView.tsx`, `TopologyDrawer.tsx`, etc.). `Controls.tsx:104` sets `fontFamily: tokens.fontMono` on `Badge`. Switch `Badge` and `ErrorPanel.causeTag` to `tokens.fontSans` and sentence-case; reserve `tokens.fontMono` for IDs, PromQL/log queries, timestamps, and tabular numeric values (`fontVariantNumeric: 'tabular-nums'`).

### 3. Component Standardization (`U16-03`)
| Spec Component (`U16-03`) | Current Status in `design-system` | Action Needed |
|---------------------------|-----------------------------------|---------------|
| `Button` | `Controls.tsx:209` | Add `size?: 'sm' \| 'md'` (`compact` density support) + reduced-motion guard |
| `IconButton` | **Missing** (ad-hoc buttons in `PageHeader`, `AppShell`, `DataTable`) | Add `IconButton` requiring `aria-label` + `title` tooltip |
| `Chip / Status badge` | `StatusPill.tsx`, `Controls.tsx` (`Badge`) | Unify under `StatusPill` / `StatusBadge` (`U16-04`); `Badge` -> `fontSans` |
| `KPI card` | `KpiSparkCard.tsx` (`HealthSummaryStrip.tsx` omits `sparkline`) | Add `KpiCard` alias / keep `sparkline` strictly optional (never synthetic) |
| `Table` | `DataTable.tsx` (density, sticky header, virtualization) | Connect default `density` to global `uiDensity`; ensure `VirtualTable` also supports `density` |
| `FilterBar` | **Missing** (ad-hoc filter rows in `mfe-hosts`, `mfe-logs`, `mfe-alerts`) | Add composable `FilterBar` primitive |
| `Drawer` / `Modal` / `Toast` | `Dialog.tsx`, `Toast.tsx` | Add `prefers-reduced-motion` to transitions |
| `EmptyState` / `ErrorPanel` / `Skeleton` | `Controls.tsx`, `ErrorPanel.tsx`, `Skeleton.tsx` | Add offline SVG `EmptyIllustration` to `EmptyState`; fix `ErrorPanel.causeTag` typography |
| `Tooltip` | **Missing** (relies on native `title`) | Add accessible CSS/StyleX `Tooltip` primitive (hover + focus-visible) |
| `Tabs` | **Missing** (ad-hoc tab bars in `mfe-service-health`, `mfe-connections`, `mfe-admin`) | Add accessible `Tabs` primitive (`role="tablist"`, arrow-key nav) |
| `Stepper` / `Wizard` | **Missing** (ad-hoc in `AddServerWizard.tsx`, `RemoteMonitorWizard.tsx`) | Add `Stepper` primitive for multi-step flows |
| `Banner` | **Missing** (inline `demoBanner` in `AppShell.tsx` / `AppShell.stylex.ts:347`) | Add `Banner` (`tone: 'info' \| 'warn' \| 'demo' \| 'crit'`) |

### 4. Unified Status System (`U16-04`)
`StatusPill.tsx:5-12,117-129` currently supports `ok | warn | crit | info | neutral` and renders a `7px` dot unless `icon` is passed.
- Add `StatusKind = 'healthy' | 'warning' | 'critical' | 'unknown' | 'muted' | 'not_reporting'` and a `STATUS_CONFIG` map in `StatusPill.tsx` that assigns a **mandatory `Icon`** (`check`, `incidents`, `info`, `bell`, `close`), tone, and default label — ensuring icon + color + text everywhere (tables, map, cards) so color is never the sole indicator.

### 5. Unified Chart System (`U16-05`)
`8` `echarts.init` call sites exist:
- `ui/packages/mfe-alerts/src/RuleBacktestChart.tsx:156`
- `ui/packages/mfe-dashboards/src/DashboardWidgetCard.tsx:181`
- `ui/packages/mfe-hosts/src/HostDetailView.tsx:169`
- `ui/packages/mfe-logs/src/LogHistogram.tsx:90`
- `ui/packages/mfe-metrics/src/MetricChart.tsx:122`
- `ui/packages/mfe-service-health/src/charts/ForecastChart.tsx:142`
- `ui/packages/mfe-service-health/src/charts/SloBurnChart.tsx:98`
- `ui/packages/mfe-service-health/src/tabs/ExecutiveTab.tsx:178`

Create `ui/packages/design-system/src/charts/chartTheme.ts` exporting:
- `COLORBLIND_DARK_PALETTE` and `COLORBLIND_LIGHT_PALETTE` (Okabe-Ito-derived high-contrast series colors distinguishable under deuteranopia/protanopia).
- `prefersReducedMotion()` helper (`window.matchMedia('(prefers-reduced-motion: reduce)').matches`) setting `animation: !reducedMotion`.
- `getBaseChartTheme(theme: 'dark' | 'light')` returning consistent `textStyle`, `grid`, `tooltip`, `legend`, `xAxis`, `yAxis` (`axisLine`, `splitLine`, `axisLabel` colors matching WCAG AA tokens).

### 6. Density Modes (`U16-06`)
- `uiShellSlice.ts:47,100` already has `HostsDensity = 'comfortable' | 'compact'` (`hb.hostsDensity`).
- Add `uiDensity: 'comfortable' | 'compact'` (persisted to `hummingbird.uiDensity`, seeded from `hb.hostsDensity` if present) and `setUiDensity` in `uiShellSlice.ts`, set `data-density={uiDensity}` on `AppShell` (`AppShell.tsx:1141`), add a quick toggle in the user/workspace menu, and wire `DataTable` / `VirtualTable` / `Card` to respect it.

### 7. Brand Token (`U16-11` / `NAME-03`)
- `uiShellSlice.ts:104-128` already stores `whiteLabel` (`brandName`, `brandLogoDataUri`, `brandAccent`, `defaultLandingPage`, `notificationDefaults`) and `SettingsLicenseSection.tsx` edits it.
- However, `AppShell.tsx:18,487,1250-1252,1344-1345,1498` and `LoginPage.tsx:13` read static `BRAND_CONFIG` (`brand.ts:7-13`).
- `Select-String` found `45` `"Hummingbird"` hits across `20` files in `ui/packages/` (plus `ui/index.html:23`).
- Create `selectBrandConfig(state)` in `uiShellSlice.ts` + `BrandLogo` in `design-system` (renders `brandLogoDataUri` when set, else the SVG mark) and replace hardcoded `"Hummingbird"` strings in UI components with `brand.name` (keeping storage keys/test IDs stable so existing `localStorage` data is not orphaned).

### 8. Layout Fixes & `F-31` (`U16-10`)
- `AppShell.stylex.ts:635-643` already provides consistent `main` padding (`tokens.spaceLg`, `maxWidth: '1440px'`).
- On `LoginPage` (`LoginPage.stylex.ts:144-157,537-550`), `authPanel` uses `minHeight: '100vh'` with `justifyContent: 'space-between'` and `authCenter` (`flexGrow: 1`). Verify at short viewports (`1280x720`, `1024x680`) and with `Advanced` expanded that `authFooter` ("Privacy", "Security") never overlaps `rememberRow` / `rememberHint` (`F-31`), ensuring `flexShrink: 0` on `authFooter` and `overflowY: 'auto'` on `authPanel` if needed.

---

## Common Pitfalls

### Pitfall 1: Breaking `localStorage` Keys During `NAME-03` Brand Token Cleanup
- **What goes wrong:** Renaming `hummingbird.themeMode` or `hummingbird.whiteLabelSettings` in `uiShellSlice.ts:87-102` wipes existing user preferences and breaks `e2e/theme.spec.ts:8`, `e2e/visual.spec.ts:17`, and `e2e/a11y.spec.ts:23`.
- **How to avoid:** Only replace **user-visible UI copy** (`"Hummingbird"` in JSX, `document.title`, `aria-label`s, `title` attributes, help docs) with `brand.name`. Keep `localStorage` keys and `data-testid` attributes unchanged.

### Pitfall 2: StyleX Static Analysis Constraints
- **What goes wrong:** StyleX (`@stylexjs/babel-plugin`) rejects dynamic runtime values inside `stylex.create({...})` (e.g., interpolating `brandAccent` directly into `stylex.create`).
- **How to avoid:** Apply dynamic `brandAccent` via inline CSS custom property override on the root shell element (`style={{ '--hb-brand-accent': whiteLabel.brandAccent } as CSSProperties}` or `stylex.set` / CSS var fallback) rather than dynamic `stylex.create`.

### Pitfall 3: ECharts Canvas Sizing & `jsdom` Test Environment
- **What goes wrong:** Importing `echarts` directly in Vitest (`jsdom`) throws or warns if `ResizeObserver` or canvas `getContext` is missing.
- **How to avoid:** Keep `chartTheme.ts` pure (no DOM/canvas side effects at module import time) so unit tests can import `getBaseChartTheme` and `COLORBLIND_DARK_PALETTE` cleanly in `jsdom`.

### Pitfall 4: `StatusPill` Breaking Existing Tests
- **What goes wrong:** Existing tests in `Primitives.test.tsx` and MFEs assert on `StatusPill` text or `data-tone`.
- **How to avoid:** Preserve `data-tone={tone}` and `label` rendering; add default `icon` mapping per `tone` (or `status` prop) so existing callers automatically gain icons without breaking props.

---

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Unit / Component | Vitest `5.1.2` (`ui/package.json:13`, `npm --prefix ui test -- --run`) |
| Typecheck | TypeScript `5.8.0` (`npm --prefix ui run lint` -> `tsc --noEmit`) |
| Build | Vite `8.4.1` (`npm --prefix ui run build` -> `tsc -b && vite build`) |
| E2E / A11y / Visual | Playwright `1.65.2` + `@axe-core/playwright` `4.14.1` (`ui/playwright.config.ts`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| U16-01, U16-02 | Token contrast & typography rules | Unit | `npm --prefix ui test -- --run packages/design-system/src/__tests__/Primitives.test.tsx` | ✅ (extend) |
| U16-03, U16-04, U16-08 | New primitives, `StatusPill` icon+text, `EmptyIllustration` | Unit | `npm --prefix ui test -- --run packages/design-system/src/__tests__/Primitives.test.tsx` | ✅ (extend) |
| U16-05 | Shared ECharts color-blind theme + reduced-motion | Unit | `npm --prefix ui test -- --run packages/design-system/src/__tests__/ChartTheme.test.ts` | ❌ Wave 0 |
| U16-06, U16-11 | Global `uiDensity` & dynamic `whiteLabel` brand token | Unit | `npm --prefix ui test -- --run packages/shell/src/__tests__/NavigationAndI18n.test.tsx` | ✅ (extend) |
| U16-07, U16-09, U16-10 | Light/dark parity, `F-31` login layout, axe WCAG 2.2 AA | E2E | `npx --prefix ui playwright test ../e2e/a11y.spec.ts ../e2e/theme.spec.ts ../e2e/visual.spec.ts` | ✅ (extend) |

---

## Suggested Plan / Wave Breakdown

- **Wave 1 — Design System Foundations (`design-system`):**
  - **Plan 37-01:** Tokens, Contrast & Typography (`U16-01`, `U16-02`, `U16-09`) — fix `chartAxis` and dark `accentSecondary` contrast in `themes.stylex.ts`; raise sub-12px text to `>=12px` in `design-system` primitives; remove all-caps monospace from `Badge` and `ErrorPanel.causeTag`; add `@media (prefers-reduced-motion: reduce)` to `Controls.tsx` and `Dialog.tsx`.
  - **Plan 37-02:** Unified Status, Chart Theme & Missing Primitives (`U16-03`, `U16-04`, `U16-05`, `U16-08`) — update `StatusPill` to always render icon + color + text with 6 canonical statuses; add `IconButton`, `FilterBar`, `Tooltip`, `Tabs`, `Stepper`, `Banner`, `BrandLogo`, `EmptyIllustration`, and `charts/chartTheme.ts`.
- **Wave 2 — Shell, Density, Brand Token & Layout Fixes (`shell` + `mfe-*`):**
  - **Plan 37-03:** Global Density, Dynamic Brand Token & Login `F-31` (`U16-06`, `U16-10`, `U16-11`) — promote `uiDensity` in `uiShellSlice` + `AppShell` toggle; wire `selectBrandConfig` (`whiteLabel`) across `AppShell`, `LoginPage`, `InvitePage`, `helpDocs`, `mfe-connections`, `mfe-admin`; remove `9` hardcoded dark hexes in `LoginPage.*` and verify `F-31` non-overlap.
  - **Plan 37-04:** MFE Chart Theme & Typography/Status Adoption (`U16-02`, `U16-04`, `U16-05`, `U16-09`) — migrate all `8` `echarts.init` sites to `chartTheme.ts` (color-blind palette + reduced-motion); adopt `StatusPill` / `FilterBar` / `Tabs` / `Banner` and clean up sub-12px / uppercase chips across MFEs.
- **Wave 3 — Light Theme Parity & Visual/A11y Verification (`e2e/`):**
  - **Plan 37-05:** Expand `e2e/visual.spec.ts` and `e2e/a11y.spec.ts` to cover all routes in dark & light themes + `F-31` viewport test + reduced-motion verification; run full `npm --prefix ui run lint`, `npm --prefix ui test -- --run`, and `npm --prefix ui run build`.

---

## Sources

### Primary (Verified in Session)
- `ui/package.json` — installed dependencies & scripts
- `ui/packages/design-system/src/tokens.stylex.ts` & `themes.stylex.ts` — color, spacing, radius, typography tokens
- `ui/packages/design-system/src/index.ts` & `primitives/*.tsx` — existing component inventory
- `ui/packages/shell/src/store/uiShellSlice.ts`, `config/brand.ts`, `layout/AppShell.tsx`, `layout/AppShell.stylex.ts`, `layout/LoginPage.tsx`, `layout/LoginPage.stylex.ts`
- `ui/packages/mfe-metrics/src/MetricChart.tsx`, `mfe-service-health/src/charts/*.tsx`, `mfe-alerts/src/RuleBacktestChart.tsx`, `mfe-logs/src/LogHistogram.tsx`, `mfe-overview/src/components/HealthSummaryStrip.tsx`, `mfe-admin/src/sections/SettingsLicenseSection.tsx`
- `e2e/theme.spec.ts`, `e2e/visual.spec.ts`, `e2e/a11y.spec.ts`, `ui/playwright.config.ts`
- `ai-workspace/prompts/specs/03-improvement-ui.md:470-486` (`U16-01..U16-11`), lines `73, 190, 260, 672` (`F-31`, `NAME-03`)

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — verified from `ui/package.json` and live `vitest` run (`31/31` files, `218/218` tests)
- Architecture & gaps: HIGH — verified with `path:line` reads and `Select-String` counts across `ui/packages/`
- Pitfalls & wave plan: HIGH — grounded in StyleX, ECharts, and `uiShellSlice` implementation details

**Research date:** 2026-12-13
**Valid until:** 2027-01-12 (30 days)
