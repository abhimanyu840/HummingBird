# Roadmap: Hummingbird

## Milestones

- ✅ **v1.0 MVP** — Phases 1–6 (shipped 2026-12-06)
- ✅ **v2.1 Agent Power & Optimization** — Phases 1–4 ([archive](milestones/v2.1-agent-power-ROADMAP.md), shipped 2026-12-06)
- 🚧 **v2.3 Validation, Hardening & Gap Closure** — Phases 16–19a/b/c (**Active Milestone** per [02-improvement.md](../ai-workspace/prompts/specs/02-improvement.md), [plan](../ai-workspace/plans/hummingbird-v2.3-improvement-plan-v2.md))
- ✅ **v2.2 Universal Telemetry Ingestion & Custom JSON** — Phases 12–15 (committed at `7d963e1`, pending `HK-01` human security review; [plan](../ai-workspace/plans/hummingbird-v2.2-universal-telemetry-plan.md))
- ⏸️ **v2.0 Enterprise SaaS UI & Connections Hub** — Phases 7, 8, 9 shipped; Phases 10, 11 queued ([plan](../ai-workspace/plans/hummingbird-v2-saas-ui-plan.md))
- ⏸️ **v2.4 Enterprise Differentiators** — Phase 20 (`DIFF-01..07`, strictly blocked until Steps 1–4 complete; [plan](../ai-workspace/plans/hummingbird-v2.4-differentiators-plan.md))
- 🚧 **v2.5 UI/UX Overhaul (User-First, SaaS-Grade, Pitch-Ready)** — Phases 21–41 (`U0`–`U20` per [03-improvement-ui.md](../ai-workspace/prompts/specs/03-improvement-ui.md); supersedes v2.0 Phases 10–11 where conflicting)

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1–6) — SHIPPED 2026-12-06</summary>

- [x] Phase 1: Foundations, Contracts & Dev Stack (3/3 plans) — completed 2026-12-05
- [x] Phase 2: Vertical Slice & Agent Footprint Gate (5/5 plans) — completed 2026-12-05
- [x] Phase 3: MVP Host Collection, Agentless Collectors & Alerting (5/5 plans) — completed 2026-12-05
- [x] Phase 4: Unified Topology, Alert Correlation & ServiceNow CMDB (5/5 plans) — completed 2026-12-05
- [x] Phase 5: Self-Hosted AI, Dynatrace/ManageEngine Connectors & Enterprise Hardening (5/5 plans) — completed 2026-12-05
- [x] Phase 6: Multi-Output Agent, PromQL Endpoint & Air-Gapped Helm Delivery (4/4 plans) — completed 2026-12-06

</details>

### 🚧 v2.3 Validation, Hardening & Gap Closure (Active — Priority 1, Pilot-Ready Gate First)

- [ ] **Phase 16 (Steps 1–2): Stabilize, Decide & Lock** (`STAB-01..09`, `SEC-10a..d`, `SEC-16a..g`, `NAME-01..04`, `CLAIM-01..04`) — Branch/split PRs, human security review, green Linux CI, ADRs, disable hand-rolled SAML, key hierarchy, naming/trust domain, claims & air-gap egress proof
- [ ] **Phase 17 (Step 4): Agent on Linux & Packaging** (`AGT-10..22`) — Linux distro matrix + musl + ARM64, Linux RSS/CPU benchmarks, `.deb`/`.rpm`/MSI packaging, canary rollback, CI footprint gate, `unsafe` audit, delete direct DB sinks
- [ ] **Phase 18 (Step 3): Real Systems Early & Platform Self-Monitoring** (`CONN-10..14`, `HA-01`, `HA-09`, `PLAT-10`) — Real ServiceNow/Dynatrace/ManageEngine/Redfish sandboxes, multi-node `k3s`/`k8s`/OpenShift Helm install, `< 30 min` air-gap install, self-monitoring
- [ ] **Phase 19a (Step 5a): Scale & Gateway Design** (`SCALE-10..17`, `GW-01..04`) — Split gateway surface, per-tenant CPU/rate budgets, SSE backpressure (500+ clients), OTLP trace decision, 500k metrics/sec 1h + 24h soak
- [ ] **Phase 19b (Step 5b): HA, DR, Version Matrix & PromQL** (`HA-02..08`, `HA-10`, `PLAT-11`) — ClickHouse/Kafka/Postgres HA, chaos, backup/restore & upgrade drills, N-1/N-2 Postgres/ClickHouse matrix, PromQL conformance
- [ ] **Phase 19c (Step 6): Assurance, Pen Test & Enterprise Completeness** (`AI-10..15`, `CONN-16`, `SEC-18..23`, `PLAT-12..19`, `LIC-01`, `SUP-01`, `DOC-01..02`, `ADM-01`, `TEST-01..03`, `VER-01`) — RCA/correlation/LLM evals, external pen test, licensing, support bundle, admin lifecycle, coverage/API/UI load tests, independent human verification

