# Run on Windows with PowerShell. Exercise relative output and short job results.
param([string]$Runner = (Join-Path $PSScriptRoot 'run-repro.ps1'))

$ErrorActionPreference = 'Stop'
$Runner = (Resolve-Path -LiteralPath $Runner).ProviderPath
$root = Join-Path ([IO.Path]::GetTempPath()) ("cx-repro-" + [Guid]::NewGuid())
New-Item -ItemType Directory -Path $root | Out-Null
Push-Location -LiteralPath $root
try {
    '@echo CHECK_WIN_PIPE_NONBLOCK PASS' | Set-Content -Encoding Ascii -Path 'fixture.cmd'
    $powershell = (Get-Process -Id $PID).Path
    & $powershell -NoProfile -ExecutionPolicy Bypass -File $Runner -Exe .\fixture.cmd -Runs 3 -Jobs 2 -OutDir .\results
    if ($LASTEXITCODE -ne 0 -or
        -not (Test-Path .\results\worker-0.log) -or -not (Test-Path .\results\worker-1.log) -or
        (Get-Content .\results\summary.txt) -notcontains 'TotalRuns: 3') {
        throw 'Relative output failed'
    }

    foreach ($fixture in @(
        @{ Name = 'short'; Body = 'return [PSCustomObject]@{ Worker = $Wid; Pass = $pass - 1; Fail = $fail }' },
        @{ Name = 'missing'; Body = 'if ($Wid -eq 0) { return }; return [PSCustomObject]@{ Worker = $Wid; Pass = $pass; Fail = $fail }' }
    )) {
        $script = Join-Path $root ("runner-" + $fixture.Name + ".ps1")
        $line = 'return [PSCustomObject]@{ Worker = $Wid; Pass = $pass; Fail = $fail }'
        $source = Get-Content -Raw -LiteralPath $Runner
        if (-not $source.Contains($line)) { throw 'Cannot locate worker report' }
        $source.Replace($line, $fixture.Body) | Set-Content $script
        $out = Join-Path $root $fixture.Name
        & $powershell -NoProfile -ExecutionPolicy Bypass -File $script -Exe .\fixture.cmd -Runs 3 -Jobs 2 -OutDir $out
        if ($LASTEXITCODE -ne 1 -or (Get-Content (Join-Path $out 'summary.txt')) -notcontains 'Complete: False') {
            throw "Runner accepted $($fixture.Name) worker results"
        }
    }
} finally {
    Pop-Location
    Remove-Item -LiteralPath $root -Recurse -Force
}
