# Phase 16 Context — Housekeeping, Unified Test/CI & High-Risk Safety Isolation

**Captured:** 2026-12-06  
**Target Gate:** Pilot-Ready first (then Production-Ready per `01-improvements.md §12`)

## Locked Decisions

1. **`SEC-11` / `SEC-12` (Agent Direct DB Sinks):** Isolate `clickhouse-http` and `postgres` sinks behind a non-release `dev-lab` feature that refuses to start in release builds or without an explicit `--unsafe-dev-lab-db-sink` flag; drop MD5 in `postgres.rs` and require `SCRAM-SHA-256` + TLS.
2. **`HK-01` (`v2.2` Commit & Human Review):** Run all `v2.2` tests and security audits first, then pause for user diff review before running `git commit` / `git push`.
3. **`HK-03` (Unified Test Entry Point):** Provide a root `Makefile` alongside cross-platform `scripts/test-all.ps1` and `scripts/test-all.sh`.
4. **Release Target:** Target the **Pilot-Ready** gate first (`HK-01..07`, `SEC-10..19`, `AGT-10..13/17`, `CONN-10..11`, `HA-01/09`, `PLAT-10`, Phase 7/8/10 UI).
