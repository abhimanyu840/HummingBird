# Phase 7: Charcoal SaaS Design System, App Shell & Auth Experience - Research

**Researched:** 2026-12-06
**Baseline Commit:** `f6cad0c`
**Domain:** React 19.3.1 + Vite 8.4.1 + StyleX 0.19.2 Enterprise Design System, Native HTML/CSS Platform Primitives, Air-Gapped Self-Hosted Typography, App Shell & Auth UX
**Confidence:** HIGH

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| SAAS-01a | Replace generic `#090d16` dark tokens with Charcoal Black (`#121417` canvas, `#181B20` surface, `#1E2228` elevated) + Precision Teal (`#14B8A6`) / Crisp Cobalt (`#3B82F6`) and Alabaster Light (`#F5F6F8`) parity in `@hummingbird/design-system`. | Exact token diff against `ui/packages/design-system/src/tokens.stylex.ts:3-50` & `themes.stylex.ts:4-68` plus mathematically verified WCAG AA contrast ratios (including required `#0F766E` / `#8B94A3` / `#5E6778` contrast fixes). |
| SAAS-01b | Bundle self-hosted `@fontsource/plus-jakarta-sans` and `@fontsource/jetbrains-mono` with zero external CDN requests (air-gap safe). | Verified `@fontsource/plus-jakarta-sans@5.3.0` & `@fontsource/jetbrains-mono@5.3.0` on npm (zero `postinstall` scripts); Vite 8.4.1 asset inlining/bundling into `dist/assets/*.woff2`. |
| SAAS-01c | Implement native `<dialog closedby="any">`, `popover`, `Drawer`, `Toast`, `CommandPalette` (`Cmd+K`), and `Sidebar` primitives following Modern Web Guidance. | Verified `@types/react@19.1.0` native `DialogHTMLAttributes.closedby` (`index.d.ts:3193-3198`) and `popover` (`index.d.ts:2939-2942`); documented `jsdom@26.1.0` missing `showModal`/`close`/`showPopover`/`hidePopover`/`togglePopover` and exact Vitest setup shim. |
| SAAS-01d | Replace raw header Bearer token input with a collapsible left navigation rail, tenant/workspace switcher, SSO/API-token Sign-In modal, and Live vs. MNC Pitch Demo mode toggle. | Backward-compatible `uiShellSlice` + `authSlice` extensions preserving `token`, `themeMode`, `systemTheme`, `route`, `selectedHostId`, `navigateToHost`, and all 7 MFE routes. |
</phase_requirements>

## Summary

Phase 7 transforms Hummingbird's v1.0 console (`ui/packages/design-system/` and `ui/packages/shell/`) from a flat 7-tab dark-navy header layout (`#090d16` / `#38bdf8`) with a raw `Bearer Token` password box (`ui/packages/shell/src/layout/AppShell.tsx:20-28,71-125`) into an executive Charcoal Black (`#121417`) & Precision Teal (`#14B8A6`) Enterprise SaaS shell, without breaking any of the 7 existing lazy-loaded MFEs (`mfe-metrics`, `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents`, `mfe-topology`, `mfe-admin`).

Verification against the actual codebase (`f6cad0c`) and toolchain (`npm test` passing 9/9 tests in 2.82s, `npm run lint` passing, `npm run build` producing `dist/` in 1.49s) surfaced three critical engineering constraints that directly shape the plan:
1. **WCAG AA contrast gaps in the draft Light/Elevated palette:** Computing exact luminance ratios revealed that `#0D9488` on `#FFFFFF` (and `#FFFFFF` on `#0D9488`) is `3.74:1` (fails AA `4.5:1` for normal text), `#7D8694` on `#1E2228` is `4.34:1`, and `#6B7586` on `#F5F6F8` is `4.30:1`. Adjusting Light `accentPrimary` to `#0F766E` (`5.47:1`), Dark `textMuted` to `#8B94A3` (`5.22:1` on `#1E2228`), and Light `textMuted` to `#5E6778` (`5.27:1` on `#F5F6F8`) achieves full WCAG AA compliance across all surfaces.
2. **jsdom 26.1.0 lacks native `<dialog>` and `popover` methods:** Probing `jsdom@26.1.0` (`ui/package.json:34`) confirmed `HTMLDialogElement.prototype.showModal`, `close`, and `HTMLElement.prototype.showPopover`/`hidePopover`/`togglePopover` are all `undefined`. Vitest tests for `Modal`, `Drawer`, `CommandPalette`, and `Popover` require a minimal polyfill in `ui/packages/shell/src/vitest.setup.ts`.
3. **Strict backward-compatibility contract with all 7 MFEs:** Every MFE imports `tokens` from `@hummingbird/design-system/tokens.stylex`, primitives from `@hummingbird/design-system`, and `apiFetch`/`useAppSelector`/`useAppDispatch`/`navigateToHost`/`ResolvedTheme` from `@hummingbird/shell`. Adding new tokens (`accentSecondary`, `accentSecondarySoft`, etc.) and new Redux fields (`tenantId`, `dataMode`, `sidebarCollapsed`, `authMethod`) must keep all existing token keys, component props, and slice exports intact.

