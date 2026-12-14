# `pkgs/testx`

`testx.check` (prefix `tk_`) is the shared skeleton of check programs: `tk_ok` and `tk_end`
counting and output, `tk_run` / `tk_runm` (argv, deadline), scratch directories (`tk_scratch`,
`tk_write`, `tk_cleanup`) and case selection (`tk_cases_init`, `tk_case`). The contract is in
the header comment of `check.cx`.

## Scratch cleanup

- `tk_end` (through `tk_cleanup`) removes every scratch directory. A removal that fails is a
  `FAIL <prefix>scratch-cleanup DIR` line and counts as a failure.
- Removal goes through the deletion guard `cx_rmtree`.
- The guard refuses every deletion on Windows (fail closed). A refused path is then removed
  with `sy_remove_all` only when it is a directory `tk_scratch` made: one entry directly below the
  temp root recorded when it was made, compared byte for byte (no case folding, no
  normalization). Any other refused path stays a cleanup failure.
- `sy_remove_all` removes symbolic links and Windows junctions as links and never enters their
  targets (`std/sys/tests/check-remove-all-links.cx`).
- `cx pkgs/testx/check-testx-cleanup.cx --` checks this: a scratch directory holding a link
  (a junction on Windows) to an outside directory is removed and the outside directory is left
  unchanged. CI runs it natively on Windows (Ports native, job `kv-windows`).

## To do

- Make the guard `cx_rmtree` itself support Windows: recognize reparse points (junctions,
  symbolic links) and delete only below the allowed roots. Then remove the `sy_remove_all`
  fallback from `tk_cleanup`.
