---
phase: 02-vertical-slice-agent-footprint-gate
plan: 01
subsystem: agent
tags: [rust, tonic, rustls, protox, rusqlite, win32, procfs, footprint-gate]
requires:
  - phase: 01-foundations-contracts-dev-stack
    provides: Canonical hummingbird.ingest.v1 Protobuf contracts (ingest.proto, metrics.proto)
provides:
  - Rust host agent Cargo workspace (agent-core, agent-metrics, agent-buffer, agent-transport)
  - Bounded SQLite WAL buffer with oldest-first eviction (max_rows + max_bytes)
  - mTLS gRPC client using tonic tls-ring and protox (zero protoc/nasm dependency)
  - Automated footprint gate script (scripts/check-agent-footprint.ps1) passing <= 7 MB binary and <= 10 MB idle RSS
affects: [02-05-integration, 03-host-collection]
tech-stack:
  added: [tonic 0.14.9 (tls-ring), tonic-prost 0.14.9, protox 0.10.0, rusqlite 0.43.0 (bundled), tokio 1.54.1 (current_thread), windows-sys 0.61.2]
  patterns: [MetricsSource trait abstraction, BoundedSqliteBuffer transactional oldest-first eviction, LazyMtlsShipper offline buffering]
key-files:
  created:
    - agent/Cargo.toml
    - agent/Cargo.lock
    - agent/crates/agent-core/Cargo.toml
    - agent/crates/agent-core/src/lib.rs
    - agent/crates/agent-core/src/main.rs
    - agent/crates/agent-metrics/Cargo.toml
    - agent/crates/agent-metrics/src/lib.rs
    - agent/crates/agent-buffer/Cargo.toml
    - agent/crates/agent-buffer/src/lib.rs
    - agent/crates/agent-transport/Cargo.toml
    - agent/crates/agent-transport/build.rs
    - agent/crates/agent-transport/src/lib.rs
    - scripts/check-agent-footprint.ps1
  modified: []
decisions:
  - "Swapped MetricsSource implementation from sysinfo to direct Win32 (GetSystemTimes + GlobalMemoryStatusEx) on Windows and /proc/stat + /proc/meminfo on Linux per D-03 after sysinfo pulled ~6 MB of Windows PDH/WMI DLLs (11.41 MB WorkingSet64 > 10 MB limit); idle WorkingSet64 dropped to 6.14 MB."
  - "Used tonic tls-ring + protox 0.10.0 + tonic-prost-build 0.14.9 so Windows 11 MSVC builds cleanly without protoc or nasm."
metrics:
  duration: ~14m
  completed: 2026-12-05
status: complete
actuals:
  tasks: 3
  commits: 8
  plan_head_before: 791c21a113a8623c414bb5460714a95af61072fa
  plan_head_after: 492eea753861899d0bc55e6c1a16524f4a9bf07a
---

# Phase 2 Plan 01: Rust Agent Workspace & Footprint Gate Summary

Built the 4-crate `agent/` Cargo workspace (`agent-core`, `agent-metrics`, `agent-buffer`, `agent-transport`) with bounded SQLite WAL oldest-first eviction, `protox` + `tonic` `tls-ring` mTLS gRPC transport, and `scripts/check-agent-footprint.ps1` passing at **2.51 MB** release binary and **6.14 MB** idle `WorkingSet64` on Windows 11.

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | Scaffold `agent/` Cargo workspace and tracer slice | `ad4747e` | `agent/Cargo.toml`, `agent/Cargo.lock`, `agent/crates/*` |
| 2 | Bounded SQLite WAL buffer eviction & tick-loop drain tests | `a082678` | `agent/crates/agent-buffer/src/lib.rs`, `agent/crates/agent-core/src/lib.rs` |
| 3 | Footprint gate script & `D-03` Win32/procfs `MetricsSource` swap | `492eea7` | `scripts/check-agent-footprint.ps1`, `agent/crates/agent-metrics/*` |

*(Note: `commits: 8` in frontmatter reflects `git rev-list --count` across `plan_head_before..plan_head_after` while parallel wave-1 plans `02-02` and `02-04` also committed to `main`; the 3 commits belonging to `02-01` are `ad4747e`, `a082678`, and `492eea7`.)*

## Verification Results

- `cd agent; cargo fmt --check`: **PASSED** (exit 0)
- `cd agent; cargo clippy --all-targets -- -D warnings`: **PASSED** (0 warnings)
- `cd agent; cargo test --workspace`: **PASSED** (5/5 tests: 3 in `agent_buffer`, 1 in `agent_core`, 1 in `agent_metrics`)
- `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check-agent-footprint.ps1`: **PASSED** (exit 0)
  - Release binary (`agent/target/release/agent-core.exe`): **2,628,608 bytes (2.51 MB)** <= 7,340,032 bytes (7.00 MB)
  - Idle `WorkingSet64`: **6,438,912 bytes (6.14 MB)** <= 10,485,760 bytes (10.00 MB)
  - Idle `PrivateMemorySize64`: **1,200,128 bytes (1.14 MB)**

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] `sysinfo 0.40.5` MSRV incompatibility with local `rustc 1.94.0`**
- **Found during:** Task 1 (`cargo test --workspace`)
- **Issue:** `sysinfo@0.40.5` requires `rustc 1.95`, whereas local toolchain is `rustc 1.94.0`.
- **Fix:** Downgraded `sysinfo` to `0.38.4` (MSRV 1.88) for Task 1 tracer verification.
- **Commit:** `ad4747e`

**2. [Rule 1 / D-03 - Footprint Gate] `sysinfo` exceeded 10 MB idle `WorkingSet64` on Windows 11**
- **Found during:** Task 3 (`scripts/check-agent-footprint.ps1`)
- **Issue:** With `sysinfo 0.38.4`, release binary was `2,640,384 bytes (2.52 MB)` (pass), but idle `WorkingSet64` was `11,964,416 bytes (11.41 MB)` (`PrivateMemorySize64` `5.68 MB`), exceeding the `10,485,760 bytes (10.00 MB)` limit due to Windows performance/PDH/WMI DLLs loaded by `sysinfo`.
- **Fix:** Per `D-03` and `02-RESEARCH.md` Assumption A1, swapped `MetricsSource` in `agent-metrics` to direct Win32 `GetSystemTimes` + `GlobalMemoryStatusEx` (`windows-sys 0.61.2`, `#![deny(unsafe_code)]` with scoped `#[allow(unsafe_code)]` and `// SAFETY:` comments on the two FFI calls) on Windows and `/proc/stat` + `/proc/meminfo` on non-Windows. `agent-core`, `agent-buffer`, and `agent-transport` retain `#![forbid(unsafe_code)]`. Re-running `scripts/check-agent-footprint.ps1` reduced idle `WorkingSet64` to **6.14 MB** (`PrivateMemorySize64` **1.14 MB**) and binary to **2.51 MB**.
- **Files modified:** `agent/crates/agent-metrics/Cargo.toml`, `agent/crates/agent-metrics/src/lib.rs`, `agent/Cargo.lock`
- **Commit:** `492eea7`

## Known Stubs

None.

## Self-Check: PASSED

- All 13 created files exist on disk (`agent/Cargo.toml`, `agent/Cargo.lock`, `agent/crates/*`, `scripts/check-agent-footprint.ps1`).
- Commits `ad4747e`, `a082678`, `492eea7` are ancestors of `HEAD`.
- All `fmt`, `clippy`, `cargo test`, and `scripts/check-agent-footprint.ps1` gates passed after final edit.
