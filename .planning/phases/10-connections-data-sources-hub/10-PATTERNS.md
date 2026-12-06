# Phase 10: Guided Integrations, Discovery & Credential Hub (`#/connections`) - Pattern Map

**Mapped:** 2026-12-06
**Files analyzed:** 24
**Analogs found:** 22 / 24

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `ui/packages/mfe-connections/package.json` | config | static | `ui/packages/mfe-admin/package.json` | exact |
| `ui/packages/mfe-connections/src/index.ts` | utility | static | `ui/packages/mfe-admin/src/index.ts` | exact |
| `ui/packages/mfe-connections/src/connectionsApi.ts` | service | request-response | `ui/packages/mfe-admin/src/adminApi.ts` | exact |
| `ui/packages/mfe-connections/src/connectionsSlice.ts` | store | event-driven | `ui/packages/mfe-admin/src/adminSlice.ts` | exact |
| `ui/packages/mfe-connections/src/connections.stylex.ts` | config | static | `ui/packages/mfe-admin/src/admin.stylex.ts` + `ui/packages/design-system/src/primitives/Dialog.tsx` | exact |
| `ui/packages/mfe-connections/src/validation.ts` | utility | transform | `api/app/routers/connections.py` (parity) | role-match |
| `ui/packages/mfe-connections/src/demoFixtures.ts` | utility | transform | `ui/packages/shell/src/store/uiShellSlice.ts` + `api/app/telemetry_presets.py` | role-match |
| `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` | component | request-response | `ui/packages/mfe-admin/src/AdminView.tsx` + `ui/packages/design-system/src/primitives/Toast.tsx` | exact |
| `ui/packages/mfe-connections/src/components/SecretRefField.tsx` | component | transform | `ui/packages/mfe-admin/src/AdminView.tsx` + `ui/packages/design-system/src/primitives/Controls.tsx` | role-match |
| `ui/packages/mfe-connections/src/components/AllowPrivateField.tsx` | component | transform | `ui/packages/design-system/src/primitives/Controls.tsx` | role-match |
| `ui/packages/mfe-connections/src/tabs/DatabasesTab.tsx` | component | CRUD | `ui/packages/mfe-admin/src/AdminView.tsx` + `ui/packages/shell/src/layout/AppShell.tsx` (`Drawer`) | exact |
| `ui/packages/mfe-connections/src/tabs/ConnectorsTab.tsx` | component | CRUD | `ui/packages/mfe-admin/src/AdminView.tsx` + `ui/packages/shell/src/layout/AppShell.tsx` (`Drawer`) | exact |
| `ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx` | component | CRUD | `ui/packages/mfe-admin/src/AdminView.tsx` (split-pane studio is new) | role-match |
| `ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx` | component | CRUD | `ui/packages/design-system/src/primitives/KpiSparkCard.tsx` + `ui/packages/mfe-hosts/src/HostInventoryView.tsx` | role-match |
| `ui/packages/mfe-connections/src/tabs/AiEngineTab.tsx` | component | CRUD | `ui/packages/mfe-admin/src/AdminView.tsx` (lines 302-359) | exact |
| `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx` | test | request-response | `ui/packages/mfe-admin/src/AdminView.test.tsx` + `ui/packages/design-system/src/__tests__/Primitives.test.tsx` | exact |
| `ui/vite.config.ts` | config | static | `ui/vite.config.ts` (self) | exact |
| `ui/tsconfig.base.json` | config | static | `ui/tsconfig.base.json` (self) | exact |
| `ui/packages/shell/src/api/client.ts` | utility | request-response | `ui/packages/shell/src/api/client.ts` (self) | exact |
| `ui/packages/shell/src/store/uiShellSlice.ts` | store | event-driven | `ui/packages/shell/src/store/uiShellSlice.ts` (self) | exact |
| `ui/packages/shell/src/router/AppRouter.tsx` | route | request-response | `ui/packages/shell/src/router/AppRouter.tsx` (self) | exact |
| `ui/packages/shell/src/layout/AppShell.tsx` | component | event-driven | `ui/packages/shell/src/layout/AppShell.tsx` (self) | exact |
| `ui/packages/shell/src/AppShell.test.tsx` | test | request-response | `ui/packages/shell/src/AppShell.test.tsx` (self) | exact |
| `ui/e2e/verify_phase10_connections.py` | test | request-response | `ui/e2e/verify_phase7_saas_shell.py` | exact |

