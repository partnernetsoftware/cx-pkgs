# Windows ARM64 pipe reproduction

Cross-build `std/sys/tests/check-win-pipe-nonblock.cx` with the released Tape compiler and `-b win/arm64` from each revision. Copy the two executables beside this runner or pass their absolute paths.

Run the same full load and job count for both revisions. Each full run includes 3,000 close/write rounds and up to 200 exiting writers with four readers apiece.

```powershell
.\run-repro.ps1 -Exe .\main-arm64.exe -Runs 20 -Jobs 2 -OutDir .\main-results
.\run-repro.ps1 -Exe .\fixed-arm64.exe -Runs 20 -Jobs 2 -OutDir .\fixed-results
```

Use `-Mode leave-closing` to run only the exiting-writer case. The runner requires every worker to report its assigned number of outcomes and returns exit code 1 for failures or incomplete results. Keep each run's `env.txt`, `summary.txt`, worker logs and failure logs for comparison.

Run `check-run-repro.ps1` on Windows to exercise the relative output path and reject short or missing worker reports.
