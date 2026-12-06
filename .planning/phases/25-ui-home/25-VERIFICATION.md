---
phase: 25-ui-home
verified: 2026-12-06T21:57:00Z
status: passed
score: 10/10 must-haves verified
covered_files:
  - .planning/phases/25-ui-home/25-01-PLAN.md
  - .planning/phases/25-ui-home/25-01-SUMMARY.md
  - .planning/phases/25-ui-home/25-02-PLAN.md
  - .planning/phases/25-ui-home/25-02-SUMMARY.md
  - .planning/phases/25-ui-home/25-03-PLAN.md
  - .planning/phases/25-ui-home/25-03-SUMMARY.md
  - .planning/phases/25-ui-home/25-04-PLAN.md
  - .planning/phases/25-ui-home/25-04-SUMMARY.md
  - .planning/phases/25-ui-home/25-05-PLAN.md
  - .planning/phases/25-ui-home/25-05-SUMMARY.md
  - ui/packages/mfe-overview/package.json
  - ui/packages/mfe-overview/src/OverviewView.tsx
  - ui/packages/mfe-overview/src/components/CompactFleetMap.tsx
  - ui/packages/mfe-overview/src/components/DataFreshnessCard.tsx
  - ui/packages/mfe-overview/src/components/HealthSummaryStrip.tsx
  - ui/packages/mfe-overview/src/components/NeedsAttentionCard.tsx
  - ui/packages/mfe-overview/src/components/RecentChangesCard.tsx
  - ui/packages/mfe-overview/src/components/SetupChecklistCard.tsx
  - ui/packages/mfe-overview/src/homeApi.ts
  - ui/packages/mfe-overview/src/overview.stylex.ts
  - ui/packages/mfe-overview/src/overviewFixtures.ts
  - ui/packages/shell/src/i18n/en.json
  - ui/packages/shell/src/layout/AppShell.stylex.ts
  - ui/packages/shell/src/layout/AppShell.tsx
  - ui/packages/shell/src/store/uiShellSlice.ts
covered_digest: "v4:sha256:5c79791c044300ecc14fd91c34258a2887fa833a2488fa63e4141a3ce5d6fb49"
---

# Phase 25 (U4): Home (replaces Command Center) Verification Report

**Phase Goal:** In 10 seconds, anyone opening Home knows if things are OK and what to do next.
**Verified:** 2026-12-06T21:57:00Z
**Status:** passed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (`U4-01..U4-10`)

