# Milestones

## v2.2 Universal Telemetry Ingestion & Custom JSON (Shipped: 2026-12-06)

**Phases completed:** 4 phases (Phases 12–15 in `ai-workspace/plans/hummingbird-v2.2-universal-telemetry-plan.md`)
**Scope:** Vendor-agnostic REST/Redfish/JSON polling, declarative GJSON + `cel-go` mapping profiles, universal `POST /api/v1/ingest/json` push gateway, connect-time SSRF defense, and zero-dependency Rust host agent `local-json` loopback puller.

**Key accomplishments:**
- Added Postgres `00006_universal_telemetry.sql` (`FORCE ROW LEVEL SECURITY` on `tenant_id`), FastAPI `/api/v1/telemetry/*` CRUD + dry-run test sandbox, and 5 starter vendor presets (Redfish, Hitachi Ops Center, NetApp ONTAP, Cisco/Arista, Brocade FOS).
- Built shared Go `mapper/` (`tidwall/gjson` + sandboxed `cel.dev/cel-go` with `cel.CostLimit(10_000)` + `16`-label/`128`-byte budget) and `gateway/internal/jsoningest` (`POST /api/v1/ingest/json` & `/api/v1/ingest/json/{profile_or_slug}`).
- Built `collectors/internal/restapi` with connect-time SSRF DNS pinning (`SEC-13`), Vault-backed Auth Flow Runner (`session_login` + `401` retry, OAuth2, Basic, Bearer), `offset`/`cursor`/`@odata.nextLink` pagination, Control Plane sync, and mock vendor tests (`CONN-13`).
- Added opt-in feature-flagged `local-json` loopback (`127.0.0.1`) puller in `agent-metrics` + `agent-core` with zero new Cargo dependencies (`2.75 MiB` release binary, `7.36 MiB` idle RSS).

---

## v2.1 Agent Power & Optimization (Shipped: 2026-12-06)

**Phases completed:** 4 phases (Phase 1–4 in `ai-workspace/plans/hummingbird-agent-v2-milestone-plan.md`)
**Scope:** Rust host agent optimization, expanded Windows/Linux telemetry, feature-flagged direct ClickHouse/Postgres sinks, and end-to-end live SSE push streaming (`agent` -> `gateway` -> `api` -> `ui`).

**Key accomplishments:**
- Completed `/rea` PE import & metadata audit across 5 competitor agents (`fluent-bit.exe` 16.10 MiB, `windows_exporter.exe` 31.55 MiB, `vector.exe` 146.56 MiB, `telegraf.exe` 323.21 MiB, `otelcol-contrib.exe` 366.58 MiB) vs. Hummingbird `agent-core.exe`.
- Split fast (10s) vs. slow (60s process/service) cadences, switched top-N process selection to O(N) `select_nth_unstable_by` without pre-truncate `String` allocations, and added `HUMMINGBIRD_MAX_MEM_MB` / `HUMMINGBIRD_MAX_CPU_PCT` guardrails.
- Expanded Windows (`GetDiskFreeSpaceExW`, `GetIfTable2`) and Linux (`/proc/loadavg`, `/proc/net/dev`) host metrics with zero new Cargo dependencies (`2.73 MiB` release binary).
- Added optional feature-flagged `clickhouse-http` (`RowBinary` + deterministic UUIDv5 `series_id`) and `postgres` (`pgwire` v3 + MD5 auth) sinks (`2.76 MiB` with both enabled, zero new crates).
- Wired `gateway/` `live.Hub` + `live.TapSink` (`/v1/live/stream`), `api/` `/api/v1/metrics/stream?source=gateway` SSE relay with ClickHouse fallback, and `ui/` `Live Push` toggle + new metric selectors.

---

## v1.0 MVP (Shipped: 2026-12-06)

**Phases completed:** 6 phases, 27 plans, 18 tasks
**Closeout type:** `override_closeout` (Phases 1–4 verification digests marked `stale` after later phases modified shared files `.github/workflows/ci.yml`, `agent/`, `api/`, `storage/`, `ui/`; all 6 phases passed verification at completion, and Phases 5–6 are `passed` at closeout)

**Key accomplishments:**
- Implemented Postgres `SECURITY DEFINER resolve_api_token(TEXT)` migration and tenant-authenticated FastAPI `api/` serving ClickHouse `/api/v1/metrics/query` backfill and `/api/v1/metrics/stream` SSE updates.
- Live Metrics dashboard in `ui/` using React 19.3.1, Vite 8.4.1, ECharts 6.1.0, and `@microsoft/fetch-event-source` for Bearer-authenticated `/api/v1/metrics/query` backfill and `/api/v1/metrics/stream` SSE updates.
- Verified the complete Phase 2 vertical slice (`agent` -> mTLS `gateway` -> Kafka -> `storage/writer` -> ClickHouse `metrics_samples` -> `api` `/query` & `/stream` SSE -> `ui` build) end-to-end against live Podman Compose (`94` ClickHouse rows, `48` `/query` points, live SSE `event: sample`, `2.51 MB` binary, `7.04 MB` idle RSS) and updated `.github/workflows/ci.yml` for `gateway/` and `ui/` build.
- Complete
- Canonical OTel-aligned `Entity`/`Relationship`/`Alert`/`Ticket` Pydantic v2 models and an incremental ServiceNow CMDB connector with SSRF-guarded pagination, `429 Retry-After` backoff, `MockServiceNowServer`, and Postgres RLS host-to-CI merging.
- Postgres `incident_alerts` & `connector_watermarks` migration with `FORCE ROW LEVEL SECURITY`, 5-minute + 2-hop undirected topology alert correlation engine collapsing 100-alert storms into `<= 5` incidents, evaluator integration, and tenant-scoped `/api/v1/topology`, `/api/v1/topology/cmdb-diff`, and `/api/v1/connectors/servicenow/*` endpoints.
- Interactive Cytoscape.js 3.35.0 topology map, XSS-safe node/edge inspector drawer with host drilldown, and CMDB Accuracy Diff tab registered at `#/topology` in `@hummingbird/shell`.
- Verified `FORCE ROW LEVEL SECURITY` on `incident_alerts` and `connector_watermarks`, updated CI to lint/test `api`, `connectors`, and `ai`, and passed full live Podman Compose E2E verification across ServiceNow CMDB sync, OTLP/Prometheus ingest, 100-alert correlation (`2` incidents, `100` evidence rows), and `/api/v1/topology`.
- Deterministic upstream BFS + ClickHouse z-score/EWMA + change-event RCA engine (`ai/rca/`) and PII-masked, pgvector-HNSW-backed, citation-validated LLM explainer (`ai/llm/`) with offline template fallback.
- Implemented `AiEvidenceDrawer` in `@hummingbird/mfe-incidents`, created `@hummingbird/mfe-admin` for Entity Resolution merge/split, Audit Logs, and OIDC/SAML SSO Providers, and wired the lazy `#/admin` route into `@hummingbird/shell` with zero new npm packages.
- Live Podman Compose E2E verification passed end-to-end across Postgres+pgvector, ClickHouse, FastAPI, mock OIDC/SAML/Dynatrace/OpManager servers, and all Python, Go, and UI gates.
- Single Helm v2 chart at `deploy/helm/hummingbird/` supporting `standard` (Strimzi KRaft `KafkaNodePool` + `Kafka`, zero ZooKeeper), `lite` (`ClickHouse + Postgres + Valkey`, no Kafka), and `openshift` (`restricted-v2` non-root + `readOnlyRootFilesystem: true`) profiles.

---