**Primary recommendation:** Upgrade `@hummingbird/design-system` first (Charcoal/Alabaster tokens + `@fontsource` WOFF2 fonts + native `<dialog>`/`popover` primitives + `jsdom` setup shim), then refactor `@hummingbird/shell` (`AppShell`, `Sidebar`, `Topbar`, `CommandPalette`, `AuthModal`, `uiShellSlice`, `authSlice`) while keeping all 7 existing MFE routes and existing `AppShell.test.tsx` assertions green.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Design tokens, themes & WOFF2 font bundling | Browser / Client (`@hummingbird/design-system`) | Build pipeline (`vite.config.ts`) | StyleX compiles CSS variables and static classes at build time; `@fontsource` WOFF2 files are hashed and bundled locally into `dist/assets/` for air-gap safety. |
| Theme persistence, Sidebar collapse, Command Palette, Tenant/Demo UI state | Browser / Client (`@hummingbird/shell` Redux `uiShellSlice`) | `localStorage` | Ephemeral UI layout and workspace state belongs in Redux (`uiShellSlice`) with `localStorage` persistence; never round-trips to backend on every toggle. |
| Auth session state (Bearer token, SSO exchange, Demo flag) | Browser / Client (`@hummingbird/shell` Redux `authSlice`) | API / Backend (`/api/v1/enterprise/sso/*`) | `authSlice` stores the active Bearer token & tenant context for `apiFetch`; actual SAML/OIDC validation and RBAC enforcement remain in FastAPI (`api/app/routers/enterprise.py:261-327`). |
| Native Top-Layer Modals, Drawers, Popovers & Toasts | Browser / Client (`@hummingbird/design-system` primitives) | — | Browser-native `<dialog showModal() closedby="any">` and `popover="auto"` manage top-layer stacking, `Esc` dismissal, and inert background natively without z-index wars. |

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `@stylexjs/stylex` | `^0.19.2` (verified `0.19.2`) | Zero-runtime atomic CSS-in-JS & typed theme variables | Already installed and configured in `ui/package.json:18,27-28` and `ui/vite.config.ts:3,32-39` (`@stylexjs/unplugin`). |
| `react` / `react-dom` | `^19.3.1` | UI rendering & native custom/DOM attribute support | Installed (`ui/package.json:21-22`); `@types/react@19.1.0` natively includes `closedby` on `DialogHTMLAttributes` (`index.d.ts:3194`) and `popover` (`index.d.ts:2940`). |
| `react-router` | `^8.5.3` | `HashRouter`, `NavLink`, `useNavigate`, lazy route splitting | Installed (`ui/package.json:24`) and used by `AppShell.tsx:2` & `AppRouter.tsx:2`. |
| `@reduxjs/toolkit` | `^2.16.0` | `uiShellSlice`, `authSlice`, `combineSlices` lazy MFE injection | Installed (`ui/package.json:17`) and wired in `ui/packages/shell/src/store/store.ts:1-26`. |
| `vite` | `^8.4.1` | Dev server & production bundler (Rolldown) | Installed (`ui/package.json:36`); bundles local CSS/WOFF2 assets with zero external network calls. |

### Supporting (New Packages to Install in Phase 7)
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `@fontsource/plus-jakarta-sans` | `5.3.0` | Self-hosted WOFF2/CSS for UI & headings (weights 400, 500, 600, 700) | Import `@fontsource/plus-jakarta-sans/400.css`, `500.css`, `600.css`, `700.css` in `ui/packages/shell/src/main.tsx` so Vite bundles only Latin/needed subsets locally. |
| `@fontsource/jetbrains-mono` | `5.3.0` | Self-hosted WOFF2/CSS for telemetry, PromQL, IDs (weights 400, 500) | Import `@fontsource/jetbrains-mono/400.css`, `500.css` in `ui/packages/shell/src/main.tsx` for tabular-numeral telemetry alignment. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Native `<dialog>` + `popover` | Radix UI / Headless UI / Floating UI | Adds external dependencies and JS focus-trap/portal complexity; native `<dialog showModal() closedby="any">` and `popover` are Baseline and zero-KB. |
| `@fontsource/*` WOFF2 packages | Google Fonts `<link>` or system-ui only | Google Fonts `<link>` violates air-gapped enterprise deployment (`init.md`, `SAAS-01b`); system-ui alone lacks consistent executive typography and tabular monospace across Linux/Windows/macOS. |
| StyleX `defineVars` + `createTheme` | Tailwind CSS or CSS Modules | Codebase already uses StyleX 0.19.2 across all 9 packages (`ui/packages/*/src/*.stylex.ts`); switching would break all 7 MFEs. |

**Installation:**
```bash
# Run inside ui/
npm install @fontsource/plus-jakarta-sans@5.3.0 @fontsource/jetbrains-mono@5.3.0
```

**Version verification (ran in this session):**
- `npm view @fontsource/plus-jakarta-sans version` -> `5.3.0` (`repository.url`: `git+https://github.com/fontsource/font-files.git`, no `postinstall` script) `[VERIFIED: npm registry]`
- `npm view @fontsource/jetbrains-mono version` -> `5.3.0` (`repository.url`: `git+https://github.com/fontsource/font-files.git`, no `postinstall` script) `[VERIFIED: npm registry]`
- `npm view @stylexjs/stylex version` -> `0.19.2` (matches `ui/package.json:18`) `[VERIFIED: npm registry]`

