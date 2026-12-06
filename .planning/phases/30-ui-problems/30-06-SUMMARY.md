---
phase: 30-ui-problems
plan: 06
subsystem: ui
tags: [react, stylex, react-router, incidents, problem-detail, rca, itsm, vitest]
requires:
  - 30-05
provides:
  - "ui/packages/mfe-incidents/src/ProblemDetailView.tsx (dedicated #/problems/:id view for U9-03..U9-07 and U9-10)"
  - "ui/packages/mfe-incidents/src/ProblemDetailView.test.tsx (5 Vitest unit tests)"
  - "ui/packages/mfe-incidents/src/index.ts (ProblemDetailView export)"
  - "ui/packages/shell/src/router/AppRouter.tsx (/problems/:id route)"
  - "ui/packages/shell/src/i18n/en.json (updated emptyStates.problems.title)"
affects:
  - ui/packages/mfe-incidents
  - ui/packages/shell
key-files:
  created:
    - ui/packages/mfe-incidents/src/ProblemDetailView.tsx
    - ui/packages/mfe-incidents/src/ProblemDetailView.test.tsx
  modified:
    - ui/packages/mfe-incidents/src/index.ts
    - ui/packages/shell/src/router/AppRouter.tsx
    - ui/packages/shell/src/i18n/en.json
decisions:
  - "Imported useParams and useNavigate from 'react-router' (matching ui/package.json)."
  - "Enforced T-30-11 in ProblemDetailView.tsx by gating the Plain-English summary toggle and 'Generated from the evidence below' banner on non-empty evidence_items and cited_evidence_ids."
  - "Enforced T-30-12 / DIFF-02 via requires_approval checkbox in the Create ITSM ticket modal and an explicit Approve ticket action on pending_approval tickets."
requirements: [U9-03, U9-04, U9-05, U9-06, U9-07, U9-10]
status: complete
commits: 3
plan_head_before: 2655ef6d65819f1b83edf576ee8fd3ec37b8a2ec
plan_head_after: 3c013f5f2180c63d9d6f4e2e7fa26a085094d991
completed: 2026-12-07
---

# Phase 30 Plan 06: Problem Detail View, `/problems/:id` Route & Offline Export Summary

**Built `ProblemDetailView.tsx` with all 7 structured U9 sections, evidence-gated Plain-English summary, expandable metric/topology/log evidence, `AI-16` feedback, collaboration, `DIFF-02` ticketing, and `U9-10` offline Markdown/JSON/Text export; registered `/problems/:id` in `AppRouter.tsx`; and verified with 5 new Vitest tests (11/11 in `mfe-incidents`).**

## Tasks Completed

1. **Task 1: Build `ProblemDetailView.tsx` covering `U9-03..U9-07` and `U9-10`**
   - Commit: `9e83f76` (`feat(30-06): add ProblemDetailView covering U9-03..U9-07 and U9-10`)
   - Implemented header status/severity pills and action bar (`Acknowledge`, `Assign`, `Mute`, `Resolve`, `Create ticket`, `Copy link`).
   - Implemented all 7 required sections (`What happened`, `Likely cause`, `Affected`, `Timeline`, `Related alerts`, `Similar past problems`, `Suggested next steps`).
   - Gated `"Plain-English summary"` toggle and `"Generated from the evidence below"` output strictly on `evidence_items.length > 0 && cited_evidence_ids.length > 0` (`T-30-11`).
   - Added expandable evidence details (`metrics`, `topology`, `change`/`alert`) and `"This was wrong"` `AI-16` feedback submission (`submitRcaFeedback`).
   - Added comments with `@mention` highlighting, status history, `DIFF-02` ticket creation/approval, `U9-10` resolved Post-incident summary + client-side `Blob` export (`Export Markdown`, `Export JSON`, `Export Text`), and full offline demo mode parity.

2. **Task 2: Export `ProblemDetailView`, register `/problems/:id` in `AppRouter.tsx`, and update `en.json`**
   - Commit: `6218a0a` (`feat(30-06): export ProblemDetailView, register /problems/:id route, and update en.json`)
   - Exported `ProblemDetailView` from `ui/packages/mfe-incidents/src/index.ts`.
   - Lazy-imported `ProblemDetailView` and registered `<Route path="/problems/:id" ... />` in `ui/packages/shell/src/router/AppRouter.tsx`.
   - Updated `emptyStates.problems.title` in `ui/packages/shell/src/i18n/en.json` to `"No problems right now. Everything monitored looks healthy."`.

3. **Task 3: Create `ProblemDetailView.test.tsx` covering `U9-03..U9-07` and `U9-10`**
   - Commit: `3c013f5` (`test(30-06): add Vitest coverage for ProblemDetailView U9-03..U9-07 and U9-10`)
   - Added 5 Vitest tests covering demo-mode 7-section rendering + Plain-English toggle, `T-30-11` empty-evidence gating, `AI-16` `"This was wrong"` feedback (`POST /api/v1/incidents/inc-live-1/rca/feedback`), `@mention` comments + `DIFF-02` ticket creation/approval, and `U9-10` resolved Post-incident summary + Markdown/JSON/Text export.

## Verification & Exact Command Outputs

```powershell
npm --prefix ui run lint ; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } ; npm --prefix ui test -- packages/mfe-incidents ; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE } ; npm --prefix ui run build
```

Output:
```text
> hummingbird-ui@0.2.0 lint
> tsc --noEmit

> hummingbird-ui@0.2.0 test
> vitest run packages/mfe-incidents

 ✓ packages/mfe-incidents/src/IncidentListView.test.tsx (6 tests) 1118ms
 ✓ packages/mfe-incidents/src/ProblemDetailView.test.tsx (5 tests) 1311ms

 Test Files  2 passed (2)
      Tests  11 passed (11)

> hummingbird-ui@0.2.0 build
> tsc -b && vite build

vite v8.4.1 building client environment for production...
transforming...
✓ 1356 modules transformed.
✓ built in 9.35s
```
Exit code: `0`

## Deviations from Plan

None - plan executed as written.

## Self-Check: PASSED

- `ui/packages/mfe-incidents/src/ProblemDetailView.tsx`: FOUND
- `ui/packages/mfe-incidents/src/ProblemDetailView.test.tsx`: FOUND
- `ui/packages/mfe-incidents/src/index.ts`: FOUND
- `ui/packages/shell/src/router/AppRouter.tsx`: FOUND
- `ui/packages/shell/src/i18n/en.json`: FOUND
- Commits `9e83f76`, `6218a0a`, `3c013f5`: FOUND in `HEAD`
