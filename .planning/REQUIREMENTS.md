# Requirements: Hummingbird v2.0 — Enterprise SaaS UI, 3D Topology & Connections Hub

**Milestone:** v2.0  
**Started:** 2026-12-06  
**Baseline Commit:** `f6cad0c`

## Active Requirements

### SaaS Shell & Design System
- [ ] **SAAS-01a:** Replace generic `#090d16` dark tokens with Charcoal Black (`#121417` canvas, `#181B20` surface, `#1E2228` elevated) + Precision Teal (`#14B8A6`) / Crisp Cobalt (`#3B82F6`) and Alabaster Light (`#F5F6F8`) parity in `@hummingbird/design-system`.
- [ ] **SAAS-01b:** Bundle self-hosted `@fontsource/plus-jakarta-sans` and `@fontsource/jetbrains-mono` with zero external CDN requests (air-gap safe).
- [ ] **SAAS-01c:** Implement native `<dialog closedby="any">`, `popover`, `Drawer`, `Toast`, `CommandPalette` (`Cmd+K`), and `Sidebar` primitives following Modern Web Guidance.
- [ ] **SAAS-01d:** Replace raw header Bearer token input with a collapsible left navigation rail, tenant/workspace switcher, SSO/API-token Sign-In modal, and Live vs. MNC Pitch Demo mode toggle.

### Backend Connections & Overview APIs
- [ ] **SAAS-02a:** Add Postgres `00006_saas_connections.sql` (`data_source_connections`, `connector_configs`, `agent_enrollment_tokens`, `ai_engine_configs`) with `FORCE ROW LEVEL SECURITY` on `tenant_id` and audit log integration.
- [ ] **SAAS-02b:** Add FastAPI `/api/v1/connections/datasources` (CRUD + live connection/latency test for ClickHouse, Postgres, Valkey, SeaweedFS), `/api/v1/connections/connectors` (ServiceNow, Dynatrace, ManageEngine, SNMP/WinRM/SSH/K8s/Cloud, OTLP), `/api/v1/connections/agents/tokens` (enrollment token + OS install command), `/api/v1/connections/ai` (vLLM/Ollama/template settings), and `/api/v1/overview`.

### Babylon.js 3D Experience
- [ ] **SAAS-03a:** Build reusable tree-shaken `@babylonjs/core` `BabylonCanvas` component (deep ES6 imports, `ResizeObserver`, `prefers-reduced-motion`, strict WebGL2 disposal on React 19 unmount, graceful 2D fallback).
- [ ] **SAAS-03b:** Build `@hummingbird/mfe-overview` (`#/overview`) featuring the interactive 3D Fleet Cluster Twin, executive SLA/ingestion/footprint KPIs, and MNC Pitch Demo seed data toggle.
- [ ] **SAAS-03c:** Upgrade `@hummingbird/mfe-topology` (`#/topology`) with an interactive 3D Service & Infrastructure Topology Twin, animated RCA blast-radius pulses, `3D Babylon` / `2D Cytoscape` view toggle, and click-to-inspect drawers.

### Connections Hub & Operational Polish
- [ ] **SAAS-04a:** Build `@hummingbird/mfe-connections` (`#/connections`) with 4 tabs: Databases & Storage, Enterprise Connectors & Collectors, Agent Onboarding Wizard, and AI & LLM Engine.
- [ ] **SAAS-05a:** Upgrade `@hummingbird/mfe-metrics` with PromQL Studio (`/api/v1/promql/query_range`, `/api/v1/promql/labels`, `/api/v1/promql/series`) + live SSE streaming.
- [ ] **SAAS-05b:** Upgrade `mfe-hosts`, `mfe-logs`, `mfe-alerts`, `mfe-incidents`, and `mfe-admin` to the Charcoal SaaS design system, responsive semantic tables, and native `<dialog>`/`popover` drawers.
