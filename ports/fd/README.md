# `ports/fd`

A `find`/`fd`-like file finder written in `.cx`, built on `pkgs/ignore`, `pkgs/regex`, `pkgs/argx`, `pkgs/fsx`, and `std/`.

## Usage

```sh
cx ports/fd/fd.cx -- [-g] [-i] [-t f|d|l] [-e EXT] [-d N] [--hidden] [-u] [-uu] [PATTERN] [PATH ...]
```

- Matches entry basenames with linear Pike VM regex (`pkgs/regex`) by default, or glob with `-g`.
- `-t f|d|l`: filter by file, directory, or symlink (repeatable).
- `-e EXT`: filter by file extension (repeatable).
- `-d N`: maximum depth (`1` = immediate children).
- Respects `.gitignore` (`pkgs/ignore`) and skips hidden entries by default (`--hidden`, `-u`, `-uu` override).
- Output paths are deterministic (bytewise sorted).
- **Out of scope for v1**: `-x CMD` command execution.
- Exit codes: `0` matched, `1` no match, `2` error.

## Library / Tooling Gaps Observed

1. **No `stat`/`mtime`/size wrapper in `pkgs/fsx`**: Filtering by `--changed-within` or `--size` cannot be implemented cleanly without exposing `mtime` and `size` metadata from `std/sys/fs` or `pkgs/fsx`.
2. **No `max_depth` pruning in `fsx_walk_open`**: Depth filtering currently skips deeper entries after walking rather than pruning subdirectories early.
