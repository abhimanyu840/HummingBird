param(
    [switch]$DryRun,
    [string]$OutputDir = "ai-workspace/scratch/airgap-bundle"
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$BundleDir = if ([System.IO.Path]::IsPathRooted($OutputDir)) {
    $OutputDir
} else {
    Join-Path $RepoRoot $OutputDir
}

Write-Host "[airgap] Building offline bundle (DryRun=$DryRun) -> $BundleDir"
if (Test-Path $BundleDir) {
    Remove-Item -Path $BundleDir -Recurse -Force
}
New-Item -ItemType Directory -Path $BundleDir -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $BundleDir "images") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $BundleDir "charts") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $BundleDir "caches") -Force | Out-Null

# 1. Stage air-gap manifests, installer, and runbooks
$StaticFiles = @(
    "manifest.yaml",
    "gguf-models.yaml",
    "install-airgap.sh",
    "backup-restore.md"
)
foreach ($f in $StaticFiles) {
    $Src = Join-Path $PSScriptRoot $f
    if (-not (Test-Path $Src)) {
        Write-Error "Missing required air-gap file: $Src"
        exit 1
    }
    Copy-Item -Path $Src -Destination (Join-Path $BundleDir $f) -Force
}

# 2. Stage Helm chart
$HelmChartSrc = Join-Path $RepoRoot "deploy\helm\hummingbird"
if (-not (Test-Path (Join-Path $HelmChartSrc "Chart.yaml"))) {
    Write-Error "Missing Helm chart at $HelmChartSrc"
    exit 1
}
$HelmCmd = Get-Command helm -ErrorAction SilentlyContinue
if (-not $DryRun -and $null -ne $HelmCmd) {
    & helm package $HelmChartSrc -d (Join-Path $BundleDir "charts")
    if ($LASTEXITCODE -ne 0) {
        Write-Error "helm package failed with exit code $LASTEXITCODE"
        exit 1
    }
} else {
    Copy-Item -Path $HelmChartSrc -Destination (Join-Path $BundleDir "charts\hummingbird") -Recurse -Force
}

# 3. Generate CycloneDX 1.5 JSON SBOM
$SbomScript = Join-Path $PSScriptRoot "generate-sbom.py"
$SbomOut = Join-Path $BundleDir "sbom.cdx.json"
& python $SbomScript --repo-root $RepoRoot --output $SbomOut
if ($LASTEXITCODE -ne 0) {
    Write-Error "generate-sbom.py failed with exit code $LASTEXITCODE"
    exit 1
}

# 4. In full mode, export OCI tarballs and language dependency caches
if (-not $DryRun) {
    $Images = @(
        @{ Ref = "docker.io/apache/kafka:4.3.2"; Tar = "kafka-4.3.2.tar" },
        @{ Ref = "docker.io/clickhouse/clickhouse-server:26.8.55-alpine"; Tar = "clickhouse-server-26.8.55-alpine.tar" },
        @{ Ref = "docker.io/pgvector/pgvector:0.8.7-pg19-trixie"; Tar = "pgvector-0.8.7-pg19-trixie.tar" },
        @{ Ref = "docker.io/valkey/valkey:9.2.1-alpine"; Tar = "valkey-9.2.1-alpine.tar" },
        @{ Ref = "docker.io/chrislusf/seaweedfs:4.56"; Tar = "seaweedfs-4.56.tar" }
    )
    foreach ($img in $Images) {
        $TarPath = Join-Path $BundleDir ("images\" + $img.Tar)
        Write-Host "[airgap] Saving OCI image $($img.Ref) -> $TarPath"
        & podman pull $img.Ref
        if ($LASTEXITCODE -ne 0) { Write-Error "podman pull $($img.Ref) failed"; exit 1 }
        & podman save -o $TarPath $img.Ref
        if ($LASTEXITCODE -ne 0) { Write-Error "podman save $($img.Ref) failed"; exit 1 }
    }

    $WheelsDir = Join-Path $BundleDir "caches\python-wheels"
    New-Item -ItemType Directory -Path $WheelsDir -Force | Out-Null
    & python -m pip download -r (Join-Path $RepoRoot "api\requirements.txt") -d $WheelsDir
    if ($LASTEXITCODE -ne 0) { Write-Error "pip download failed"; exit 1 }

    $CargoVendorDir = Join-Path $BundleDir "caches\cargo-vendor"
    & cargo vendor --manifest-path (Join-Path $RepoRoot "agent\Cargo.toml") $CargoVendorDir
    if ($LASTEXITCODE -ne 0) { Write-Error "cargo vendor failed"; exit 1 }
} else {
    Write-Host "[airgap] -DryRun active: skipping OCI podman save, pip download, and cargo vendor"
}

# 5. Generate SHA-256 checksums for all bundled artifacts
$ChecksumsPath = Join-Path $BundleDir "checksums.sha256"
$Lines = New-Object System.Collections.Generic.List[string]
$Files = Get-ChildItem -Path $BundleDir -Recurse -File | Where-Object { $_.FullName -ne $ChecksumsPath } | Sort-Object FullName
foreach ($file in $Files) {
    $Hash = (Get-FileHash -Path $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $RelPath = $file.FullName.Substring($BundleDir.Length + 1).Replace("\", "/")
    $Lines.Add("$Hash  $RelPath")
}
[System.IO.File]::WriteAllLines($ChecksumsPath, $Lines, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "[airgap] Bundle ready: $($Lines.Count) artifacts checksummed in $ChecksumsPath"
exit 0
