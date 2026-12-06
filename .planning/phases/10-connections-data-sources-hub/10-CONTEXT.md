# Phase 10: Guided Integrations, Discovery & Credential Hub (`#/connections`) - Context

**Gathered:** 2026-12-06
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver `@hummingbird/mfe-connections` mounted lazily at `#/connections` in `@hummingbird/shell`, connecting the 5 integration tabs (`Databases & Storage`, `Enterprise Connectors & Collectors`, `Universal Telemetry Studio`, `Agent Onboarding & Fleet`, and `AI & LLM Engine`) to Phase 8 (`/api/v1/connections/*`) and `v2.2` (`/api/v1/telemetry/*`), while honoring `uiShell.dataMode` (`live` | `demo`), Phase 7 Charcoal/Alabaster StyleX primitives, and Phase 8 security constraints (`SAAS-04a`, `AGT-19`). Existing draft [10-01-PLAN.md](.planning/phases/10-connections-data-sources-hub/10-01-PLAN.md) is kept intact and supplemented during `/gsd-plan-phase 10`.

</domain>

<decisions>
## Implementation Decisions

### Live vs Pitch Demo Mode in `#/connections`
- **D-01:** When `uiShell.dataMode === 'demo'`, render full client-side MNC Pitch Demo mode: pre-populate realistic ClickHouse, PostgreSQL, Valkey, and SeaweedFS sources, enterprise connectors, the 5 Universal Telemetry vendor presets, and sample enrolled agents, and simulate connection probes and Dry-Run previews locally with an explicit `"Pitch Demo Mode — simulated local state"` banner (no backend synthetic data).
- **D-02:** When toggling `uiShell.dataMode` from `'demo'` back to `'live'` while on `#/connections`, immediately discard client-side demo state and re-fetch live `/api/v1/connections/*` and `/api/v1/telemetry/*` endpoints.

