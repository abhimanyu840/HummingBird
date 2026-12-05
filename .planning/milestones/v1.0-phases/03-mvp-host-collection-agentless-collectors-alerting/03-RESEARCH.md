# Phase 3: MVP Host Collection, Agentless Collectors & Alerting - Research

**Researched:** 2026-12-05
**Domain:** Rust host agent expansion, Go agentless collectors, ClickHouse logs/events + alerting, React 19 UI views, 1,000-host load & isolation testing
**Confidence:** HIGH (existing contracts, schemas, and core crates verified on disk; external Rust/Go libraries verified via `cargo search`, `go list -m`, Context7, and `package-legitimacy check`)

## Summary

Phase 3 expands the Phase 2 vertical slice (`agent/` -> `gateway/` -> Kafka -> `storage/writer/` -> ClickHouse -> `api/` -> `ui/`) into a deployable MVP covering five requirements: `COLL-01` (Rust agent expansion), `COLL-02` (Go agentless collectors), `ALERT-01` (logs/events storage, alert rule CRUD, stateless evaluator, webhook/ITSM dispatch), `UI-02` (host inventory, log explorer, alert rule builder, incident list), and `SCALE-01` (1,000-host >= 50k metrics/sec load gate + zero dropped batches + 100% cross-tenant isolation).

