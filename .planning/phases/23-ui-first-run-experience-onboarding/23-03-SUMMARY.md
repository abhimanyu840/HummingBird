---
phase: 23-ui-first-run-experience-onboarding
plan: 03
subsystem: ui
tags: [react, stylex, mfe-connections, onboarding, wizards, empty-states, in-context-help]
requires:
  - phase: 23-01
    provides: "Enrollment token and connector test APIs"
  - phase: 23-02
    provides: "Upgraded EmptyState, PageHeader '?' help button, and InContextHelpDrawer ('connections' topic)"
provides:
  - "testConnectorConnection and fetchHostsCountOrList API helpers in connectionsApi.ts"
  - "AddServerWizard.tsx (U2-02): OS selection, ephemeral 15-min enrollment token, copyable command, /api/v1/hosts arrival polling, and firewall/DNS/TLS troubleshooting"
  - "RemoteMonitorWizard.tsx (U2-03): 5 agentless types, SecretRefField + AllowPrivateField, /connectors/test check, and connector/poll-target save"
  - "ConnectionsHubView '?' help wiring, wizard deep-links (?wizard=add-server|remote), and contextual EmptyState upgrades across tabs"
affects: [ui, mfe-connections, onboarding]
tech-stack:
  added: []
  patterns:
    - "Ephemeral enrollment token held strictly in component-local useState, cleared on close/unmount/dataMode/activeTenantId change (T-23-06)"
    - "SecretRefField + validateSecretRef + validateEndpointUrl enforcement in RemoteMonitorWizard (T-23-07)"
key-files:
  created:
    - ui/packages/mfe-connections/src/components/AddServerWizard.tsx
    - ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx
    - ui/packages/mfe-connections/src/Wizards.test.tsx
  modified:
    - ui/packages/mfe-connections/src/connectionsApi.ts
    - ui/packages/mfe-connections/src/ConnectionsHubView.tsx
    - ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx
    - ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx
    - ui/packages/mfe-connections/src/tabs/DatabasesTab.tsx
    - ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx
    - ui/packages/mfe-connections/src/index.ts
key-decisions:
  - "Kept UniversalTelemetryTab EmptyState secondaryAction ('Learn more') without duplicating the 'Run Dry-Run Test' button label already present in the Studio toolbar."
metrics:
  duration: 6m
  completed: 2026-12-06
status: complete
---

# Phase 23 Plan 03: Add-a-Server & Remote-Monitor Wizards Summary

**Implemented the `Add a server` wizard (`U2-02`), `Monitor without installing anything` wizard (`U2-03`), contextual empty states (`U2-07`), and `?` in-context help wiring (`U2-08`) in `ui/packages/mfe-connections/`.**

## What Was Built

1. **API Helpers (`ui/packages/mfe-connections/src/connectionsApi.ts`)**
   - Added `ConnectorTestRequest`, `ConnectorTestResult`, `HostPollItem`, `testConnectorConnection(token, body, signal?)` (`POST /api/v1/connections/connectors/test`), and `fetchHostsCountOrList(token, signal?)` (`GET /api/v1/hosts?limit=50`).
2. **Add a Server Wizard (`ui/packages/mfe-connections/src/components/AddServerWizard.tsx`)**
   - 3-step `Modal` (`size="lg"`): Choose OS (`Linux x86_64`, `Linux ARM64`, `Windows PowerShell`, `Other / Container`) → Generate single-use 15-minute enrollment token (`ttl_seconds: 900`) & one-click copy → `"Waiting for first data..."` polling `/api/v1/hosts` every `3000ms` (bounded to 15 minutes) with `"Simulate server check-in"` in demo mode and `"View Servers & Devices"` (`#/servers`) on arrival.
   - Ephemeral token is stored strictly in component-local `useState` and cleared on close, unmount, `dataMode` change, and `activeTenantId` change.
   - Includes expandable `Troubleshooting` (`TechnicalDetails`) covering outbound `:9443` firewall, DNS resolution, and TLS CA trust.
3. **Monitor Without Installing Wizard (`ui/packages/mfe-connections/src/components/RemoteMonitorWizard.tsx`)**
   - 3-step `Modal` (`size="lg"`): Pick source type (`SNMP device`, `Windows via WinRM`, `Linux via SSH`, `REST / Redfish`, `Cloud account`) → Enter connection details with `validateEndpointUrl`, `AllowPrivateField`, `SecretRefField` (plus endpoint path & poll interval for `REST / Redfish`) → `"Test connection"` via `testConnectorConnection` with plain-language status/guidance → `"Save"` via `createConnector` or `upsertPollTarget`.
4. **Hub & Tab Wiring (`ConnectionsHubView.tsx`, `AgentOnboardingTab.tsx`, `ConnectorsTab.tsx`, `DatabasesTab.tsx`, `UniversalTelemetryTab.tsx`, `index.ts`)**
   - Wired `onInContextHelpClick={() => dispatch(openHelpDrawer('connections'))}` on `PageHeader`.
   - Added `"Add a server"` and `"Monitor without installing"` buttons to `ConnectionsHubView` header and `?wizard=add-server` / `?wizard=remote` URL hash/query deep-linking.
   - Upgraded empty states across `AgentOnboardingTab`, `ConnectorsTab`, `DatabasesTab`, and `UniversalTelemetryTab` to contextual `EmptyState` with icon, explanation, primary CTA, and `"Learn more"` (`openHelpDrawer('connections')`).
   - Exported `AddServerWizard` and `RemoteMonitorWizard` from `ui/packages/mfe-connections/src/index.ts`.

## Deviations from Plan

None — plan executed as specified (git commit intentionally skipped per parent agent instruction).

## Verification

- `Push-Location ui; npm run lint; Pop-Location` (`tsc --noEmit`): **PASSED** (exit code 0).
- `Push-Location ui; npx vitest run packages/mfe-connections; Pop-Location`: **PASSED** (3 test files, 17/17 tests passed: `validation.test.ts` 7/7, `Wizards.test.tsx` 3/3, `ConnectionsHub.test.tsx` 7/7).

## Self-Check: PASSED

- All created/modified files exist on disk and pass TypeScript typechecking and Vitest.