### ✅ v2.2 Universal Telemetry Ingestion & Custom JSON (Shipped: 2026-12-06)

- [x] **Phase 12: Mapping Profile Schema, Postgres Migration (`00006`) & Control Plane API** (`UTEL-01`) — completed 2026-12-06 (pending `HK-01` human review & commit)
- [x] **Phase 13: Go Declarative Mapping Engine (`GJSON` + `cel-go`) & Universal JSON Push Gateway** (`UTEL-02`, `SEC-14`) — completed 2026-12-06
- [x] **Phase 14: Universal Go `restapi` / Redfish Collector with Auth & Pagination Flow Runner** (`UTEL-03`, `SEC-13`, `CONN-13`) — completed 2026-12-06
- [x] **Phase 15: Rust Host Agent `local-json` Puller & End-to-End Verification** (`UTEL-04`, `AGT-20`) — completed 2026-12-06

### ⏸️ v2.0 Enterprise SaaS UI & Connections Hub (Priority 3 — Re-Ranked Order: 7 -> 8 -> 10 -> 11 -> 9)

- [x] **Phase 7: Charcoal SaaS Design System, Customer-First Rail & Auth Experience** (`SAAS-01a..d`) — **completed 2026-12-06** (3/3 plans, verified `passed`)
- [x] **Phase 8: Backend Connections, Discovery & Overview API (`00007`)** (`SAAS-02a..b`) — **completed 2026-12-06** (4/4 plans, verified `passed`, `[HUMAN REVIEW]` approved)
- [ ] **Phase 10: Guided Integrations, Discovery & Credential Hub (`#/connections`)** (`SAAS-04a`) — **High**
- [ ] **Phase 11: Problems & RCA Hub, Performance Explorer, Estate & SLA Reports** (`SAAS-05a..b`) — **Medium-High**
- [x] **Phase 9: Babylon.js 3D Fleet & Topology Twins + Command Center & NOC Wallboard** (`SAAS-03a..c`) — **completed 2026-12-06** (5/5 plans, verified `passed`)

### ⏸️ v2.4 Enterprise Differentiators (Priority 4 — After Validation)

- [ ] **Phase 20: Change Correlation, Approval-Gated ITSM Write-Back, SLOs & Capacity** (`DIFF-01..07`, `CONN-18`)

### 🚧 v2.5 UI/UX Overhaul — User-First, SaaS-Grade, Pitch-Ready ([03-improvement-ui.md](../ai-workspace/prompts/specs/03-improvement-ui.md))

> Goal: a person who has never seen the product can open it, understand what it does within 10 seconds, and complete a real task without help. Supersedes v2.0 Phases 10–11 where conflicting.

- [x] **Phase 21 (U0): Truth and Trust** (`U0-01..U0-13`) — completed 2026-12-06 (6/6 plans, verified `passed`) — Fix `/overview` & `/connections` 404s, remove hardcoded KPIs/badges/sparklines, unify fleet/problem/alert counts, derive host status from heartbeats, separate demo fixtures from live, hide/tag test hosts, remove unmeasured claims & misleading identity chips, add `ErrorPanel` & stale-data guard, Playwright truth test
- [x] **Phase 22 (U1): Product Story, Navigation and Language** (`U1-01..U1-08`) — completed 2026-12-06 (5/5 plans, verified `passed`) — Task-oriented IA, role-based nav, centralized `en.json` i18n + glossary, standard page header, hide technical jargon behind "Technical details", header simplification, Scope page, dynamic browser title/favicon
- [x] **Phase 23 (U2): First-Run Experience and Onboarding** (`U2-01..U2-09`) — completed 2026-12-06 (6/6 plans, verified `passed`) — Setup checklist on Home, Add-a-server wizard, Monitor-without-installing wizard, welcome screen, guided tour, sandbox sample data, contextual empty states, in-context help, role-specific landing
- [x] **Phase 24 (U3): Login and Access** (`U3-01..U3-10`) — completed 2026-12-06 (6/6 plans, verified `passed`, pending `[HUMAN REVIEW]` sign-off on `24-01`/`U3-02`) — Move LDAP config off login page, LDAP security review gate `[HUMAN REVIEW]`, login redesign, real hero screenshot, SSO discovery, error states, session handling, invite flow, profile menu, login a11y
- [x] **Phase 25 (U4): Home (replaces Command Center)** (`U4-01..U4-10`) — completed 2026-12-06 (5/5 plans, verified `passed`) — Truthful health strip, "Needs attention" list, recent changes, setup checklist card, service health snapshot, remove empty 3D canvas, data freshness, Wallboard mode, personalization, empty-workspace Home
  - **Plans:** 5 plans (3 waves)
    - [ ] `25-01-PLAN.md` — Shell i18n, Home personalization & wallboard config, `homeApi.ts`, and 3D `BabylonFleetTwin` removal (Wave 1)
    - [ ] `25-02-PLAN.md` — Standalone Home section components (`HealthSummaryStrip`, `NeedsAttentionCard`, `RecentChangesCard`, `DataFreshnessCard`, `CompactFleetMap`) (Wave 1)
    - [ ] `25-03-PLAN.md` — `SetupChecklistCard` collapse chip + `OverviewView.tsx` Home refactor (`U4-01..U4-10`) (Wave 2)
    - [ ] `25-04-PLAN.md` — TV-scale Wallboard mode upgrade in `AppShell.tsx` & `AppShell.stylex.ts` (`U4-08`) (Wave 2)
    - [ ] `25-05-PLAN.md` — Unit, integration, Playwright E2E/visual tests & full verification (Wave 3)
