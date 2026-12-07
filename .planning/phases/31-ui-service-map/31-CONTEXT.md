# Phase 31 (U10): Service Map (replaces Service Topology) — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 5: Phase U10 `U10-01`..`U10-10`, lines 374–388; Section 4 Global UI Rules, lines 175–192; Section 9 Rules for AI, lines 602–627).
**Milestone:** `v2.5 UI/UX Overhaul` (Phase 31 of 35).
**Previous Phase:** Phase 30 (`U9: Problems`) — complete and merged.

## Phase Goal & Requirements

Replace the old "Service Topology" page with a readable, interactive, truth-grounded **Service Map** (`ui/packages/mfe-topology`) backed by real topology/CMDB/problem/metrics APIs covering `U10-01`..`U10-10`:

- **U10-01 (Readable graph — F-30):** No overlapping labels (label collision handling, labels on hover/zoom), type icons (`server`, `database`, `service`, `switch`, `container`), size by importance, **color by health** (`healthy`/`warning`/`critical`/`unknown`), edge labels hidden by default and shown on hover/selection.
- **U10-02 (Legend and controls):** Legend; zoom, fit, search node, filter by type/health/environment/tag; layout options named plainly (`"Tree"`, `"Layers"`, `"Spread"`) instead of `"Force (COSE)"`.
- **U10-03 (Node detail drawer):** Click: name, type, health, open problems, key metrics mini-chart, owner, tags, dependencies (upstream/downstream), `"Open server page"` (`#/servers/:id`), `"Show blast radius"`.
- **U10-04 (Blast radius and path highlight):** Select a node: highlight everything that depends on it and everything it depends on; show affected business services.
- **U10-05 (Problem overlay):** Problems highlighted on the map; `"Show path from cause to impact"`.
- **U10-06 (Hide fixtures and ids — F-11):** Real names only; unresolved duplicates shown with a `"Possible duplicate"` badge instead of raw candidate IDs.
- **U10-07 (Inventory check tab — replaces "CMDB Accuracy Diff"):** `"Servers monitored but missing from your CMDB"` and `"CMDB items not seen in monitoring"`, with export and `"Create CMDB record"` (write-back opt-in, audited + RBAC `[HUMAN REVIEW]`).
- **U10-08 (Grouped view):** Collapse by `environment`/`site`/`service` to stay readable at 1,000+ items; progressive expansion.
- **U10-09 (3D view):** Optional, lazy, off by default, with 2D fallback and reduced-motion support; removed from Home (already removed in Phase 25, verify).
- **U10-10 (Empty state):** `"No relationships discovered yet"` with how discovery works and `"Connect your CMDB"` action.

## Hard Constraints & Architecture Conventions

- **Multi-tenancy, RBAC & Audit `[HUMAN REVIEW]`:** Every topology, blast-radius, CMDB diff, and CMDB write-back endpoint must enforce `tenant_id` (`FORCE ROW LEVEL SECURITY` / tenant binding), `require_permission`, and `PostgresAuditLogger` on write-back (`Create CMDB record`).
- **Air-gapped / Offline UI:** Zero external CDNs, fonts, scripts, or images.
- **Shared Primitives:** Reuse `@hummingbird/design-system` (`PageHeader`, `TechnicalDetails`, `EmptyState`, `ErrorPanel`, `FreshnessBadge`, `DataTable`, `Drawer`, `Modal`, `StatusPill`) and `@hummingbird/shell` (`en.json`, `useI18n()`).
- **Testing & Tooling:**
  - Windows 11 PowerShell only (`;` chaining, no `&&`/`||`).
  - Python venv: `api\.venv\Scripts\python.exe`, `api\.venv\Scripts\ruff.exe`.
  - UI lint/test/build from `ui/`: `npm --prefix ui run lint`, `npm --prefix ui test -- ...`, `npm --prefix ui run build`.
  - Playwright E2E in repo-root `e2e/` (`$env:NODE_PATH=(Resolve-Path ui\node_modules).Path`).
  - Zero `U11+` scope creep (do not refactor Integrations, Admin, Dashboards, or SLOs).