## Package Legitimacy Audit

> `gsd_run query package-legitimacy check` was not invoked directly; registry metadata, repository URLs, and `postinstall` script absence were verified via `npm view` in this session.

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `@fontsource/plus-jakarta-sans` (`5.3.0`) | npm | Established (`@fontsource` org) | High (standard self-hosted font pkg) `[ASSUMED]` | `github.com/fontsource/font-files` `[VERIFIED: npm view]` | `[OK]` | Approved (no `postinstall` script) |
| `@fontsource/jetbrains-mono` (`5.3.0`) | npm | Established (`@fontsource` org) | High (standard self-hosted font pkg) `[ASSUMED]` | `github.com/fontsource/font-files` `[VERIFIED: npm view]` | `[OK]` | Approved (no `postinstall` script) |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### 1. StyleX 0.19.2 + React 19.3.1 + Vite 8.4.1 & Self-Hosted Font Bundling

- **Vite + StyleX wiring:** `ui/vite.config.ts:32-39` already configures `@stylexjs/unplugin` (`stylex.vite`) with `devMode: isTest ? 'off' : 'full'`, workspace `aliases` (`ui/vite.config.ts:14-26`), and `unstable_moduleResolution: { type: 'commonJS', rootDir }`.
- **Vitest mocking:** `ui/packages/shell/src/vitest.setup.ts:3-9` mocks `@stylexjs/stylex` (`defineVars`, `createTheme`, `create`, `keyframes`, `props`) so unit tests run in `jsdom` without Babel/StyleX transform overhead.
- **Self-hosted WOFF2 bundling:**
  - Import only the exact weights needed in `ui/packages/shell/src/main.tsx` (before `./base.css` or right after):
    ```ts
    import '@fontsource/plus-jakarta-sans/400.css';
    import '@fontsource/plus-jakarta-sans/500.css';
    import '@fontsource/plus-jakarta-sans/600.css';
    import '@fontsource/plus-jakarta-sans/700.css';
    import '@fontsource/jetbrains-mono/400.css';
    import '@fontsource/jetbrains-mono/500.css';
    ```
  - **Critical:** Import specific weight CSS files (`400.css`, `500.css`, etc.) rather than the bare package root (`@fontsource/plus-jakarta-sans` only loads weight 400). Importing per-weight CSS causes Vite 8 to emit only the referenced `.woff2` files into `dist/assets/` (no `.woff` or external URLs).
  - Update `tokens.stylex.ts:35-38`:
    - `fontSans`: `'"Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'`
    - `fontMono`: `'"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'`
  - **Air-gap guarantee:** `ui/index.html:1-13` currently has zero `<link rel="stylesheet">` or `<script src="https://...">` tags; keep it strictly free of external origins. Verify post-build with a grep on `dist/` for `http://` and `https://` and a Playwright network-request assertion.

### 2. Charcoal Black + Precision Teal + Alabaster Light Palette & WCAG AA Verification

Exact luminance/contrast ratios calculated in this session (`node` WCAG 2.1 relative luminance formula):

| Token | Charcoal Dark | Alabaster Light | Verified Contrast (WCAG AA >= 4.5:1) |
|---|---|---|---|
| `bgCanvas` | `#121417` | `#F5F6F8` | Canvas backdrop |
| `bgSurface` | `#181B20` | `#FFFFFF` | Card/sidebar/table surface |
| `bgSurfaceElevated` | `#1E2228` | `#F0F2F5` | Modals, drawers, command palette |
| `bgSurfaceHover` | `#262B33` | `#E6E9EF` | Interactive row/nav hover |
| `bgInput` | `#0F1114` | `#FFFFFF` | Form inputs (darkened slightly from `#0d1422` to match `#121417` charcoal) |
| `bgSkeletonBase` | `#1E2228` | `#E6E9EF` | Skeleton base |
| `bgSkeletonHighlight` | `#2A2F38` | `#F5F6F8` | Skeleton shimmer |
| `borderSubtle` | `#2A2F38` | `#E2E6ED` | 1px structural hairlines |
| `borderStrong` | `#3A414D` | `#CBD2DF` | Focus dividers, input borders |
| `textPrimary` | `#F3F5F7` | `#14171C` | **Dark:** `16.88:1` on `#121417`, `15.80:1` on `#181B20`, `14.62:1` on `#1E2228`. **Light:** `16.61:1` on `#F5F6F8`, `17.96:1` on `#FFFFFF`. |
| `textSecondary` | `#B8C0CC` | `#475161` | **Dark:** `9.41:1` on `#181B20`. **Light:** `8.02:1` on `#FFFFFF`. |
| `textMuted` | `#8B94A3` *(adjusted from `#7D8694`)* | `#5E6778` *(adjusted from `#6B7586`)* | **Dark:** `5.22:1` on `#1E2228`, `4.65:1` on `#262B33` (`#7D8694` was `4.34:1` on `#1E2228`). **Light:** `5.27:1` on `#F5F6F8`, `5.08:1` on `#F0F2F5` (`#6B7586` was `4.30:1` on `#F5F6F8`). |
| `textOnAccent` | `#04121D` | `#FFFFFF` | **Dark:** `7.60:1` on `#14B8A6`. **Light:** `5.47:1` on `#0F766E`. |
| `accentPrimary` | `#14B8A6` | `#0F766E` *(adjusted from `#0D9488`)* | **Dark:** `6.94:1` on `#181B20`. **Light:** `5.47:1` on `#FFFFFF`, `4.88:1` on `#F0F2F5` (`#0D9488` failed at `3.74:1`). |
| `accentPrimaryHover` | `#2DD4BF` | `#115E59` | Hover state for primary CTAs |
| `accentSoft` | `rgba(20, 184, 166, 0.14)` | `rgba(15, 118, 110, 0.10)` | Active nav pill / soft badge background |
| `accentSecondary` *(new)* | `#3B82F6` | `#2563EB` | **Dark:** `4.69:1` on `#181B20`. **Light:** `5.17:1` on `#FFFFFF`. |
| `accentSecondarySoft` *(new)* | `rgba(59, 130, 246, 0.14)` | `rgba(37, 99, 235, 0.10)` | Secondary highlight / selected 3D node |
| `statusOk` | `#10B981` | `#047857` *(adjusted from `#059669`)* | **Dark:** `6.81:1` on `#181B20`. **Light:** `5.48:1` on `#FFFFFF`. |
| `statusWarn` | `#F59E0B` | `#B45309` *(adjusted from `#D97706`)* | **Dark:** `8.04:1` on `#181B20`. **Light:** `5.02:1` on `#FFFFFF`. |
| `statusCrit` | `#EF4444` | `#DC2626` | **Dark:** `4.59:1` on `#181B20`. **Light:** `4.83:1` on `#FFFFFF`. |
| `chartGrid` | `#242933` | `#E2E6ED` | ECharts grid hairlines |
| `chartAxis` | `#64748B` | `#64748B` | ECharts axis labels |
| `chartTooltipBg` | `#1E2228` | `#FFFFFF` | ECharts floating tooltip |

