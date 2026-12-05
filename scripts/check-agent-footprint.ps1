$ErrorActionPreference = "Stop"

$MaxBinaryBytes = 7340032   # 7 MB (7 * 1024 * 1024)
$MaxRssBytes    = 10485760  # 10 MB (10 * 1024 * 1024)

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$ManifestPath = Join-Path $RepoRoot "agent\Cargo.toml"

Write-Host "[footprint] Building release binary..."
& cargo build --release --manifest-path $ManifestPath
if ($LASTEXITCODE -ne 0) {
    Write-Error "cargo build --release failed with exit code $LASTEXITCODE"
    exit 1
}

$ExePath = Join-Path $RepoRoot "agent\target\release\agent-core.exe"
if (-not (Test-Path $ExePath)) {
    $LinuxExePath = Join-Path $RepoRoot "agent\target\release\agent-core"
    if (Test-Path $LinuxExePath) {
        $ExePath = $LinuxExePath
    } else {
        Write-Error "Release binary not found at $ExePath"
        exit 1
    }
}

$BinaryBytes = (Get-Item $ExePath).Length
$BinaryMB = [math]::Round($BinaryBytes / 1048576.0, 2)
Write-Host "[footprint] Release binary: $BinaryBytes bytes ($BinaryMB MB) / limit $MaxBinaryBytes bytes (7.00 MB)"

$ScratchDir = Join-Path $RepoRoot "ai-workspace\scratch"
if (-not (Test-Path $ScratchDir)) {
    New-Item -ItemType Directory -Path $ScratchDir -Force | Out-Null
}
$TempDb = Join-Path $ScratchDir ("agent-footprint-" + [guid]::NewGuid().ToString("N") + ".db")

$Proc = $null
$WorkingSet = 0
$PrivateBytes = 0

try {
    $Args = @(
        "--interval-secs", "60",
        "--buffer-path", $TempDb,
        "--gateway-addr", "https://127.0.0.1:19443"
    )
    $Proc = Start-Process -FilePath $ExePath -ArgumentList $Args -PassThru -WindowStyle Hidden
    Start-Sleep -Seconds 5

    $Sampled = Get-Process -Id $Proc.Id -ErrorAction Stop
    $WorkingSet = [int64]$Sampled.WorkingSet64
    $PrivateBytes = [int64]$Sampled.PrivateMemorySize64
}
finally {
    if ($null -ne $Proc -and -not $Proc.HasExited) {
        Stop-Process -Id $Proc.Id -Force -ErrorAction SilentlyContinue
        $Proc.WaitForExit(3000) | Out-Null
    }
    Remove-Item -Path "$TempDb*" -Force -ErrorAction SilentlyContinue
}

$RssMB = [math]::Round($WorkingSet / 1048576.0, 2)
$PrivateMB = [math]::Round($PrivateBytes / 1048576.0, 2)
Write-Host "[footprint] Idle WorkingSet64: $WorkingSet bytes ($RssMB MB) / limit $MaxRssBytes bytes (10.00 MB)"
Write-Host "[footprint] Idle PrivateMemorySize64: $PrivateBytes bytes ($PrivateMB MB)"

$Failed = $false
if ($BinaryBytes -gt $MaxBinaryBytes) {
    Write-Host "[footprint] FAIL: Release binary ($BinaryBytes bytes) exceeds 7 MB ($MaxBinaryBytes bytes)"
    $Failed = $true
}
if ($WorkingSet -gt $MaxRssBytes) {
    Write-Host "[footprint] FAIL: Idle WorkingSet64 ($WorkingSet bytes) exceeds 10 MB ($MaxRssBytes bytes)"
    $Failed = $true
}

if ($Failed) {
    exit 1
}

Write-Host "[footprint] PASS: Binary ($BinaryMB MB <= 7.00 MB) and Idle RSS ($RssMB MB <= 10.00 MB)"
exit 0
