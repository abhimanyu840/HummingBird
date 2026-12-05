---
phase: 03-mvp-host-collection-agentless-collectors-alerting
plan: 01
subsystem: agent
tags: [rust, sqlite, log-tailer, mtls, grpc, ed25519, ring, wasmi, footprint]
dependency_graph:
  requires: [02-01, 02-02]
  provides: [COLL-01, agent-logs, ConfigClient, updater, checks]
  affects: [agent/Cargo.toml, agent/crates/agent-buffer, agent/crates/agent-logs, agent/crates/agent-metrics, agent/crates/agent-transport, agent/crates/agent-core]
tech-stack:
  added: [wasmi 2.0.5 (optional wasm-checks feature), ring 0.17.14 (direct dep in agent-core)]
  patterns: [rotation-safe SQLite log_offsets, allowed_log_roots canonical prefix guard, Ed25519 atomic binary swap + rollback, fuel-limited wasmi + timeout-bounded tokio::process::Command]
key-files:
  created:
    - agent/crates/agent-logs/Cargo.toml
    - agent/crates/agent-logs/src/lib.rs
    - agent/crates/agent-core/src/updater.rs
    - agent/crates/agent-core/src/checks.rs
  modified:
    - agent/Cargo.toml
    - agent/Cargo.lock
    - agent/crates/agent-buffer/src/lib.rs
    - agent/crates/agent-metrics/Cargo.toml
    - agent/crates/agent-metrics/src/lib.rs
    - agent/crates/agent-transport/src/lib.rs
    - agent/crates/agent-core/Cargo.toml
    - agent/crates/agent-core/src/lib.rs
    - agent/crates/agent-core/src/main.rs
decisions:
  - Reused ring 0.17.14 (already in Cargo.lock via tonic tls-ring) for Ed25519 update verification instead of adding ed25519-dalek.
  - Gated wasmi 2.0.5 (default-features = false, features = ["validate"]) behind the wasm-checks Cargo feature to keep default release binary at 2.55 MB.
  - Used native windows-sys ToolHelp/ProcessStatus/Services APIs on Windows and /proc on Linux for process/service metrics without adding sysinfo.
metrics:
  duration: ~9m
  completed: 2026-12-05
status: complete
actuals:
  tasks: 3
  commits: 3
  plan_head_before: c067816
  plan_head_after: 6e85156
---

# Phase 03 Plan 01: Rust Agent Expansion Summary

Expanded the Rust host agent workspace (`agent/`) to fulfill `COLL-01`: process/service metrics, rotation-safe SQLite log tailing with `allowed_log_roots` enforcement, `ConfigService/PullConfig` ETag polling, `ring` Ed25519 self-update with atomic swap and rollback, and bounded external/WASM check execution — while keeping the release binary at `2.55 MB` (`<= 7.00 MB`) and idle RSS at `7.58 MB` (`<= 10.00 MB`).

## Tasks Completed

1. **Task 1 (Tracer): SQLite `log_offsets`, `agent-logs`, and `ConfigService/PullConfig`** (`4ff77ae`)
   - Added `log_offsets` table and `LogOffsetStore` / `BoundedSqliteBuffer::{get_log_offset, upsert_log_offset, delete_log_offset}` in `agent/crates/agent-buffer/src/lib.rs`.
   - Created `agent/crates/agent-logs` with `LogTailer::tail_once`, canonical `allowed_log_roots` prefix check, Windows `share_mode(0x7)` file sharing, and rotation/truncation detection (`(st_dev, st_ino)` on Unix; truncation + 256-byte FNV-1a header fingerprint on Windows).
   - Added `ConfigClient::pull_config` (`ConfigService/PullConfig` with ETag) in `agent/crates/agent-transport/src/lib.rs`.

2. **Task 2: Process/service metrics and `ring` Ed25519 self-update + rollback** (`f5f3a79`)
   - Extended `agent/crates/agent-metrics` to collect `host.processes.count`, bounded top-N `host.process.memory_bytes`, and `host.service.up` via `windows-sys` (`CreateToolhelp32Snapshot`, `GetProcessMemoryInfo`, `EnumServicesStatusExW`) on Windows and `/proc` on Linux.
   - Created `agent/crates/agent-core/src/updater.rs` with `verify_update_signature` (`ring::signature::ED25519`), `apply_staged_update` (atomic swap using `.old` on Windows / `.bak` on Unix, `--health-check` verification, automatic rollback on failure), and `cleanup_old_binary`.

3. **Task 3: Bounded external/WASM checks, `agent-core` integration, and footprint gate** (`6e85156`)
   - Created `agent/crates/agent-core/src/checks.rs` with `run_external_check` (allowlist check, `tokio::time::timeout`, `kill_on_drop(true)`, bounded stdout/stderr) and feature-flagged `run_wasm_check` (`wasmi 2.0.5` with fuel metering).
   - Integrated `--health-check`, `updater::cleanup_old_binary`, `LogTailer` (`LogBatch` enqueue), and `ConfigClient::pull_config` polling into `agent/crates/agent-core/src/main.rs`.

## Deviations from Plan

1. **[Rule 3 - Blocking] Added `validate` feature to `wasmi` in `agent-core/Cargo.toml`**
   - **Found during:** Task 3 (`cargo test -p agent-core --features wasm-checks`)
   - **Issue:** `wasmi 2.0.5` with `default-features = false` disables `Module::new` (requiring `unsafe fn Module::new_unchecked`), which is forbidden by `#![forbid(unsafe_code)]`.
   - **Fix:** Enabled `features = ["validate"]` on the optional `wasmi` dependency (`default-features = false` preserved).
   - **Commit:** `6e85156`

## Verification

- `cd agent; cargo fmt --check` — passed (exit 0)
- `cd agent; cargo clippy --all-targets -- -D warnings` — passed (exit 0, 0 warnings)
- `cd agent; cargo test --workspace` — passed: 14 tests (4 `agent-buffer`, 5 `agent-core`, 2 `agent-logs`, 2 `agent-metrics`, 1 `agent-transport`)
- `cd agent; cargo test -p agent-core --features wasm-checks` — passed: 6 tests (including `wasm_check_executes_with_fuel_limit`)
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check-agent-footprint.ps1` — passed:
  - Release binary: `2,674,688` bytes (`2.55 MB` <= `7.00 MB`)
  - Idle `WorkingSet64`: `7,946,240` bytes (`7.58 MB` <= `10.00 MB`)
  - Idle `PrivateMemorySize64`: `1,454,080` bytes (`1.39 MB`)

## Self-Check: PASSED