### 3. Modern Web Guidance Primitives in React 19 TypeScript

Verified in `ui/node_modules/@types/react/index.d.ts`:
- `DialogHTMLAttributes<T>` (`index.d.ts:3193-3198`) natively types `closedby?: "any" | "closerequest" | "none" | undefined;`, `onCancel`, `onClose`, `open`. No custom module augmentation is required.
- `HTMLAttributes<T>` (`index.d.ts:2939-2942`) natively types `popover?: "" | "auto" | "manual" | "hint" | undefined;`, `popoverTargetAction`, `popoverTarget`.
- **Modal / CommandPalette / AuthModal pattern:**
  - Use `<dialog ref={dialogRef} closedby="any" onClose={...} aria-labelledby={titleId}>` opened imperatively via `dialogRef.current?.showModal()` in `useEffect` when `open` becomes `true`, and `dialogRef.current?.close()` when `open` becomes `false`.
  - Never pass both `open={true}` prop AND call `showModal()` — React setting `open` attribute puts `<dialog>` in non-modal mode and throws `InvalidStateError` when `showModal()` is subsequently called. Always control modal `<dialog>` exclusively via `showModal()` / `close()`!
  - Reset `dialog.returnValue = ''` on close.
  - Do NOT add redundant `role="dialog"` or `aria-modal="true"` on native `<dialog>` opened with `showModal()` (native semantics already provide both).
  - Style `dialog:modal` and `dialog::backdrop` in `base.css` (or StyleX pseudo-elements) with `overscroll-behavior: contain` and `backdrop-filter: blur(4px)` so background scroll is locked while the modal is open.
- **Drawer pattern (`Drawer` primitive):**
  - Blocking side drawer (e.g., Auth / Confirmation / Detail): `<dialog>` with `showModal()`, `closedby="any"`, anchored right (`margin-inline-start: auto; height: 100dvh; max-height: 100dvh;`), `overscroll-behavior: contain`.
  - Non-blocking inspector drawer (optional `blocking={false}`): `<div popover="manual" ref={...}>` or `<dialog>` with `show()`, allowing background canvas interaction.
- **Popover / Tenant Switcher / User Menu pattern:**
  - Native `popover="auto"` (`popoverTarget={menuId}`) for lightweight dropdowns (Tenant/Workspace switcher, User/Auth menu) — browser handles light-dismiss on outside click and `Esc` automatically, plus `::backdrop` or top-layer placement above sticky headers and WebGL canvases.
- **Toast / Live Notification Region:**
  - `popover="manual"` top-right stack (`role="status"` / `aria-live="polite"`) or fixed top-layer container with `ToastProvider` / `useToast()` or Redux/event-driven queue, auto-dismissing with `prefers-reduced-motion` support.
- **Container Queries & `color-scheme`:**
  - `ui/index.html:6` and `ui/packages/shell/src/base.css:7-9` already declare `color-scheme: dark light`, and `AppShell.tsx:44-47` sets `document.documentElement.style.colorScheme = resolved` and `document.documentElement.dataset.theme = resolved`.
  - Apply `containerType: 'inline-size'` on main workspace / card-grid wrappers so responsive grids adapt to sidebar collapse (240px vs 64px) rather than only viewport width.
