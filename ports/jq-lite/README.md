# `ports/jq-lite`

A `.cx` rewrite of a small subset of `jq`, built on `pkgs/json`, `pkgs/argx`, `pkgs/fsx`, and `std/`. It is not a drop-in replacement for `jq`.

## Usage

```sh
cx ports/jq-lite/jq-lite.cx -- [-r] [-c] FILTER [FILE]
```

- Filters: `.`, `.a.b[0]`, `.[]` (and `.a.b[]`), `keys`, `length`.
- `-r`: raw string output; `-c`: compact single-line JSON output.
- Exit codes: `0` ok, `1` missing/empty result, `2` usage/parse/I/O error.
