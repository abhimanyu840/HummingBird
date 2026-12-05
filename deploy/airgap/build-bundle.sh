#!/usr/bin/env bash
set -euo pipefail

DRY_RUN=false
OUTPUT_DIR="ai-workspace/scratch/airgap-bundle"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    --output-dir)
      OUTPUT_DIR="$2"
      shift 2
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
if [[ "${OUTPUT_DIR}" = /* ]]; then
  BUNDLE_DIR="${OUTPUT_DIR}"
else
  BUNDLE_DIR="${REPO_ROOT}/${OUTPUT_DIR}"
fi

echo "[airgap] Building offline bundle (dry_run=${DRY_RUN}) -> ${BUNDLE_DIR}"
rm -rf "${BUNDLE_DIR}"
mkdir -p "${BUNDLE_DIR}/images" "${BUNDLE_DIR}/charts" "${BUNDLE_DIR}/caches"

for f in manifest.yaml gguf-models.yaml install-airgap.sh backup-restore.md; do
  cp "${SCRIPT_DIR}/${f}" "${BUNDLE_DIR}/${f}"
done
chmod +x "${BUNDLE_DIR}/install-airgap.sh"

HELM_CHART_SRC="${REPO_ROOT}/deploy/helm/hummingbird"
if [[ ! -f "${HELM_CHART_SRC}/Chart.yaml" ]]; then
  echo "Missing Helm chart at ${HELM_CHART_SRC}" >&2
  exit 1
fi

if [[ "${DRY_RUN}" == "false" ]] && command -v helm >/dev/null 2>&1; then
  helm package "${HELM_CHART_SRC}" -d "${BUNDLE_DIR}/charts"
else
  cp -r "${HELM_CHART_SRC}" "${BUNDLE_DIR}/charts/hummingbird"
fi

PYTHON_BIN="python3"
if ! command -v "${PYTHON_BIN}" >/dev/null 2>&1; then
  PYTHON_BIN="python"
fi
"${PYTHON_BIN}" "${SCRIPT_DIR}/generate-sbom.py" --repo-root "${REPO_ROOT}" --output "${BUNDLE_DIR}/sbom.cdx.json"

if [[ "${DRY_RUN}" == "false" ]]; then
  IMAGES=(
    "docker.io/apache/kafka:4.3.2|kafka-4.3.2.tar"
    "docker.io/clickhouse/clickhouse-server:26.8.55-alpine|clickhouse-server-26.8.55-alpine.tar"
    "docker.io/pgvector/pgvector:0.8.7-pg19-trixie|pgvector-0.8.7-pg19-trixie.tar"
    "docker.io/valkey/valkey:9.2.1-alpine|valkey-9.2.1-alpine.tar"
    "docker.io/chrislusf/seaweedfs:4.56|seaweedfs-4.56.tar"
  )
  OCI_TOOL="podman"
  if ! command -v podman >/dev/null 2>&1; then
    OCI_TOOL="docker"
  fi
  for entry in "${IMAGES[@]}"; do
    ref="${entry%%|*}"
    tar_name="${entry##*|}"
    "${OCI_TOOL}" pull "${ref}"
    "${OCI_TOOL}" save -o "${BUNDLE_DIR}/images/${tar_name}" "${ref}"
  done

  mkdir -p "${BUNDLE_DIR}/caches/python-wheels"
  "${PYTHON_BIN}" -m pip download -r "${REPO_ROOT}/api/requirements.txt" -d "${BUNDLE_DIR}/caches/python-wheels"
  cargo vendor --manifest-path "${REPO_ROOT}/agent/Cargo.toml" "${BUNDLE_DIR}/caches/cargo-vendor"
else
  echo "[airgap] --dry-run active: skipping OCI image save, pip download, and cargo vendor"
fi

(
  cd "${BUNDLE_DIR}"
  find . -type f ! -name 'checksums.sha256' | sed 's|^\./||' | sort | xargs sha256sum > checksums.sha256
)

echo "[airgap] Bundle ready: $(wc -l < "${BUNDLE_DIR}/checksums.sha256") artifacts checksummed in ${BUNDLE_DIR}/checksums.sha256"
