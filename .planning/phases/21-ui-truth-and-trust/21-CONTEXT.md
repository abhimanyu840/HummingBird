# Phase 21 (U0): Truth and Trust — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 1, Section 4, Section 5 Phase U0, Section 6, Section 9)
**Milestone:** v2.5 UI/UX Overhaul (User-First, SaaS-Grade, Pitch-Ready)
**Goal:** Nothing on screen is false, broken, or contradictory.

## Scope (Phase U0 Tasks Only)

- **U0-01**: Fix the `404` on Command Center (`F-01`) — Find which endpoint (`/api/v1/overview`) fails (route not mounted, wrong prefix, stale container, auth scope). Fix backend or client path. Page loads with no error banner. Regression test added.
- **U0-02**: Fix the `404` on Integrations Hub (`F-02`) — Same: `/api/v1/connections/*` responds; add API contract test; UI shows data or a proper empty state.
- **U0-03**: Remove or label all hardcoded values (`F-04`, `F-05`, `F-06`, `F-08`, `F-34`) — Audit every KPI/badge/chip/sparkline; each is either computed from an API or removed. A repo-wide search for numeric literals in dashboard components finds none outside fixtures.
- **U0-04**: Single source of truth for counts (`F-03`, `F-04`, `F-07`) — One `useFleetSummary` / `useProblemSummary` / `useAlertSummary` selector (Redux or query layer) feeds Home, Servers, sidebar badges. Test: change data, all views agree.
- **U0-05**: Sidebar badges come from real counts — Badge hidden when zero; shows open Problems (not total ever created); Alert Rules shows rules **currently firing** (not rule count).
- **U0-06**: Status derived from real heartbeats (`F-07`) — Host "online" = recent data within threshold; "Ingestion rate" is computed; if ingest is 0, hosts are not "100% online".
- **U0-07**: Separate demo fixtures from live (`F-05`, `F-11`, `F-12`, `F-28`) — Fixtures only load in explicit Demo mode; a visible banner is always shown in Demo mode; no fixture can render in Live mode (test enforces).
- **U0-08**: Hide or tag test/load hosts (`F-12`) — Hosts have a `source` tag; `load-test`/`simulated` excluded by default with a filter to show them.
- **U0-09**: Remove unmeasured claims from UI (`F-09`, `F-10`, `F-22`) — Remove "10,000+ hosts / 500k metrics/sec / 100% air-gapped" and static "All systems operational" until backed by reports (`CLAIM-01..03`); replace with true statements or nothing.
- **U0-10**: Remove misleading identity chips (`F-13`) — Header shows user name/email and role. "TOKEN" chip removed (or becomes "Signed in with API token" in profile menu). Sidebar shows "Signed in as …" with Sign out and Switch workspace only when applicable.
- **U0-11**: Global error handling (Rule 5) — One `ErrorPanel` component: plain message, cause class (network / permission / not found / server), retry, request ID, copy-diagnostics. Used on every data view. 404/500 never shown raw.
- **U0-12**: Stale-data guard — Every live view shows "Updated Ns ago"; turns amber if older than threshold; "Live" chip only when the stream is connected and receiving.
- **U0-13**: Playwright "truth test" — Test seeds known data (e.g., 5 hosts, 2 problems, 3 rules) and asserts every page and badge shows exactly those numbers; fails if any literal differs.

## Constraints & Hard Rules
- **Offline / Air-gapped:** No external CDNs, fonts, scripts, images, or analytics.
- **Multi-tenancy:** Every backend summary/host query must enforce `tenant_id` (PostgreSQL `FORCE ROW LEVEL SECURITY` / ClickHouse `tenant_id` binding) and `require_permission(...)` RBAC.
- **Six UI states:** Every data view touched must handle loading, empty, partial, error, stale, and populated states.
- **Do NOT include U3-01 (LDAP removal) or U1+ tasks here** — stick strictly to Phase U0 (`U0-01..U0-13`).
