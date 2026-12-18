# cx for agents: language, toolchain and library guide

The working reference for an agent that writes, builds or tests cx code. Every command and
behaviour below was run on cx.com v0.5.134 (Linux x86_64; cross builds for the other five
targets). When a fact changes, edit this page in place; it describes the current state only.
The examples in [`skills/write-cx/examples/`](../skills/write-cx/examples/) are run by CI with
`cx test`, so they stay true.

Deeper sources: cx repo `AGENTS.md` (rules for cx compiler work), `prd.md` (status),
`spec/cx-language-spec.md` (clauses); this repo's [LAYERS.md](LAYERS.md) and
[api/](api/README.md) (generated API reference, also at openc99.com/docs).

## 1. What cx is

`cx.com` is one Actually Portable Executable that compiles and runs C99 and the `.cx` dialect and
emits static native executables for six targets. It carries its own libc and runtime (base); the
system library (std) and the package registry (pkgs) live in this repository.

| Layer | Where | What you do with it |
|---|---|---|
| base | inside `cx.com` (libc + runtime) | call ordinary C99 libc names (`printf`, `malloc`, `strlen`, `qsort`, `snprintf`, `strtol`, ...) |
| std | `std/` here: module prefixes `sys`, `mem`, `text`, `core`, `stream`, `safe`, `libc` | `#pragma cx use sys.fs` and call `sy_*`, `mm_*`, `tx_*` |
| pkgs | `pkgs/<domain>/` here, listed in `index.tsv` | `#pragma cx use json.json`, `http.httpc`, `regex.regex`, ... |
| apps / ports | `apps/`, `ports/` here, or your own repo | programs with `main`; never imported |

Depend downward only. Prefer std, then a pkg, then your own module.

## 2. CLI

| Command | Behaviour |
|---|---|
| `cx run FILE.cx [ARGS...]` | compile in memory and run; every token after `FILE.cx` (including `-o`, `--`) goes to `main` |
| `cx build FILE... -o OUT [-b TARGET]` | write a native executable; several files are linked together (`a.cx b.c`) |
| `cx test [PATH]` | run every `*_test.cx` / `*_test.c` under PATH (default `tests/`), 88 s each; prints `CX_TEST total=N pass=N fail=N refuse=N skipped=N`; exit 1 if any fails |
| `cx check FILE...` | resolve modules and compile without output (catches import, arity and type errors) |
| `cx -cx-plan FILE.cx` | print the resolved module graph |
| `cx -cx-interface MOD.cx` | print the interface a user of the module sees |
| `cx help [CMD]`, `cx --version` | usage, version |
| `cx fmt` | not implemented (exit 2) |
| `cx pkg fetch\|check\|update [DIR]` | `cx.toml` workspace commands; refuses without `./cx.toml` |

Targets for `-b`: `lnx/x86_64`, `lnx/arm64`, `osx/x86_64`, `osx/arm64`, `win/x86_64`,
`win/arm64` (exactly these spellings; `linux-x86_64` or `win` exit 2). Default is the host.

Run options: `--via-tape` uses the Tape backend (the second backend; run both when a result
matters), `--check` adds heap checks (use-after-free, double free -> exit 120), `-D NAME=V`, `-I DIR`.
`-c`, `-S` and `-include` are refused; `-O*`, `-g`, `-W*`, `-std=c99` are accepted and ignored.

Exit codes: 0 ok, 1 program or source failure, 2 usage or refusal, 124 timeout, 125 Tape stack
limit, 120 `--check` violation. A failed bounds check kills the program (x86_64: SIGILL, shell
status 132; arm64: SIGTRAP).

Environment: `CX_PKGS` = cx-pkgs checkout used by `P` rows (default `~/repos/cx-pkgs`);
`CX_CACHE_DIR` = where `cx.com` unpacks its native binary and caches builds.

## 3. `.cx` and `.c`

| | `.cx` | `.c` |
|---|---|---|
| Libc | implicit prelude, no `#include` needed | normal `#include <...>` |
| Modules | `#pragma cx use/module` | cannot `#pragma cx use` (`CXM-implicit-function-declaration`); declare what you call |
| Raw syscalls | not available, even with `dock`; use `sys.*` | as C allows |
| In this registry | no `#include` outside std (gate `no-include`); outside std only C99 libc names | ports and tests only |

The prelude (v0.5.134) covers stdio, stdlib, string, errno, ctype, math functions, time, fcntl,
unistd, `INT_MAX`, `EOF`, `SEEK_SET`, `O_RDONLY`, `NULL`, `true` and the `<stdint.h>` types. It
does not provide `INT64_MAX`, `UINT64_MAX`, `SIZE_MAX`, `PATH_MAX`, `DBL_MAX`, `M_PI` or `bool`:
write `_Bool`, `0x7fffffffffffffffLL`, or (in your own project, not in this registry)
`#include <stdint.h>` / `<stdbool.h>`.

Data model: LP64 on all six targets (`long` and pointers are 8 bytes, Windows included).

## 4. Modules

```c
#pragma cx module NAME                  /* this file is module NAME; no main */
#pragma cx use PREFIX.MOD               /* import a module's public functions */
#pragma cx use PREFIX.MOD::fn           /* import one function */
#pragma cx use PREFIX.MOD::fn as alias  /* import one function under another name */
```

- `use a.b.c` maps to the file `a/b/c.cx`; the file declares `#pragma cx module c` (its stem).
- Public = every non-`static` function. Keep helpers `static`.
- No cycles (`module cycle`). Write `cx`, never the old `unisa` spelling. `dock` is reserved for
  std.