## Pattern Assignments

### `ui/packages/mfe-connections/package.json` (config, static)

**Analog:** `ui/packages/mfe-admin/package.json`

**Core manifest pattern** (`ui/packages/mfe-admin/package.json:1-16`):
```json
{
  "name": "@hummingbird/mfe-admin",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "dependencies": {
    "@hummingbird/design-system": "*",
    "@hummingbird/shell": "*",
    "@reduxjs/toolkit": "^2.16.0",
    "@stylexjs/stylex": "^0.19.2",
    "react": "^19.3.1",
    "react-redux": "^9.3.1"
  }
}
```
Copy verbatim replacing `"@hummingbird/mfe-admin"` with `"@hummingbird/mfe-connections"`. Zero new external dependencies.

---

### `ui/packages/mfe-connections/src/index.ts` (utility, static)

**Analog:** `ui/packages/mfe-admin/src/index.ts`

**Barrel export pattern** (`ui/packages/mfe-admin/src/index.ts:1-27`):
```typescript
export { AdminView } from './AdminView';
export {
  adminSlice,
  setActiveTab,
  setAdminLoading,
  setResolutionData,
  setAuditLogs,
  setSsoProviders,
  addSsoProvider,
  setAdminError,
  type AdminTab,
  type AdminState,
} from './adminSlice';
export {
  fetchResolutionCandidates,
  mergeEntities,
  splitEntityLink,
  fetchAuditLogs,
  fetchSsoProviders,
  createSsoProvider,
  type ResolutionCandidate,
  type EntityMergeLink,
  type ResolutionQueueResponse,
  type AuditLogEntry,
  type SsoProviderConfig,
  type CreateSsoProviderInput,
} from './adminApi';
```
Export `ConnectionsHubView`, `connectionsSlice`, actions/types from `./connectionsSlice`, and typed API helpers/interfaces from `./connectionsApi` (do not export any ephemeral plaintext token helpers into persistent storage).

---

### `ui/packages/mfe-connections/src/connectionsApi.ts` (service, request-response)

**Analog:** `ui/packages/mfe-admin/src/adminApi.ts`

**Imports & typed `apiFetch` wrapper pattern** (`ui/packages/mfe-admin/src/adminApi.ts:1, 67-138`):
```typescript
import { apiFetch } from '@hummingbird/shell';

export async function fetchAuditLogs(
  token: string,
  signal?: AbortSignal,
): Promise<AuditLogEntry[]> {
  const payload = await apiFetch<{ audit_logs?: AuditLogEntry[] } | AuditLogEntry[]>(
    '/api/v1/audit-logs',
    token,
    { method: 'GET', signal },
  );
  if (Array.isArray(payload)) {
    return payload;
  }
  return Array.isArray(payload.audit_logs) ? payload.audit_logs : [];
}

export async function createSsoProvider(
  input: CreateSsoProviderInput,
  token: string,
): Promise<SsoProviderConfig> {
  return apiFetch<SsoProviderConfig>('/api/v1/sso/providers', token, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
```
Apply to:
- `/api/v1/connections/sources` (`GET`, `POST`, `PUT /{id}`, `DELETE /{id}`, `POST /{id}/test`)
- `/api/v1/connections/connectors` (`GET`, `POST`, `PUT /{id}`, `DELETE /{id}`, `POST /{id}/sync`)
- `/api/v1/connections/agents/enrollment-tokens` (`GET`, `POST`, `DELETE /{token_id}`) & `/api/v1/connections/agents` (`GET`)
- `/api/v1/connections/ai-engine` (`GET`, `PUT`)
- `/api/v1/overview` (`GET`, specifically `agent_footprint` for `AgentOnboardingTab`)
- `/api/v1/telemetry/profiles` (`GET`, `POST`, `DELETE /{id}`), `/api/v1/telemetry/profiles/seed-presets` (`POST`), `/api/v1/telemetry/profiles/test` (`POST`), `/api/v1/telemetry/targets` (`GET`, `POST`, `DELETE /{id}`), `/api/v1/telemetry/json-endpoints` (`GET`, `POST`).

Use `encodeURIComponent(id)` for path segments matching `adminApi.ts:94`.

---

### `ui/packages/mfe-connections/src/connectionsSlice.ts` (store, event-driven)

**Analog:** `ui/packages/mfe-admin/src/adminSlice.ts`

