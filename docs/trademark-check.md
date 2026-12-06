# Trademark & Package Registry Check (`HK-07`)

**Checked:** 2026-12-06  
**Target Name:** `Hummingbird`

## Findings (Web & Registry Search)

| Ecosystem / Domain | Existing Collisions Found | Risk |
|---|---|---|
| **Enterprise DevOps / Monitoring** | **Opsera Hummingbird AI** — DevOps platform & AI-reasoning agent for automated insights, pipeline monitoring, and delivery analytics (`opsera.ai`) | **High** (same enterprise monitoring/AI category) |
| **Swift Web Framework** | **Hummingbird Server Framework** (`hummingbird.codes`, GitHub `hummingbird-project/hummingbird`) with OpenTelemetry/logging/metrics/tracing integrations | **Medium** |
| **PyPI** | `hummingbird-ml` (Microsoft ML compiler) | **Low–Medium** (if publishing under `hummingbird`) |
| **npm** | `@decatalyst/hummingbird` (terminal monitoring dashboard for Hummingbird orchestrator) | **Low–Medium** |
| **crates.io** | Generic observability crates exist (`axum-observability`, `oxigdal-observability`); `hummingbird` crate availability should be reserved or scoped | **Low** |

## Recommendation
- Before public branding, SaaS domain registration, or commercial pilot marketing, **run a formal legal trademark search (India, US, EU)** and decide whether to:
  1. Keep `Hummingbird` (using scoped package names like `@hummingbird/*` / `hummingbird-obs`), **or**
  2. Rename before `v2.0` UI branding & `AGT-11` Authenticode code-signing.