- [x] **Phase 26 (U5): Servers & Devices (replaces Monitored Estate)** (`U5-01..U5-10`) — completed 2026-12-06 (5/5 plans, verified `passed`, pending `[HUMAN REVIEW]` sign-off on `26-01` agent update)
  - **Plans:** 5 plans (4 waves)
    - [x] `26-01-PLAN.md` — Backend Host Inventory, Metadata/Tags, Maintenance Windows & `[HUMAN REVIEW]` Agent Update (Wave 1)
    - [x] `26-02-PLAN.md` — Design System (`StatusPill`, `DataTable`) & Shell (`en.json`, `uiShellSlice`) Foundation (Wave 1)
    - [x] `26-03-PLAN.md` — `mfe-hosts` API/Slice, `HostDetailView` (`#/servers/:hostId`), and Inventory Modals (Wave 2)
    - [x] `26-04-PLAN.md` — `HostInventoryView` (`U5-01..U5-10`) Refactor & `AppRouter` `/servers/:hostId` Route (Wave 3)
    - [x] `26-05-PLAN.md` — Unit Tests, Playwright E2E/Truth/Visual Specs & Full Verification (Wave 4)
- [x] **Phase 27 (U6): Metrics (replaces Performance)** (`U6-01..U6-10`) — completed 2026-12-07 (6/6 plans, verified `passed`) — Friendly metric picker, multi-target picker, time presets/compare/auto-refresh, plain aggregations & p95, ECharts thresholds/zoom/brush/markers/PNG, auto live-vs-history, chart actions, Advanced query PromQL Studio, sortable Table view, starter views
- [x] **Phase 28 (U7): Logs** (`U7-01..U7-09`) — completed 2026-12-07 (5/5 plans, verified `passed`) — SSE live tail with backpressure/smart auto-scroll, filters/saved searches/URL hydration/match highlighting, debounced auto-run, detail drawer with surrounding context & metrics/server links, ECharts severity histogram, setup-help empty state, real ClickHouse KPIs, CSV/JSONL export & share link, server-side PII masking + `[HUMAN REVIEW]` RBAC/fail-closed audited reveal
- [x] **Phase 29 (U8): Alert Rules (replaces Alert Policies)** (`U8-01..U8-10`) — completed 2026-12-07 (6/6 plans, verified `passed`; `U8-08` Escalation explicitly deferred)
  - **Plans:** 6 plans (4 waves)
    - [x] `29-01-PLAN.md` — Postgres migration `00011_alert_rules_u8.sql`, U8 alerts/channels/preview/firing/silences API, evaluator updates & `[HUMAN REVIEW]` SSRF/audit (Wave 1)
    - [x] `29-02-PLAN.md` — `mfe-alerts` dependencies, `metricCatalog` aliases, `en.json` i18n, `alertsApi.ts`, and `alertsSlice.ts` contracts (Wave 1)
    - [x] `29-03-PLAN.md` — 6 templates (`ruleTemplates.ts`), 7-day ECharts backtest (`RuleBacktestChart.tsx`), and F-18 `GuidedRuleBuilder.tsx` (Wave 2)
    - [x] `29-04-PLAN.md` — `NotificationChannelsPanel.tsx` (`[HUMAN REVIEW]`), `FiringAlertsPanel.tsx`, and `SilencesPanel.tsx` (Wave 2)
    - [x] `29-05-PLAN.md` — `alerts.stylex.ts` & `AlertRuleBuilderView.tsx` assembly (3 real KPIs, rule list, error guidance, `U8-08` deferred note) (Wave 3)
    - [x] `29-06-PLAN.md` — `AlertRuleBuilderView.test.tsx`, `e2e/alerts-u8.spec.ts`, and full backend/frontend/E2E verification (Wave 4)
