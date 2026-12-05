# Phase 8: Backend Connections, Discovery & Overview API (`00007`) - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-06
**Phase:** 08-backend-connections-api
**Areas discussed:** Live Connection Testing & SSRF Rules, Agent Enrollment Tokens (SEC-17), Credential References & Secret Redaction (SEC-19), Executive Overview API (/api/v1/overview)

---

## Live Connection Testing & SSRF Rules

| Option | Description | Selected |
|---|---|---|
| Default `allow_private=false` everywhere | Require explicit admin toggle for LAN/RFC1918 endpoints | ✓ |
| Default `allow_private=true` for internal Data Sources only | `false` for external connectors | |
| Default `allow_private=true` everywhere | Matches LAN-first telemetry targets | |

| Option | Description | Selected |
|---|---|---|
| Always block metadata & link-local IPs | Block `169.254.0.0/16`, `fd00:ec2::254`, `0.0.0.0` even when `allow_private=true` | ✓ |
| Allow all private & link-local | Whenever `allow_private=true` | |

| Option | Description | Selected |
|---|---|---|
| Protocol-aware probe with resolved-IP pinning & 3s timeout | HTTP `/ping` for ClickHouse/SeaweedFS, psycopg/TCP for PG, RESP `PING` for Valkey, sanitized errors | ✓ |
| TCP connect latency check only | Port reachability only | |

**User's choice:** Strictest SSRF posture (`allow_private=false` default, metadata IPs always blocked, protocol-aware probe with resolved-IP pinning & 3s timeout).
**Notes:** Captured `allow_private BOOLEAN NOT NULL DEFAULT false` for both `data_source_connections` and `connector_configs`.

---

## Agent Enrollment Tokens (SEC-17)

| Option | Description | Selected |
|---|---|---|
| Default 15m TTL, configurable 5m–24h max | Strict `SEC-17` short-lived window | ✓ |
| Default 1h TTL, 5m–72h max | Longer window | |
| Default 24h TTL | Batch rollout convenience | |

| Option | Description | Selected |
|---|---|---|
| Atomic Postgres `consume_enrollment_token(hash, host_id)` + `POST /api/v1/connections/agents/enroll` | Enforces single-use, unrevoked, unexpired, host-bound in Phase 8 | ✓ |
| Store/list/revoke only in Phase 8 | Defer consumption to Phase 17 | |

| Option | Description | Selected |
|---|---|---|
| Return token once + OS install command + `GET /api/v1/connections/agents` | `linux_amd64`/`linux_arm64` bash & `windows_amd64` PowerShell + fleet list | ✓ |
| Token once + generic snippet only | Defer inventory to Phase 10/17 | |

**User's choice:** 15m default / 24h max TTL, atomic Postgres consumption + `/enroll` endpoint in Phase 8, OS-specific install commands + `/connections/agents` fleet endpoint.
**Notes:** Matches `00002_auth_token_lookup.sql` `SECURITY DEFINER` pattern.

---

## Credential References & Secret Redaction (SEC-19)

| Option | Description | Selected |
|---|---|---|
| Pointer-only `secret_ref` (Vault relative keys or `env:HUMMINGBIRD_*`) | Reject raw secrets/PEMs/Bearer tokens at API validation | ✓ |
| Vault/env pointers plus encrypted inline dev secrets | Dev-only fallback | |

| Option | Description | Selected |
|---|---|---|
| Return `secret_ref` pointer + `has_secret` bool, log `secret_ref_set: bool`, scrub URL userinfo | Never store/log/return raw secret material | ✓ |
| Mask `secret_ref` as redacted preview in GET | Redact pointer path too | |

| Option | Description | Selected |
|---|---|---|
| Reject embedded `username:password@` URLs with `422` | Forces credentials into `secret_ref` | ✓ |
| Strip and ignore userinfo silently | Silent normalization | |

**User's choice:** Pointer-only Vault/env `secret_ref`, pointer + `has_secret` in GET with URL/error scrubbing, and `422` rejection on embedded URL userinfo.
**Notes:** Aligned with `BuildTenantSecretPath` in `collectors/internal/vault/provider.go`.

---

## Executive Overview API (`/api/v1/overview`)

| Option | Description | Selected |
|---|---|---|
| Live-only backend | `GET /api/v1/overview` always queries real Postgres/ClickHouse; UI handles Pitch Demo locally | ✓ |
| Optional `?mode=demo` synthetic payload | Defaulting to `live` | |

| Option | Description | Selected |
|---|---|---|
| Return `200 OK` with zeroed counts & health flags (`healthy`/`degraded`/`unconfigured`) | Fresh install renders onboarding cleanly | ✓ |
| Fail with `503` when ClickHouse unreachable | Strict availability error | |

| Option | Description | Selected |
|---|---|---|
| Full Executive KPI + Infrastructure Health strip contract | `active_hosts`, `agent_hosts`, `agentless_hosts`, `metrics_per_sec`, `open_incidents`, `alerts_total`, `noise_reduction_ratio`, `data_sources`, `connectors`, `ai_engine`, `agent_footprint` | ✓ |
| Minimal counts-only KPI summary | Defer strips to `/connections` | |

**User's choice:** Live-only backend, `200 OK` graceful zero/degraded state, full Executive KPI + health strip contract.
**Notes:** Supports Phase 10 and Phase 11 without synthetic backend metrics.

---

## the agent's Discretion
- Exact Pydantic model field naming beyond the locked KPI/status fields, internal probe helper structure, and test organization in `api/tests/`.

## Deferred Ideas
- None.
