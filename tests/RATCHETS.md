# Ratchets

Local entry for the unisacc anti-regression ratchets. The checkers live in the
unisacc checkout (`$UNISACC_ROOT/tests/`, default `~/repos/unisacc`); this
repository owns their inputs and baselines and runs them against its own tree.

    cx tests/check-ratchets.cx --                # all four, exit 0 iff green
    cx tests/check-ratchets.cx -- --only cxraw   # one ratchet

| Ratchet | What it holds down | Baseline |
| --- | --- | --- |
| cxraw | direct libc/POSIX calls in upper-layer units | `tests/cxraw.tsv` |
| cxinclude | `#include` in upper-layer modules | `tests/cxinclude.tsv` |
| cxapis | `strcpy`/`strcat`/`sprintf`/`gets` calls | `tests/cxapis.tsv` |
| cxplatform | platform `#if` and raw syscalls outside L0 | `tests/cxplatform.tsv` |

`tests/check-ratchets.cx` does not run `cxlibc`: it needs the unisacc
`tools/symindex.cx` inputs (`include/cx-flat.h`, `tools/symindex.cx`,
`tools/bound`) in the cwd repository, and this repository has none of them.

Use `--check` only. Counts only go down. A new unit with no row must be 0.
`--write` refuses to widen a row only after the unisacc tool side gains its
`--write` refusal gate; until that gate lands, do not run `--write` here.
When the gate lands this note becomes: `--write` does not change the baseline.

## Layering inputs

`tests/cxraw-layers.tsv` is the bottom layer shared by cxraw and cxplatform:

- `std/sys/` is the L0 dock layer (platform adapters and generated target
  tables such as `hostid.cx`).
- `pkgs/sysx/` is the dock layer.
- `tools/` and `tests/` are host-only tool and test scripts, not product
  modules.
- Each `pkgs/*/check-*.cx` is a host test script, listed by exact path. Its
  raw calls are not package debt. The 12 files that currently reach libc
  directly account for 133 calls. Current note on the `.cx` layer entries:
  the unisacc tool matches non-directory layer rows as prefixes, so these
  paths are not yet exact-match; unisacc is changing the tool to exact
  equality, after which this wording becomes exact-match.

`tests/cxinclude-boundary.tsv` allows `#include` only in `std/sys/`.

## Remaining debt

`tests/cxraw.tsv` lists the real debt: 166 direct libc/POSIX calls in 14
package source files plus 27 in `std/core/execute.cx`. These rows are marked
"debt, not an exemption" and are expected to fall. They are not whole-directory
exemptions.

## check-ratchets.cx note

`cxapis.cx` reads its own source at `tests/cxapis.cx` for a scanner
self-check. That path is not a unit of this tree; the entry creates a
temporary symlink to the unisacc tool and removes it after the run. Do not
commit `tests/cxapis.cx`.