- [x] **Phase 30 (U9): Problems (replaces Problems & RCA)** (`U9-01..U9-10`) — completed 2026-12-07 (7/7 plans, verified `passed`) — DataTable Problems list, honest KPIs/MTTR & noise-reduction proof, `/problems/:id` detail page with deterministic-first RCA + evidence-gated explainer, `AI-16` feedback, comments/mentions/status history, `DIFF-02` ticketing/approval, sandbox-only simulation, and post-incident report export
- [x] **Phase 31 (U10): Service Map (replaces Service Topology)** (`U10-01..U10-10`) — completed 2026-12-07 (7/7 plans, verified `passed`) — `F-30` readable 2D graph with offline SVG type icons, plain layout names (`Spread`, `Tree`, `Layers`), `Drawer` + `Sparkline` + `#/servers/:id`, bidirectional blast radius, problem overlay + cause-to-impact path, `Possible duplicate` badge (`F-11`), Inventory Check export + audited opt-in CMDB write-back, 1,000+ grouping, lazy 3D fallback, and `"No relationships discovered yet"` empty state
- [x] **Phase 32 (U11): Add Data / Integrations (replaces Integrations Hub)** (`U11-01..U11-10`) — completed 2026-12-07 (7/7 plans, verified `passed`) — F-29 8-tab Add Data / Integrations hub, offline catalog cards, 5-step `ConnectionSetupWizard` (`secret_ref` + test/audited override), connection health + `Sync Now` + `View logs` drawer, Custom data sources (`Sample Field Picker` + collapsed `Advanced (CEL)`), `SecretRefField` rotation & Vault/env guidance, Agent fleet rollout, `DataFlowSummary`, read-only security panel, and classified connector error remediation
- [x] **Phase 33 (U12): Admin (Users, Access, Data & Privacy, Audit, Settings, License)** (`U12-01..U12-13`) — completed 2026-12-12 (7/7 plans, verified `passed`) — Users/teams + CSV import, Role matrix, SSO/SAML/LDAP + copy-once API tokens, `ADM-01` workspaces/quotas, Data & Privacy + AI egress check + export/delete, Audit log filters/export/immutable/object links, White-label settings, `LIC-01` offline license, System health, `SUP-01` redacted diagnostics bundle, Entity duplicates Confirm/Reject/Undo, and Backup/upgrade info
- [x] **Phase 34 (U13): Dashboards and Reports** (`U13-01..U13-07`) — completed 2026-12-13 (8/8 plans, verified `passed`) — Zero-dependency `@hummingbird/mfe-dashboards` (6 widgets, 12-col drag/resize, 4 templates, `SafeTextRenderer`), sharing/visibility/duplicate/version history, unified Saved Views across Servers/Logs/Problems/Metrics + separate `Pinned views` sidebar & Home `PinnedViewsCard`, offline PDF-1.4 & formula-safe CSV scheduled reports, PNG/CSV/JSON exports with 1,000-row limit warnings, and scoped copy-once SHA-256 `X-Kiosk-Token` NOC wallboard mode
- [x] **Phase 35 (U14): Service Health, SLOs and Capacity** (`U14-01..U14-06`) — completed 2026-12-13 (5/5 plans, verified `passed`) — Postgres `00016` RLS schema (`service_definitions`, `service_slos`, `change_events`), RBAC `services:*`/`slos:*`/`changes:*`, pure-Python deterministic SLI/error-budget/burn-rate/OLS-Student-t capacity/change-correlation math, FastAPI `/api/v1/services*` + `/api/v1/slos*` + `/api/v1/capacity/forecasts` + `/api/v1/changes*` + PDF-1.4/CSV executive export, U13 report wiring with honest `n/a` fallback, `@hummingbird/mfe-service-health` 5-tab MFE mounted at `/slos`, and Playwright E2E coverage
- [x] **Phase 36 (U15): Help, Guidance and Support** (`U15-01..U15-08`) — completed 2026-12-13 (4/4 plans, verified `passed`) — Shared `health_probe.py` + sanitized RBAC-gated `GET /api/v1/workspace-status`, offline 10-topic searchable Help Center (`helpDocs.ts`), versioned Changelog (`/help/changelog`), Feedback & Support (`/help/support` + role-aware `SUP-01` bundle), Workspace Status UI (`/help/status`, `/status`), contextual help deep-links across all 12 views, upgraded `CommandPalette` (entities, quick actions, recents, hints), `?` `KeyboardShortcutsModal` + `g-*` chords, icon-only tooltip/ARIA audit, and Playwright E2E (`e2e/help-support-u15.spec.ts`)
- [x] **Phase 37 (U16): Design System and Visual Polish** (`U16-01..U16-11`) — completed 2026-12-13 (5/5 plans, verified `passed`) — WCAG AA contrast tokens (`themes.stylex.ts`), `>=12px` & `fontSans` chip typography, `prefers-reduced-motion` guards, unified `StatusPill` (6 `StatusKind`s with icon+color+text), missing primitives (`IconButton`, `FilterBar`, `Tooltip`, `Tabs`, `Stepper`, `Banner`, `EmptyIllustration`, `BrandLogo`), color-blind-safe `chartTheme.ts` across all 8 `echarts.init` call sites, global `uiDensity` toggle & `selectBrandConfig` (`NAME-03`), `LoginPage` light-theme parity & `F-31` non-overlap fix, and expanded Playwright `visual`/`a11y`/`theme` E2E coverage
- [x] **Phase 38 (U17): Accessibility, Internationalization, Responsive** (`U17-01..U17-06`) — completed 2026-12-13 (4/4 plans, verified `passed`) — WCAG 2.2 AA focus rings & keyboard roving/trap/restore (`Dialog`, `Popover`, `CommandPalette`, `MetricPicker`, `TargetPicker`), skip-to-content + `#main-content`, `es.json` 100% key parity (`705` keys) + `Intl.PluralRules` `tp()` + `dir="rtl"` logical CSS + `Intl` formatters across all 51 MFE date/time calls, mobile on-call Problems view (`<=768px`, 44px+ Ack/Resolve), distance-readable NOC Kiosk + `highContrastDark`/`highContrastLight` themes, `reducedMotion` & `colorBlindMode` toggles, and Playwright `a11y`/`responsive`/`theme` E2E + CI axe gate
- [x] **Phase 39 (U18): Quality, Testing and Measurement** (`U18-01..U18-10`) — completed 2026-12-13 (3/3 plans, verified `passed`) — Fixed `SignInModal.test.tsx` & `ServiceHealthSlos.test.tsx` (`33/33` Vitest files, `244/244` tests passing), wired `e2e/truth.spec.ts` into `.github/workflows/ci.yml`, added `e2e/journeys.spec.ts` (6 core journeys), expanded `e2e/visual.spec.ts` (`loading`/`error`/`populated`), added `e2e/error-paths.spec.ts` (401/403/404/500/timeouts + Retry), `e2e/performance.spec.ts` (10k+ row `DataTable`, 500+ node topology, lazy `vendor-babylon`), `e2e/airgap.spec.ts` (zero external requests), `docs/usability-test-script.md`, `ui/scripts/lint-i18n-content.mjs` in `npm run lint`, local-only `analytics.ts` + Admin viewer/toggle, and offline `#/stories` Component Gallery covering all 26 `design-system` primitives
- [x] **Phase 40 (U19): Pitch Kit and Demo Mode** (`U19-01..U19-08`) — completed 2026-12-13 (3/3 plans, verified `passed`) — Opt-in Demo Mode (`loadStoredDataMode()` `'live'` default, permanent `"DEMO DATA, not your production environment"` banner with `Exit Demo`, Admin toggle & 1-click Reset), deterministic 6-stage `"Checkout is slow"` scenario playback (`0..5`, `0..600s`), `"Try with sample data"` evaluation workspace CTA (`LoginPage.tsx`), `PresenterOverlay` (NOC/SRE/Executive/Security talking points & next-step hints), interactive `"How it works"` diagram bound to `/api/v1/workspace-status` (`/how-it-works`), truthful `RoiValuePanel` (hidden in empty live mode; `"Demo sample"` in demo mode), Playwright `1440x900@2x` pitch-deck screenshot generator (`e2e/pitch-screenshots.spec.ts`), and `docs/pitch.md`
- [ ] **Phase 41 (U20): SaaS-Grade Completeness** (`U20-01..U20-10`)
