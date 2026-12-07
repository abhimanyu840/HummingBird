---
phase: 32
plan: 05
subsystem: ui/mfe-connections
tags: [integrations, agent-rollout, custom-data-sources, json-picker, cel, notifications, retention]
dependency_graph:
  requires:
    - 32-01
    - 32-02
    - 32-03
  provides:
    - AgentOnboardingTab-rollout
    - UniversalTelemetryTab-custom-data-sources
    - NotificationsTab
    - StorageRetentionTab
  affects:
    - ui/packages/mfe-connections
tech-stack:
  added: []
  patterns:
    - "Admin-gated agent update rollout & retention policy forms (auth.role === 'admin')"
    - "Interactive click-to-map Sample Field Picker bounded to 100 paths with collapsed Advanced (CEL expression)"
    - "Notification channel catalog cards + CRUD/Test DataTable using SecretRefField, AllowPrivateField, and classifyConnectorError"
key-files:
  created:
    - ui/packages/mfe-connections/src/tabs/NotificationsTab.tsx
    - ui/packages/mfe-connections/src/tabs/StorageRetentionTab.tsx
    - .planning/phases/32-ui-integrations/32-05-SUMMARY.md
  modified:
    - ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx
    - ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx
decisions:
  - "Preserved UniversalTelemetryTab dry-run, PollTarget, and JsonIngestEndpoint flows while moving value_expr inside TechnicalDetails('Advanced (CEL expression)') so existing dry-run tests remain compatible."
  - "Computed Sample Field Picker leaf paths relative to the active rule's array_path (falling back to root) so clicked fields populate MappingRule slots directly."
metrics:
  duration: ~5m
  completed_date: "2026-12-07"
  status: complete
  commits: 3
  plan_head_before: 39c4bc88d3ac11bfcbfa5459d085f0307a3406d6
  plan_head_after: a98371251ccfe5a5b499c335e958e94ea28e2e7a
actuals:
  tasks: 3
  commits: 3
---

# Phase 32 Plan 05: Specialized F-29 Tab Views Summary

Implemented the 4 specialized F-29 tab views in Wave 3: `AgentOnboardingTab.tsx` (admin-gated fleet update rollout and version drift), `UniversalTelemetryTab.tsx` ("Custom data sources" with click-to-map Sample Field Picker and collapsed Advanced CEL), `NotificationsTab.tsx` (Tab 6 catalog + `/api/v1/alerts/channels` CRUD/Test), and `StorageRetentionTab.tsx` (Tab 8 combining `DatabasesTab` with admin-gated tenant retention policy).

## Tasks Completed

| Task | Name | Commit | Key Files |
|---|---|---|---|
| 1 | Wire agent update rollout controls & version health into `AgentOnboardingTab.tsx` | `a014606` | `ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx` |
| 2 | Upgrade `UniversalTelemetryTab.tsx` to "Custom data sources" with click-to-map and collapsed Advanced CEL | `ec17ecb` | `ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx` |
| 3 | Create `NotificationsTab.tsx` (Tab 6) and `StorageRetentionTab.tsx` (Tab 8) | `a983712` | `ui/packages/mfe-connections/src/tabs/NotificationsTab.tsx`, `ui/packages/mfe-connections/src/tabs/StorageRetentionTab.tsx` |

*(Note: `git rev-list --count 39c4bc8..a983712` on `main` is `5` because parallel Wave 3 plan `32-04` also landed `9df1da5` and `f37e10d` during execution; the 3 commits belonging to `32-05` are `a014606`, `ec17ecb`, `a983712`.)*

## `[HUMAN REVIEW]` Security Notes

Per `AGENTS.md` and `32-05-PLAN.md`:

1. **Admin-Only Mutations (`T-32-08`) — `AgentOnboardingTab.tsx` & `StorageRetentionTab.tsx`:**
   - Fleet update rollout (`POST /api/v1/connections/agents/{host_id}/update`) and tenant retention policy updates (`PUT /api/v1/connections/retention`, 1–3650 day bounds) are gated in the UI to `auth.role === 'admin'`, with read-only notices rendered for non-admin roles. Backend enforces `require_role("admin")`.
2. **Webhook SSRF & Secret Pointer Validation (`T-32-09`) — `NotificationsTab.tsx`:**
   - Outbound notification channel URLs are validated client-side via `validateEndpointUrl` (blocking metadata/link-local/unspecified hosts and embedded credentials) and `SecretRefField` (`validateSecretRef` pointer-only). Backend `alerts.py` enforces `validate_webhook_url` SSRF pinning and `validate_secret_ref`.
3. **CEL Sandbox Limits (`T-32-12`) — `UniversalTelemetryTab.tsx`:**
   - `value_expr` is collapsed under `<TechnicalDetails summary="Advanced (CEL expression)">` and remains subject to server-side `cel-go` sandbox limits (cost cap `10,000`, `<= 16` labels, `<= 128` bytes per label value).

## Verification Results

1. **TypeScript lint (`npm --prefix ui run lint`, runs `tsc --noEmit`):**
   - Exited with code `1` solely due to the 7 expected temporary errors in out-of-scope `packages/mfe-connections/src/ConnectionsHubView.tsx` (lines 51, 52, 53, 54, 298, 303, 305) until Wave 4 (`32-06`).
   - **0 TypeScript errors** in `AgentOnboardingTab.tsx`, `UniversalTelemetryTab.tsx`, `NotificationsTab.tsx`, or `StorageRetentionTab.tsx`.

2. **Targeted Vitest run (`npm --prefix ui test -- --run packages/mfe-connections/src/validation.test.ts`):**
   - Output: `Test Files 1 passed (1)`, `Tests 7 passed (7)` in `1.68s`, exit code `0`.

## Deviations from Plan

None — plan executed as written.

## Self-Check: PASSED

- `ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx`: FOUND
- `ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx`: FOUND
- `ui/packages/mfe-connections/src/tabs/NotificationsTab.tsx`: FOUND
- `ui/packages/mfe-connections/src/tabs/StorageRetentionTab.tsx`: FOUND
- Commits `a014606`, `ec17ecb`, `a983712`: FOUND in `git log`