- **jsdom 26.1.0 Testing Shim (REQUIRED in `vitest.setup.ts`):**
  - Probed `jsdom@26.1.0`: `HTMLDialogElement.prototype.showModal`, `show`, `close`, and `HTMLElement.prototype.showPopover`, `hidePopover`, `togglePopover` are ALL `undefined`.
  - Add an idempotent polyfill in `ui/packages/shell/src/vitest.setup.ts` that:
    - Implements `HTMLDialogElement.prototype.showModal` / `show` (sets `open` attribute + `aria-modal="true"` for `showModal`) and `close(returnValue?)` (removes `open`, sets `returnValue`, dispatches `new Event('close')`).
    - Implements `HTMLElement.prototype.showPopover` / `hidePopover` / `togglePopover` (toggles `data-popover-open="true"` and dispatches `Event('toggle')`).
    - Also handles `[popovertarget]` click delegation in `jsdom` if needed, or tests call `togglePopover()` / `button.click()` wired cleanly.

### 4. Backward-Compatibility Contract with All 7 Existing MFEs

Every MFE import observed in `ui/packages/mfe-*/src/` MUST remain unbroken:

| Package | Imports from `@hummingbird/design-system` | Imports from `@hummingbird/shell` | Compatibility Guarantee |
|---|---|---|---|
| `mfe-metrics` | `tokens.stylex`, `Badge`, `Button`, `Card`, `ChartSkeleton`, `EmptyState`, `Input`, `Select` | `apiFetch`, `rootReducer`, `useAppDispatch`, `useAppSelector`, `ResolvedTheme` | All existing exports & prop signatures unchanged; `ResolvedTheme` stays `'dark' \| 'light'`. |
| `mfe-hosts` | `tokens.stylex`, `Badge`, `Button`, `Card`, `EmptyState`, `Input`, `TableRegion`, `TableSkeleton` | `apiFetch`, `rootReducer`, `navigateToHost`, `useAppDispatch`, `useAppSelector` | `navigateToHost({ hostId, route })` preserved. |
| `mfe-logs` | `tokens.stylex`, `Badge`, `Button`, `Card`, `EmptyState`, `Input`, `Select`, `TableRegion`, `TableSkeleton` | `apiFetch`, `rootReducer`, `setSelectedHostId`, `useAppDispatch`, `useAppSelector` | `setSelectedHostId` preserved. |
| `mfe-alerts` | `tokens.stylex`, `Badge`, `Button`, `Card`, `CardListSkeleton`, `EmptyState`, `Input`, `Select` | `apiFetch`, `rootReducer`, `useAppDispatch`, `useAppSelector` | All exports preserved. |
| `mfe-incidents` | `tokens.stylex`, `Badge`, `Button`, `Card`, `CardListSkeleton`, `EmptyState` | `apiFetch`, `rootReducer`, `useAppDispatch`, `useAppSelector` | `AiEvidenceDrawer` (`mfe-incidents/src/AiEvidenceDrawer.tsx:86-92`) continues to work untouched until Phase 11 (`SAAS-05b`). |
| `mfe-topology` | `tokens.stylex`, `Badge`, `Button`, `Card`, `ChartSkeleton`, `EmptyState`, `TableRegion` | `apiFetch`, `rootReducer`, `useAppDispatch`, `useAppSelector`, `ResolvedTheme`, `createAppStore`, `setToken` | `createAppStore`, `setToken`, `ResolvedTheme` preserved. |
| `mfe-admin` | `tokens.stylex`, `Badge`, `Button`, `Card`, `CardListSkeleton`, `EmptyState`, `Input`, `Select`, `TableRegion` | `apiFetch`, `rootReducer`, `useAppDispatch`, `useAppSelector`, `createAppStore` | `createAppStore` & SSO endpoints (`/api/v1/enterprise/sso/providers`, `/api/v1/enterprise/sso/saml/exchange` in `api/app/routers/enterprise.py:261-327`) preserved. |

**Shell State & Route Contract:**
- `MfeRoute` in `uiShellSlice.ts:3-10` keeps all 7 existing routes (`'metrics' | 'hosts' | 'logs' | 'alerts' | 'incidents' | 'topology' | 'admin'`). Future routes (`'overview' | 'connections'`) can be added as optional/placeholder or in Phases 9–10; **`AppRouter.tsx:90` wildcard `*` stays `<Navigate to="/metrics" replace />` in Phase 7** so `AppShell.test.tsx:63,229-231` (which renders at `/metrics` and expects `metric-chart`) continues to pass without breaking existing tests.
- `authSlice.ts:3-24` keeps `token: string` (initialized to `DEFAULT_DEV_TOKEN`) and `setToken(string)`, while adding `tenantId: string` (default `'default'`), `authMethod: 'dev-token' | 'api-token' | 'sso'`, `userLabel: string`, `signOut()`, and `setAuthSession(...)`.
- `uiShellSlice.ts:58-72` keeps `route`, `themeMode`, `systemTheme`, `selectedHostId`, `THEME_STORAGE_KEY = 'hummingbird.themeMode'`, while adding `sidebarCollapsed: boolean` (persisted to `hummingbird.sidebarCollapsed`), `dataMode: 'live' | 'demo'` (persisted to `hummingbird.dataMode`), and `commandPaletteOpen: boolean`.

