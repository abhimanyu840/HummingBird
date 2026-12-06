# Requirements: Hummingbird — Active & Queued Milestones

**Baseline Commit:** `85e4df2` + uncommitted Phase 12  
**Superseding Spec:** [01-improvements.md](file:///c:/Users/abhim/code_playground/Hummingbird/ai-workspace/prompts/specs/01-improvements.md)

---

## Priority 1 — Active: `v2.3 Validation & Hardening` (Phases 16–19)

- **Housekeeping (`HK-01..07`):** Human-review & commit Phase 12 (`HK-01`), rewrite `AGENTS.md` (`HK-02`), single `make test` entry point (`HK-03`), Linux x86_64/aarch64 + Windows CI matrix with `go test -race` (`HK-04`), portable bash/Python E2E scripts (`HK-05`), pinned deps + `cargo audit`/`govulncheck`/`pip-audit`/`npm audit` (`HK-06`), and "Hummingbird" trademark/registry check (`HK-07`).
- **Scale & Performance (`SCALE-10..17`):** Linux load harness (`SCALE-10`), stage-by-stage bottleneck report (`SCALE-11`), tuning for 100k+ ClickHouse batch inserts (`SCALE-12`), 1h sustained `500k metrics/sec` zero-loss run (`SCALE-13`), 24h soak (`SCALE-14`), 1M+ active series churn (`SCALE-15`), `p95 < 1s` query budget (`SCALE-16`), and `docs/sizing.md` (`SCALE-17`).
- **HA, DR & Cluster Validation (`HA-01..10`):** Multi-node `k3s` & `k8s`/`RKE2`/OpenShift Helm install (`HA-01`), ClickHouse 2+ replicas (`HA-02`), 3-broker Kafka KRaft HA (`HA-03`), Postgres CNPG/Patroni HA (`HA-04`), stateless >=2-replica rolling upgrades (`HA-05`), chaos tests (`HA-06`), backup/restore drill (`HA-07`), N -> N+1 upgrade drill (`HA-08`), disconnected air-gap install `< 30 min` (`HA-09`), and N-1/N-2 DB version matrix (`HA-10`).
- **Security Hardening (`SEC-10..23`):** Replace hand-rolled SAML (`SEC-10` **[HUMAN REVIEW]**), remove/isolate agent direct DB sinks (`SEC-11` **[HUMAN REVIEW]**, `SEC-12`), connect-time collector SSRF defense (`SEC-13` **[HUMAN REVIEW]**), `cel-go` sandbox limits (`SEC-14` **[HUMAN REVIEW]**), signed exec/WASM configs (`SEC-15` **[HUMAN REVIEW]**), key rotation/revocation (`SEC-16` **[HUMAN REVIEW]**), short-lived single-use enrollment tokens (`SEC-17`), full cross-tenant isolation proof (`SEC-18`), secrets hygiene + `gitleaks` (`SEC-19`), container/cosign/SBOM hardening (`SEC-20`), gateway/API rate limits (`SEC-21`), external pen test (`SEC-22`), and `docs/threat-model.md` (`SEC-23`).
- **Agent Packaging & Linux Footprint (`AGT-10..20`):** `.deb`/`.rpm`/tarball + systemd (`AGT-10`), Windows MSI + Authenticode signing (`AGT-11`), real Linux distro/musl/ARM64/glibc testing (`AGT-12`), Linux RSS/CPU benchmarks (`AGT-13`), reproducible competitor comparison (`AGT-14`), canary auto-update + rollback (`AGT-15`), CI footprint gate `<= 7 MB` / `<= 10 MB` (`AGT-16`), disk-full/corrupt-SQLite buffer tests (`AGT-17`), agent self-observability (`AGT-18`), fleet management UI/API (`AGT-19`), and `local-json` limits (`AGT-20`).
- **Real-World Connectors (`CONN-10..17`):** Real ServiceNow PDI (`CONN-10`), Dynatrace trial (`CONN-11`), ManageEngine trials (`CONN-12`), Redfish/ONTAP/Cisco/Arista simulators (`CONN-13`), sanitized fixture contract tests (`CONN-14`), connector/mapping versioning (`CONN-15`), labeled entity-resolution precision/recall evaluation (`CONN-16`), and vendor rate-limit/licensing review (`CONN-17`).
- **AI, Correlation & RCA Accuracy (`AI-10..19`):** Fault-injection test bed (`AI-10`), top-1/top-3 RCA evaluation harness in CI (`AI-11`), correlation over/under-merge tuning (`AI-12`), noise-reduction ratio (`AI-13`), LLM faithfulness/citation tracking (`AI-14`), pinned air-gapped model ops (`AI-15`), evidence UX + "mark wrong" feedback (`AI-16`), validated tenant-scoped AI query guardrails (`AI-17`), no unmeasured AI claims (`AI-18`), and AI cost/GPU sizing observability (`PLAT-19`).
- **Platform Completeness (`PLAT-10..18`):** Platform self-monitoring dashboards/alerts (`PLAT-10`), `docs/promql-support.md` + Prometheus test suite (`PLAT-11`), Grafana datasource compatibility (`PLAT-12`), per-tenant retention & S3 cold tiering (`PLAT-13`), cardinality limits (`PLAT-14`), alerting maturity: silencing/maintenance/escalation/flap (`PLAT-15`), PagerDuty/Jira/Slack/Teams/syslog (`PLAT-16`), full docs (`PLAT-17`), and single tagged release pipeline (`PLAT-18`).

---

## Priority 2 — Paused Until `v2.3` Complete: `v2.2 Universal Telemetry` (Phases 12–15)

- [x] **UTEL-01 (Mapping Profiles & Control Plane):** Postgres `00006_universal_telemetry.sql` + FastAPI `/api/v1/telemetry/*` + 5 starter presets (completed 2026-12-06; pending `HK-01` human review & commit).
- [ ] **UTEL-02 (Go Mapping Engine & JSON Push Gateway + `SEC-14`):** `GJSON` + sandboxed `cel-go` (cost/recursion/timeout limits, fuzz tests, engine-enforced `<=16` labels / `<=128` bytes) + `POST /api/v1/ingest/json` on `gateway/` `:4318`.
- [ ] **UTEL-03 (Universal `restapi` / Redfish Collector + `SEC-13` + `CONN-13`):** Connect-time SSRF defense, Auth Flow Runner, Pagination Runner (capped at 100 pages), FNV-1a sharding, dynamic reload, and Redfish/ONTAP/Switch simulator verification.
- [ ] **UTEL-04 (Rust Host Agent `local-json` Puller + `AGT-20`):** Opt-in `local-json` (`127.0.0.1` only, `<= 1 MiB`, bounded JSON pointer depth, `<= 7 MB` / `<= 10 MB` footprint) + full E2E verification.

---

## Priority 3 — Re-Ranked UI: `v2.0 Enterprise SaaS UI` (Order: 7 -> 8 -> 10 -> 11 -> 9)

- [x] **SAAS-01a..d (Phase 7 — High):** Charcoal SaaS Design System, self-hosted fonts, native `<dialog>`/`popover` primitives, customer-first grouped rail (`Command` / `Respond` / `Observe` / `Connect & Govern`) & `SignInModal`.
- [x] **SAAS-02a..b (Phase 8 — High):** Postgres `00007_saas_connections.sql` (`[HUMAN REVIEW]`) & FastAPI `/api/v1/connections/*` (datasources, connectors, credential profiles, agent tokens, AI settings) + `/api/v1/overview`.
- [ ] **SAAS-04a (Phase 10 — High):** `@hummingbird/mfe-connections` (`#/connections`) — Guided Integrations & Discovery Hub (Credential Profiles, 1-line Agent Installer, ServiceNow/Dynatrace/ManageEngine sync, Custom App Telemetry presets, Storage & Private AI health).
- [ ] **SAAS-05a..b (Phase 11 — Medium-High):** Customer-first Performance Explorer (`#/metrics`, visual builder + optional PromQL drawer), Problems & Guided RCA (`#/incidents`), Monitored Estate (`#/hosts`), SLA & Capacity Reports (`#/admin`), virtualized 10k+ host tables, and Python Playwright E2E tests.
- [x] **SAAS-03a..c (Phase 9 — Customer Pitch / Showcase):** Babylon.js 3D Fleet & Service Topology Twins (`#/overview`, `#/topology`) + NOC Wallboard auto-rotate mode (2D Cytoscape toggle retained).

---

## Priority 4 — After Validation: `v2.4 Differentiators` (Phase 20)

- [ ] **DIFF-01..07, CONN-18:** Change correlation (`DIFF-01`), approval-gated ITSM write-back (`DIFF-02`), Business service & SLO views (`DIFF-03`), predictive capacity (`DIFF-04`), approval-gated auto-remediation (`DIFF-05`), CMDB accuracy reports (`DIFF-06`), and FinOps (`DIFF-07`).