**Imports & `combineSlices` injection pattern** (`ui/packages/mfe-admin/src/adminSlice.ts:1-84`):
```typescript
import { createSlice, type PayloadAction, type WithSlice } from '@reduxjs/toolkit';
import { rootReducer } from '@hummingbird/shell';

export const adminSlice = createSlice({
  name: 'admin',
  initialState,
  reducers: {
    setActiveTab(state, action: PayloadAction<AdminTab>) {
      state.activeTab = action.payload;
    },
    setAdminLoading(state, action: PayloadAction<boolean>) {
      state.loading = action.payload;
    },
    setAdminError(state, action: PayloadAction<string | null>) {
      state.error = action.payload;
      state.loading = false;
    },
  },
});

declare module '@hummingbird/shell' {
  interface LazyLoadedSlices extends WithSlice<typeof adminSlice> {}
}

export const injectedAdminReducer = adminSlice.injectInto(rootReducer);
```
Mirror this for `name: 'connections'` (`ConnectionsTab = 'databases' | 'connectors' | 'telemetry' | 'agents' | 'ai'`), adding a `resetConnectionsState` reducer to discard client-side demo state immediately when `uiShell.dataMode` transitions `'demo' -> 'live'` (`D-02`). Do NOT store ephemeral plaintext enrollment tokens (`hb_enroll_*`) in Redux state — keep them in local component `useState` inside `AgentOnboardingTab` so unmount/tab-switch clears them cleanly (`D-11`).

---

### `ui/packages/mfe-connections/src/connections.stylex.ts` (config, static)

**Analog:** `ui/packages/mfe-admin/src/admin.stylex.ts` + `ui/packages/design-system/src/primitives/Dialog.tsx`

**Imports & layout structure** (`ui/packages/mfe-admin/src/admin.stylex.ts:1-107`):
```typescript
import * as stylex from '@stylexjs/stylex';
import { tokens } from '@hummingbird/design-system/tokens.stylex';
```
**Longhand-only StyleX constraint** (`ui/packages/design-system/src/primitives/Dialog.tsx:28-38, 92-97` & `ui/packages/design-system/src/primitives/Toast.tsx:40-46`):
```typescript
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderStrong,
    paddingTop: 0,
    paddingRight: 0,
    paddingBottom: 0,
    paddingLeft: 0,
    // or paddingBlock / paddingInline:
    paddingBlock: tokens.spaceMd,
    paddingInline: tokens.spaceLg,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: tokens.borderSubtle,
```
Copy layout tokens (`stack`, `toolbar`, `tabRow`, `cardRow`, `formGrid`, `fieldLabel`, `errorBanner`, `th`, `td`, `monoCell`) from `admin.stylex.ts`, but convert every shorthand (`margin: 0`, `margin: '4px 0 0'`, `padding: tokens.spaceMd`) to longhand properties (`marginTop`/`marginRight`/`marginBottom`/`marginLeft`, `paddingBlock`/`paddingInline`) to satisfy StyleX `0.19.2` build rules. Use `tokens.*` from `ui/packages/design-system/src/tokens.stylex.ts:3-52` (e.g. `tokens.statusWarnSoft`, `tokens.statusWarn`, `tokens.accentSoft`, `tokens.fontMono`) for the Pitch Demo banner, split-pane studio grid, and budget meter.

---

### `ui/packages/mfe-connections/src/ConnectionsHubView.tsx` (component, request-response)

**Analog:** `ui/packages/mfe-admin/src/AdminView.tsx` + `ui/packages/design-system/src/primitives/Toast.tsx`

**Tab shell & AbortController loading pattern** (`ui/packages/mfe-admin/src/AdminView.tsx:35-100, 156-186`):
```tsx
const TABS: ReadonlyArray<{ id: AdminTab; label: string }> = [
  { id: 'resolution', label: 'Entity Resolution' },
  { id: 'audit', label: 'Audit Logs' },
  { id: 'sso', label: 'SSO Providers' },
];

export function AdminView() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const adminState = useAppSelector((s) => s.admin);
  // ...
  useEffect(() => {
    const controller = new AbortController();
    void loadTabData(activeTab, controller.signal);
    return () => {
      controller.abort();
    };
  }, [activeTab, loadTabData]);
```
**Live vs Demo mode subscription (`D-01`, `D-02`):** Read `dataMode = useAppSelector((s) => s.uiShell.dataMode)` and `activeTenantId = useAppSelector((s) => s.uiShell.activeTenantId)` (`ui/packages/shell/src/layout/AppShell.tsx:164-166`). When `dataMode === 'demo'`, render the explicit `"Pitch Demo Mode — simulated local state"` banner and seed state from `demoFixtures.ts` without network fetches; on `'demo' -> 'live'` transition, call `dispatch(resetConnectionsState())` and re-fetch live endpoints.

