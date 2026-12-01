# `apps/jq-lite`

A small JSON query CLI written in `.cx`, built on `pkgs/json`, `pkgs/argx`, `pkgs/fsx`, and `std/`.

## Usage

```sh
cx apps/jq-lite/jq-lite.cx -- [-r] [-c] FILTER [FILE]
```

- Filters: `.`, `.a.b[0]`, `.[]` (and `.a.b[]`), `keys`, `length`.
- `-r`: raw string output; `-c`: compact single-line JSON output.
- Exit codes: `0` ok, `1` missing/empty result, `2` usage/parse/I/O error.
