# Roadmap: Hummingbird

## Milestones

- ✅ **v1.0 MVP** — Phases 1–6 (shipped 2026-12-06)
- ✅ **v2.1 Agent Power & Optimization** — Phases 1–4 ([archive](milestones/v2.1-agent-power-ROADMAP.md), shipped 2026-12-06)
- 🚧 **v2.3 Validation, Hardening & Gap Closure** — Phases 16–19a/b/c (**Active Milestone** per [02-improvement.md](../ai-workspace/prompts/specs/02-improvement.md), [plan](../ai-workspace/plans/hummingbird-v2.3-improvement-plan-v2.md))
- ✅ **v2.2 Universal Telemetry Ingestion & Custom JSON** — Phases 12–15 (committed at `7d963e1`, pending `HK-01` human security review; [plan](../ai-workspace/plans/hummingbird-v2.2-universal-telemetry-plan.md))
- ⏸️ **v2.0 Enterprise SaaS UI & Connections Hub** — Phases 7, 8, 9 shipped; Phases 10, 11 queued ([plan](../ai-workspace/plans/hummingbird-v2-saas-ui-plan.md))
- ⏸️ **v2.4 Enterprise Differentiators** — Phase 20 (`DIFF-01..07`, strictly blocked until Steps 1–4 complete; [plan](../ai-workspace/plans/hummingbird-v2.4-differentiators-plan.md))

## Phases

<details>
<summary>✅ v1.0 MVP (Phases 1–6) — SHIPPED 2026-12-06</summary>

- [x] Phase 1: Foundations, Contracts & Dev Stack (3/3 plans) — completed 2026-12-05
- [x] Phase 2: Vertical Slice & Agent Footprint Gate (5/5 plans) — completed 2026-12-05
- [x] Phase 3: MVP Host Collection, Agentless Collectors & Alerting (5/5 plans) — completed 2026-12-05
- [x] Phase 4: Unified Topology, Alert Correlation & ServiceNow CMDB (5/5 plans) — completed 2026-12-05
- [x] Phase 5: Self-Hosted AI, Dynatrace/ManageEngine Connectors & Enterprise Hardening (5/5 plans) — completed 2026-12-05
- [x] Phase 6: Multi-Output Agent, PromQL Endpoint & Air-Gapped Helm Delivery (4/4 plans) — completed 2026-12-06

</details>

### 🚧 v2.3 Validation, Hardening & Gap Closure (Active — Priority 1, Pilot-Ready Gate First)

- [ ] **Phase 16 (Steps 1–2): Stabilize, Decide & Lock** (`STAB-01..09`, `SEC-10a..d`, `SEC-16a..g`, `NAME-01..04`, `CLAIM-01..04`) — Branch/split PRs, human security review, green Linux CI, ADRs, disable hand-rolled SAML, key hierarchy, naming/trust domain, claims & air-gap egress proof
- [ ] **Phase 17 (Step 4): Agent on Linux & Packaging** (`AGT-10..22`) — Linux distro matrix + musl + ARM64, Linux RSS/CPU benchmarks, `.deb`/`.rpm`/MSI packaging, canary rollback, CI footprint gate, `unsafe` audit, delete direct DB sinks
- [ ] **Phase 18 (Step 3): Real Systems Early & Platform Self-Monitoring** (`CONN-10..14`, `HA-01`, `HA-09`, `PLAT-10`) — Real ServiceNow/Dynatrace/ManageEngine/Redfish sandboxes, multi-node `k3s`/`k8s`/OpenShift Helm install, `< 30 min` air-gap install, self-monitoring
- [ ] **Phase 19a (Step 5a): Scale & Gateway Design** (`SCALE-10..17`, `GW-01..04`) — Split gateway surface, per-tenant CPU/rate budgets, SSE backpressure (500+ clients), OTLP trace decision, 500k metrics/sec 1h + 24h soak
- [ ] **Phase 19b (Step 5b): HA, DR, Version Matrix & PromQL** (`HA-02..08`, `HA-10`, `PLAT-11`) — ClickHouse/Kafka/Postgres HA, chaos, backup/restore & upgrade drills, N-1/N-2 Postgres/ClickHouse matrix, PromQL conformance
- [ ] **Phase 19c (Step 6): Assurance, Pen Test & Enterprise Completeness** (`AI-10..15`, `CONN-16`, `SEC-18..23`, `PLAT-12..19`, `LIC-01`, `SUP-01`, `DOC-01..02`, `ADM-01`, `TEST-01..03`, `VER-01`) — RCA/correlation/LLM evals, external pen test, licensing, support bundle, admin lifecycle, coverage/API/UI load tests, independent human verification

### ✅ v2.2 Universal Telemetry Ingestion & Custom JSON (Shipped: 2026-12-06)

- [x] **Phase 12: Mapping Profile Schema, Postgres Migration (`00006`) & Control Plane API** (`UTEL-01`) — completed 2026-12-06 (pending `HK-01` human review & commit)
- [x] **Phase 13: Go Declarative Mapping Engine (`GJSON` + `cel-go`) & Universal JSON Push Gateway** (`UTEL-02`, `SEC-14`) — completed 2026-12-06
- [x] **Phase 14: Universal Go `restapi` / Redfish Collector with Auth & Pagination Flow Runner** (`UTEL-03`, `SEC-13`, `CONN-13`) — completed 2026-12-06
- [x] **Phase 15: Rust Host Agent `local-json` Puller & End-to-End Verification** (`UTEL-04`, `AGT-20`) — completed 2026-12-06

### ⏸️ v2.0 Enterprise SaaS UI & Connections Hub (Priority 3 — Re-Ranked Order: 7 -> 8 -> 10 -> 11 -> 9)

- [x] **Phase 7: Charcoal SaaS Design System, Customer-First Rail & Auth Experience** (`SAAS-01a..d`) — **completed 2026-12-06** (3/3 plans, verified `passed`)
- [x] **Phase 8: Backend Connections, Discovery & Overview API (`00007`)** (`SAAS-02a..b`) — **completed 2026-12-06** (4/4 plans, verified `passed`, `[HUMAN REVIEW]` approved)
- [ ] **Phase 10: Guided Integrations, Discovery & Credential Hub (`#/connections`)** (`SAAS-04a`) — **High**
- [ ] **Phase 11: Problems & RCA Hub, Performance Explorer, Estate & SLA Reports** (`SAAS-05a..b`) — **Medium-High**
- [x] **Phase 9: Babylon.js 3D Fleet & Topology Twins + Command Center & NOC Wallboard** (`SAAS-03a..c`) — **completed 2026-12-06** (5/5 plans, verified `passed`)

### ⏸️ v2.4 Enterprise Differentiators (Priority 4 — After Validation)

- [ ] **Phase 20: Change Correlation, Approval-Gated ITSM Write-Back, SLOs & Capacity** (`DIFF-01..07`, `CONN-18`)