**Toast notifications (`D-11`):** Render `<ToastRegion toasts={toasts} onDismiss={dismissToast} />` (`ui/packages/design-system/src/primitives/Toast.tsx:109-166`) and pass a `notify(toast: Omit<ToastItem, 'id'>)` callback to child tabs (`UniversalTelemetryTab`, `AgentOnboardingTab`, etc.).

---

### `ui/packages/mfe-connections/src/tabs/DatabasesTab.tsx` & `ConnectorsTab.tsx` (component, CRUD)

**Analog:** `ui/packages/mfe-admin/src/AdminView.tsx` + `ui/packages/shell/src/layout/AppShell.tsx` (`Drawer`) + `ui/packages/design-system/src/primitives/StatusPill.tsx`

**Table & EmptyState pattern** (`ui/packages/mfe-admin/src/AdminView.tsx:266-299`):
```tsx
{auditLogs.length === 0 ? (
  <Card>
    <EmptyState message="No immutable audit log entries recorded." />
  </Card>
) : (
  <TableRegion label="Immutable Audit Logs">
    <thead>
      <tr>
        <th {...stylex.props(adminStyles.th)}>Actor</th>
        ...
      </tr>
    </thead>
    <tbody>
      {auditLogs.map((entry) => (
        <tr key={entry.id}>
          <td {...stylex.props(adminStyles.td, adminStyles.monoCell)}>{entry.actor_id}</td>
          ...
        </tr>
      ))}
    </tbody>
  </TableRegion>
)}
```
**Native `<dialog closedby="any">` `Drawer` pattern (`D-03`)** (`ui/packages/shell/src/layout/AppShell.tsx:543-553` & `ui/packages/design-system/src/primitives/Dialog.tsx:16-25`):
```tsx
{mobileNavOpen ? (
  <Drawer
    open={true}
    onClose={() => setMobileNavOpen(false)}
    title="Hummingbird Navigation"
    description="Enterprise observability sections"
    side="left"
  >
    {renderNavSections(false, () => setMobileNavOpen(false))}
  </Drawer>
) : null}
```
Mount the Create/Edit `Drawer` conditionally (`side="right"`) with form footer buttons (`Cancel`, `Save`) passed via `footer={...}` (`Dialog.tsx:271-323`), so opening for Add vs Edit initializes form state cleanly.

**Health & `has_secret` pills (`D-05`)** (`ui/packages/design-system/src/primitives/StatusPill.tsx:4-10, 92-124`):
```tsx
<StatusPill tone={source.has_secret ? 'ok' : 'neutral'} label={source.has_secret ? 'Secret Ref Set' : 'No Secret'} />
```
Map `status` (`healthy` -> `'ok'`, `degraded` -> `'warn'`, `error` -> `'crit'`, `unconfigured` -> `'neutral'`), and display `latency_ms` on probe completion.

---

### `ui/packages/mfe-connections/src/tabs/AiEngineTab.tsx` (component, CRUD)

**Analog:** `ui/packages/mfe-admin/src/AdminView.tsx` (lines 302-359)

**Card + controlled form pattern** (`ui/packages/mfe-admin/src/AdminView.tsx:303-359`):
```tsx
<Card>
  <h3 {...stylex.props(adminStyles.sectionTitle)}>Add OIDC / SAML Provider</h3>
  <form onSubmit={(e) => void handleCreateSso(e)} {...stylex.props(adminStyles.formGrid)}>
    <label {...stylex.props(adminStyles.fieldLabel)}>
      <span>Protocol</span>
      <Select aria-label="SSO Protocol" value={protocol} onChange={...}>
        <option value="oidc">OIDC</option>
        <option value="saml">SAML 2.0</option>
      </Select>
    </label>
    ...
    <div {...stylex.props(adminStyles.actions)}>
      <Button type="submit" variant="primary" disabled={submittingSso}>
        {submittingSso ? 'Saving...' : 'Add SSO Provider'}
      </Button>
    </div>
  </form>
</Card>
```
Include `provider` (`'vllm' | 'ollama' | 'template'`), `endpoint_url`, `model_name`, `SecretRefField`, `AllowPrivateField` (explicit unchecked `false` default since `GET /api/v1/connections/ai-engine` omits `allow_private` while `PUT` enforces it per `api/app/routers/connections.py:201-209`), plus `pii_masking_enabled` and `rag_enabled` toggles.

