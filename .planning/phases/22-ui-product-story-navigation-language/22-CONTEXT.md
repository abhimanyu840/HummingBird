# Phase 22 (U1): Product Story, Navigation and Language — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 2, Section 3, Section 4, Section 5 Phase U1, Section 9)
**Milestone:** v2.5 UI/UX Overhaul (User-First, SaaS-Grade, Pitch-Ready)
**Goal:** Replace internal component jargon and inconsistent naming with a task-oriented Information Architecture, role-based navigation, centralized plain-language copy (`en.json`), a standard PageHeader, hidden technical details, simplified header, honest Scope page, and dynamic browser title/favicon.

## Scope (Phase U1 Tasks: `U1-01..U1-08`)

- **U1-01: Implement new IA (Section 3.1)**
  - New sidebar groups and names:
    - `(top)`: **Home** (replaces Command Center; `#/overview` / `#/home`)
    - `Monitor`: **Servers & Devices** (replaces Monitored Estate), **Service Map** (replaces Service Topology), **Metrics** (replaces Performance), **Logs** (replaces Log Stream)
    - `Respond`: **Problems** (replaces Problems & RCA), **Alert Rules** (replaces Alert Policies)
    - `Report` (new): **Dashboards**, **Reports**, **Service Health (SLOs)** (part of SLA & Governance; clean empty/placeholder states or routes if backend not yet built in U13/U14)
    - `Connect`: **Add Data / Integrations** (replaces Integrations Hub)
    - `Admin`: **Users & Access**, **Data & Privacy**, **Audit Log**, **Settings & License** (Admin group only for admin roles)
    - `(footer)`: **Help** (Glossary, Scope, Guides)
  - Page title **must equal** the nav label (no `Admin & Governance` under `SLA & Governance`).
  - Max 9 top-level items visible to a standard user (`Viewer` / `Operator`); `Admin` group only for `admin` roles.
  - **NOC Wallboard** moves into **Home** as a `"Wallboard"` button/menu, not a permanent header button.
  - Old routes (`#/overview`, `#/hosts`, `#/topology`, `#/metrics`, `#/logs`, `#/incidents`, `#/alerts`, `#/connections`, `#/admin`) must continue to work or redirect cleanly so existing links and Phase U0 tests don't break.
- **U1-02: Role-based navigation**
  - `viewer`, `operator`, and `admin` see only appropriate items; hidden items are not shown greyed unless helpful for upgrade/permission. Tested per role.
- **U1-03: Central copy file and glossary (Section 3.2 / 3.3)**
  - All UI copy in `ui/packages/shell/src/i18n/en.json` (with a lightweight `t()` / `useI18n()` helper exported from `@hummingbird/shell`).
  - Apply plain-language replacements everywhere (Section 3.2): e.g., `ClickHouse / Live Push / Stream` -> `"Live"` vs `"History"`, `Deterministic RCA` -> `"Likely cause"` + `"How we know"`, `Entity Resolution / Merge Links` -> `"Possible duplicate servers"`, `CMDB Accuracy Diff` -> `"Inventory check"`, `Monitored Estate` -> `"Servers & Devices"`, `Agentless collector` -> `"Remote monitoring (no software on the server)"`, `Aggregation: Raw (none)` -> `"Show: Each reading / Average / Max / 95th percentile"`, `Tenant` -> `"Workspace"`.
  - Ship `Help > Glossary` listing every technical term with plain-language definitions.
- **U1-04: Page header component**
  - Standard `PageHeader` component in `@hummingbird/design-system`: title (matching nav label), one-line purpose, primary action (top right), optional secondary controls/freshness badge, and `"Help"` link; used across all pages.
- **U1-05: Move technical details behind "Technical details"**
  - Remove `ClickHouse`, `Gorilla+ZSTD`, `mTLS :9443`, `COSE`, `Cytoscape` chips/labels from default views; move behind an expandable `"Show technical details"` section (and Admin > System).
- **U1-06: Header simplification (`F-37`)**
  - Header contains: workspace switcher (only if `>1` workspace), global search, notifications bell (placeholder/popover if U20 not built), help link, profile menu.
  - Move **Wallboard** button into Home (`OverviewView` / `HomeView`), remove from permanent top header.
  - Move **Theme toggle** into the profile menu.
- **U1-07: "What this app does and doesn't do" page**
  - `Help > Scope` with the honest scope list from Section 2 (does NOT replace deep code-level APM, does NOT do browser/mobile RUM/session replay, does NOT do security scanning/SIEM, does NOT manage end-user devices), plus the 3 promises; linked from Home footer/Help.
- **U1-08: Browser title and favicon per page**
  - Dynamic `document.title = "{PageName} · {ProductName}"` per route; `ProductName` and tagline come from a single brand config token (supporting `NAME-03`).

## Constraints & Hard Rules
- **Offline / Air-gapped:** No external CDNs, fonts, scripts, or images.
- **Preserve U0 truth guarantees:** Keep `summarySlice` counts, `ErrorPanel`, `FreshnessBadge`, `DEMO DATA` banner, `data-testid="nav-badge-incidents"` / `nav-badge-alerts`, and `e2e/truth.spec.ts` passing (update route/label selectors in tests cleanly if labels change, and keep old hash routes redirecting cleanly).
- **Do NOT include U2+ tasks** (Setup checklist, Add-a-server wizard, Login LDAP removal `U3-01`, etc.) — stick strictly to `U1-01..U1-08`.
