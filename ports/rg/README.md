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
3. **No streaming line reader**: `fsx_read` loads whole files up to 64 MiB.