---

### `ui/packages/mfe-connections/src/tabs/AgentOnboardingTab.tsx` (component, CRUD)

**Analog:** `ui/packages/design-system/src/primitives/KpiSparkCard.tsx` + `ui/packages/mfe-hosts/src/HostInventoryView.tsx`

**Footprint KPI strip (`D-10`)** (`ui/packages/design-system/src/primitives/KpiSparkCard.tsx:6-16, 119-165` & `ui/packages/design-system/src/__tests__/Primitives.test.tsx:155-162`):
```tsx
<KpiSparkCard
  label="Monitored Hosts"
  value="1,248"
  delta="99.4% online"
  deltaTone="ok"
  icon="hosts"
  sparkline={[98, 99, 99.1, 99.4]}
/>
```
Render 3 `KpiSparkCard` tiles (`Release Binary` `<= 7 MiB`, `Idle RSS` `<= 10 MiB`, `Enrolled Agents`) using `overview.agent_footprint` (`api/app/routers/overview.py:64-67`).

**Searchable table filter pattern (`D-10`)** (`ui/packages/mfe-hosts/src/HostInventoryView.tsx:53-59, 71-76`):
```tsx
const filtered = useMemo(() => {
  const q = search.trim().toLowerCase();
  if (!q) {
    return hosts;
  }
  return hosts.filter((h) => h.host_id.toLowerCase().includes(q));
}, [hosts, search]);
```
**One-time token reveal & cleanup (`D-09`, `D-11`):** Store `{ token, install_commands, expires_at }` strictly in local `useState`, wipe via `useEffect(() => () => setRevealedToken(null), [])` on unmount/tab switch and on `Dismiss`, render `"Shown once — copy now"` warning + OS tabs (`Linux x86_64`, `Linux ARM64`, `Windows PowerShell`) + `Copy Script` triggering `ToastRegion`.

---

### `ui/packages/mfe-connections/src/tabs/UniversalTelemetryTab.tsx` (component, CRUD)

**Analog:** `ui/packages/mfe-admin/src/AdminView.tsx` (tabs/table/buttons) + `ui/packages/shell/src/layout/AppShell.tsx` (`Drawer` for Poll Targets)

- **Top action bar (`D-08`):** Profile `<Select>`, `New Profile`, `Seed 5 Built-In Presets`, `Delete Profile`. After `POST /api/v1/telemetry/profiles/seed-presets` (or `POST /api/v1/telemetry/profiles`), immediately call `GET /api/v1/telemetry/profiles` because `api/app/routers/telemetry_profiles.py` `seed-presets` omits `mapping_rules`, `auth_config`, `pagination_config`, and `label_budget`.
- **Split-pane studio (`D-06`):** Left pane structured `MappingRule` builder + `Raw JSON Rules` toggle (`api/app/telemetry_presets.py:40-52`); right pane sample JSON `<textarea>`, `Run Dry-Run Test` (`POST /api/v1/telemetry/profiles/test`), extracted samples preview, and `<= 16 labels / <= 128B` budget meter.
- **Sub-sections (`D-07`):** Poll Targets (`Drawer` initializing `allow_private: false`, overriding backend `PollTargetCreate` default `True` at `api/app/routers/telemetry_profiles.py:37`) and JSON Push Endpoints displaying copyable `/api/v1/ingest/json/${slug}` (`gateway/internal/jsoningest/handler.go:22, 43-47`).

---

### `ui/packages/mfe-connections/src/components/SecretRefField.tsx` & `AllowPrivateField.tsx` (component, transform)

**Analog:** `ui/packages/design-system/src/primitives/Controls.tsx` + `ui/packages/mfe-admin/src/AdminView.tsx:306-352`

- Reuse `Select` and `Input` from `@hummingbird/design-system` (`Controls.tsx:163-169`).
- `SecretRefField`: Mode selector (`None`, `Vault KV v2`, `Env Var (env:HUMMINGBIRD_*)`) + controlled `Input` + inline error text driven by `validateSecretRef` (`validation.ts`).
- `AllowPrivateField`: Unchecked-by-default checkbox (`false`) + inline warning text noting `169.254.0.0/16`, `fd00:ec2::254`, and `0.0.0.0/8` remain blocked (`D-05`).

