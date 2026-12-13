---
phase: 41-saas-grade-completeness
plan: 03
subsystem: cross-mfe-governance
tags: [activity-feed, tags, team-ownership, saved-views, permissions, u20]
status: complete
commits: 3
plan_head_before: db6e133
plan_head_after: ff493d2
key-files:
  created:
    - ui/packages/design-system/src/components/ActivityFeedPanel.tsx
    - ui/packages/design-system/src/components/TagEditorBar.tsx
    - ui/packages/mfe-alerts/src/GovernanceU20.test.tsx
  modified:
    - ui/packages/design-system/src/index.ts
    - ui/packages/shell/src/api/savedViewsApi.ts
    - ui/packages/shell/src/store/savedViewsSlice.ts
    - ui/packages/mfe-hosts/src/HostDetailView.tsx
    - ui/packages/mfe-alerts/src/AlertRuleBuilderView.tsx
    - ui/packages/mfe-incidents/src/ProblemDetailView.tsx
    - ui/packages/mfe-logs/src/LogExplorerView.tsx
---

# Phase 41 Plan 03: Cross-MFE Governance UX Summary

Implemented Wave 2 Cross-MFE Governance UX (`U20-03`, `U20-04`, `U20-05`):
- `ActivityFeedPanel` (`U20-03`): Reusable per-object change history component backed by `GET /api/v1/activity` with loading skeleton, empty state, and expandable metadata diff, wired into `HostDetailView`, `AlertRuleBuilderView`, and `ProblemDetailView`.
- `TagEditorBar` (`U20-04`): Reusable `key=value` tag editor and team ownership selector enforcing `<= 16` tags and `<= 128` chars per key/value, wired into `HostDetailView`, `AlertRuleBuilderView`, and `ProblemDetailView`.
- Team-shared saved views (`U20-05`): Extended `savedViewsApi.ts`, `savedViewsSlice.ts`, and `LogExplorerView.tsx` to support `visibility: 'private' | 'team' | 'workspace'`, `shared_team_ids`, and `permission_level: 'view' | 'edit'`.

## Commits
- `4562ac0`: `feat(41-03): add ActivityFeedPanel and TagEditorBar to design-system`
- `7f6d667`: `feat(41-03): wire ActivityFeedPanel and TagEditorBar into HostDetail, AlertRuleBuilder, and ProblemDetail`
- `ff493d2`: `feat(41-03): add team-shared saved views with permissions and GovernanceU20 tests`

## Verification
- `Push-Location ui; npx tsc --noEmit; Pop-Location` -> `0 errors`
- `Push-Location ui; npx vitest run packages/design-system --maxWorkers=4; Pop-Location` -> `6 passed (50 tests)`
- `Push-Location ui; npx vitest run packages/mfe-hosts packages/mfe-alerts packages/mfe-incidents --maxWorkers=4; Pop-Location` -> `5 passed (31 tests)`
- `Push-Location ui; npx vitest run packages/mfe-alerts packages/mfe-logs --maxWorkers=4; Pop-Location` -> `3 passed (12 tests)`

## Deviations from Plan
- `ActivityFeedPanel.tsx` uses `formatRelativeTime(entry.created_at)` and `SkeletonBlock height="h36"` / `Button variant="secondary"` / `Badge tone="neutral" | "ok" | "warn" | "crit"` to match `@hummingbird/design-system` primitive prop types.
- `ProblemDetailView.tsx` passes `detail.incident.id` to `ActivityFeedPanel` (`IncidentDetailDto` nests `id` under `incident`).

## Self-Check: PASSED
- `ui/packages/design-system/src/components/ActivityFeedPanel.tsx`: FOUND
- `ui/packages/design-system/src/components/TagEditorBar.tsx`: FOUND
- `ui/packages/mfe-alerts/src/GovernanceU20.test.tsx`: FOUND
