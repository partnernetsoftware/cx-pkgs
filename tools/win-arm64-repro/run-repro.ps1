param(
    [string]$Exe = ".\check-win-pipe-nonblock-arm64-diag.exe",
    [ValidateRange(1, 2147483647)]
    [int]$Runs = 200,
    [ValidateRange(1, 2147483647)]
    [int]$Jobs = 2,
    [ValidateSet("full", "leave-closing")]
    [string]$Mode = "full",
    [string]$OutDir = ""
)

$ErrorActionPreference = "Stop"
$ExePath = (Resolve-Path $Exe).Path
if (-not $OutDir) {
    $ts = Get-Date -Format "yyyyMMdd-HHmmss"
    $OutDir = Join-Path (Get-Location) "repro-results-$ts"
}
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$OutDir = (Resolve-Path -LiteralPath $OutDir).ProviderPath

# Record host environment info
$envFile = Join-Path $OutDir "env.txt"
@(
    "Date: $(Get-Date -Format o)"
    "Exe: $ExePath"
    "ExeSHA256: $((Get-FileHash $ExePath -Algorithm SHA256).Hash)"
    "Mode: $Mode"
    "Runs: $Runs"
    "Jobs: $Jobs"
    "OS: $([System.Environment]::OSVersion.VersionString)"
    "Arch: $env:PROCESSOR_ARCHITECTURE"
    "LogicalCPUs: $([System.Environment]::ProcessorCount)"
    "PSVersion: $($PSVersionTable.PSVersion)"
) | Set-Content -Path $envFile -Encoding UTF8

Write-Host "Running $Runs iterations ($Mode) across $Jobs parallel workers..."
Write-Host "Exe: $ExePath"
Write-Host "Output: $OutDir"

$startAll = Get-Date
$perWorker = [int][Math]::Ceiling($Runs / $Jobs)
$jobObjs = @()
$expected = @{}

for ($w = 0; $w -lt $Jobs; $w++) {
    $startIdx = $w * $perWorker
    $endIdx = [Math]::Min($Runs, ($w + 1) * $perWorker)
    if ($startIdx -ge $endIdx) { continue }
    $expected[$w] = $endIdx - $startIdx
    $workDir = Join-Path $OutDir "w$w"
    New-Item -ItemType Directory -Force -Path $workDir | Out-Null

    $jobObjs += Start-Job -ScriptBlock {
        param($ExePath, $Mode, $StartIdx, $EndIdx, $WorkDir, $OutDir, $Wid)
        Set-Location -LiteralPath $WorkDir -ErrorAction Stop
        $pass = 0
        $fail = 0
        $logLines = New-Object System.Collections.Generic.List[string]

        for ($i = $StartIdx; $i -lt $EndIdx; $i++) {
            $sw = [System.Diagnostics.Stopwatch]::StartNew()
            $failed = $false
            $outText = ""
            $rc = 0

            if ($Mode -eq "full") {
                $out = & $ExePath 2>&1
                $rc = $LASTEXITCODE
                $outText = ($out | Out-String)
                if ($rc -ne 0 -or $outText -notmatch "CHECK_WIN_PIPE_NONBLOCK PASS") {
                    $failed = $true
                }
            } else {
                $base = "lc-$Wid-$i"
                $n = $i % 67
                $out = & $ExePath "leave-closing" $base "$n" 2>&1
                $rc = $LASTEXITCODE
                $outText = ($out | Out-String)
                if ($rc -ne 0) { $failed = $true }
                for ($k = 0; $k -lt 4; $k++) {
                    $f = Join-Path $WorkDir "$base-$k"
                    $val = ""
                    $t = 0
                    while ($t -lt 1500) {
                        if (Test-Path $f) {
                            try { $val = Get-Content -Raw -Path $f -ErrorAction SilentlyContinue } catch {}
                            if ($val -and $val.Length -ge 2) { break }
                        }
                        Start-Sleep -Milliseconds 10
                        $t++
                    }
                    if ($val -ne "ok") {
                        $failed = $true
                        $outText += "`nREADER $k FAIL: val='$val' polls=$t`n"
                    }
                    Remove-Item -Force -ErrorAction SilentlyContinue $f
                }
            }
            $sw.Stop()
            $ms = $sw.ElapsedMilliseconds
            if ($failed) {
                $fail++
                $failFile = Join-Path $OutDir ("fail-w{0}-run{1}.log" -f $Wid, $i)
                @(
                    "worker=$Wid run=$i rc=$rc ms=$ms"
                    $outText
                ) | Set-Content -Path $failFile -Encoding UTF8
                $logLines.Add("w$Wid run=$i FAIL rc=$rc ms=$ms -> $(Split-Path $failFile -Leaf)")
            } else {
                $pass++
                $ewc = ""
                if ($outText -match "(exit-while-closing[^\r\n]+)") { $ewc = " " + $Matches[1] }
                $logLines.Add("w$Wid run=$i PASS ms=$ms$ewc")
            }
        }
        $logFile = Join-Path $OutDir "worker-$Wid.log"
        $logLines | Set-Content -Path $logFile -Encoding UTF8
        return [PSCustomObject]@{ Worker = $Wid; Pass = $pass; Fail = $fail }
    } -ArgumentList $ExePath, $Mode, $startIdx, $endIdx, $workDir, $OutDir, $w
}

$jobObjs | Wait-Job | Out-Null
$failedJobs = @($jobObjs | Where-Object State -ne 'Completed')
$results = @($jobObjs | Receive-Job -ErrorAction Continue)
$jobObjs | Remove-Job

$seen = @{}
$complete = $failedJobs.Count -eq 0 -and $results.Count -eq $expected.Count
foreach ($result in $results) {
    $wid = $result.Worker
    if ($null -eq $wid -or -not $expected.ContainsKey($wid) -or $seen.ContainsKey($wid) -or
        $null -eq $result.Pass -or $null -eq $result.Fail -or $result.Pass -lt 0 -or $result.Fail -lt 0 -or
        ($result.Pass + $result.Fail) -ne $expected[$wid]) {
        $complete = $false
    } else {
        $seen[$wid] = $true
    }
}

$totalPass = ($results | Measure-Object -Property Pass -Sum).Sum
$totalFail = ($results | Measure-Object -Property Fail -Sum).Sum
$totalRuns = $totalPass + $totalFail
$complete = $complete -and $totalRuns -eq $Runs
$rate = if ($totalRuns -gt 0) { [Math]::Round(100.0 * $totalFail / $totalRuns, 3) } else { 0.0 }
$elapsed = ((Get-Date) - $startAll).TotalSeconds

$summary = @(
    "SUMMARY"
    "Exe: $ExePath"
    "Mode: $Mode"
    "Jobs: $Jobs"
    "RequestedRuns: $Runs"
    "Complete: $complete"
    "TotalRuns: $totalRuns"
    "Passes: $totalPass"
    "Failures: $totalFail"
    "FailureRatePct: $rate%"
    "ElapsedSec: $([Math]::Round($elapsed, 1))"
)
$summaryPath = Join-Path $OutDir "summary.txt"
$summary | Set-Content -Path $summaryPath -Encoding UTF8
$summary | ForEach-Object { Write-Host $_ }
Write-Host "Results saved to: $OutDir"
if (-not $complete -or $totalFail -gt 0) { exit 1 } else { exit 0 }
