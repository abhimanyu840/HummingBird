# Roadmap: Hummingbird

## Milestones

- ✅ **v1.0 MVP** — Phases 1–6 (shipped 2026-12-06)
- ✅ **v2.1 Agent Power & Optimization** — Phases 1–4 ([archive](milestones/v2.1-agent-power-ROADMAP.md), shipped 2026-12-06)
- 🚧 **v2.3 Validation, Hardening & Gap Closure** — Phases 16–19 (**Next Active Milestone** per `01-improvements.md`, [plan](../ai-workspace/plans/hummingbird-v2.3-validation-hardening-plan.md))
- ✅ **v2.2 Universal Telemetry Ingestion & Custom JSON** — Phases 12–15 (shipped 2026-12-06, pending `HK-01` human review & commit; [plan](../ai-workspace/plans/hummingbird-v2.2-universal-telemetry-plan.md))
- ⏸️ **v2.0 Enterprise SaaS UI & Connections Hub** — Re-ranked order: Phases 7, 8, 10, 11, then Phase 9 optional/last ([plan](../ai-workspace/plans/hummingbird-v2-saas-ui-plan.md))
- ⏸️ **v2.4 Enterprise Differentiators** — Phase 20 (`DIFF-01..07`, [plan](../ai-workspace/plans/hummingbird-v2.4-differentiators-plan.md))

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

### 🚧 v2.3 Validation, Hardening & Gap Closure (Next Active — Priority 1)

- [ ] **Phase 16: Housekeeping, Unified Test/CI & High-Risk Safety Isolation** (`HK-01..07`, `SEC-11..15`) — plans `16-01`, `16-02` drafted
- [ ] **Phase 17: Security Hardening & Agent Packaging / Linux Footprint** (`SEC-10`, `SEC-16..21`, `AGT-10..19`)
- [ ] **Phase 18: Real-World Connectors, Cluster HA Smoke & Platform Self-Monitoring** (`CONN-10..17`, `HA-01`, `HA-09`, `PLAT-10`)
- [ ] **Phase 19: 500k/sec Scale Soak, Full HA/DR, AI Evaluation Harness & Platform Completeness** (`SCALE-10..17`, `HA-02..08`, `HA-10`, `AI-10..19`, `SEC-22..23`, `PLAT-11..19`)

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
