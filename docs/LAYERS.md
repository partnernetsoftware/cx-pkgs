# cx-pkgs layers and admission

cx-pkgs is the official package repository for the cx language. It follows the
"small core + layered standard library + registry" model (Rust std/crates,
Node built-ins/npm, Python stdlib/PyPI, QuickJS core/modules, Bun built-ins).

## Layers

| Tier | Where | Examples | Promise |
|------|-------|----------|---------|
| L0 std (system library) | this repo (`std/sys`, `std/mem`, `std/text`, `std/core`, ...) | `sys.*`, `mem.*`, `text.*`, `core.*` | Pinned by `cx` `std.lock.tsv` and compiled from source on `#pragma cx use`; the only library layer that may use compiler built-ins; `stable` symbols in `std/api.tsv` freeze from `v0.5.140` (`cx-freeze-spec.md` F5) |
| L1 official | this repo, `pkgs/<domain>/` and published `ports/` (`port.*`) | `http.*`, `crypto.*`, `net.ws`, `sec.redact`, `fmt.numfmt`, `port.*` | Maintained here, tracks `min_core`, every package has a check (`cx-freeze-spec.md` F6) |
| L2 experimental | `pkgs/<domain>/` marked `L2` in `index.tsv` | (none yet) | May change or be removed between minor versions (`cx-freeze-spec.md` F6x) |

All library sources (`std/` and `pkgs/`) live in `cx-pkgs`, never in `cx`. Inside `cx.com`, only
the compiler runtime and `std/libc/*` (embedded by `cx` `tools/gen-libc-embed.cx` from the
`std.lock.tsv`-pinned `cx-pkgs` checkout) are embedded; all other `std/` modules and `pkgs/` are
compiled from source into programs that `#pragma cx use` them. A module carried alongside `cx.com`
stays in its own layer and follows that layer's rules.

On Windows with `TZ` unset, `std/libc/cx_time_fmt.cx` delegates system timezone lookup to
`std/libc/cx_time_win.cx` (via UCRT `_localtime64`). Epochs before 1970 (`t < 0`) or beyond
UCRT's `_localtime64` range return `NULL` (`localtime`/`localtime_r`/`ctime`) or `-1` (`mktime`).
When `TZ` is explicitly set, the shared calendar algorithm handles negative epochs unchanged.

What each layer may use (`cx-freeze-spec.md` F3/F4/F5/F6): `std/` may use the whole base surface
(compiler built-ins, `std/libc`, implicit prelude). `pkgs/`, `ports/` and user code use only libc,
the implicit prelude and standard C; no raw system calls, no compiler built-ins, and no `__cx_*`
runtime symbols. A `pkgs/` file that needs a built-in moves into `std/sys`.

### Reserved names

This table is the single source for the reserved names (`company-dev-hub/docs/products/cx-freeze-spec.md` F11, sealed from `v0.5.137`).

| Kind | Reserved | Notes |
|------|----------|-------|
| Module prefix | `std.` `sys.` `mem.` `text.` `cx.` | L0 and compiler names; never published under `pkgs/` |
| Module prefix | `port.` | only for published CLI ports registered in `index.tsv` |
| Symbol prefix | `__cx_` | compiler runtime, internal; full-prefix refusal in user code is scheduled for `v0.5.139` (after scanning `cx-pkgs`) |
| Symbol prefix | `sy_` | std system layer |

`testx` is an L1 package prefix under `pkgs/testx/`, not a reserved one.

## Freeze status

The layer freeze is specified in `company-dev-hub/docs/products/cx-freeze-spec.md`. The parts
that live in this repository:

| Layer | Frozen object | State | From |
|-------|---------------|-------|------|
| F5 std | `stable` symbols of `std/api.tsv` (signature, error model, platform set); the std domain list | symbols stable; domain list sealed (after F3/F4 base freeze) | `v0.5.140` |
| F6 pkgs L1 | exported surface of `index.tsv` modules with `status=stable` | stable | version check `v0.5.135`; compatibility `v0.5.140` |
| F6x pkgs L2 | experimental packages | internal | - |
| F8 formats | `index.tsv` header (columns only appended at the end), `std.lock.tsv` | append-only | `v0.5.140` |
| F11 names | the reserved names above | sealed (`__cx_` full-prefix user refusal in `v0.5.139`) | `v0.5.137` |

`std` admission from `v0.5.140` (`cx-freeze-spec.md` F5): a module uses a built-in, or a `std`
module that uses one depends on it; it depends only on `std` and the base; every export is
`stable`, implemented or explicitly refused on all six targets, and its tests are wired. The `std`
domain list is sealed: `fs io proc thread sync mem time net poll sig env tty dl sysinfo random`,
plus minimal `mem` and `text`. A capability of one OS gets no new `std` domain; it goes to an
`os.*` package in `pkgs/`, built on `sys.syscall`, `sys.winbridge` or `sys.dl`. `std` may not
freeze before the base (F3/F4) does.