| # | Requirement | Status | Evidence (`path:line`) |
| --- | --- | --- | --- |
| 1 | `U4-01`: Health summary strip (4 real clickable cards, zero fake sparklines) | ✓ VERIFIED | `ui/packages/mfe-overview/src/components/HealthSummaryStrip.tsx:84-225` renders 4 clickable `<a href="...">` `KpiSparkCard` links (`#/servers`, `#/problems`, `#/alert-rules`, `#/integrations`) with derived `Yes`/`Delayed`/`Stopped`/`No data` flow status (`99-115`) and no `spark` prop; wired to `summarySlice` / `overview` in `ui/packages/mfe-overview/src/OverviewView.tsx:298-323,447-461`. |
| 2 | `U4-02`: "Needs attention" list (top 5–10 ranked items, relative+ISO time, View & Acknowledge) | ✓ VERIFIED | `ui/packages/mfe-overview/src/homeApi.ts:107,139-287,289-354,391-404` implements `rankAttentionItems` (cap 10), `fetchAttentionFeed`, and `acknowledgeIncident`; `ui/packages/mfe-overview/src/components/NeedsAttentionCard.tsx:206-311` renders severity `Icon` + `StatusPill`, `impact`, relative + ISO `title` timestamp (`280-282`), `View`, and `Acknowledge`; wired in `OverviewView.tsx:168-193,226-256,572-581`. |
| 3 | `U4-03`: "What changed recently" (audit-derived activity + honest 403/empty states) | ✓ VERIFIED | `ui/packages/mfe-overview/src/homeApi.ts:356-389` fetches `/api/v1/audit-logs?limit=15&offset=0` and maps `403` to `forbidden`; `ui/packages/mfe-overview/src/components/RecentChangesCard.tsx:120-175` handles `loading`, `forbidden`, `error`, `empty`, and `ok` timeline rows with relative + ISO `title` timestamps (`165-167`); wired in `OverviewView.tsx:195-214,582-584`. |
| 4 | `U4-04`: Setup checklist card (collapses to `"Setup X/6"` chip when `>= 4/6`) | ✓ VERIFIED | `ui/packages/mfe-overview/src/components/SetupChecklistCard.tsx:331-405` computes `isCollapsed` (`completedCount >= 4`), renders `data-testid="setup-checklist-chip"` (`343`) with `t('home.checklist.chipLabel')` (`"Setup {{done}}/{{total}}"`), `"Expand checklist"` (`aria-expanded={false}`), and `"Collapse checklist"` (`aria-expanded={true}`); wired for admin in `OverviewView.tsx:464-476`. |
| 5 | `U4-05`: Service health snapshot omitted until `DIFF-03` exists | ✓ VERIFIED | No service health / SLO snapshot rows exist in `ui/packages/mfe-overview/src/OverviewView.tsx`; verified by `ui/packages/mfe-overview/src/HomeSections.test.tsx:351-352`. |
| 6 | `U4-06`: Replace giant 3D canvas (`BabylonFleetTwin.tsx` deleted, `@babylonjs/core` removed from `mfe-overview`, compact 2D fleet map gated on `activeHosts > 0`) | ✓ VERIFIED | `ui/packages/mfe-overview/src/BabylonFleetTwin.tsx` deleted (`Test-Path` = `False`); `ui/packages/mfe-overview/package.json:1-16` has no `@babylonjs/core` while root `ui/package.json:16` retains `"@babylonjs/core": "9.38.1"`; `ui/packages/mfe-overview/src/overviewFixtures.ts:1-189` removes `deriveFleetClusters`; `ui/packages/mfe-overview/src/components/CompactFleetMap.tsx:138-230` returns `null` when `activeHosts <= 0` (`147-149`); wired in `OverviewView.tsx:605-614`. |
| 7 | `U4-07`: Data freshness indicator (`"Data flowing"`, last ingest time, expandable per-source breakdown) | ✓ VERIFIED | `ui/packages/mfe-overview/src/components/DataFreshnessCard.tsx:212-371` renders `"Data flowing"`, `StatusPill`, `FreshnessBadge` (or `"Sample workspace"`), and expandable `"Per-source breakdown"` (`272-367`) with `Last ingest`, `Ingest rate`, `Data sources`, and `Connectors`; expanded on `"Data flowing"` click in `OverviewView.tsx:460,600-601`. |
| 8 | `U4-08`: Wallboard mode (button on Home, TV-scale fonts, `Escape` exit, configurable rotating views/interval) | ✓ VERIFIED | `"Open Wallboard"` button in `OverviewView.tsx:273-277,366-370`; `ui/packages/shell/src/layout/AppShell.stylex.ts:654-663` sets `fontSize: '18px'`, `lineHeight: 1.45`, `paddingBlock: '28px'`, `paddingInline: '36px'`; `ui/packages/shell/src/layout/AppShell.tsx:411-414,420-424,466-484,694-776` implements `Escape` exit, `wallboardRoutes` rotation, `Views:` toggle group (`709-732`), `Pause`/`Resume`, and `15s`/`30s`/`60s` intervals. |
| 9 | `U4-09`: Personalization (pin/unpin Home sections persisted per workspace in `localStorage`) | ✓ VERIFIED | `ui/packages/shell/src/store/uiShellSlice.ts:28-43,86,89-128,484,530-544` persists `homeSections` under `hummingbird.homeSections.<tenantId>` and reloads on `setActiveTenantId`; `OverviewView.tsx:354-408` renders `"Customize Home"` button, `data-testid="customize-home-panel"`, checkboxes, and `"Reset layout"`. |
| 10 | `U4-10`: Empty-workspace Home (hero, checklist, `"Explore with sample data"`, no fake KPIs or 3D canvas) | ✓ VERIFIED | `OverviewView.tsx:329-330,416-445` renders `data-testid="empty-workspace-hero"` when `dataMode === 'live' && activeHosts === 0 && openIncidents === 0 && firingRules === 0`, with `"Add your first server"` (`#/integrations?wizard=add-server`) and `"Explore with sample data"` (`setDataMode('demo')`), omitting `HealthSummaryStrip` and `CompactFleetMap`. |

**Score:** 10/10 truths verified

### Verification Runs (Observed)

| Check | Command | Result |
| --- | --- | --- |
| TypeScript lint (`tsc --noEmit`) | `Push-Location ui; npm run lint; Pop-Location` | Exit `0` (0 errors) |
| Unit & component suite (Vitest) | `Push-Location ui; npm test; Pop-Location` | Exit `0` — `23` test files passed, `136` tests passed (including `HomeSections.test.tsx`, `OverviewView.test.tsx`, `SummaryAndTruth.test.tsx`, `AppShell.test.tsx`) |
| Production build (`tsc -b && vite build`) | `Push-Location ui; npm run build; Pop-Location` | Exit `0` — built in `7.02s` |
| Playwright E2E & visual regression | `Push-Location ui; $env:NODE_PATH = (Resolve-Path node_modules).Path; npx playwright test truth.spec.ts onboarding.spec.ts visual.spec.ts; Pop-Location` | Exit `0` — `16` passed (`24.7s`) |
| Debt-marker scan | `Select-String` for `TBD\|FIXME\|XXX\|TODO\|HACK\|PLACEHOLDER` across Phase 25 files | `0` matches |

### Gaps Summary

None. All 10 requirements (`U4-01`..`U4-10`), 3D twin removal checks, lint/unit/build checks, and Playwright E2E/visual checks passed with zero gaps.

---

_Verified: 2026-12-06T21:57:00Z_
_Verifier: the agent (gsd-verifier)_
