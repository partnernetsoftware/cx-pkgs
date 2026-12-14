# `ports/jq-lite`

Clean-room `.cx` JSON query CLI (MIT OR Apache-2.0) built on `pkgs/json`, `pkgs/argx`, `pkgs/fsx`, and `std/`.

## Usage

```sh
cx ports/jq-lite/jq-lite.cx -- [-r] [-c] FILTER [FILE]
```

## Supported Filters

- `.` — identity
- `.a.b`, `.[0]`, `.[-1]`, `.["key"]` — object field and array index traversal (negative index counts from end)
- `.[]`, `.a.b[].c` — iterate array elements or object values, composable inside paths
- `f1 | f2` — pipeline composition across value streams
- `select(expr)` — filter stream values by truthiness, comparisons (`==`, `!=`, `<`, `<=`, `>`, `>=`), and boolean ops (`and`, `or`, `not`)
- `map(filter)` — apply filter to each element of an array/object and collect results into a JSON array
- `keys` — sorted keys of an object, or `[0, ..., n-1]` for an array
- `length` — length of array, object, or string (`0` for `null`)
- `-r` / `--raw-output`: raw string output without quotes; `-c` / `--compact-output`: compact single-line JSON output
- Exit codes: `0` success, `1` missing/empty result, `2` usage/parse/type/I/O error

See `COMPATIBILITY.md` for the exact subset boundary vs upstream `jq`.