Lookup, first hit wins: (1) the file beside the importing unit, (2) `cx.toml` module map,
(3) packages: `cx.lock` and the nearest ancestor `cxroot.tsv` (only the nearest one is read),
(4) std. A name not found is an error (`module X: no file x/y.cx; searched ...`).

`cxroot.tsv` for a project outside this repository:

```text
CXROOT1
P	sys	std/sys
P	mem	std/mem
P	text	std/text
P	json	pkgs/json
R	app	src/app
```

Fields are TAB separated. `P PREFIX DIR` resolves under `$CX_PKGS`; `R PREFIX DIR` resolves
relative to the `cxroot.tsv` file. Longest prefix on a dot boundary wins. Directories are relative,
without `.`, `..` or a trailing slash. Inside this repository the root [`cxroot.tsv`](../cxroot.tsv)
already maps every std and pkgs prefix with `R` rows.

## 5. Finding an API

1. `std/api.tsv`: one row per std function: `module symbol signature error_model platforms test`.
   `grep -P '\ttx_len\t' std/api.tsv` gives `long tx_len(const char *s, long cap)`.
2. `index.tsv`: one row per package: `pkg ver tier min_core sha256 path deps desc`.
3. The API reference (searchable at openc99.com/docs; `cx tools/gen-api-docs.cx -- --write`
   writes it locally into `docs/api/`, which is not committed) and the header comment of the module
   source, which states ownership and limits.

Read the signature before calling: many std text functions take an explicit length or capacity
(`tx_len(s, cap)`, `tx_find(s, n, p, pn)`). A wrong argument count fails with `CXM-arity`.

Error models (column 4 of `api.tsv`): `returns-neg-errno` (most of `sys.*`: 0 or a length on
success, `-errno` on failure; never read the global `errno` for these), `returns-neg-on-error`,
`returns-len-or-neg-on-error`, `returns-null-or-neg-on-oom`. Platforms column: `all` or a list
(`linux`, `linux,macos`, `windows`, ...); check it before using a function in portable code.

Common calls (all targets):

| Task | Call |
|---|---|
| read a whole file | `sy_read_file(path, &buf, &n, max)`; free with `mm_free(buf)` |
| write a file atomically | `sy_write_atomic(path, data, n, 0644)` |
| temp dir, cleanup | `sy_mkdtemp(sy_tmpdir(), "pfx-", dir, cap)`, `sy_remove_all(dir)` |
| run a program | `sy_run(argv, out, cap, &cut)`; with deadline: `sy_spawn_init` + `sy_proc_run` + `sy_exit_code` |
| time | `sy_now_ms()` (wall), `sy_mono_ns()` (elapsed, deadlines) |
| text | `tx_len`, `tx_find`, `tx_eq`, `tx_trim`, `tx_to_i64`, `tx_snprintf` |
| memory | `mm_alloc`, `mm_zalloc`, `mm_free`, `mem.grow`, `mem.map`, `mem.arena` |
| JSON | `json.json`: `js_parse` (or `js_parse_ex` for caps and exact number text), `js_get`, `js_at`, `js_str`, `js_num`, `js_emit`, `js_free` |
| argv options | `argx.args` (`ax_parse`, `ax_usage`) |
| HTTP(S) | `http.httpc` (HTTP/1.1, TLS 1.3 with a 1.2 fallback, pool, HTTP/2) |
| tests in this repo | `testx.check` (`tk_ok`, `tk_end`, `tk_run`, `tk_scratch`) |

## 6. Writing code that works first time

- Prefix every top-level name in a module, `static` ones and macros included (`wg_copy`,
  `WG_MAX`). Modules do not yet isolate names: two modules with the same `static helper` give a
  silently wrong result on the default backend (Tape gets it right). Same for macros.
- Bound everything: explicit caps on reads (`1 << 20`), capacities on writes, check every return.
- Large arrays go in static storage, not on the stack (Windows arm64 fails on frames of about
  57 KB; the ports gate here refuses local arrays of 32 KB or more).
- Use C99 flexible members `s[]`, never `s[1]` struct hacks (arm64 bounds-checks them).
- Keep calls under 24 arguments (8 through a struct-member function pointer on arm64).
  Do not call `snprintf` through a function pointer.
- Per-function and per-file caps are lower on arm64 (512 locals, 2048 functions, 512 globals per
  unit vs 1024/4096/2048 on x86_64): split very large files.
- Multi-file programs: use modules. `cx run a.cx b.c` does not link `b.c`; `cx build a.cx b.c -o app`
  does.
- Pass argv arrays to child processes, never a shell string.
- A test is a program that exits 0 on success and prints what failed otherwise. `cx test` wants
  `*_test.cx`; this registry's checks are `check-<name>.cx` wired into CI.

Diagnostics: `file:line` is given for module lookup errors; codegen errors print
`codegen error near: <source snippet with <<< at the fault>`; search your source for that text.
Named refusals: `CXM-arity`, `CXM-implicit-function-declaration`, `CXM-unimplemented-builtin`,
`E2xx` (cx `facts/refuse-codes.tsv`). Planned and not yet in a release: JSON diagnostics,
`cx explain CODE`, `cx help agent`, `cx api --json`; use them once `cx help` lists them.

## 7. Verify before you report

```sh
cx check app.cx                          # resolves and compiles
cx run app.cx ARGS                       # default backend
cx run --via-tape app.cx ARGS            # Tape backend: same output expected
cx test tests                            # every *_test.cx
for t in lnx/x86_64 lnx/arm64 osx/x86_64 osx/arm64 win/x86_64 win/arm64; do
  cx build app.cx -o /tmp/app -b $t || echo "FAIL $t"
done
```

A cross build proves the program compiles for that target, not that it runs there; behaviour on
other targets comes from native runs (CI cells). Report counts with denominators.
