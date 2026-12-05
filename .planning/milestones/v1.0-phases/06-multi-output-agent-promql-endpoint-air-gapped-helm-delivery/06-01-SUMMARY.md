---
phase: 06-multi-output-agent-promql-endpoint-air-gapped-helm-delivery
plan: 01
subsystem: agent
tags: [rust, sqlite, outputsink, hyper, rustls, otlp, prometheus-remote-write, rskafka, footprint]
dependency_graph:
  requires:
    - phase-02-vertical-slice
    - phase-03-mvp-host-collection
  provides:
    - dest_id-bounded-sqlite-queue
    - output-sink-trait
    - default-file-syslog-http-sinks
    - opt-in-otlp-prom-rw-kafka-sinks
  affects:
    - agent/crates/agent-buffer
    - agent/crates/agent-transport
    - agent/crates/agent-core
tech-stack:
  added:
    - snap@1.1.2 (opt-in prom-remote-write)
    - rskafka@0.6.0 (opt-in kafka)
    - opentelemetry-proto@0.33.1 (opt-in otlp)
  patterns:
    - Per-destination dest_id SQLite WAL retry queues with independent oldest-first eviction
    - Async OutputSink trait with Cargo feature flags (default: native-grpc, file, syslog, http)
    - Reused hyper + tokio-rustls for HTTP/OTLP/Prom-RW without reqwest binary bloat
key-files:
  created:
    - agent/crates/agent-transport/src/sink.rs
    - agent/crates/agent-transport/src/otlp.rs
    - agent/crates/agent-transport/src/prom_remote_write.rs
    - agent/crates/agent-transport/src/kafka.rs
  modified:
    - agent/Cargo.lock
    - agent/crates/agent-buffer/src/lib.rs
    - agent/crates/agent-transport/Cargo.toml
    - agent/crates/agent-transport/src/lib.rs
    - agent/crates/agent-core/Cargo.toml
    - agent/crates/agent-core/src/lib.rs
    - agent/crates/agent-core/src/main.rs
decisions:
  - Reused hyper 1.13.0 + hyper-util 0.1.21 + tokio-rustls 0.26.6 already in agent/Cargo.lock instead of reqwest to keep the default release binary at 2.7 MB.
  - Used pure-Rust rskafka 0.6.0 with Compression::NoCompression (default-features = false) for Windows 11 MSVC compatibility without CMake/librdkafka.
  - Hand-formatted NDJSON in FileSink/SyslogSink/HttpSink/KafkaSink to avoid pulling serde_json into the default agent binary.
metrics:
  duration: ~15m
  completed_date: "2026-12-06"
status: complete
actuals:
  tasks: 3
  commits: 3
  plan_head_before: 3a64ab0842560de1a4ab84b2b7e673c95057f227
  plan_head_after: e2f317e
---

# Phase 6 Plan 01: Multi-Output Rust Agent Summary

Implemented the multi-output Rust host agent (`EDGE-01`, `D-01`) with `dest_id`-partitioned SQLite retry queues in `agent-buffer`, an async `OutputSink` trait with default `native-grpc` + `file` + `syslog` + `http` sinks (reusing `hyper` + `tokio-rustls`), and opt-in Cargo feature flags for `otlp`, `prom-remote-write`, and `kafka`, while keeping the default release binary at `2.7 MB` (`<= 7 MB`) and idle RSS at `8.1 MB` (`<= 10 MB`).

## Tasks Completed

| Task | Name | Commit | Key Files |
|------|------|--------|-----------|
| 1 | Tracer slice — Per-destination `dest_id` SQLite queue, `OutputSink` trait, and `FileSink` fan-out | `5de7290` | `agent-buffer/src/lib.rs`, `agent-transport/src/sink.rs`, `agent-core/src/lib.rs`, `agent-core/src/main.rs` |
| 2 | Default `SyslogSink` and `HttpSink` (reusing `hyper` + `tokio-rustls`) | `a9c44b1` | `agent-transport/Cargo.toml`, `agent-transport/src/sink.rs`, `agent-core/Cargo.toml`, `agent-core/src/main.rs` |
| 3 | Opt-in Cargo feature sinks (`otlp`, `prom-remote-write`, `kafka`) and footprint gate | `e2f317e` | `agent/Cargo.lock`, `agent-transport/src/{otlp,prom_remote_write,kafka}.rs`, `agent-core/src/main.rs` |

## Verification Results

- `cargo fmt --check -p agent-buffer -p agent-transport -p agent-core`: passed (0 diffs).
- `cargo clippy --all-targets -- -D warnings`: passed (0 warnings).
- `cargo clippy --all-targets --all-features -- -D warnings`: passed (0 warnings).
- `cargo test --workspace`: 19 tests passed (5 `agent-buffer`, 6 `agent-core`, 2 `agent-logs`, 2 `agent-metrics`, 4 `agent-transport`).
- `cargo test --all-features`: 23 tests passed (5 `agent-buffer`, 7 `agent-core`, 2 `agent-logs`, 2 `agent-metrics`, 7 `agent-transport`).
- Individual feature checks (`--features otlp`, `--features prom-remote-write`, `--features kafka`): all passed.
- `scripts/check-agent-footprint.ps1`: PASS — Release binary `2,834,944` bytes (`2.7 MB <= 7.00 MB`), Idle `WorkingSet64` `8,495,104` bytes (`8.1 MB <= 10.00 MB`), `PrivateMemorySize64` `1,396,736` bytes (`1.33 MB`).

## Deviations from Plan

- `rskafka` `0.6.0` with `default-features = false` uses `Compression::NoCompression` and `chrono::DateTime::from_timestamp` instead of `Compression::Snappy` and `rskafka::time::OffsetDateTime`.
- `opentelemetry-proto` `0.33.1` `KeyValue` includes `key_strindex: 0`, which was populated in `otlp.rs`.

## Self-Check: PASSED

- All created/modified files exist on disk and are committed in `5de7290`, `a9c44b1`, `e2f317e`.
- All workspace tests, `--all-features` tests, clippy checks, and `scripts/check-agent-footprint.ps1` passed after final edits.