Admission exceptions, internal entries that are not public API although they carry the `sy_`
prefix:

| Module | Export | Why it is exported |
|---|---|---|
| `sys.crash` | `sy_crash_init` | only the start hook of the base calls it, before `main`; no program or package may |
| `sys.winsym` | `sy_winsym`, `sy_winsym_call4`, `sy_winsym_k32` | the lookup of `sys.winbridge`, apart so that `sys.crash` does not link the whole bridge; other modules use `sys.winbridge` |

Before `v0.5.140` renames, moves and removals in `std`, `pkgs`, file formats and the CLI are made
directly, without aliases or a deprecation period. From `v0.5.140` a `stable` entry is removed
only after it was marked deprecated with a replacement, 30 `std` releases (10 `pkgs` releases)
passed, and the registered consumer roots no longer use it; its name is never reused.

## Admission rules for a package

1. Generic and application-neutral: no private paths, accounts, hosts or product names.
2. Depends only on L0 or on other packages already listed in `index.tsv` (no cycles), and uses
   no built-in, raw system call or `__cx_*` symbol (see "What each layer may use").
3. Ships `check-<name>.cx` beside the source, deterministic, no network unless the check says so.
4. `index.tsv` row complete: `pkg ver tier min_core sha256 path deps desc`.
5. `cx tools/verify-index.cx --` passes (presence, sha256, header).
6. ASCII English comments and docs (public repo rule); Chinese notes go in `*_zh.md`.

## Layout

```
pkgs/<domain>/<name>.cx          source
pkgs/<domain>/check-<name>.cx    check
index.tsv                        registry (single source of truth)
docs/                            evidence and design notes
tools/verify-index.cx            admission gate
```

## What stays out

Application glue (proxies, bots, dashboards, launch planners) stays in the
consuming repo. Small CLI programs with a `main` and no reusable API are not packages.

Keep original applications under `apps/` and `.cx` rewrites of established
tools under `ports/`. A port documents its upstream or reference specification,
provenance and supported behavior, and ships offline `tests/check-*.cx`.
Application entry points under `apps/` do not belong in `index.tsv`; published
CLI ports may be registered in `index.tsv` under the `port.*` namespace.

## Canonical packages and known exceptions

- **Regex**: `regex.regex` (`pkgs/regex/regex.cx`) is the canonical regex package; `textx.regex` is legacy and scheduled for convergence (no breaking removal without a migration plan).
- **JSON**: `json.json` (`pkgs/json/json.cx`) is the one JSON package. `textx.json` was retired in its favour (same `js_val` API; see `facts/retired-modules.tsv`, kept retired by `tools/check-retired-modules.cx`).
- **CSV**: `pkgs/glob/csv.cx` currently resides under `glob/` for historical reasons; a dedicated `csv` domain package is planned.
- **`apps/ujs/` purity exemption**: `apps/ujs/` carries a documented long-term exemption in `tools/check-purity.cx` for its own non-`.cx` corpus/frontend assets and build scripts; all other directories follow strict `.cx`-only code purity.
- **cxbun JavaScript exemption**: `tools/check-purity.cx` allows `.js` files directly in `apps/cxbun/bun/js/` and `apps/cxbun/tests/run/`, and nothing else there or in the rest of `apps/cxbun/`. Reason: cxbun is a JavaScript engine written in cx, and these files are its input: the part of its run-time library written in JavaScript, and the programs it is tested with. cxbun itself runs them; no check starts Bun or Node.js, and the expected output is stored. `bun/jstext.cx` and `bun/jstext2.cx`, which build the library in, must equal what `bun/js/pack.cx` writes; `apps/cxbun/tests/check-cxbun-run.cx` checks it.
- **cxbun SQLite exemption**: `tools/check-purity.cx` allows the one C file `apps/cxbun/bun/sqlc.c`, and no other C file of `apps/cxbun/`. Reason: `bun:sqlite` has SQLite built in, with the options Bun sets (FTS, RTREE, sessions, memory-mapped files and others). Those are set when `pkgs/sqlite/amalg/sqlite3.c` is compiled, which takes a C file, since `.cx` has no `#include`; `sqlite.amalg.sqlite_c` is compiled with the options of our own programs. The file holds the options, the include and the few calls that take a macro or a variable list of arguments; everything else of `bun:sqlite` is in `bun/jssql.cx`.
- **`sqlite.db` FFI dependency**: `pkgs/sqlite/db.cx` dynamically loads the host system `libsqlite` via `sys.ffi` (unlike pure-`.cx` packages).
- **`sysx.run` deferred registration**: `pkgs/sysx/run.cx` imports `sysx.poll` via a `cxroot.tsv` alias to `std/sys/poll.cx` (no `pkgs/sysx/poll.cx` file); registration in `index.tsv` is deferred until that alias is resolved.

## Consumers

Consumer repos resolve packages through their own `cxroot.tsv` row pointing at a
checkout of this repo, instead of keeping private copies. Private copies
that equal the package are duplicates and should be deleted in favor of the root row.