---

### `ui/packages/mfe-connections/src/ConnectionsHub.test.tsx` (test, request-response)

**Analog:** `ui/packages/mfe-admin/src/AdminView.test.tsx` + `ui/packages/design-system/src/__tests__/Primitives.test.tsx`

**Test setup & fetch mock pattern** (`ui/packages/mfe-admin/src/AdminView.test.tsx:1-27, 88-93`):
```typescript
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppStore } from '@hummingbird/shell';
```
**Dialog/Drawer & Toast assertions** (`ui/packages/design-system/src/__tests__/Primitives.test.tsx:66-98, 129-145`):
`ui/packages/shell/src/vitest.setup.ts:11-54` already shims `HTMLDialogElement.showModal`/`show`/`close`/`returnValue`. Stub clipboard via `Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })`. Assert XSS-safe text rendering (e.g. `<script>alert(1)</script>`), zero `localStorage` persistence of `hb_enroll_*`, and `dataMode` `'demo' -> 'live'` state reset + re-fetch.

---

### `ui/vite.config.ts` & `ui/tsconfig.base.json` (config, static)

**Analog:** Self (`ui/vite.config.ts:14-26`, `ui/tsconfig.base.json:20-32`)

**Alias block** (`ui/vite.config.ts:24-26`):
```typescript
  '@hummingbird/mfe-topology': fromRoot('./packages/mfe-topology/src/index.ts'),
  '@hummingbird/mfe-admin': fromRoot('./packages/mfe-admin/src/index.ts'),
};
```
**TS paths block** (`ui/tsconfig.base.json:30-32`):
```json
      "@hummingbird/mfe-topology": ["packages/mfe-topology/src/index.ts"],
      "@hummingbird/mfe-admin": ["packages/mfe-admin/src/index.ts"]
    }
```
Append `'@hummingbird/mfe-connections'` to both files.

---

### `ui/packages/shell/src/api/client.ts` (utility, request-response)

**Analog:** Self (`ui/packages/shell/src/api/client.ts:30-41`)

**Error parsing block** (`ui/packages/shell/src/api/client.ts:30-41`):
```typescript
  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) {
        detail = `${detail}: ${body.detail}`;
      }
    } catch {
      // keep status-only detail when response is non-JSON
    }
    throw new ApiError(response.status, detail);
  }
```
Extend `body` type to `{ detail?: string | Array<{ loc?: Array<string | number>; msg?: string }> }` so FastAPI Pydantic `422` validation arrays format cleanly instead of `[object Object]`.

---

### `ui/packages/shell/src/store/uiShellSlice.ts`, `AppRouter.tsx`, `AppShell.tsx`, `AppShell.test.tsx` (store, route, component, test)

**Analogs:** Self
- `ui/packages/shell/src/store/uiShellSlice.ts:3-10, 112-126`: Add `'connections'` to `MfeRoute` and `routeFromHash()`.
- `ui/packages/shell/src/router/AppRouter.tsx:28-30, 83-94`: Add lazy `ConnectionsHubView` import and replace `<Route path="/connections" element={<Navigate to="/admin" replace />} />` (line 93) with `<Suspense fallback={<CardListSkeleton cards={4} label="Loading integrations hub" />}><ConnectionsHubView /></Suspense>`.
- `ui/packages/shell/src/layout/AppShell.tsx:105-111`: Nav entry `{ id: 'connections', path: '/connections', label: 'Integrations Hub', ... }` already exists in `NAV_ITEMS` (feeds both left rail and `CommandPalette`); optionally expand `keywords`.
- `ui/packages/shell/src/AppShell.test.tsx:205-210, 319-323`: Add mock handlers for `/api/v1/connections/*`, `/api/v1/telemetry/*`, and `/api/v1/overview`, and test `routeFromHash('#/connections') === 'connections'` + clicking `Integrations Hub` link.

---

### `ui/e2e/verify_phase10_connections.py` (test, request-response)

**Analog:** `ui/e2e/verify_phase7_saas_shell.py`

