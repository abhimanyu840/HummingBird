---
phase: 22-ui-product-story-navigation-language
plan: 03
subsystem: ui
tags: [react, stylex, i18n, page-header, technical-details, plain-language]
requires:
  - phase: 22-01
    provides: PageHeader, TechnicalDetails, en.json i18n, useI18n, HelpPage
provides:
  - Home (OverviewView) with PageHeader, Wallboard CTA, Scope footer link, and TechnicalDetails
  - Servers & Devices (HostInventoryView) with PageHeader and plain-language labels
  - Service Map (TopologyView) with PageHeader, Inventory check tab, plain layout names, and TechnicalDetails
  - Add Data / Integrations (ConnectionsHubView + tabs) with PageHeader, plain language, and TechnicalDetails
affects: [22-05, ui-e2e]
tech-stack:
  added: []
  patterns:
    - PageHeader adoption with title matching nav label via useI18n().t()
    - TechnicalDetails disclosure for ClickHouse, Gorilla+ZSTD, Cytoscape, COSE, and Vault secret_ref internals
key-files:
  created: []
  modified:
    - ui/packages/mfe-overview/src/OverviewView.tsx
    - ui/packages/mfe-overview/src/overviewFixtures.ts
    - ui/packages/mfe-hosts/src/HostInventoryView.tsx
    - ui/packages/mfe-topology/src/TopologyView.tsx
    - ui/packages/mfe-connections/src/ConnectionsHubView.tsx
    - ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx
    - ui/packages/mfe-connections/src/tabs/DatabasesTab.tsx
    - ui/packages/mfe-connections/src/components/SecretRefField.tsx
key-decisions:
  - "Replaced Section 3.2 jargon ('Tenant', 'agentless', 'ClickHouse TSDB (Gorilla+ZSTD)', 'CMDB Accuracy Diff', '2D Cytoscape (Default)', 'Force (COSE)', 'tenant-scoped') with plain-language copy from en.json and moved engine/storage/secret_ref internals behind <TechnicalDetails />"
  - "Note: ConnectorsTab.tsx and DatabasesTab.tsx live under ui/packages/mfe-connections/src/tabs/ (not components/)"
status: complete
metrics:
  tasks: 3
  completed: 2026-12-06
---

# Phase 22 Plan 03: Core MFEs PageHeader & Plain Language Summary

Adopted `PageHeader`, `TechnicalDetails`, `useI18n()`, and Section 3.2 plain-language copy across `mfe-overview`, `mfe-hosts`, `mfe-topology`, and `mfe-connections` while preserving all U0 `summarySlice` selectors, `ErrorPanel`, `FreshnessBadge`, and `Pitch Demo` truth guarantees.

## Task Results

1. **Task 1 (`OverviewView.tsx`, `overviewFixtures.ts`)**:
   - Replaced custom header cards with `<PageHeader title={t('nav.home')} ... primaryAction={<Button ...>{t('common.wallboard')}</Button>} helpTo="/help/scope" />`.
   - Replaced `Tenant:` with `Workspace:` (`t('common.workspace')`) and `agentless` with `remote monitoring` (`t('common.remoteMonitoring')`).
   - Renamed `ClickHouse TSDB (Gorilla+ZSTD)` fixture label to `Metrics Time-Series Store` and moved pipeline/codec details (`ClickHouse TSDB (Gorilla+ZSTD)`, `PostgreSQL 19 + pgvector`, `Valkey`, `Kafka KRaft`, `mTLS :9443`) behind `<TechnicalDetails />`.
   - Added footer link `#/help/scope` (`What Hummingbird does and doesn't do`).

2. **Task 2 (`HostInventoryView.tsx`, `TopologyView.tsx`)**:
   - `HostInventoryView.tsx`: Adopted `<PageHeader title={t('nav.servers')} description={t('pages.servers.description')} helpTo="/help/glossary" />` with `FreshnessBadge` / `Demo Fleet (10,000)` pill and preserved `useFleetSummary` KPIs and `ErrorPanel`.
   - `TopologyView.tsx`: Adopted `<PageHeader title={t('nav.serviceMap')} ... helpTo="/help/glossary" />`, renamed `CMDB Accuracy Diff` tab to `Inventory check` (`t('common.inventoryCheck')`), renamed `2D Cytoscape (Default)` -> `2D Map`, `Force (COSE)` -> `Auto layout`, `Hierarchy (Breadthfirst)` -> `Hierarchy layout`, and moved Cytoscape.js / COSE / Babylon.js engine details behind `<TechnicalDetails />`.

3. **Task 3 (`ConnectionsHubView.tsx`, `tabs/ConnectorsTab.tsx`, `tabs/DatabasesTab.tsx`, `components/SecretRefField.tsx`)**:
   - `ConnectionsHubView.tsx`: Adopted `<PageHeader title={t('nav.integrations')} description={t('pages.integrations.description')} helpTo="/help/glossary" />` while keeping the tab strip and `ErrorPanel` / partial error banner intact.
   - `tabs/ConnectorsTab.tsx`: Replaced `agentless collector` with `t('common.remoteMonitoring').toLowerCase()` (`remote monitoring (no software on the server)`).
   - `tabs/DatabasesTab.tsx`: Replaced `tenant-scoped` with `workspace-scoped`, used plain-language storage labels/placeholders (`Metrics Time-Series Store`, `Relational & Vector Store`, `In-Memory Cache`, `Object Storage`), and moved ClickHouse / Gorilla+ZSTD / endpoint details behind `<TechnicalDetails />`.
   - `components/SecretRefField.tsx`: Simplified default labels/placeholders to plain language (`Credential Reference`, `Secret Store Key`, `Secret Path`) and moved `secret_ref` / Vault KV v2 / `env:HUMMINGBIRD_*` format details behind `<TechnicalDetails />`.

## Deviations from Plan

- `ConnectorsTab.tsx` and `DatabasesTab.tsx` are located in `ui/packages/mfe-connections/src/tabs/` rather than `ui/packages/mfe-connections/src/components/`. Edited the actual files in `tabs/`.
- Existing unit test `ui/packages/mfe-overview/src/OverviewView.test.tsx` asserts old labels (`Command Center`, `Launch NOC Wallboard`) and was not modified in this plan (scheduled for Wave 3 verification/updates).

## Verification

- `Push-Location ui; npm run lint; Pop-Location`: Passed (`tsc --noEmit`, exit code `0`).
- `npx tsc --noEmit` in `ui/`: Passed (exit code `0`).

## Self-Check: PASSED

All 8 modified files exist on disk and `npm run lint` + `tsc --noEmit` exited `0`.