### 5. Recommended Project Structure (Phase 7 Additions)

```
ui/packages/
├── design-system/src/
│   ├── index.ts                 # Re-export existing + Modal, Drawer, PopoverMenu, Toast, CommandPalette, Sidebar
│   ├── tokens.stylex.ts         # Charcoal + Teal + Cobalt + Alabaster tokens + Plus Jakarta Sans / JetBrains Mono
│   ├── themes.stylex.ts         # darkTheme (Charcoal) & lightTheme (Alabaster) with WCAG AA ratios
│   └── primitives/
│       ├── Controls.tsx         # Existing Card, Button, Input, Select, Badge, TableRegion, EmptyState
│       ├── Skeleton.tsx         # Existing skeletons (using updated bgSkeletonBase/Highlight)
│       ├── Dialog.tsx           # Native <dialog closedby="any"> Modal + Drawer primitives
│       ├── Popover.tsx          # Native popover="auto" menu trigger/panel
│       ├── CommandPalette.tsx   # Cmd+K / Ctrl+K <dialog> search & route/host jump
│       ├── Sidebar.tsx          # Collapsible 240px/64px left nav rail + mobile drawer
│       └── Toast.tsx            # Top-layer / live-region toast stack
└── shell/src/
    ├── base.css                 # color-scheme, dialog:modal & ::backdrop overscroll-behavior: contain
    ├── main.tsx                 # Self-hosted @fontsource/* imports (400/500/600/700 + mono 400/500)
    ├── vitest.setup.ts          # StyleX mock + jsdom HTMLDialogElement & popover polyfills
    ├── layout/
    │   ├── AppShell.tsx         # Sidebar + Topbar (Tenant switcher, Cmd+K, Live/Demo toggle, Theme, Auth trigger)
    │   ├── AppShell.stylex.ts   # Charcoal SaaS layout styles + container-type: inline-size
    │   └── AuthModal.tsx        # Native <dialog> Sign-In / API Token / SAML SSO exchange modal
    └── store/
        ├── uiShellSlice.ts      # + sidebarCollapsed, dataMode ('live' | 'demo'), commandPaletteOpen
        └── authSlice.ts         # + tenantId, authMethod, userLabel, setAuthSession, signOut
```

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Modal focus trap, `Esc` key, backdrop click-outside | Custom `div` overlay + `keydown` listener + `tabindex` trap | Native `<dialog ref={...} closedby="any">` + `showModal()` | Browser handles top-layer stacking, `inert` background, focus restoration, and light dismiss natively. |
| Dropdown positioning / outside-click close | `document.addEventListener('mousedown', ...)` + z-index | Native `popover="auto"` + `popoverTarget` | Auto-dismisses on outside click or `Esc`, renders in browser top layer above sticky headers & WebGL canvases. |
| Self-hosted web fonts | Manual `@font-face` rules + downloading `.ttf` files | `@fontsource/plus-jakarta-sans` & `@fontsource/jetbrains-mono` | Pre-sliced `.woff2` subsets with clean CSS; Vite 8 hashes and bundles them into `dist/assets/` with zero CDN calls. |
| Custom CSS variable theme engine | React Context + inline `style` objects on every component | StyleX `defineVars` + `createTheme` (`darkTheme` / `lightTheme`) | Already integrated with `@stylexjs/unplugin` across all 9 packages. |

## Common Pitfalls

### Pitfall 1: Calling `showModal()` on a `<dialog open={true}>` Element
**What goes wrong:** React renders `<dialog open>` and then `useEffect` calls `dialogRef.current.showModal()`, throwing `DOMException: Failed to execute 'showModal' on 'HTMLDialogElement': The element already has an 'open' attribute.`
**Why it happens:** Mixing declarative `open` prop with imperative `showModal()`.
**How to avoid:** Never pass `open` as a JSX prop on modal `<dialog>`. Control it solely via `showModal()` / `close()` inside `useEffect`.
**Warning signs:** Console `InvalidStateError` when opening `AuthModal` or `CommandPalette` in a real browser.

### Pitfall 2: StyleX Shorthand/Longhand Conflicts & CSS Pseudo-Elements (`::backdrop`)
**What goes wrong:** StyleX forbids shorthand properties like `border` or `padding` in favor of `borderWidth`/`borderStyle`/`borderColor` (`Controls.tsx:8-10`), and `dialog::backdrop` / `dialog:modal` global rules are cleaner in `base.css`.
**Why it happens:** StyleX strict property typing rejects shorthands and top-layer `::backdrop` pseudo-element styling can fail typecheck.
**How to avoid:** Keep `dialog:modal`, `dialog::backdrop`, and `[popover]` top-layer `overscroll-behavior: contain` rules in `ui/packages/shell/src/base.css` using StyleX-generated or CSS custom properties, and always use longhand properties in `.stylex.ts` files.