**Preview server & air-gap gate pattern** (`ui/e2e/verify_phase7_saas_shell.py:17-63, 166-193, 210-244`):
- Reuse `start_preview_server`, `wait_for_server`, `stop_preview_server`, `assert_no_horizontal_overflow`, `assert_canvas_bg` (`rgb(18, 20, 23)` Dark / `rgb(245, 246, 248)` Light), `ALLOWED_PREFIXES`, `external_requests`, `console_errors`, and `page_errors` tracking.
- Intercept `**/api/v1/**` via `page.route("**/api/v1/**", handle_api_route)` to exercise all 5 tabs, `Drawer` validation (`D-04`, `D-05`), `Seed 5 Built-In Presets` + `Run Dry-Run Test`, one-time enrollment token reveal + `ToastRegion`, Pitch Demo -> Live transition, and `1440x900` + `375x812` viewports.

---

## Shared Patterns

### Authenticated Tenant-Scoped API Fetch
**Source:** `ui/packages/shell/src/api/client.ts:11-48` & `ui/packages/mfe-admin/src/adminApi.ts:67-138`
**Apply to:** `connectionsApi.ts`, `ConnectionsHubView.tsx`, and all 5 tabs
```typescript
const payload = await apiFetch<Partial<ResolutionQueueResponse>>(
  '/api/v1/resolution/candidates',
  token,
  { method: 'GET', signal },
);
```
All live API calls pass `token` (`s.auth.token`) and `AbortSignal`, canceling inflight requests on tab switch, tenant switch, or `demo` mode switch.

### Longhand-Only Charcoal/Alabaster StyleX Rules
**Source:** `ui/packages/design-system/src/tokens.stylex.ts:3-52` & `ui/packages/design-system/src/primitives/Dialog.tsx:28-38, 92-97`
**Apply to:** `ui/packages/mfe-connections/src/connections.stylex.ts` and all MFE components
```typescript
borderWidth: '1px',
borderStyle: 'solid',
borderColor: tokens.borderSubtle,
paddingBlock: tokens.spaceMd,
paddingInline: tokens.spaceLg,
```
Never use CSS shorthand properties (`margin`, `padding`, `border`, `outline`, `background`) in StyleX definitions.

### Native `<dialog closedby="any">` Conditional Drawer Mounting
**Source:** `ui/packages/shell/src/layout/AppShell.tsx:543-553` & `ui/packages/design-system/src/primitives/Dialog.tsx:271-323`
**Apply to:** `DatabasesTab.tsx`, `ConnectorsTab.tsx`, `UniversalTelemetryTab.tsx` (Poll Targets)
```tsx
{drawerOpen ? (
  <Drawer open={true} onClose={handleClose} title="..." side="right" footer={...}>
    ...
  </Drawer>
) : null}
```

### Safe Text Rendering & Ephemeral Secret Hygiene
**Source:** `ui/packages/mfe-admin/src/AdminView.test.tsx:130, 145` & `ui/e2e/verify_phase7_saas_shell.py:369`
**Apply to:** All tabs, `validation.ts`, `ConnectionsHub.test.tsx`, `verify_phase10_connections.py`
- Render all untrusted strings (hostnames, endpoints, JSON values, error messages) as JSX text nodes only (never `dangerouslySetInnerHTML`).
- Never write `auth.token` or `hb_enroll_*` tokens to `localStorage` or `sessionStorage`.

## No Analog Found

Files whose core logic has no existing frontend analog (planner should follow `10-RESEARCH.md` + backend contracts directly):

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `ui/packages/mfe-connections/src/validation.ts` | utility | transform | First client-side implementation of `validate_secret_ref` (`api/app/routers/connections.py:58-95`), URL userinfo check (`api/app/ssrf.py`), and local dot-path JSON previewer (`api/app/telemetry_presets.py`) |
| `ui/packages/mfe-connections/src/demoFixtures.ts` | utility | transform | First MFE-scoped Pitch Demo dataset + 5 vendor preset sample JSON payloads (previous MFEs had no client-side demo fixture module) |

## Metadata

**Analog search scope:** `ui/packages/mfe-admin/`, `ui/packages/mfe-hosts/`, `ui/packages/design-system/src/`, `ui/packages/shell/src/`, `ui/e2e/`, `ui/vite.config.ts`, `ui/tsconfig.base.json`, `api/app/routers/`, `api/app/telemetry_presets.py`, `gateway/internal/jsoningest/handler.go`
**Files scanned:** 26 git-tracked files
**Pattern extraction date:** 2026-12-06
