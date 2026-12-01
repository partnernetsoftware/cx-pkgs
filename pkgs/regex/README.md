# `pkgs/regex`

Linear-time Pike VM regular expression engine for `.cx` (`#pragma cx use regex.regex`).

## Design & Guarantees

- **Algorithm**: Thompson NFA / Pike VM (`O(M * N)` worst-case time, no exponential backtracking; pathological patterns such as `(a*)*b` on long inputs finish in linear time).
- **Bounded memory**: No unbounded recursion (`RX_MAX_DEPTH = 32`, `RX_MAX_REP = 256`, `RX_MAX_GROUPS = 16`). Caller provides `prog` and `work` buffers; `rx_work_size(prog)` reports the exact scratch size required.
- **Zero libc / zero global state**: Depends only on `mem.bytes`.

## API

- `long rx_compile(const char *pat, long patlen, int flags, void *prog, long progcap, char *err, long errcap)`
  Compiles `pat` into `prog`. Returns bytes used (`> 0`) or a negative error code (`RX_E_SYNTAX`, `RX_E_UNSUP`, `RX_E_NOMEM`, `RX_E_DEPTH`, `RX_E_BADARG`) with `"offset N: reason"` written to `err`.
- `int rx_ngroups(const void *prog)` — number of capturing groups (excluding group 0).
- `long rx_work_size(const void *prog)` — required `work` buffer size in bytes.
- `int rx_match(const void *prog, const char *buf, long len, long *caps, int ncaps, void *work, long workcap)` — full-buffer match (`[0, len)`).
- `int rx_search(const void *prog, const char *buf, long len, long start, long *caps, int ncaps, void *work, long workcap)` — first leftmost match at or after `start`.
- `int rx_find_all(const void *prog, const char *buf, long len, RxSpan *out, int max_out, void *work, long workcap)` — all non-overlapping matches.

## Syntax v1

- Literals and escapes (`\n`, `\r`, `\t`, `\f`, `\v`, `\0`, punctuation escapes)
- `.` (any byte except `\n`)
- Character classes `[abc]`, ranges `[a-z]`, negation `[^...]`, shorthands `\d`, `\D`, `\w`, `\W`, `\s`, `\S`
- Anchors `^` and `$` (with `RX_MULTILINE` matching around `\n`)
- Capturing groups `(...)` and alternation `|`
- Quantifiers `*`, `+`, `?`, `{m}`, `{m,}`, `{m,n}` and lazy variants `*?`, `+?`, `??`, `{m,n}?`
- Flags: `RX_ICASE` (ASCII case folding), `RX_MULTILINE`
- **Not supported in v1**: Backreferences (`\1`..`\9`) are rejected at compile time with `RX_E_UNSUP`.

## Library / Tooling Gaps Observed

1. **Worktree `cxroot.tsv` resolution**: Running `cx` inside `.claude/worktrees/<name>` fails with `cxroot.tsv: bad DIR` because `cxroot.tsv` entries pointing to `../unisacc/...` assume checkout root depth and `cxroot.tsv` rejects absolute paths.
2. **Legacy `#pragma unisa` warnings in `std/`**: Importing `mem.bytes`, `mem.heap`, and `text.text` still emits `#pragma unisa is deprecated` warnings until the v0.1.17 pragma respell lands.
3. **No `std` integer-to-decimal buffer helper without `text.fmt`**: Formatting `"offset N: reason"` inside a zero-dep `mem.bytes`-only module required a small local decimal formatter.