### Pitfall 3: `jsdom` Missing `<dialog>` and `popover` APIs Breaking Vitest
**What goes wrong:** Calling `dialogRef.current.showModal()` or `el.showPopover()` in Vitest throws `TypeError: ...showModal is not a function`.
**Why it happens:** `jsdom@26.1.0` does not implement `HTMLDialogElement.prototype.showModal`/`close` or `HTMLElement.prototype.showPopover` (verified via node probe).
**How to avoid:** Add the `HTMLDialogElement` and `popover` polyfills in `ui/packages/shell/src/vitest.setup.ts` before any Phase 7 component tests run.

### Pitfall 4: Breaking Existing `AppShell.test.tsx` Selectors
**What goes wrong:** Removing the header `Bearer Token` input (`AppShell.tsx:98-107`) or changing nav link labels (`AppShell.tsx:20-28`) breaks `AppShell.test.tsx` or `mfe-*` tests.
**Why it happens:** `AppShell.test.tsx:218-227,291-321` queries `data-testid="app-shell"`, `data-theme`, buttons `'Light'`/`'Dark'`, and links `'Host Inventory'`, `'Alert Rules'`, `'Incidents'`, `'Topology'`, `'Admin & Governance'`.
**How to avoid:** Keep `data-testid="app-shell"`, `data-theme={resolved}`, theme buttons `'System'`/`'Dark'`/`'Light'`, and exact `NAV_ITEMS` labels (`'Live Metrics'`, `'Host Inventory'`, `'Log Explorer'`, `'Alert Rules'`, `'Incidents'`, `'Topology'`, `'Admin & Governance'`) on the sidebar `NavLink`s. Move the Bearer token input inside `AuthModal` (opened from the Topbar auth chip).

## Comprehensive Test & Browser Verification Matrix

### 1. Vitest + jsdom Unit & Integration Tests (Automated via `npm test`)
| Test Suite | Coverage & Assertions | `jsdom` Shim Required |
|---|---|---|
| `design-system` primitives (`Dialog.test.tsx`, `CommandPalette.test.tsx`, `Sidebar.test.tsx`) | `Modal` opens via `showModal()`, closes on `onClose` & `Close` button; `Drawer` renders header/body/actions; `CommandPalette` opens on `Ctrl+K`/`Meta+K`, filters routes/hosts, navigates on `Enter`; `Sidebar` toggles collapsed (`64px`) vs expanded (`240px`) with `aria-expanded`. | `HTMLDialogElement.prototype.showModal` / `close` + `HTMLElement.prototype.showPopover` / `hidePopover` / `togglePopover` in `vitest.setup.ts`. |
| `shell` (`AppShell.test.tsx` + `AuthModal.test.tsx`) | Theme toggle (`System` / `Dark` / `Light`) updates `data-theme` & `localStorage['hummingbird.themeMode']`; `dataMode` (`Live` / `Demo`) persists to `localStorage['hummingbird.dataMode']`; `Sidebar` collapse persists; `AuthModal` updates `authSlice.token` & `tenantId` and supports SAML SSO exchange (`POST /api/v1/enterprise/sso/saml/exchange`) + Sign Out; all 7 lazy MFE routes still mount and pass. | Same `vitest.setup.ts` shim + mocked `fetch`. |

### 2. Browser E2E Verification Matrix (Chrome DevTools MCP / Playwright against `vite preview` or `vite dev`)
| Test Case | Viewport(s) | Steps & Assertions |
|---|---|---|
| **Air-Gap Zero External Requests** | `1440x900` | Load `#/metrics` -> inspect network requests: `0` requests to external domains (`fonts.googleapis.com`, `fonts.gstatic.com`, `cdn.*`); all `.woff2` fonts load `200` from `/assets/`. |
| **Charcoal Dark & Alabaster Light Parity** | `1440x900` | Verify `getComputedStyle(appShell).backgroundColor === 'rgb(18, 20, 23)'` (`#121417`) in Dark mode; switch to Light -> verify `rgb(245, 246, 248)` (`#F5F6F8`); reload page -> theme persists from `localStorage`. |
| **Responsive Layout & Sidebar Collapse** | `1440x900`, `1280x800`, `375x812` | At `1440px`/`1280px`: sidebar toggles `240px` <-> `64px` with zero horizontal overflow (`document.documentElement.scrollWidth <= window.innerWidth`). At `375px`: sidebar collapses into mobile drawer `<dialog>` trigger without clipping header controls. |
| **Keyboard Navigation & Focus Trap** | `1440x900` | Press `Ctrl+K` / `Cmd+K` -> `CommandPalette` `<dialog>` opens, focus moves to search input, `Tab` cycles inside dialog (inert background), `Esc` closes and restores focus. Open `AuthModal` -> click backdrop (`closedby="any"`) -> modal closes. |
| **Tenant Switcher & Live/Demo Toggle** | `1440x900` | Click Tenant Switcher (`popover="auto"`) -> select tenant -> click outside -> popover light-dismisses. Toggle `Live` <-> `MNC Pitch Demo` -> reload -> mode persists. |

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Node.js & npm | `ui/` build, Vitest, `@fontsource` install | ✓ | `v24.10.0` / `11.6.1` | — |
| Vitest + jsdom | Unit & integration tests | ✓ | `5.1.2` / `26.1.0` | — |
| Playwright CLI | Browser E2E verification | ✓ | Installed (`playwright.exe`) | Chrome DevTools MCP (`chrome-devtools-mcp`) |
| Chrome / Edge | Headless & visual browser audit | ✓ | Installed on host | — |

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Vitest `5.1.2` (`ui/package.json:37`, `ui/vite.config.ts:53-58`) |
| Config file | `ui/vite.config.ts` (`test` block) + `ui/packages/shell/src/vitest.setup.ts` |
| Quick run command | `cd ui; npx vitest run packages/shell/src/AppShell.test.tsx` |
| Full suite command | `cd ui; npm run lint; npm test; npm run build` |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| SAAS-01a | Charcoal Dark & Alabaster Light tokens & theme toggle | unit | `npx vitest run packages/shell/src/AppShell.test.tsx` | ✅ (extend) |
| SAAS-01b | Self-hosted `@fontsource` WOFF2 in `dist/assets/` & zero external URLs | build + E2E | `npm run build` + `Select-String -Path dist -Recurse -Pattern "https?://"` | ❌ Wave 0 |
| SAAS-01c | Native `<dialog closedby="any">`, `popover`, `Drawer`, `Toast`, `CommandPalette`, `Sidebar` | unit + browser | `npx vitest run packages/design-system/` | ❌ Wave 0 |
| SAAS-01d | Collapsible rail, Tenant switcher, `AuthModal` (API token + SSO), Live/Demo toggle | unit + browser | `npx vitest run packages/shell/` | ✅ (extend) |