The existing codebase already provides the foundational Protobuf contracts (`Envelope` with `metrics`, `logs`, `events`, `heartbeat` oneof and `ConfigService/PullConfig` in [ingest.proto](file:///C:/Users/abhim/code_playground/Hummingbird/proto/hummingbird/ingest/v1/ingest.proto#L10-L54)), the PostgreSQL `alert_rules` and `incidents` tables with Row-Level Security ([00001_init_core.sql](file:///C:/Users/abhim/code_playground/Hummingbird/storage/postgres/migrations/00001_init_core.sql#L95-L118)), and the `ring` (`0.17.14`) crate inside `agent/Cargo.lock` via `tonic` `tls-ring`. Reusing `ring` for Ed25519 self-update signature verification and keeping `wasmi` (`2.0.5`) behind a Cargo feature flag (`wasm-checks`) protects the hard `<= 7 MB` release binary and `<= 10 MB` idle RSS footprint gate (current baseline: `2,628,608` bytes / `2.51 MB` binary, `7.05 MB` idle RSS).

**Primary recommendation:** Keep `agent/` strictly within the `<= 7 MB` / `<= 10 MB` gate by using `ring` (already compiled in) for Ed25519 update verification, native OS APIs (`windows-sys` / `/proc`) for process/service metrics, and feature-flagged `wasmi` (`default-features = false`) alongside external executable checks; implement `collectors/` as a Go module with one package per protocol (`snmp`, `winrm`, `ssh`, `k8s`, `cloud`) behind a Vault `CredentialProvider` interface; extend `storage/writer/` and `gateway/` to route `LogBatch` and `EventBatch` to `hummingbird.logs.v1` / `hummingbird.events.v1` and ClickHouse `00002_logs_events.sql`; build the stateless alert evaluator as a Go or Python service writing `incidents` to Postgres under tenant RLS and dispatching SSRF-hardened webhooks; and add a Go load generator in `tests/load/` to prove `>= 50k metrics/sec` with graceful restart durability.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| COLL-01 | Rust agent collects processes/services, tails logs with SQLite offset persistence, pulls remote config, supports signed self-update with rollback, and runs external/WASM checks | Native `windows-sys`/`procfs` process & service collection; SQLite `log_offsets` table in `agent-buffer`; `ConfigService/PullConfig` gRPC polling with ETag; `ring` `0.17.14` Ed25519 signature verify + atomic binary swap/rollback; `tokio::process::Command` + feature-flagged `wasmi` `2.0.5`. |
| COLL-02 | Go agentless collectors (`collectors/` for SNMP v2c/v3, WMI/WinRM, SSH, K8s, Cloud) fetch Vault-backed per-tenant credentials with rate-limiting, backoff, and tenant/site sharding | `github.com/gosnmp/gosnmp` `v1.47.0`, `github.com/masterzen/winrm`, `golang.org/x/crypto` `v0.60.0` (`ssh`), `k8s.io/client-go` (or REST), `github.com/hashicorp/vault/api` `v1.23.0` behind `CredentialProvider` interface (with dev/env fallback), `golang.org/x/time/rate`, and consistent-hash tenant/site sharding. |
| ALERT-01 | ClickHouse `logs`/`events` tables, alert rule CRUD, and stateless alert evaluator persist incidents in Postgres and dispatch webhooks/ITSM notifications | ClickHouse `00002_logs_events.sql` (`logs`, `events` MergeTree with ZSTD + TTL); `gateway/` & `storage/writer/` support for `LogBatch`/`EventBatch`; FastAPI `/api/v1/alerts/rules` & `/api/v1/incidents` CRUD + log/host query endpoints; stateless evaluator polling ClickHouse + dispatching SSRF-validated webhooks. |
| UI-02 | `ui/` provides host inventory, log explorer, alert rule builder, and incident list views | React `19.3.1` + TypeScript + Vite `8.4.1` multi-view shell (tab/state or lightweight router) backed by `/api/v1/hosts`, `/api/v1/logs/query`, `/api/v1/alerts/rules`, and `/api/v1/incidents`. |
| SCALE-01 | 1,000-host simulated load test sustains >= 50k metrics/sec with zero dropped batches on graceful restart and 100% cross-tenant isolation test pass rate | Go mTLS gRPC load generator (`tests/load/`) simulating 1,000 hosts across multiple tenants at >= 50k metrics/sec; graceful `SIGTERM` drain test on `gateway/` and `storage/writer/`; automated cross-tenant isolation suite across `gateway/`, Postgres RLS, ClickHouse, and `api/`. |
</phase_requirements>

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Host process/service collection, log tailing, SQLite offsets, self-update, WASM/exec checks | Rust Agent (`agent/`) | Gateway (`gateway/`) | Must run on customer hosts at `<= 7 MB` binary and `<= 10 MB` RSS with local crash-safe offset persistence and zero DB drivers. |
| Remote config distribution (`ConfigService/PullConfig`) & signed update manifest | Ingestion Gateway (`gateway/`) | Control Plane (`api/`) / Postgres | Agents only communicate with `gateway/` over mTLS (`init.md:89`); `gateway/` serves ETag-cached tenant/host config. |
| Agentless protocol polling (SNMP, WinRM/WMI, SSH, K8s, Cloud) & Vault credential fetch | Agentless Collectors (`collectors/`) | Ingestion Gateway (`gateway/`) | Collectors run server-side in Go, fetch per-tenant secrets from Vault, and emit `Envelope` batches into `gateway/` (or `Sink`). |
| Multi-payload routing (`metrics`, `logs`, `events`) & Kafka topic fan-out | Ingestion Gateway (`gateway/`) | Storage Writer (`storage/writer/`) | `gateway/` validates mTLS SPIFFE SAN + `tenant_id` and publishes to `hummingbird.{metrics,logs,events}.v1` (or `LiteSink`). |
| Batch persistence to ClickHouse (`metrics_*`, `logs`, `events`) | Storage Writer (`storage/writer/`) | ClickHouse | `storage/writer/` owns batching, `series_id` deduplication, and Kafka offset commit-after-write guarantees. |
| Alert rule CRUD, log/host/incident APIs | Control Plane (`api/`) | Postgres + ClickHouse | FastAPI enforces Bearer SHA-256 auth and `set_config('app.tenant_id', ..., true)` RLS for Postgres and parameterized `tenant_id` filters for ClickHouse. |
| Stateless alert evaluation & webhook/ITSM dispatch | Alert Evaluator (`api/` or `alerting/` service) | Postgres + ClickHouse | Stateless worker evaluates enabled `alert_rules` per tenant against ClickHouse, writes `incidents` to Postgres, and dispatches SSRF-checked webhooks. |
| Host inventory, log explorer, alert rule builder, incident list | Frontend (`ui/`) | Control Plane (`api/`) | React 19 SPA consumes tenant-scoped REST/SSE endpoints from `api/`. |

## Standard Stack

### Core
| Library / Module | Version | Purpose | Why Standard |
|------------------|---------|---------|--------------|
| `ring` (Rust) | `0.17.14` | Ed25519 signature verification for agent self-update | Already present in `agent/Cargo.lock` via `tonic` (`tls-ring`); avoids adding `ed25519-dalek` duplicate crypto crates (`[VERIFIED: agent/Cargo.lock:759-761]`). |
| `wasmi` (Rust, feature-flagged) | `2.0.5` | Lightweight pure-Rust WASM interpreter for custom checks | ~1–2 MB footprint vs ~15–20 MB for `wasmtime`; supports `default-features = false` (`[VERIFIED: cargo search]`, `[VERIFIED: package-legitimacy check]`). |
| `github.com/gosnmp/gosnmp` (Go) | `v1.47.0` | SNMP v2c/v3 (`Get`, `Walk`, `BulkWalk`) collector | De facto Go SNMP library with full SNMPv3 USM `AuthPriv` support (`[VERIFIED: go list -m]`, `[CITED: context7 /gosnmp/gosnmp]`). |
| `github.com/masterzen/winrm` (Go) | latest tagged/pseudo | WinRM/WMI remote Windows command & PowerShell execution | Standard Go WinRM client for agentless Windows WMI/CIM queries (`[VERIFIED: go list -m]`). |
| `golang.org/x/crypto` (Go) | `v0.60.0` (`ssh`) | Agentless SSH command & metric collection | Official Go extended crypto/SSH package (`[VERIFIED: go list -m]`). |
| `github.com/hashicorp/vault/api` (Go) | `v1.23.0` | Per-tenant KV v2 credential retrieval | Official HashiCorp Vault Go SDK (`[VERIFIED: go list -m]`, `[CITED: context7 /websites/developer_hashicorp_vault]`). |
| `golang.org/x/time` (Go) | `v0.16.0` (`rate`) | Token-bucket rate limiting per target/tenant | Official Go rate limiter (`[VERIFIED: go list -m]`). |

### Supporting
| Library / Module | Version | Purpose | When to Use |
|------------------|---------|---------|-------------|
| `windows-sys` (Rust) | `0.61.2` | Win32 process/service enumeration (`CreateToolhelp32Snapshot`, `OpenSCManagerW`) | Already in `agent-metrics/Cargo.toml` (`[VERIFIED: agent/crates/agent-metrics/Cargo.toml:7]`); avoids pulling `sysinfo` bloat if binary/RSS budget is tight. |
| `sysinfo` (Rust, optional fallback) | `0.40.5` | Cross-platform process list if Win32/procfs is insufficient | Verified `OK` (`5.4M` weekly downloads), but measure binary/RSS delta before enabling (`[VERIFIED: cargo search]`, `[VERIFIED: package-legitimacy check]`). |
| `k8s.io/client-go` or `net/http` | `net/http` (stdlib) or `client-go` | Kubernetes API / Cloud API polling | Prefer Go stdlib `net/http` + bearer token / TLS for lightweight K8s `/api/v1/nodes`, `/api/v1/pods` & cloud REST in MVP to avoid `client-go` dependency bloat unless full Informers are needed. |
| `httpx` (Python) | `>=0.28.0` | Async webhook/ITSM HTTP dispatch with SSRF validation | Already in `api/requirements.txt` (`[VERIFIED: api/requirements.txt:7]`). |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| `ring` (`0.17.14`) for Ed25519 | `ed25519-dalek` (`3.0.0`) | `ed25519-dalek` is clean and verified (`7.9M` weekly downloads), but `ring` is already linked in `agent-core` for `tonic` `tls-ring`, saving binary size and compile time. |
| `wasmi` (`2.0.5`) | `wasmtime` | `wasmtime` adds 15–20 MB for Cranelift JIT, violating the `<= 7 MB` agent binary gate. |
| Native Win32 / `/proc` for processes | `sysinfo` (`0.40.5`) | `sysinfo` is convenient, but direct `/proc/<pid>/stat` + `windows-sys` keeps binary size predictable; measure `sysinfo` if used. |

**Installation:**
```bash
# Rust (agent/)
# ring is already in Cargo.lock; add only if needed:
# wasmi = { version = "2.0.5", optional = true, default-features = false }

# Go (collectors/)
go get github.com/gosnmp/gosnmp@v1.47.0 \
       github.com/masterzen/winrm \
       golang.org/x/crypto@v0.60.0 \
       github.com/hashicorp/vault/api@v1.23.0 \
       golang.org/x/time@v0.16.0
```

## Package Legitimacy Audit

| Package | Registry | Age | Downloads | Source Repo | Verdict | Disposition |
|---------|----------|-----|-----------|-------------|---------|-------------|
| `ed25519-dalek` | crates.io | ~10 yrs | 7,909,030/wk | `github.com/dalek-cryptography/curve25519-dalek/tree/main/ed25519-dalek` | `OK` | Approved (prefer `ring` already in `Cargo.lock`) |
| `wasmi` | crates.io | ~8 yrs | 640,505/wk | `github.com/wasmi-labs/wasmi` | `OK` | Approved (behind `wasm-checks` Cargo feature) |
| `sysinfo` | crates.io | ~11 yrs | 5,410,288/wk | `github.com/GuillaumeGomez/sysinfo` | `OK` | Approved (measure binary/RSS impact) |
| `github.com/gosnmp/gosnmp` | Go proxy (`go list -m`) | v1.1.0–v1.47.0 | — | `github.com/gosnmp/gosnmp` | `OK` | Approved (`v1.47.0`) |
| `github.com/masterzen/winrm` | Go proxy (`go list -m`) | tagged/pseudo | — | `github.com/masterzen/winrm` | `OK` | Approved |
| `golang.org/x/crypto` | Go proxy (`go list -m`) | v0.1.0–v0.60.0 | — | `go.googlesource.com/crypto` | `OK` | Approved (`v0.60.0`) |
| `github.com/hashicorp/vault/api` | Go proxy (`go list -m`) | v0.4.0–v1.23.0 | — | `github.com/hashicorp/vault` | `OK` | Approved (`v1.23.0`) |
| `golang.org/x/time` | Go proxy (`go list -m`) | v0.1.0–v0.16.0 | — | `go.googlesource.com/time` | `OK` | Approved (`v0.16.0`) |

**Packages removed due to [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
+-----------------------+       mTLS gRPC        +------------------------+
| Rust Agent (agent/)   | ---------------------> | Go Gateway (gateway/)  |
| - metrics, procs, svc |   IngestService        | - SPIFFE SAN tenant    |
| - log tail + SQLite   |   ConfigService        | - Ingest + Config RPC  |
| - ring Ed25519 update |                        +-----------+------------+
| - exec + [wasm-checks]|                                    |
+-----------------------+                                    | Kafka / LiteSink
                                                             v
+-----------------------+       gRPC / Sink      +------------------------+
| Go Collectors         | ---------------------> | Kafka (KRaft) Topics:  |
| (collectors/)         |                        | - hummingbird.metrics.v1
| - snmp, winrm, ssh    |                        | - hummingbird.logs.v1  |
| - k8s, cloud          |                        | - hummingbird.events.v1|
| - Vault CredentialFn  |                        +-----------+------------+
+-----------------------+                                    |
                                                             v
+-----------------------+                        +------------------------+
| React 19 UI (ui/)     | <----- REST/SSE ------ | Storage Writer         |
| - Live Metrics        |                        | (storage/writer/)      |
| - Host Inventory      |                        +-----------+------------+
| - Log Explorer        |                                    |
| - Alert Rules         |                                    v
| - Incidents           |                        +------------------------+
+-----------+-----------+                        | ClickHouse 26.8 LTS    |
            ^                                    | - metrics_series/sample|
            |                                    | - logs, events         |
            |                                    +-----------+------------+
            |                                                |
+-----------+-----------+       Evaluates        +-----------v------------+
| FastAPI Control Plane | <--------------------- | Stateless Alert        |
| (api/)                |       Writes           | Evaluator              |
| - Bearer SHA-256 auth | ---------------------> | - Polls ClickHouse     |
| - Postgres RLS        |       Postgres 19      | - Writes incidents     |
| - ClickHouse queries  |   (alert_rules,        | - SSRF-safe webhooks   |
+-----------------------+    incidents)          +------------------------+
```

### Recommended Project Structure

```
agent/crates/
├── agent-core/       # Main loop, ConfigService poller, signed self-update, check runner
├── agent-metrics/    # CPU, memory, process & service status collectors
├── agent-buffer/     # Bounded SQLite WAL + log_offsets (file_id, byte_offset)
├── agent-logs/       # Cross-platform log tailer with rotation detection (new crate or module)
└── agent-transport/  # mTLS IngestService + ConfigService gRPC client

collectors/
├── go.mod
├── cmd/collectors/   # Sharded collector runner (tenant/site hash ring)
└── internal/
    ├── vault/        # CredentialProvider interface (Vault KVv2 + DevEnvProvider)
    ├── ratelimit/    # Per-target token bucket + exponential backoff
    ├── snmp/         # gosnmp v2c/v3 collector
    ├── winrm/        # masterzen/winrm WMI/PowerShell collector
    ├── ssh/          # x/crypto/ssh collector
    ├── k8s/          # Kubernetes API collector
    └── cloud/        # Cloud metrics/inventory collector (AWS/Azure/GCP adapter interface)

storage/clickhouse/migrations/
├── 00001_init_telemetry.sql
└── 00002_logs_events.sql       # logs + events MergeTree tables with ZSTD + TTL

storage/postgres/migrations/
├── 00001_init_core.sql
├── 00002_auth_token_lookup.sql
└── 00003_alerting_extensions.sql # webhook_targets / incident dedup_key if needed

tests/
├── load/             # Go 1,000-host >= 50k metrics/sec mTLS load generator & restart test
└── isolation/        # Cross-tenant isolation verification suite
```

### Pattern 1: Log Tailing with Rotation-Safe SQLite Offsets (`COLL-01`)
**What:** Persist `(path, file_id, byte_offset, updated_at)` in `agent-buffer` SQLite. On Linux, `file_id` is `(st_dev, st_ino)` via `std::os::unix::fs::MetadataExt`; on Windows, use `GetFileInformationByHandle` (`dwVolumeSerialNumber`, `nFileIndexHigh`, `nFileIndexLow`) via `windows-sys` or fallback to `(file_len < offset)` truncation detection + header fingerprint (`SHA-256` of first 256 bytes) to avoid unsafe handle code if preferred.
**When to use:** Every log tail cycle; if `file_id` changes or `current_len < saved_offset`, reset `offset = 0` and tail from start of rotated/truncated file.

### Pattern 2: Signed Self-Update with Atomic Swap & Rollback (`COLL-01`)
**What:** Verify downloaded binary bytes against an embedded Ed25519 public key using `ring::signature::UnparsedPublicKey::new(&ring::signature::ED25519, pubkey)`. Stage to `<exe>.new`, `fs::rename` current to `<exe>.bak`, rename `<exe>.new` to `<exe>`, and spawn `--health-check` (or verify startup heartbeat). On failure, restore `<exe>.bak`.
**Note on Windows:** A running `.exe` on Windows cannot be unlinked directly, but *can* be renamed to `<exe>.old` while running, allowing `<exe>.new` to be renamed to `<exe>` before restarting! Clean up `<exe>.old` on next healthy boot.

### Pattern 3: `CredentialProvider` Interface & Tenant/Site Sharding (`COLL-02`)
**What:** Define a Go interface `CredentialProvider.GetSecret(ctx, tenantID, secretRef string) (map[string]string, error)` with two implementations: `VaultKV2Provider` (using `github.com/hashicorp/vault/api` `client.KVv2(mount).Get(ctx, path)` scoped to `tenants/<tenant_id>/...`) and `StaticDevProvider` (for local Podman/unit tests where Vault is not running).
**Sharding:** Assign collector targets to worker shards using FNV-1a consistent hash of `(tenant_id, site_id, target_id) % shard_count` so horizontal collector replicas never double-poll the same SNMP/WinRM device.

### Pattern 4: Multi-Payload Gateway & Writer Routing (`ALERT-01`)
**What:** `gateway/internal/ingest/server.go` currently publishes all envelopes to a single `topic` (`hummingbird.metrics.v1`). Extend `Sink.Publish(ctx, env)` to route by `env.Payload` type:
- `*ingestv1.Envelope_Metrics` -> `hummingbird.metrics.v1`
- `*ingestv1.Envelope_Logs` -> `hummingbird.logs.v1`
- `*ingestv1.Envelope_Events` -> `hummingbird.events.v1`
- `*ingestv1.Envelope_Heartbeat` -> update host inventory / `hummingbird.events.v1` or Postgres `entities` last-seen.
`storage/writer/` consumes all three topics (or a topic-per-worker loop) and batch-inserts into ClickHouse `metrics_*`, `logs`, and `events` before calling `client.CommitUncommittedOffsets(ctx)`.

### Anti-Patterns to Avoid
- **Unbounded log/event buffers:** Never buffer unlimited log lines in memory during a network outage; reuse `BoundedSqliteBuffer` (`agent-buffer`) with oldest-first eviction.
- **Evaluating alerts with string-concatenated SQL:** Never interpolate rule expressions into raw ClickHouse SQL; validate structured rule fields (`metric_name`, `operator` in `>`, `>=`, `<`, `<=`, `==`, `threshold`, `window_seconds`, `aggregation` in `avg`, `max`, `min`, `count`) and bind via parameterized queries.
- **Unvalidated webhook URLs:** Never `POST` alert notifications to arbitrary user-supplied URLs without blocking loopback (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16`), and RFC1918 private ranges (unless explicitly allowlisted in dev config).

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Ed25519 cryptography | Custom curve math | `ring::signature::ED25519` (`0.17.14`) | Already in `agent/Cargo.lock`; constant-time, audited. |
| SNMP v2c/v3 BER/ASN.1 & USM auth/priv | Raw UDP SNMP packet encoder | `github.com/gosnmp/gosnmp` (`v1.47.0`) | SNMPv3 USM key localization, AES/DES privacy, and `BulkWalk` OID ordering are error-prone. |
| WinRM SOAP/NTLM/Kerberos framing | Raw HTTP XML SOAP client | `github.com/masterzen/winrm` | Handles WS-Management chunking, shells, and auth negotiation. |
| SSH transport & key exchange | Custom TCP/crypto handshake | `golang.org/x/crypto/ssh` (`v0.60.0`) | Standard Go SSH client with host-key verification callbacks. |
| Token-bucket rate limiting | `time.Sleep` loops | `golang.org/x/time/rate` (`v0.16.0`) | Thread-safe burst/rate control with context cancellation. |
| WASM bytecode execution | Custom sandboxed VM | `wasmi` (`2.0.5`, feature-flagged) | Deterministic fuel/memory-capped interpreter with `default-features = false`. |

## Common Pitfalls

### Pitfall 1: Breaking the Rust Agent Footprint Gate (`<= 7 MB` binary / `<= 10 MB` RSS)
**What goes wrong:** Adding `wasmi` + `sysinfo` + `serde_json` + `reqwest` pushes the release binary over 7 MB or idle RSS over 10 MB.
**How to avoid:**
- Reuse `ring` (`0.17.14`) already in `Cargo.lock` instead of adding `ed25519-dalek`.
- Reuse `tonic` (`ConfigService/PullConfig`) and `prost` instead of adding `reqwest` or heavy HTTP clients for config/update polling (or use minimal `tokio::net::TcpStream` + `rustls` if downloading update binaries).
- Gate `wasmi` behind Cargo feature `wasm-checks` (`default-features = false`) and measure `agent-core` release binary size and idle `WorkingSet64` / `VmRSS` after adding each crate.

### Pitfall 2: Windows File Locking During Self-Update & Log Rotation
**What goes wrong:** Attempting `fs::remove_file` or overwriting the running `agent-core.exe` on Windows fails with `ERROR_ACCESS_DENIED` (os error 5). Log tailers holding open file handles on Windows can block log rotation unless opened with `FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE`.
**How to avoid:**
- For self-update on Windows: rename running `agent-core.exe` -> `agent-core.exe.old`, rename `agent-core.exe.new` -> `agent-core.exe`, then spawn new process and exit.
- For log tailing on Windows: use `OpenOptionsExt::share_mode(0x7)` (`FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE`) so log rotation by external apps is never blocked.

### Pitfall 3: Alert Evaluator Missing Postgres `app.tenant_id` RLS Context
**What goes wrong:** The stateless alert evaluator queries `alert_rules` or inserts into `incidents` using `hummingbird_app` without setting `set_config('app.tenant_id', ..., true)`, causing RLS to silently return 0 rows or fail `WITH CHECK` on `INSERT`.
**How to avoid:** Either iterate per-tenant (`SELECT id FROM tenants WHERE status = 'active'` via a `SECURITY DEFINER` helper like `resolve_api_token` in Phase 2, then `set_config('app.tenant_id', tenant_id, true)` inside each tenant's transaction) so RLS is strictly enforced on every `alert_rules` read and `incidents` write.

### Pitfall 4: Dropped Batches on Graceful Restart (`SCALE-01`)
**What goes wrong:** `gateway/` or `storage/writer/` exits immediately on `SIGTERM` before flushing in-flight Kafka `ProduceSync` calls or committing offsets after ClickHouse `PrepareBatch.Send()`.
**How to avoid:**
- In `gateway/`: `grpcServer.GracefulStop()` waits for active RPCs, then `s.Close()` flushes `kgo.Client.Flush(ctx)` before closing.
- In `storage/writer/`: on `ctx.Done()`, finish the current `WriteEnvelopes` + `CommitUncommittedOffsets` with a bounded shutdown context (`context.WithTimeout(context.Background(), 10*time.Second)`) before returning.

## Code Examples

### 1. Ed25519 Signature Verification Using `ring` (already in `agent/Cargo.lock`)
```rust
// Source: ring 0.17.14 (already in agent/Cargo.lock:759-761)
use ring::signature::{UnparsedPublicKey, ED25519};

pub fn verify_update_signature(
    public_key_bytes: &[u8; 32],
    artifact_bytes: &[u8],
    signature_bytes: &[u8],
) -> Result<(), &'static str> {
    let key = UnparsedPublicKey::new(&ED25519, public_key_bytes);
    key.verify(artifact_bytes, signature_bytes)
        .map_err(|_| "ed25519 signature verification failed")
}
```

### 2. GoSNMP v3 Collector Setup
```go
// Source: Context7 /gosnmp/gosnmp (v1.47.0)
client := &gosnmp.GoSNMP{
    Target:        targetHost,
    Port:          161,
    Transport:     "udp",
    Version:       gosnmp.Version3,
    Timeout:       5 * time.Second,
    Retries:       2,
    SecurityModel: gosnmp.UserSecurityModel,
    MsgFlags:      gosnmp.AuthPriv,
    SecurityParameters: &gosnmp.UsmSecurityParameters{
        UserName:                 creds.Username,
        AuthenticationProtocol:   gosnmp.SHA256,
        AuthenticationPassphrase: creds.AuthPass,
        PrivacyProtocol:          gosnmp.AES,
        PrivacyPassphrase:        creds.PrivPass,
    },
}
if err := client.Connect(); err != nil {
    return fmt.Errorf("snmp connect %s: %w", targetHost, err)
}
defer client.Conn.Close()
```

### 3. Vault KV v2 Credential Lookup
```go
// Source: Context7 /websites/developer_hashicorp_vault (vault/api v1.23.0)
secret, err := client.KVv2(mount).Get(ctx, fmt.Sprintf("tenants/%s/%s", tenantID, secretRef))
if err != nil {
    return nil, fmt.Errorf("vault kvv2 get: %w", err)
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `ed25519-dalek` v1 (malleable `verify`) | `verify_strict` / `ring::signature::ED25519` | `ed25519-dalek` v2+ | Prevents signature malleability on update verification. |
| `wasmtime` for embedded plugins | `wasmi` (`2.0.5` register-based interpreter) | `wasmi` 0.32+ / 2.0 | Orders of magnitude smaller binary & RAM footprint for edge agents. |
| ZooKeeper-backed Kafka | Kafka `4.3.x` KRaft (`apache/kafka:4.3.2`) | Phase 1 (`compose.yml:3`) | Already deployed; partition by `tenant_id:host_id`. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `wasmi` (`2.0.5`) with `default-features = false` adds ~1–2 MB to `agent-core.exe` | Standard Stack / Common Pitfalls | If it exceeds the ~4.49 MB remaining budget, keep `wasm-checks` off by default and use external executable checks for the <= 7 MB release gate. |
| A2 | `masterzen/winrm` `RunPSWithContextWithString` works against target Windows hosts with WinRM enabled | Standard Stack | Requires WinRM HTTP/HTTPS listener on target; unit tests should mock the `WinRMRunner` interface. |

## Open Questions

1. **Where should the Stateless Alert Evaluator live?**
   - What we know: `api/` is Python (`FastAPI`, `clickhouse-connect`, `psycopg`), and `storage/writer/` is Go.
   - Recommendation: Implement the stateless alert evaluator as a lightweight Python module inside `api/app/evaluator.py` (or `python -m app.evaluator`) reusing `api/app/storage.py` (ClickHouse), `psycopg` (Postgres RLS), and `httpx` (webhooks), OR as a Go binary if sub-second stream evaluation is needed. Reusing `api/` avoids duplicating ClickHouse/Postgres drivers and keeps MVP scope tight.

2. **How should `ConfigService/PullConfig` be backed in `gateway/`?**
   - What we know: `proto/hummingbird/ingest/v1/ingest.proto:52-54` already defines `service ConfigService { rpc PullConfig(PullConfigRequest) returns (PullConfigResponse); }`.
   - Recommendation: Register `ConfigServiceServer` on the existing mTLS gRPC server in `gateway/cmd/gateway/main.go`, authorize via `auth.ParseSpiffeSAN`, and serve tenant/host JSON config with SHA-256 ETag comparison (`unchanged = true` when `current_etag == etag`).

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| `rustc` / `cargo` | `COLL-01` | ✓ | `1.94.0` | — |
| `go` | `COLL-02`, `ALERT-01`, `SCALE-01` | ✓ | `go1.26.1 windows/amd64` | — |
| `python` | `ALERT-01` (`api/`) | ✓ | `3.11.9` | — |
| `node` / `npm` | `UI-02` (`ui/`) | ✓ | `v24.22.1` / `11.19.1` | — |
| `podman` / `podman compose` | Integration & `SCALE-01` | ✓ | `6.2.0` / `Compose v5.0.2` | — |
| `vault` CLI / server | `COLL-02` | ✗ | — | `StaticDevProvider` / env-backed `CredentialProvider` interface for local dev & tests |
| 64-bit MinGW `gcc` (for `go -race`) | CI parity | ✗ (`C:\MinGW\bin\gcc.exe` 32-bit) | — | Run `go test ./...` locally; `-race` runs in Linux CI (`.github/workflows/ci.yml:69,75`) |

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Rust | `cargo test` (`agent/Cargo.toml`) |
| Go | `go test ./...` (`storage/`, `gateway/`, `collectors/`, `tests/`) |
| Python | `pytest` (`api/pyproject.toml:7-9`, `testpaths = ["tests"]`) |
| UI | `vitest run` (`ui/package.json:10`) |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| COLL-01 | Process/service metrics, SQLite log offset persistence across rotation, `PullConfig` ETag, `ring` Ed25519 update verify & rollback, exec/WASM check | unit + footprint gate | `cargo test` (in `agent/`) + binary size `<= 7 MB` / RSS `<= 10 MB` check | ✅ (`agent-core` tests exist) / ❌ Wave 0 for new modules |
| COLL-02 | SNMP/WinRM/SSH/K8s/Cloud collectors, `CredentialProvider` (Vault + mock), rate-limiter, sharding | unit (mocked transports + Vault) | `go test ./...` (in `collectors/`) | ❌ Wave 0 |
| ALERT-01 | ClickHouse `00002_logs_events.sql`, writer logs/events, alert rule CRUD, evaluator incident creation, SSRF-blocked webhooks | unit + integration | `pytest` (in `api/`) + `go test ./...` (in `storage/`) | ✅ (`api/tests/test_api.py`, `storage/writer/writer_test.go`) / ❌ Wave 0 for new endpoints |
| UI-02 | Host inventory, log explorer, alert rule builder, incident list components | unit (Vitest + RTL) | `npm test` (in `ui/`) | ✅ (`ui/src/App.test.tsx`) / ❌ Wave 0 for new views |
| SCALE-01 | >= 50k metrics/sec 1,000-host load test, zero dropped batches on graceful restart, 100% cross-tenant isolation | integration / load | `go run ./tests/load ...` + `pytest` / `go test` isolation suite | ❌ Wave 0 |

### Sampling Rate
- **Per task commit:** Module-local `cargo test`, `go test ./...`, `pytest`, or `npm test`
- **Per wave merge:** Full lint + test suite across `agent/`, `gateway/`, `collectors/`, `storage/`, `api/`, `ui/`
- **Phase gate:** All unit/integration suites green + live Podman Compose `SCALE-01` load & graceful restart gate + `agent-core` footprint gate (`<= 7 MB` / `<= 10 MB`).

### Wave 0 Gaps
- [ ] `collectors/go.mod` — new Go module for agentless collectors
- [ ] `storage/clickhouse/migrations/00002_logs_events.sql` — `logs` and `events` ClickHouse tables
- [ ] `tests/load/` & `tests/isolation/` — Phase 3 load & cross-tenant isolation test suites

## Security Domain

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | mTLS SPIFFE SAN (`gateway/internal/auth/mtls.go`), Bearer SHA-256 (`api/app/auth.py`), Vault AppRole/K8s auth (`collectors/`) |
| V3 Session Management | no | Stateless Bearer API tokens + mTLS client certs |
| V4 Access Control | yes | Postgres RLS `app.tenant_id` (`00001_init_core.sql:159-234`), parameterized `tenant_id` in ClickHouse, SPIFFE SAN enforcement |
| V5 Input Validation | yes | Pydantic schemas in `api/`, structured alert rule operator allowlist, SSRF IP-range blocklist on webhook URLs, path allowlist on agent log tailing |
| V6 Cryptography | yes | `ring::signature::ED25519` for agent self-update verification; TLS >= 1.2 mTLS; SHA-256 token hashing |

### Known Threat Patterns for Phase 3 Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Malicious agent binary update | Tampering | Mandatory Ed25519 signature verification (`ring`) against pinned public key before atomic swap + rollback on failed health check (`init.md:297`). |
| SSRF via alert webhook URL | Information Disclosure / Tampering | Parse URL, resolve DNS, reject loopback (`127.0.0.0/8`, `::1`), link-local (`169.254.0.0/16`), and private RFC1918 IPs before `httpx.post` (unless explicit dev flag). |
| Vault credential leakage across tenants | Information Disclosure | Scope Vault KV v2 paths strictly to `tenants/<tenant_id>/...`; never log secret values (`init.md:305`). |
| Cross-tenant data access in ClickHouse/Postgres | Information Disclosure | Never accept `X-Tenant-ID` overrides (`api/app/auth.py:112`); bind `auth.tenant_id` into every SQL `WHERE` clause and `set_config('app.tenant_id', ..., true)`. |
| Arbitrary file read via remote log tail config | Information Disclosure | Enforce configurable `allowed_log_roots` prefix check (canonicalized path) in `agent-logs` before opening any file. |

## Sources

### Primary (HIGH confidence)
- Repository files: `proto/hummingbird/ingest/v1/{ingest,logs,events}.proto`, `storage/clickhouse/migrations/00001_init_telemetry.sql`, `storage/postgres/migrations/00001_init_core.sql`, `agent/Cargo.toml`, `agent/Cargo.lock`, `gateway/internal/{ingest/server.go,sink/sink.go,auth/mtls.go}`, `storage/writer/writer.go`, `api/app/{main.py,auth.py,storage.py,routers/metrics.py}`, `ui/package.json`.
- Registry & tool checks: `cargo search`, `go list -m -versions`, `gsd-tools.cjs query package-legitimacy check`.

### Secondary (MEDIUM confidence)
- Context7 `/websites/rs_ed25519-dalek_2_2_0_ed25519_dalek` — `VerifyingKey::from_bytes`, `verify_strict`.
- Context7 `/gosnmp/gosnmp` — `GoSNMP` struct, SNMPv3 `UsmSecurityParameters`, `Walk`/`BulkWalk`.
- Context7 `/websites/developer_hashicorp_vault` — `KVv2("secret").Get(ctx, path)`, AppRole/Kubernetes auth.

### Tertiary (LOW confidence)
- WebSearch: `wasmi` vs `wasmtime` binary size comparison, `masterzen/winrm` client usage example.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all core crates and Go modules verified against `Cargo.lock`, `cargo search`, `go list -m`, and `package-legitimacy check`.
- Architecture: HIGH — directly extends Phase 1/2 contracts (`Envelope` oneof, `ConfigService`, `Sink`, `BatchWriter`, Postgres RLS).
- Pitfalls: HIGH — grounded in measured `2.51 MB` / `7.05 MB` agent baseline and Windows file-locking / RLS mechanics.

**Research date:** 2026-12-05
**Valid until:** 2027-01-04 (30 days for stable ecosystem libraries)
