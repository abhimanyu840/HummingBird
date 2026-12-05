# Milestones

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