### Secret Pointer & SSRF Form UX
- **D-03:** Present Create/Edit forms for Data Sources, Enterprise Connectors, and Poll Targets inside the native `<dialog closedby="any">` `Drawer` primitive from `@hummingbird/design-system` so list tables stay uncluttered.
- **D-04:** Provide a guided Vault KV v2 vs Env Var (`env:HUMMINGBIRD_*`) pointer selector for `secret_ref` paired with instant client-side validation blocking embedded URL credentials (`user:pass@`), inline `Bearer ` tokens, `-----BEGIN` PEM blocks, and `../` traversal before submit (matching Phase 8's `422` rules).
- **D-05:** Render an explicit unchecked `allow_private` checkbox (`false` default per Phase 8 `D-01`) with a visible warning note that cloud metadata/link-local IPs (`169.254.0.0/16`, `fd00:ec2::254`, `0.0.0.0/8`) remain blocked, plus a `has_secret` `StatusPill` on source/connector rows.

### Universal Telemetry Studio UX
- **D-06:** Build `UniversalTelemetryTab` with a split-pane Mapping Studio: structured Rule Builder (with a Raw JSON Rules toggle) on the left, and Sample JSON Payload editor + `Run Dry-Run Test` (`/api/v1/telemetry/profiles/test`) preview + `<= 16 labels / <= 128B` budget meter on the right.
- **D-07:** Render Poll Targets (`/api/v1/telemetry/targets`) and JSON Push Endpoints (`/api/v1/telemetry/json-endpoints` showing the copyable `/v1/ingest/json/{slug}` URL) as linked sub-sections inside `UniversalTelemetryTab` bound to the active/selected Mapping Profile.
- **D-08:** Clicking `Seed 5 Built-In Presets` (`POST /api/v1/telemetry/profiles/seed-presets`) populates all 5 vendor profiles (`redfish`, `hitachi_ops_center`, `netapp_ontap`, `switch_rest`, `custom_json`), auto-selects the first preset, and pre-loads a matching sample JSON payload for instant Dry-Run testing.

### Agent Onboarding & Fleet UX (`AGT-19`)
- **D-09:** Display generated single-use enrollment tokens (`POST /api/v1/connections/agents/enrollment-tokens`) in a one-time reveal card with a `"Shown once — copy now"` warning, TTL selector presets (`15m` default, `1h`, `24h`), OS tabs (`Linux x86_64`, `Linux ARM64`, `Windows PowerShell`), and a `Copy Script` button.
- **D-10:** Show a `KpiSparkCard` footprint budget strip (`Release Binary <= 7 MiB`, `Idle RSS <= 10 MiB`, `Enrolled Agents`) at the top of `AgentOnboardingTab` above a searchable fleet/token table supporting inline `Revoke` (`DELETE /api/v1/connections/agents/enrollment-tokens/{id}`) on unused active tokens.
- **D-11:** Confirm clipboard copy actions via `ToastRegion` and clear any ephemeral plaintext enrollment token from component/Redux state upon explicit dismiss or leaving the tab/view (never persist tokens to `localStorage`).

### the agent's Discretion
- Exact StyleX token spacing, table column ordering, and sample JSON fixture payloads for the 5 built-in presets and demo showcase data.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Planning & Security Specs
- `ai-workspace/plans/hummingbird-v2-saas-ui-plan.md` — Phase 10 `#/connections` & Universal Telemetry Studio scope
- `.planning/phases/10-connections-data-sources-hub/10-01-PLAN.md` — Existing Phase 10 base draft to keep intact and supplement
- `.planning/phases/08-backend-connections-api/08-CONTEXT.md` — Locked Phase 8 backend API, SSRF, `secret_ref`, and enrollment token contracts
- `.planning/phases/07-charcoal-saas-design-system-shell-auth/07-01-SUMMARY.md` & `07-02-SUMMARY.md` — Available `@hummingbird/design-system` primitives and `@hummingbird/shell` Redux/router contracts

### Existing Codebase Contracts
- `ui/packages/design-system/src/index.ts` — `Card`, `Button`, `Input`, `Select`, `Badge`, `TableRegion`, `EmptyState`, `KpiSparkCard`, `StatusPill`, `Drawer`, `Modal`, `ToastRegion`, `Icon`
- `ui/packages/shell/src/router/AppRouter.tsx` — Lazy MFE routing (replace `/connections` placeholder redirect)
- `ui/packages/shell/src/layout/AppShell.tsx` — Left rail & CommandPalette `/connections` entry
- `ui/packages/shell/src/store/store.ts` & `uiShellSlice.ts` — `combineSlices` `LazyLoadedSlices`, `uiShell.dataMode`, `auth.token`
- `ui/vite.config.ts` & `ui/tsconfig.base.json` — Workspace aliases for `@hummingbird/mfe-connections`
- `api/app/routers/connections.py` — Phase 8 `/api/v1/connections/*` request/response contracts
- `api/app/routers/telemetry_profiles.py` & `api/app/telemetry_presets.py` — `/api/v1/telemetry/*` request/response schemas and 5 vendor presets

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `@hummingbird/design-system`: `Drawer`, `Modal`, `ToastRegion`, `StatusPill`, `KpiSparkCard`, `TableRegion`, `EmptyState`, `Icon`, `Card`, `Button`, `Input`, `Select`, `Badge`.
- `@hummingbird/shell`: `apiFetch`, `rootReducer`, `useAppDispatch`, `useAppSelector`, `uiShell.dataMode`, `auth.token`.
- `ui/packages/mfe-admin/`: Closest existing multi-tab MFE analog (`package.json`, `adminApi.ts`, `adminSlice.ts`, `AdminView.tsx`, `AdminView.test.tsx`).

### Established Patterns
- Lazy MFE injection via `rootReducer.inject(connectionsSlice)` + TypeScript module augmentation on `LazyLoadedSlices`.
- StyleX longhand-only CSS rules using `tokens.*` (Charcoal/Alabaster parity, zero external CDN requests).
- Playwright E2E verification against `vite preview` in `ui/e2e/` (`0` external requests, `0` console errors, `1440x900` & `375x812`).

### Integration Points
- `ui/packages/shell/src/router/AppRouter.tsx`: Replace `<Route path="/connections" element={<Navigate to="/admin" replace />} />` with lazy `<ConnectionsHubView />`.
- `ui/vite.config.ts` & `ui/tsconfig.base.json`: Register `@hummingbird/mfe-connections` alias.
- `ui/packages/shell/src/AppShell.test.tsx`: Verify lazy navigation to `#/connections` works alongside all 7 existing MFE routes.

</code_context>

<specifics>
## Specific Ideas

- Keep `10-01-PLAN.md` intact on disk and add supplementary verified plans (e.g. `10-02-PLAN.md`, `10-03-PLAN.md`) after `10-RESEARCH.md` during `/gsd-plan-phase 10`.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 10-connections-data-sources-hub*
*Context gathered: 2026-12-06*
