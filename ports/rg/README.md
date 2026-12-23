# `ports/rg`

A fast recursive searcher written in `.cx`, built on `pkgs/regex` (linear-time Pike VM), `pkgs/argx`, `pkgs/fsx`, and `std/`.

## Usage

```sh
cx ports/rg/rg.cx -- [-F] [-n] [-i] [-l] [-c] [-g GLOB] [--hidden] [--no-ignore|-u] [-uu] PATTERN [PATH ...]
```

- Respects root and nested `.gitignore` files (including `!` negation and directory-only `dir/` rules).
- Skips hidden files/directories and binary files (NUL byte in first 8192 bytes) by default.
- `--hidden`: include hidden files; `-u` / `--no-ignore`: ignore `.gitignore`; `-uu` / `--unrestricted`: both.
- `-g GLOB`: include or exclude (`!GLOB`) files by glob (repeatable).
- Single-threaded directory walk (no bounded worker-pool API exists in `cx-pkgs` yet).
- Exit codes: `0` matched, `1` no match, `2` error.

## Library / Tooling Gaps Observed

1. **No bounded worker-pool / parallel walk API**: `cx-pkgs` has no bounded thread/worker pool yet, so `ports/rg` runs single-threaded.
2. **No `.gitignore` parser package**: `.gitignore` rule loading (root + nested + `!` negation) was implemented locally in `rg.cx`; extracting a reusable `pkgs/ignore` package is a natural follow-up.
3. **No streaming line reader**: a regular file is mapped whole (`sy_map_file`); anything that cannot be mapped is read whole with `fsx_read`, up to 64 MiB.

## Speed

Lines are not visited one by one when the pattern has a literal that every match contains (`-F`, or the literal `pkgs/regex` finds in the pattern): `scan.bytes` looks for the literal in the whole file and only the lines that hold it are matched. A pattern without such a literal, or with one shorter than three bytes (`[0-9]{5}x`), is searched with the lazy DFA of `pkgs/regex` in one pass over the file; lines that end in CR, and everything after the DFA runs out of states, are matched line by line. On x86_64 CPUs with AVX2, `scan.bytes` runs its instruction unit (chosen at run time; `CX_CPU_FEAT=0` in the environment forces the portable code): a rare `-F` literal in 60 MB then takes about as long as in ripgrep.
