# Phase 10: Guided Integrations, Discovery & Credential Hub (`#/connections`) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-06
**Phase:** 10-connections-data-sources-hub
**Areas discussed:** Live vs Pitch Demo Mode in #/connections, Secret Pointer & SSRF Form UX, Universal Telemetry Studio UX, Agent Onboarding & Fleet UX (AGT-19)

---

## Live vs Pitch Demo Mode in `#/connections`

| Option | Description | Selected |
|---|---|---|
| Full client-side MNC Pitch Demo mode | Pre-populates realistic sources, connectors, presets, sample agents; simulates Test/Dry-Run locally with Demo banner | ✓ |
| Read-only showcase fixtures | Disables Create/Test/Token buttons | |
| Live API only | Ignore `uiShell.dataMode` | |

| Option | Description | Selected |
|---|---|---|
| Immediately clear demo fixtures and re-fetch live `/api/v1/*` | On toggle from Pitch Demo back to Live | ✓ |
| Keep cached UI state until manual refresh | Manual reload needed | |

**User's choice:** Full client-side Pitch Demo simulation with explicit banner; immediate clear and live re-fetch when toggling back to Live.

---

## Secret Pointer & SSRF Form UX

| Option | Description | Selected |
|---|---|---|
| Native `<dialog>` `Drawer` for Create/Edit forms | Keeps tables/cards uncluttered | ✓ |
| Inline collapsible form card | v1.0 AdminView style | |

| Option | Description | Selected |
|---|---|---|
| Guided Vault/Env pointer selector + instant client-side validation | Blocks `user:pass@`, `Bearer `, PEM, `../` before submit | ✓ |
| Plain text input relying on backend `422` only | Server-side errors only | |

| Option | Description | Selected |
|---|---|---|
| Explicit unchecked `allow_private` checkbox with metadata note + `has_secret` badge | Clear SSRF/credential visibility | ✓ |
| Hidden behind Advanced toggle | Minimal disclosure | |

**User's choice:** Native `Drawer` forms, guided Vault/Env pointer validation, explicit `allow_private` checkbox with metadata warning + `has_secret` `StatusPill`.

---

## Universal Telemetry Studio UX

| Option | Description | Selected |
|---|---|---|
| Split-pane Mapping Studio: structured Rule Builder (+ Raw JSON toggle) & Dry-Run Sandbox + label budget meter | Left editor, right live preview | ✓ |
| Raw JSON editor textarea only | Textarea + output below | |

| Option | Description | Selected |
|---|---|---|
| Sub-sections inside `UniversalTelemetryTab` for Poll Targets & JSON Push Endpoints | Linked to selected profile | ✓ |
| Separate top-level hub tabs (7 tabs total) | More top-level tabs | |

| Option | Description | Selected |
|---|---|---|
| Populate 5 presets, auto-select first, pre-load sample JSON payload | Instant Dry-Run ready | ✓ |
| Seed presets silently | User pastes sample JSON manually | |

**User's choice:** Split-pane Studio with Rule Builder + Raw JSON toggle, Poll Targets/Push Endpoints sub-sections, and one-click preset seeding + pre-loaded Dry-Run sample.

---

## Agent Onboarding & Fleet UX (`AGT-19`)

| Option | Description | Selected |
|---|---|---|
| One-time reveal card with `'Shown once — copy now'`, TTL presets (`15m`/`1h`/`24h`), OS tabs, and `Copy Script` | Matches Phase 8 `D-04`/`D-06` | ✓ |
| Simple modal popup with raw token string | No OS tabs | |

| Option | Description | Selected |
|---|---|---|
| Top `KpiSparkCard` footprint strip (`<=7 MiB` binary, `<=10 MiB` RSS, Enrolled Agents) + searchable table with `Revoke` | Full `AGT-19` governance | ✓ |
| Plain agent list table | No KPI strip or inline revoke | |

| Option | Description | Selected |
|---|---|---|
| `ToastRegion` copy confirmation + clear ephemeral plaintext token on dismiss/tab leave | Never `localStorage` | ✓ |
| Keep plaintext token across tab switches | Longer in-memory lifetime | |

**User's choice:** One-time reveal card with TTL presets + OS tabs, `KpiSparkCard` footprint strip + searchable fleet/token table with `Revoke`, and `ToastRegion` confirmation + ephemeral token cleanup.

---

## the agent's Discretion
- Exact StyleX spacing tokens, column order, and demo fixture sample values.

## Deferred Ideas
- None.
