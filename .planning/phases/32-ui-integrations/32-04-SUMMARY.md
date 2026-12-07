---
phase: 32
plan: 04
subsystem: ui/mfe-connections
tags: [integrations, wizard, security-access, error-classifier, secret-ref, ssrf]
dependency_graph:
  requires:
    - 32-01
    - 32-02
    - 32-03
  provides:
    - ConnectionSetupWizard
    - RemoteMonitorWizard-5step
  affects:
    - ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx
tech-stack:
  added: []
  patterns:
    - "5-step ConnectionSetupWizard with RemoteMonitorWizard compatibility alias"
    - "Inline SecurityAccessPanel on Step 1 for read-only scope disclosure (U11-09)"
    - "Classified test-connection errors via classifyConnectorError (U11-10)"
    - "Test-or-explicit-override save gate passing poll_interval_sec and override_untested"
key-files:
  created:
    - .planning/phases/32-ui-integrations/32-04-SUMMARY.md
  modified:
    - ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx
decisions:
  - "Preserved RemoteMonitorWizard as an alias to ConnectionSetupWizard and kept all existing aria-labels (Remote Monitor Name, Remote Monitor Endpoint URL, Allow private/RFC1918 network targets, Secret Pointer Type, Secret Ref) so callers and tests remain compatible."
  - "Rendered classifyConnectorError output directly in Step 3's alert banner instead of Design System ErrorPanel because ErrorPanel maps causeClass to generic copy and omits classifyConnectorError's specific remediation text."
metrics:
  duration: ~4m
  completed_date: "2026-12-07"
  status: complete
  commits: 1
  plan_head_before: a01460689d3e0abab892674fe0406c4579fad29c
  plan_head_after: 9df1da5
actuals:
  tasks: 2
  commits: 1
---

# Phase 32 Plan 04: 5-Step ConnectionSetupWizard Summary

Upgraded `RemoteMonitorWizard.tsx` into the 5-step `ConnectionSetupWizard` (preserving `RemoteMonitorWizard` as an export alias) with `SecurityAccessPanel` read-only disclosure in Step 1, `SecretRefField` + SSRF-aware `validateEndpointUrl` pre-validation in Step 2, `classifyConnectorError` failure diagnostics in Step 3, discovered telemetry/entity preview in Step 4, and schedule/scope + test-or-explicit-override save gate in Step 5.

## Tasks Completed

| Task | Name | Commit | Key Files |
|---|---|---|---|
| 1 | Implement 5-step ConnectionSetupWizard in RemoteMonitorWizard.tsx | `9df1da5` | `ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx` |
| 2 | Verify TypeScript compilation across mfe-connections | `9df1da5` | `ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx` |

## `[HUMAN REVIEW]` Security Notes

Per `AGENTS.md` and `32-04-PLAN.md` (`T-32-07`):

1. **Client Pre-Validation & SSRF / Secret Pointer Enforcement (`ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx`):**
   - Step 2 pre-validates `endpointUrl` via `validateEndpointUrl` (blocking embedded `user:pass@`, link-local/cloud metadata IPs `169.254.*`, `fe80:*`, `fd00:ec2::254`, `0.0.0.0`, and disallowed schemes) and `secretRef` via `validateSecretRef` (rejecting inline tokens, PEM blocks, whitespace, traversal segments, and `password=` strings).
   - Server-side `resolve_and_pin_url` (`api/app/ssrf.py`) and `validate_secret_ref` remain the authoritative enforcement boundary on `POST /api/v1/connections/connectors/test` and `POST /api/v1/connections/connectors`.
2. **Untested Save Override (`override_untested`):**
   - `"Save"` is disabled unless Step 3 `testConnectorConnection` returns `status === 'healthy'` OR the user explicitly checks `"Save without passing connection test (records override in audit log)"` in Step 5.
   - When saved via override, `override_untested: true` is sent to `POST /api/v1/connections/connectors` for server-side audit logging.

## Verification Results

### `npm --prefix ui run lint` (`tsc --noEmit`)
- Exited with code `1` solely due to the 7 expected temporary errors in out-of-scope `packages/mfe-connections/src/ConnectionsHubView.tsx` (lines 51, 52, 53, 54, 298, 303, 305) from `32-02`'s 5-tab -> 8-tab type change (to be updated in Wave 4 `32-06`).
- **0 TypeScript errors** in `ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx`.

## Deviations from Plan

1. **Test suite alignment deferred to `32-07`:** `Wizards.test.tsx:108` still asserts the legacy 3-step `RemoteMonitorWizard` flow (expecting `Save` on Step 3). Per `32-07-PLAN.md`, `Wizards.test.tsx` is owned by `32-07` and was left untouched in `32-04`.
2. **`testConnectorConnection` vs `testConnectorDraft`:** `32-04-PLAN.md` `key_links` referred to `testConnectorDraft`, whereas `connectionsApi.ts:516` exports `testConnectorConnection`; kept `testConnectorConnection`.

## Self-Check: PASSED

- `ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx`: FOUND
- `.planning/phases/32-ui-integrations/32-04-SUMMARY.md`: FOUND
- Commit `9df1da5`: FOUND in `git log` (ancestor of `HEAD`)
