# `apps/grep`

A `grep`-like line matcher written in `.cx`, built on `pkgs/regex` (linear-time Pike VM), `pkgs/argx`, `pkgs/fsx`, and `std/`.

## `apps/` Convention in `cx-pkgs`

Application-level CLI tools live under `apps/<name>/`:
- `apps/<name>/<name>.cx` — main CLI entry point
- `apps/<name>/README.md` — usage, scope, and observed library gaps
- `apps/<name>/tests/check-<name>.cx` — offline test runner
- `apps/<name>/tests/fixtures/` — input fixtures and `expected/*.out` golden outputs

## Usage

```sh
cx apps/grep/grep.cx -- [-F] [-r] [-n] [-i] [-l] [-c] PATTERN [PATH ...]
```

- `-F` / `--fixed-strings`: literal substring match (no regex)
- `-r` / `--recursive`: recursively walk directories (skips `.git`)
- `-n` / `--line-number`: prefix matching lines with 1-based line number
- `-i` / `--ignore-case`: ASCII case-insensitive matching
- `-l` / `--files-with-matches`: print only matching file paths
- `-c` / `--count`: print only matching line counts per file
- Binary files containing a NUL byte in the first 8192 bytes are skipped.
- Exit codes: `0` (matched), `1` (no match), `2` (usage, invalid regex, or I/O error).

## Library / Tooling Gaps Observed

1. **Worktree `cxroot.tsv` resolution**: Running `cx` inside `.claude/worktrees/<name>` fails with `cxroot.tsv: bad DIR` on entries pointing to `../unisacc/...` because worktrees sit two levels deeper than the repo root.
2. **Short-flag bundling in `argx.args`**: Combined short flags such as `-rn` are not split by `argx.args`; callers must pass separate flags (`-r -n`).
3. **No streaming line reader in `fsx.fs`**: `fsx_read` loads the whole file into memory (bounded at 64 MiB here); a streaming line reader in `std/stream` or `pkgs/fsx` would reduce peak memory on large files.
