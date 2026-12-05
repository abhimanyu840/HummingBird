---
phase: 06-multi-output-agent-promql-endpoint-air-gapped-helm-delivery
plan: 03
subsystem: infra
tags: [helm, kubernetes, openshift, strimzi, kraft, clickhouse, postgres, valkey, seaweedfs]
requires:
  - phase: 01-foundations-contracts-dev-stack
    provides: Service images, ports, and environment variable contracts from deploy/compose/compose.yml and Go/Python entrypoints
provides:
  - Multi-platform Helm v2 chart at deploy/helm/hummingbird/ supporting standard (Strimzi KRaft), lite (no Kafka), and openshift (restricted-v2) profiles
affects: [deploy/airgap, .github/workflows/ci.yml]
tech-stack:
  added: [helm-v2, strimzi-kraft-v1beta2, openshift-route-v1]
  patterns: [restricted-v2-security-context, secretKeyRef-credentials, emptyDir-readonly-rootfs]
key-files:
  created:
    - deploy/helm/hummingbird/Chart.yaml
    - deploy/helm/hummingbird/values.yaml
    - deploy/helm/hummingbird/values-lite.yaml
    - deploy/helm/hummingbird/values-openshift.yaml
    - deploy/helm/hummingbird/templates/_helpers.tpl
    - deploy/helm/hummingbird/templates/kafka-kraft.yaml
    - deploy/helm/hummingbird/templates/clickhouse.yaml
    - deploy/helm/hummingbird/templates/postgres.yaml
    - deploy/helm/hummingbird/templates/valkey.yaml
    - deploy/helm/hummingbird/templates/seaweedfs.yaml
    - deploy/helm/hummingbird/templates/gateway.yaml
    - deploy/helm/hummingbird/templates/storage-writer.yaml
    - deploy/helm/hummingbird/templates/collectors.yaml
    - deploy/helm/hummingbird/templates/api.yaml
    - deploy/helm/hummingbird/templates/ui.yaml
  modified: []
decisions:
  - "Omitted runAsUser and fsGroup from podSecurityContext when null so OpenShift restricted-v2 SCC assigns UID/GID dynamically from the namespace range"
  - "Gated Strimzi KafkaNodePool and Kafka (KRaft, zero ZooKeeper) and SeaweedFS behind global.profile != lite"
  - "Referenced all database passwords, DSNs, S3 keys, and TLS certificates via secretKeyRef / Secret volume mounts rather than ConfigMaps"
metrics:
  duration: ~6m
  completed: 2026-12-05
status: complete
commits: 1
plan_head_before: e2f317e
plan_head_after: 127a224
---

# Phase 06 Plan 03: Multi-Platform Helm Chart Summary

**Single Helm v2 chart at `deploy/helm/hummingbird/` supporting `standard` (Strimzi KRaft `KafkaNodePool` + `Kafka`, zero ZooKeeper), `lite` (`ClickHouse + Postgres + Valkey`, no Kafka), and `openshift` (`restricted-v2` non-root + `readOnlyRootFilesystem: true`) profiles.**

## Performance

- **Duration:** ~6 min
- **Completed:** 2026-12-05
- **Tasks:** 3 (executed)
- **Files created:** 15

## Accomplishments

- Created `Chart.yaml`, `values.yaml`, and `_helpers.tpl` with air-gap `global.imageRegistry` prefixing, `hummingbird.podSecurityContext` (omitting `runAsUser`/`fsGroup` when `null` for OpenShift `restricted-v2`), and `hummingbird.containerSecurityContext` (`allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, `capabilities.drop: ["ALL"]`).
- Added Strimzi `kafka.strimzi.io/v1beta2` `KafkaNodePool` + `Kafka` KRaft CRs (`strimzi.io/kraft: enabled`, `strimzi.io/node-pools: enabled`, zero ZooKeeper) in `templates/kafka-kraft.yaml`, gated by `kafka.enabled` and `global.profile != "lite"`.
- Created StatefulSet + Service manifests for ClickHouse (`26.8.55-alpine`), PostgreSQL+pgvector (`0.8.7-pg19-trixie`), Valkey (`9.2.1-alpine`), and SeaweedFS (`4.56`), plus Deployment + Service (and optional OpenShift `Route`) manifests for `gateway`, `storage-writer`, `collectors`, `api`, and `ui` with `emptyDir` writable mounts and `secretKeyRef` credentials.
- Created `values-lite.yaml` (`global.profile: lite`, `kafka.enabled: false`, `seaweedfs.enabled: false`, `queueBackend: lite`) and `values-openshift.yaml` (`global.platform: openshift`, `restricted-v2` security context, non-privileged ports `>= 8080`, OpenShift `Route`s enabled).

## Task Commits

1. **Tasks 1–3: Multi-platform Helm chart (`standard`, `lite`, `openshift`)** — `127a224` (`feat(06-03): add multi-platform Helm chart for standard, lite, and openshift profiles`)

## Verification & Known Unrun Checks

- **Passed (local Python check):** `yaml.safe_load` parsed all 4 YAML files (`Chart.yaml`, `values.yaml`, `values-lite.yaml`, `values-openshift.yaml`) with 0 errors (`YAML_OK: 4`), and all Go template `{{` / `}}` delimiters in `templates/*` are balanced (`TPL_BALANCE: OK`).
- **Unrun (`alpine/helm` container validation):** Local `helm` CLI is not installed (`AGENTS.md`), and `podman-machine-default` crashed (`failed to decode message from stream: unexpected EOF` / `Connection to localhost closed by remote host`) when attempting to pull `docker.io/alpine/helm:latest` or install `helm` via HTTPS inside the WSL2 VM. Consequently, `helm lint` and `helm template` across `standard`, `lite`, and `openshift` remain unverified locally and must be run in `.github/workflows/ci.yml` (`azure/setup-helm@v4`) or on a host with `helm` / healthy Podman networking.

## Deviations from Plan

- Consolidated Tasks 1–3 into a single atomic commit (`127a224`) after local `alpine/helm` container pulls crashed `podman-machine-default`.

## Self-Check: PASSED

- All 15 files in `deploy/helm/hummingbird/` exist on disk and are committed in `127a224`.
- `YAML_OK: 4` and `TPL_BALANCE: OK` verified after final edit.