### Sampling Rate
- **Per task commit:** `cd ui; npm run lint; npm test`
- **Per wave merge:** `cd ui; npm run lint; npm test; npm run build`
- **Phase gate:** Full suite green + browser E2E matrix passing before `/gsd:verify-work`

### Wave 0 Gaps
- [ ] `ui/packages/shell/src/vitest.setup.ts` — add `HTMLDialogElement.prototype.showModal`/`show`/`close` and `HTMLElement.prototype.showPopover`/`hidePopover`/`togglePopover` jsdom polyfills
- [ ] `ui/packages/design-system/src/__tests__/Primitives.test.tsx` — unit tests for `Modal`, `Drawer`, `PopoverMenu`, `CommandPalette`, `Sidebar`, `Toast`
- [ ] `ui/packages/shell/src/AuthModal.test.tsx` — unit tests for API token, SAML SSO exchange, and Sign Out

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|------------------|
| V2 Authentication | yes | Bearer token & SAML SSO exchange (`POST /api/v1/enterprise/sso/saml/exchange` in `api/app/routers/enterprise.py:302`) via `AuthModal`; mask token input (`type="password"`), never log tokens. |
| V3 Session Management | yes | `authSlice` stores token in memory (Redux); explicit `signOut()` clears token and resets user state. |
| V4 Access Control | yes | Tenant switcher propagates `tenantId` (`X-Tenant-ID` or scoped token); backend Postgres RLS enforces isolation. |
| V5 Input Validation | yes | React JSX text rendering (XSS-safe), validate non-empty token/tenant inputs in `AuthModal`. |
| V6 Cryptography | no | Handled server-side in FastAPI. |

## Sources

### Primary (HIGH confidence)
- Repository files read in full this session: `ui/package.json`, `ui/vite.config.ts`, `ui/index.html`, `ui/tsconfig.base.json`, `ui/packages/design-system/src/index.ts`, `tokens.stylex.ts`, `themes.stylex.ts`, `Controls.tsx`, `Skeleton.tsx`, `ui/packages/shell/src/index.ts`, `main.tsx`, `base.css`, `vitest.setup.ts`, `AppShell.tsx`, `AppShell.stylex.ts`, `AppRouter.tsx`, `AppShell.test.tsx`, `uiShellSlice.ts`, `authSlice.ts`, `store.ts`, `client.ts`, `mfe-incidents/src/AiEvidenceDrawer.tsx`, `ai-workspace/plans/hummingbird-saas-ui-research.md`.
- `@types/react@19.1.0` (`ui/node_modules/@types/react/index.d.ts:2939-2942,3193-3198`) — verified `closedby` and `popover` type definitions.
- `jsdom@26.1.0` node probe — verified `showModal`/`close`/`showPopover` are `undefined`.
- `npm view` — verified `@fontsource/plus-jakarta-sans@5.3.0`, `@fontsource/jetbrains-mono@5.3.0`, `@stylexjs/stylex@0.19.2`.
- WCAG 2.1 luminance calculation via Node script — verified exact contrast ratios for Charcoal Dark and Alabaster Light tokens.

### Secondary (MEDIUM confidence)
- `ai-workspace/plans/hummingbird-saas-ui-research.md:58-63` — Modern Web Guidance (`dialog`, `light-dismiss-a-dialog`, `responsive-table`, `dark-mode`, `css-layout`, `navigation-drawer`) summary.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions verified in `ui/package.json`, `npm view`, and `npm run build`/`npm test`.
- Architecture & Backward Compatibility: HIGH — all 7 MFE import graphs grepped and existing `AppShell.test.tsx` verified.
- Contrast & Accessibility: HIGH — mathematically verified via WCAG 2.1 luminance formula; `jsdom` gaps probed directly.

**Research date:** 2026-12-06
**Valid until:** 2027-01-05 (30 days — stable frontend dependencies)
