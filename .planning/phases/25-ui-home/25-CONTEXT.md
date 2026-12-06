# Phase 25 (U4): Home (replaces Command Center) — Context

**Source Spec:** `ai-workspace/prompts/specs/03-improvement-ui.md` (Section 1 `F-21`, Section 4, Section 5 Phase U4, Section 6, Section 9)
**Milestone:** v2.5 UI/UX Overhaul (User-First, SaaS-Grade, Pitch-Ready)
**Goal:** In 10 seconds, anyone opening Home knows if things are OK and what to do next.

## Scope (Phase U4 Tasks: `U4-01..U4-10`)

- **U4-01: Health summary strip**
  - Four real numbers from `summarySlice` / `/api/v1/overview`:
    1. **Servers & devices** (`healthy / total` — e.g., `onlineHosts / activeHosts`)
    2. **Open problems** (count, with severity breakdown when available)
    3. **Alerts firing** (`firingCount`)
    4. **Data flowing** (`Yes` / `Delayed` / `Stopped` derived from real ingest/freshness)
  - Each card is clickable to the filtered page (`#/servers`, `#/problems`, `#/alert-rules`, `#/integrations`).
  - No sparklines unless real history exists.
- **U4-02: "Needs attention" list**
  - Top 5–10 ranked actionable items: open problems, hosts not reporting (`stale`/`offline`), failing integrations/connectors, expiring tokens/licenses (when available).
  - Each row shows: what, since when (relative time + exact on hover), impact, and one-click action (`View`, `Acknowledge` for open problems).
- **U4-03: "What changed recently"**
  - Timeline of recent deploys/config changes/new hosts/alert rule edits (when change events exist; otherwise audit-derived activity from `/api/v1/audit-logs` for permitted roles, or honest empty state when none/unpermitted).
- **U4-04: Setup checklist card (new workspaces)**
  - Reuse `SetupChecklistCard` from Phase 23 (`U2-01`) and collapse to a small `"Setup X/6"` chip when mostly done (e.g., `>= 4/6` or user-collapsed) while keeping full expandability.
- **U4-05: Service health snapshot**
  - List of key services with status and SLO state ONLY once `DIFF-03` exists; **until then, hide** (do not render fake service/SLO rows!).
- **U4-06: Replace giant 3D canvas (`F-21`)**
  - Remove `"Fleet Cluster Twin: Interactive 3D rack health across 0 fleet clusters"` (`FleetClusterTwin` / Babylon 3D canvas) from Home!
  - A compact 2D fleet map / summary by group/site/tag is allowed **only when host/cluster data exists** (never render an empty 3D canvas taking up screen space). Optional 3D view belongs under Service Map > `"3D view"` (Phase U10).
- **U4-07: Data freshness indicator**
  - `"Data flowing"` with last ingest time and per-source breakdown on click/expand (servers/agents, connectors, custom sources).
- **U4-08: Wallboard mode**
  - `"Open Wallboard"` button on Home (already moved from header in U1); read-only, auto-rotating, large fonts (readable from 3m on a TV), exit with `Escape`, configurable views/interval.
- **U4-09: Personalization**
  - Users can pin/unpin (or show/hide) Home sections (`Needs attention`, `What changed recently`, `Fleet summary`, `Data freshness`, `Setup checklist`), saved per user/workspace in `localStorage`.
- **U4-10: Empty-workspace Home**
  - When a workspace has no data yet (`activeHosts === 0 && openCount === 0 && firingCount === 0` in live mode): show hero explaining the value, the setup checklist, and `"Explore with sample data"` (without fake KPIs or empty 3D canvas).

## Constraints & Hard Rules
- **Truthful data only:** Zero hardcoded numbers, fake sparklines, or fake service/SLO rows (`U4-05`).
- **Offline / Air-gapped:** Zero external CDNs, fonts, scripts, or images.
- **Preserve U0–U3 guarantees:** Keep `summarySlice` parity (`e2e/truth.spec.ts`), `OverviewView.test.tsx` initial `GET /api/v1/overview` single-call or explicit assertions, `ErrorPanel`, `FreshnessBadge`, `WelcomeCard`, `SetupChecklistCard`, `PageHeader`, and `e2e/navigation.spec.ts` / `e2e/onboarding.spec.ts` passing!
- **Do NOT include U5+ tasks** (full Servers table, Metrics explorer, etc.) — keep strictly within `U4-01..U4-10`.
